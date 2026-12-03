import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterEntity } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { IdSchema } from "#/types";
import { getEntity } from "#/workflows/entity/get";

export const deleteEntity = Workflow.name("entity.delete")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "DELETE", resource: "ENTITY" })
	.handler(async (input, ctx) => {
		const { id } = input;
		const current = await ctx.runWorkflow(getEntity, { id });
		await ctx.step.run("delete-entity", async () => {
			await ctx.dbUnit.db.delete(masterEntity).where(eq(masterEntity.id, id));
		});
		await writeAuditAndNotify(ctx, {
			action: "DELETED",
			entityId: id,
			entityType: "ENTITY",
			newData: null,
			prevData: current,
		});
		return { id };
	});
