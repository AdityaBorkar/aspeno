import { eq } from "drizzle-orm";
import { z } from "zod";

import { contractor, organizationCompanion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";
import { getContractor } from "#/workflows/contractor/get";

/**
 * Retire a contractor contact profile. Assigned organizations are kept and
 * unassigned (`contractor_id` cleared); no auth user is touched — contractors
 * never log in.
 */
export const deleteContractor = Workflow.name("contractor.delete")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "DELETE", resource: "CONTRACTOR" })
	.handler(async (input, ctx) => {
		const { id } = input;
		const current = await ctx.runWorkflow(getContractor, { id });
		await ctx.step.run("unassign-organizations", async () => {
			await ctx.dbUnit.db
				.update(organizationCompanion)
				.set({ contractor_id: null })
				.where(eq(organizationCompanion.contractor_id, id));
		});
		await ctx.step.run("delete-contractor", async () => {
			await ctx.dbUnit.db.delete(contractor).where(eq(contractor.id, id));
		});
		await ctx.notify({
			action: "DELETED",
			entityId: id,
			entityType: "CONTRACTOR",
			newData: null,
			prevData: current,
		});
		return { id };
	});
