import type { JsonValue, NotifyInput, WorkflowContext } from "@aspeno/platform/server";

import { auditTrail } from "#/definitions/db";
import type { WriteAuditTrailInput } from "#/schemas/audit";

const NOTIFY_CRUD_ACTION = {
	CREATED: "create",
	DELETED: "delete",
	UPDATED: "update",
} as const;

/** Field-level diff between two states. */
export function diffAuditStates(
	before?: Record<string, JsonValue> | null,
	after?: Record<string, JsonValue> | null,
): Record<string, { new: unknown; old: unknown }> | undefined {
	if (!before && !after) {
		return undefined;
	}
	const beforeMap = before ?? {};
	const afterMap = after ?? {};
	const keys = new Set([...Object.keys(beforeMap), ...Object.keys(afterMap)]);
	const changes: Record<string, { new: unknown; old: unknown }> = {};
	for (const key of keys) {
		const oldVal = beforeMap[key];
		const newVal = afterMap[key];
		if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
			changes[key] = { new: newVal, old: oldVal };
		}
	}
	return Object.keys(changes).length > 0 ? changes : undefined;
}

/** JSON-normalize notify data (Dates become ISO strings); null stays null. */
function normalizeData(data: unknown): Record<string, JsonValue> | null {
	if (data === undefined || data === null) {
		return null;
	}
	// oxlint-disable-next-line unicorn/prefer-structured-clone -- JSON round-trip normalizes Dates to ISO strings and drops non-JSON values; structuredClone would preserve Dates.
	return JSON.parse(JSON.stringify(data)) as Record<string, JsonValue>;
}

/**
 * Write one audit entry via the workflow context's tenant DB. Resolves
 * actor/request/trace IDs from the entry first, then the ambient context.
 */
export async function writeAudit(
	ctx: WorkflowContext,
	entry: WriteAuditTrailInput,
): Promise<string | null> {
	const [row] = await ctx.dbUnit.db
		.insert(auditTrail)
		.values({
			action: entry.action,
			actor_id: entry.actorId ?? ctx.actorId ?? "system",
			changes: entry.changes ?? null,
			crud_action: entry.crudAction ?? null,
			entity_id: entry.entityId,
			entity_type: entry.entityType,
			idempotency_key: entry.idempotencyKey ?? null,
			metadata: entry.metadata ?? null,
			new_state: entry.newState ?? null,
			previous_state: entry.previousState ?? null,
			request_id: entry.requestId ?? null,
			tenant_id: ctx.tenantId,
			trace_id: entry.traceId ?? null,
			workflow_run_id: entry.workflowRunId ?? ctx.runId ?? null,
		})
		.returning({ id: auditTrail.id });
	return row?.id ?? null;
}

/**
 * Explicit audit write + pubsub publish for mutation workflows. Replaces the
 * old `ctx.notify()`-does-both behavior: `ctx.notify()` is now pubsub-only,
 * so callers that need an audit entry call this helper with the same
 * `NotifyInput` they would have passed to `notify()`.
 */
export async function writeAuditAndNotify(ctx: WorkflowContext, input: NotifyInput): Promise<void> {
	const previousState = normalizeData(input.prevData);
	const newState = normalizeData(input.newData);
	const changes =
		input.diffData === undefined
			? (normalizeData(diffAuditStates(previousState, newState) ?? null) ?? undefined)
			: (normalizeData(input.diffData) ?? undefined);
	await writeAudit(ctx, {
		action: `${input.entityType.toLowerCase()}.${input.action.toLowerCase()}`,
		crudAction: NOTIFY_CRUD_ACTION[input.action],
		...(changes ? { changes } : {}),
		entityId: input.entityId,
		entityType: input.entityType,
		newState,
		previousState,
	});
	await ctx.notify(input);
}
