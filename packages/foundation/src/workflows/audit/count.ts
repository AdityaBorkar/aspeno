import { and, eq, gte, lte, sql } from "drizzle-orm";

import { auditTrail } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { CountAuditTrailSchema } from "#/types";

export const countAuditTrail = Workflow.name("audit.count")
	.input(CountAuditTrailSchema)
	.auth({ action: "READ", resource: "AUDIT" })
	.handler(async (input, ctx) =>
		ctx.step.run("count", async () => {
			const conditions = [];
			if (input.action) {
				conditions.push(eq(auditTrail.action, input.action));
			}
			if (input.actorId) {
				conditions.push(eq(auditTrail.actor_id, input.actorId));
			}
			if (input.crudAction) {
				conditions.push(eq(auditTrail.crud_action, input.crudAction));
			}
			if (input.entityType) {
				conditions.push(eq(auditTrail.entity_type, input.entityType));
			}
			if (input.entityId) {
				conditions.push(eq(auditTrail.entity_id, input.entityId));
			}
			if (input.workflowRunId) {
				conditions.push(eq(auditTrail.workflow_run_id, input.workflowRunId));
			}
			const tenantId = input.tenantId ?? ctx.tenantId;
			if (tenantId) {
				conditions.push(eq(auditTrail.tenant_id, tenantId));
			}
			if (input.startTime) {
				conditions.push(gte(auditTrail.performed_at, input.startTime));
			}
			if (input.endTime) {
				conditions.push(lte(auditTrail.performed_at, input.endTime));
			}
			const [row] = await ctx.dbUnit.db
				.select({ count: sql<number>`count(*)::int` })
				.from(auditTrail)
				.where(conditions.length > 0 ? and(...conditions) : undefined);
			return { count: row?.count ?? 0 };
		}),
	);
