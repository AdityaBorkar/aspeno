import { eq } from "drizzle-orm";
import { z } from "zod";

import { organizationCompanion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";
import { getOrganization } from "#/workflows/organization/get";

export const removeContractor = Workflow.name("organization.remove-contractor")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "UPDATE", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		const { id } = input;
		const current = await ctx.runWorkflow(getOrganization, { id });
		if (current.contractorId === null) {
			return current;
		}
		await ctx.step.run("remove", async () => {
			await ctx.dbUnit.db
				.update(organizationCompanion)
				.set({ contractor_id: null })
				.where(eq(organizationCompanion.id, id));
		});
		const organization = await ctx.runWorkflow(
			getOrganization,
			{ id },
			{ stepName: "fetch-updated" },
		);
		await ctx.notify({
			action: "UPDATED",
			diffData: { contractorId: null },
			entityId: id,
			entityType: "ORGANIZATION",
			newData: organization,
			prevData: null,
		});
		return organization;
	});
