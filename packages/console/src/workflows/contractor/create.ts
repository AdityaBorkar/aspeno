import { contractor } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { CreateContractorSchema } from "#/types";
import { getContractor } from "#/workflows/contractor/get";

/**
 * Register a contractor contact profile. Contractors never log in — no
 * auth user is created, only a `contractor` row with profile/contact
 * information.
 */
export const createContractor = Workflow.name("contractor.create")
	.input(CreateContractorSchema)
	.auth({ action: "CREATE", resource: "CONTRACTOR" })
	.handler(async (input, ctx) => {
		const created = await ctx.step.run("create-contractor", async () => {
			const [row] = await ctx.dbUnit.db
				.insert(contractor)
				.values({
					company: input.company ?? null,
					email: input.email ?? null,
					name: input.name,
					notes: input.notes ?? null,
					phone: input.phone ?? null,
				})
				.returning({ id: contractor.id });
			if (!row) {
				throw new Error("Failed to create contractor.");
			}
			return row;
		});
		const result = await ctx.runWorkflow(
			getContractor,
			{ id: created.id },
			{ stepName: "fetch-created" },
		);
		await ctx.notify({
			action: "CREATED",
			entityId: result.id,
			entityType: "CONTRACTOR",
			newData: { email: result.email, name: result.name },
		});
		return result;
	});
