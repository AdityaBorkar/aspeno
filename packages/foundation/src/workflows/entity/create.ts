import { masterEntity } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { toDateOnly } from "#/lib/utils";
import { CreateEntitySchema } from "#/types";
import { getEntity } from "#/workflows/entity/get";
import { assertCodeUnique } from "#/workflows/utils";

export const createEntity = Workflow.name("entity.create")
	.input(CreateEntitySchema)
	.auth({ action: "CREATE", resource: "ENTITY" })
	.handler(async (input, ctx) => {
		if (input.code) {
			await ctx.step.run("assert-code-unique", () =>
				assertCodeUnique({
					code: input.code as string,
					db: ctx.dbUnit.db,
					label: "Entity",
					table: "entity",
				}),
			);
		}
		const created = await ctx.step.run("create-entity", async () => {
			const [row] = await ctx.dbUnit.db
				.insert(masterEntity)
				.values({
					code: input.code ?? null,
					email: input.email ?? null,
					founded_date: input.foundedDate ? toDateOnly(input.foundedDate) : null,
					industry: input.industry ?? null,
					locale: input.locale ?? null,
					metadata: input.metadata ?? null,
					name: input.name,
					organization_id: input.organizationId ?? null,
					phone: input.phone ?? null,
					registration_number: input.registrationNumber ?? null,
					status: input.status,
					tax_id: input.taxId ?? null,
					timezone: input.timezone ?? null,
					type: input.type,
					website: input.website ?? null,
				})
				.returning({ id: masterEntity.id });
			if (!row) {
				throw new Error("Failed to create entity.");
			}
			return row;
		});
		const result = await ctx.runWorkflow(
			getEntity,
			{ id: created.id },
			{ stepName: "fetch-created" },
		);
		await writeAuditAndNotify(ctx, {
			action: "CREATED",
			entityId: result.id,
			entityType: "ENTITY",
			newData: { code: result.code, name: result.name, status: result.status, type: result.type },
		});
		return result;
	});
