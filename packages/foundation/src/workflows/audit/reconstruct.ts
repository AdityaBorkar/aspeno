import type { JsonValue } from "@aspeno/platform/server";
import { and, eq } from "drizzle-orm";

import { auditTrail } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { ReconstructAuditStateSchema } from "#/types";

export const reconstructAuditState = Workflow.name("audit.reconstruct")
	.input(ReconstructAuditStateSchema)
	.auth({ action: "READ", resource: "AUDIT" })
	.handler(async (input, ctx): Promise<Record<string, JsonValue> | null> =>
		ctx.step.run("reconstruct", async () => {
			const rows = await ctx.dbUnit.db
				.select({
					crudAction: auditTrail.crud_action,
					newState: auditTrail.new_state,
				})
				.from(auditTrail)
				.where(
					and(
						eq(auditTrail.entity_type, input.entityType),
						eq(auditTrail.entity_id, input.entityId),
					),
				)
				.orderBy(auditTrail.seq);
			if (rows.length === 0) {
				return null;
			}
			let state: Record<string, JsonValue> | null = null;
			for (const row of rows) {
				if (row.crudAction === "delete") {
					state = null;
				} else if (row.newState) {
					state = row.newState;
				}
			}
			return state;
		}),
	);
