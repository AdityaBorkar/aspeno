import { eq } from "drizzle-orm";
import { z } from "zod";

import { contractor } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { stripUndefined } from "#/lib/utils";
import { IdSchema, UpdateContractorSchema } from "#/types";
import { getContractor } from "#/workflows/contractor/get";

/**
 * Update a contractor contact profile. Contractors never log in — this edits
 * the `contractor` row only and never touches auth users.
 */
export const updateContractor = Workflow.name("contractor.update")
	.input(
		z.object({
			id: IdSchema,
			patch: UpdateContractorSchema,
		}),
	)
	.auth({ action: "UPDATE", resource: "CONTRACTOR" })
	.handler(async (input, ctx) => {
		const { id, patch } = input;
		const current = await ctx.runWorkflow(getContractor, { id });
		const data = stripUndefined(patch);
		if (Object.keys(data).length === 0) {
			return current;
		}
		await ctx.step.run("update-contractor", async () => {
			const [updated] = await ctx.dbUnit.db
				.update(contractor)
				.set({ ...data })
				.where(eq(contractor.id, id))
				.returning({ id: contractor.id });
			if (!updated) {
				throw new Error(`Contractor with id "${id}" not found.`);
			}
		});
		const result = await ctx.runWorkflow(getContractor, { id }, { stepName: "fetch-updated" });
		await ctx.notify({
			action: "UPDATED",
			diffData: data,
			entityId: id,
			entityType: "CONTRACTOR",
			newData: result,
			prevData: current,
		});
		return result;
	});
