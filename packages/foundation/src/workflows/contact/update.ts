import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterContact } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { stripUndefined } from "#/lib/utils";
import { IdSchema, UpdateContactSchema } from "#/types";
import { getContact } from "#/workflows/contact/get";

export const updateContact = Workflow.name("contact.update")
	.input(
		z.object({
			id: IdSchema,
			patch: UpdateContactSchema,
		}),
	)
	.auth({ action: "UPDATE", resource: "CONTACT" })
	.handler(async (input, ctx) => {
		const { id, patch } = input;
		const current = await ctx.runWorkflow(getContact, { id });
		const updates = stripUndefined({
			company: patch.company,
			email: patch.email,
			first_name: patch.firstName,
			last_name: patch.lastName,
			linked_user_id: patch.linkedUserId,
			metadata: patch.metadata,
			name: patch.name,
			phone: patch.phone,
			title: patch.title,
			type: patch.type,
		});
		// Keep the display name in sync when only the split name changes.
		const derivedName =
			updates.name ??
			(updates.first_name !== undefined || updates.last_name !== undefined
				? `${updates.first_name ?? current.first_name ?? ""} ${updates.last_name ?? current.last_name ?? ""}`.trim()
				: undefined);
		const data = stripUndefined({ ...updates, name: derivedName });
		if (Object.keys(data).length === 0) {
			return current;
		}
		await ctx.step.run("update-contact", async () => {
			const [updated] = await ctx.dbUnit.db
				.update(masterContact)
				.set({ ...data, updated_at: new Date() })
				.where(eq(masterContact.id, id))
				.returning({ id: masterContact.id });
			if (!updated) {
				throw new Error(`Contact with id "${id}" not found.`);
			}
		});
		const result = await ctx.runWorkflow(getContact, { id }, { stepName: "fetch-updated" });
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: data,
			entityId: id,
			entityType: "CONTACT",
			newData: result,
			prevData: current,
		});
		return result;
	});
