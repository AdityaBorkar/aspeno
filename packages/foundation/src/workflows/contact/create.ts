import { masterContact } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { CreateContactSchema } from "#/types";
import { getContact } from "#/workflows/contact/get";

export const createContact = Workflow.name("contact.create")
	.input(CreateContactSchema)
	.auth({ action: "CREATE", resource: "CONTACT" })
	.handler(async (input, ctx) => {
		const name = input.name ?? `${input.firstName} ${input.lastName}`;
		const created = await ctx.step.run("create-contact", async () => {
			const [row] = await ctx.dbUnit.db
				.insert(masterContact)
				.values({
					company: input.company ?? null,
					created_by: input.createdBy ?? null,
					email: input.email ?? null,
					entity_id: input.entityId ?? null,
					entity_type: input.entityType ?? null,
					first_name: input.firstName ?? null,
					last_name: input.lastName ?? null,
					linked_user_id: input.linkedUserId ?? null,
					metadata: input.metadata ?? null,
					name,
					phone: input.phone ?? null,
					title: input.title ?? null,
					type: input.type,
				})
				.returning({ id: masterContact.id });
			if (!row) {
				throw new Error("Failed to create contact.");
			}
			return row;
		});
		const result = await ctx.runWorkflow(
			getContact,
			{ id: created.id },
			{ stepName: "fetch-created" },
		);
		await writeAuditAndNotify(ctx, {
			action: "CREATED",
			entityId: result.id,
			entityType: "CONTACT",
			newData: { email: result.email, name: result.name, type: result.type },
		});
		return result;
	});
