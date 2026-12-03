import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterLabel } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { stripUndefined } from "#/lib/utils";
import { IdSchema, UpdateLabelSchema } from "#/types";
import { getLabel } from "#/workflows/label/get";

export const updateLabel = Workflow.name("label.update")
	.input(
		z.object({
			id: IdSchema,
			patch: UpdateLabelSchema,
		}),
	)
	.auth({ action: "UPDATE", resource: "LABEL" })
	.handler(async (input, ctx) => {
		const { id, patch } = input;
		const current = await ctx.runWorkflow(getLabel, { id });
		const data = stripUndefined({
			color: patch.color,
			name: patch.name,
			scope_id: patch.scopeId,
			scope_type: patch.scopeType,
		});
		if (Object.keys(data).length === 0) {
			return current;
		}
		await ctx.step.run("update-label", async () => {
			const [updated] = await ctx.dbUnit.db
				.update(masterLabel)
				.set({ ...data, updated_at: new Date() })
				.where(eq(masterLabel.id, id))
				.returning({ id: masterLabel.id });
			if (!updated) {
				throw new Error(`Label with id "${id}" not found.`);
			}
		});
		const result = await ctx.runWorkflow(getLabel, { id }, { stepName: "fetch-updated" });
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: data,
			entityId: id,
			entityType: "LABEL",
			newData: result,
			prevData: current,
		});
		return result;
	});
