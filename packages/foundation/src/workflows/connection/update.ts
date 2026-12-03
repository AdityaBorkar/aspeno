import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterConnection } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { stripUndefined } from "#/lib/utils";
import { IdSchema, UpdateConnectionSchema } from "#/types";
import { getConnection } from "#/workflows/connection/get";

export const updateConnection = Workflow.name("connection.update")
	.input(
		z.object({
			id: IdSchema,
			patch: UpdateConnectionSchema,
		}),
	)
	.auth({ action: "UPDATE", resource: "CONNECTION" })
	.handler(async (input, ctx) => {
		const { id, patch } = input;
		const current = await ctx.runWorkflow(getConnection, { id });
		const data = stripUndefined({
			base_url: patch.baseUrl,
			description: patch.description,
			metadata: patch.metadata,
			name: patch.name,
			status: patch.status,
			type: patch.type,
		});
		if (Object.keys(data).length === 0) {
			return current;
		}
		await ctx.step.run("update-connection", async () => {
			const [updated] = await ctx.dbUnit.db
				.update(masterConnection)
				.set({ ...data, updated_at: new Date() })
				.where(eq(masterConnection.id, id))
				.returning({ id: masterConnection.id });
			if (!updated) {
				throw new Error(`Connection with id "${id}" not found.`);
			}
		});
		const result = await ctx.runWorkflow(getConnection, { id }, { stepName: "fetch-updated" });
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: data,
			entityId: id,
			entityType: "CONNECTION",
			newData: result,
			prevData: current,
		});
		return result;
	});
