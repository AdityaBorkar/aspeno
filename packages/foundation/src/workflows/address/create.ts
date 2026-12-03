import { masterAddress } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { CreateAddressSchema } from "#/types";
import { getAddress } from "#/workflows/address/get";

export const createAddress = Workflow.name("address.create")
	.input(CreateAddressSchema)
	.auth({ action: "CREATE", resource: "ADDRESS" })
	.handler(async (input, ctx) => {
		const created = await ctx.step.run("create-address", async () => {
			const [row] = await ctx.dbUnit.db
				.insert(masterAddress)
				.values({
					city: input.city ?? null,
					country: input.country.toUpperCase(),
					entity_id: input.entityId,
					entity_type: input.entityType,
					label: input.label ?? null,
					line1: input.line1,
					line2: input.line2 ?? null,
					metadata: input.metadata ?? null,
					postal_code: input.postalCode ?? null,
					state: input.state ?? null,
				})
				.returning({ id: masterAddress.id });
			if (!row) {
				throw new Error("Failed to create address.");
			}
			return row;
		});
		const result = await ctx.runWorkflow(
			getAddress,
			{ id: created.id },
			{ stepName: "fetch-created" },
		);
		await writeAuditAndNotify(ctx, {
			action: "CREATED",
			entityId: result.id,
			entityType: "ADDRESS",
			newData: {
				country: result.country,
				entityId: result.entity_id,
				entityType: result.entity_type,
				label: result.label,
				line1: result.line1,
			},
		});
		return result;
	});
