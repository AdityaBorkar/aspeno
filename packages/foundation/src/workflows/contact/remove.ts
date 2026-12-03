import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterContact, orgBranch } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { stripUndefined } from "#/lib/utils";
import { IdSchema } from "#/types";
import { getContact } from "#/workflows/contact/get";

export const removeContact = Workflow.name("contact.remove")
	.input(
		z.object({
			id: IdSchema,
			reason: z.string().min(1, "Deletion reason is required"),
		}),
	)
	.auth({ action: "DELETE", resource: "CONTACT" })
	.handler(async (input, ctx) => {
		const { id, reason } = input;
		const current = await ctx.runWorkflow(getContact, { id });
		if (current.is_removed) {
			throw new Error(`Contact "${id}" is already removed.`);
		}
		const data = stripUndefined({
			deletion_reason: reason,
			is_removed: true,
			removed_at: new Date(),
		});
		await ctx.step.run("remove-contact", async () => {
			const [removed] = await ctx.dbUnit.db
				.update(masterContact)
				.set({ ...data, updated_at: new Date() })
				.where(eq(masterContact.id, id))
				.returning({ id: masterContact.id });
			if (!removed) {
				throw new Error(`Contact with id "${id}" not found.`);
			}
		});
		// Branch billing/location pointers are soft references; clear any that
		// targeted the removed contact so no dangling ids remain.
		await ctx.step.run("clear-branch-pointers", async () => {
			await ctx.dbUnit.db
				.update(orgBranch)
				.set({ billing_contact_id: null, updated_at: new Date() })
				.where(eq(orgBranch.billing_contact_id, id));
			await ctx.dbUnit.db
				.update(orgBranch)
				.set({ location_contact_id: null, updated_at: new Date() })
				.where(eq(orgBranch.location_contact_id, id));
		});
		const result = await ctx.runWorkflow(getContact, { id }, { stepName: "fetch-updated" });
		// DMS revokes every share granted to the contact on removal, so external
		// (token) access is invalidated immediately.
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: { is_removed: true, reason },
			entityId: id,
			entityType: "CONTACT",
			newData: result,
			prevData: current,
		});
		return result;
	});
