import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterConnection } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { testEndpoint } from "#/lib/connection";
import { IdSchema } from "#/types";
import { getConnection } from "#/workflows/connection/get";

export const checkConnection = Workflow.name("connection.check")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "CHECK", resource: "CONNECTION" })
	.handler(async (input, ctx) => {
		const current = await ctx.runWorkflow(getConnection, { id: input.id });
		if (!current.base_url) {
			throw new Error(`Connection with id "${input.id}" has no base URL.`);
		}
		const result = await ctx.step.run("test-endpoint", () =>
			testEndpoint(current.base_url as string),
		);
		await ctx.step.run("record-test", () =>
			ctx.dbUnit.db
				.update(masterConnection)
				.set({
					last_tested_at: new Date(),
					last_used_at: result.ok ? new Date() : current.last_used_at,
					updated_at: new Date(),
				})
				.where(eq(masterConnection.id, input.id)),
		);
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: { lastTestedAt: new Date(), ok: result.ok },
			entityId: current.id,
			entityType: "CONNECTION",
			newData: { ok: result.ok },
			prevData: { id: current.id },
		});
		return result;
	});
