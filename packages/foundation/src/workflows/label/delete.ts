import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterEntityLabel, masterLabel } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { IdSchema } from "#/types";

export const deleteLabel = Workflow.name("label.delete")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "DELETE", resource: "LABEL" })
	.handler(async (input, ctx) => {
		const { id } = input;
		const [current] = await ctx.dbUnit.db
			.select()
			.from(masterLabel)
			.where(eq(masterLabel.id, id))
			.limit(1);
		if (!current) {
			throw new Error(`Label with id "${id}" not found.`);
		}
		await ctx.step.run("delete-assignments", async () => {
			await ctx.dbUnit.db.delete(masterEntityLabel).where(eq(masterEntityLabel.label_id, id));
		});
		await ctx.step.run("delete-label", async () => {
			await ctx.dbUnit.db.delete(masterLabel).where(eq(masterLabel.id, id));
		});
		await writeAuditAndNotify(ctx, {
			action: "DELETED",
			entityId: id,
			entityType: "LABEL",
			newData: null,
			prevData: current,
		});
		return { id };
	});
