import { and, desc, eq, gte, lte } from "drizzle-orm";

import { auditTrail } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { QueryAuditTrailSchema } from "#/types";

export const queryAuditTrail = Workflow.name("audit.query")
	.input(QueryAuditTrailSchema)
	.auth({ action: "READ", resource: "AUDIT" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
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
			return ctx.dbUnit.db
				.select()
				.from(auditTrail)
				.where(conditions.length > 0 ? and(...conditions) : undefined)
				.orderBy(desc(auditTrail.seq))
				.limit(input.limit ?? 50)
				.offset(input.offset ?? 0);
		}),
	);
