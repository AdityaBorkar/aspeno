import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterConnection } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { IdSchema } from "#/types";
import { getConnection } from "#/workflows/connection/get";

export const deleteConnection = Workflow.name("connection.delete")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "DELETE", resource: "CONNECTION" })
	.handler(async (input, ctx) => {
		const { id } = input;
		const current = await ctx.runWorkflow(getConnection, { id });
		await ctx.step.run("delete-connection", async () => {
			await ctx.dbUnit.db.delete(masterConnection).where(eq(masterConnection.id, id));
		});
		await writeAuditAndNotify(ctx, {
			action: "DELETED",
			entityId: id,
			entityType: "CONNECTION",
			newData: null,
			prevData: current,
		});
		return { id };
	});
