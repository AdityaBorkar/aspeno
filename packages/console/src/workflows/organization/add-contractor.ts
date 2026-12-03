import { eq } from "drizzle-orm";
import { z } from "zod";

import { organizationCompanion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { requireContractor } from "#/lib/require-contractor";
import { IdSchema } from "#/types";
import { getOrganization } from "#/workflows/organization/get";

export const addContractor = Workflow.name("organization.add-contractor")
	.input(
		z.object({
			contractorId: IdSchema,
			id: IdSchema,
		}),
	)
	.auth({ action: "UPDATE", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		const { id, contractorId } = input;
		await ctx.runWorkflow(getOrganization, { id });
		await requireContractor(ctx, contractorId);
		await ctx.step.run("add", async () => {
			const [updated] = await ctx.dbUnit.db
				.update(organizationCompanion)
				.set({ contractor_id: contractorId })
				.where(eq(organizationCompanion.id, id))
				.returning();
			if (!updated) {
				throw new Error(`Organization with id "${id}" not found.`);
			}
		});
		const organization = await ctx.runWorkflow(
			getOrganization,
			{ id },
			{ stepName: "fetch-updated" },
		);
		await ctx.notify({
			action: "UPDATED",
			diffData: { contractorId },
			entityId: id,
			entityType: "ORGANIZATION",
			newData: organization,
			prevData: null,
		});
		return organization;
	});
