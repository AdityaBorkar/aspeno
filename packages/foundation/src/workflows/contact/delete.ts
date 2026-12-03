import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterContact, orgBranch } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { IdSchema } from "#/types";
import { getContact } from "#/workflows/contact/get";

export const deleteContact = Workflow.name("contact.delete")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "DELETE", resource: "CONTACT" })
	.handler(async (input, ctx) => {
		const { id } = input;
		const current = await ctx.runWorkflow(getContact, { id });
		await ctx.step.run("delete-contact", async () => {
			await ctx.dbUnit.db.delete(masterContact).where(eq(masterContact.id, id));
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
		await writeAuditAndNotify(ctx, {
			action: "DELETED",
			entityId: id,
			entityType: "CONTACT",
			newData: null,
			prevData: current,
		});
		return { id };
	});
