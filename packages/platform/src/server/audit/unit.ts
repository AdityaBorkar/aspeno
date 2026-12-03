import type { DatabaseUnit } from "#/server/db";
import { auditLog } from "#/server/db/schema";
import type { AuditLog } from "#/server/db/schema";
import type { JsonValue } from "#/server/types";
import { context } from "#/server/utils";
import { AuditQueryService } from "./query-service";
import type { AuditDatabase, AuditEntry, AuditQuery } from "./types";

export class AuditUnit {
	readonly $name = "audit";

	private readonly db: AuditDatabase;
	private readonly queryService: AuditQueryService;

	constructor({ db }: { db: DatabaseUnit<any> }) {
		// SAFETY: the DatabaseUnit db is a valid built-in Postgres drizzle instance.
		this.db = db.db;
		this.queryService = new AuditQueryService(this.db);
	}

	async $prepareInfra(): Promise<void> {}

	async $cleanup(): Promise<void> {}

	/** Compute a field-level diff between two states. */
	diff(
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

	private toRow(entry: AuditEntry) {
		const store = context.getStore();
		const resolved = this.resolveContextEntry(entry);
		return {
			action: resolved.action,
			actor_id: resolved.actorId ?? "system",
			changes: resolved.changes ?? null,
			crud_action: resolved.crudAction ?? null,
			entity_id: resolved.entityId,
			entity_type: resolved.entityType,
			idempotency_key: resolved.idempotencyKey ?? null,
			metadata: resolved.metadata ?? null,
			new_state: resolved.newState ?? null,
			previous_state: resolved.previousState ?? null,
			request_id: resolved.requestId ?? null,
			// Tag rows with the ambient tenant so tenant-scoped `query()` calls
			// can see them. Falls back to the column default (`'default'`) outside
			// `Platform.run()`, matching historical behaviour for such callers.
			tenant_id: store?.tenantId,
			trace_id: resolved.traceId ?? null,
			workflow_run_id: resolved.workflowRunId ?? null,
		};
	}
	private resolveContextEntry(entry: AuditEntry): AuditEntry {
		const store = context.getStore();
		return {
			...entry,
			actorId: entry.actorId ?? store?.actorId ?? "system",
			requestId: entry.requestId ?? store?.requestId,
			traceId: entry.traceId ?? store?.traceId,
		};
	}

	/** Write an audit entry, optionally within a provided transaction handle. */
	async write(entry: AuditEntry, db?: AuditDatabase): Promise<void> {
		const target = db ?? this.db;
		await target.insert(auditLog).values(this.toRow(entry));
	}

	/**
	 * Write many audit entries in one atomic batch round trip. Transaction
	 * handles have no batch support, so they fall back to sequential inserts
	 * inside their own transaction.
	 */
	async writeMany(entries: AuditEntry[], db?: AuditDatabase): Promise<void> {
		if (entries.length === 0) {
			return;
		}
		const target = db ?? this.db;
		const rows = entries.map((entry) => this.toRow(entry));
		if ("batch" in target) {
			const statements = rows.map((values) => target.insert(auditLog).values(values));
			const [head, ...tail] = statements;
			if (!head) {
				return;
			}
			await target.batch([head, ...tail]);
			return;
		}
		// oxlint-disable eslint/no-await-in-loop
		for (const values of rows) {
			await target.insert(auditLog).values(values);
		}
		// oxlint-enable eslint/no-await-in-loop
	}

	/** Run fn and write one or more audit entries in the same transaction. */
	async withTransaction<TResult>(
		entry: AuditEntry | ((result: TResult) => AuditEntry),
		fn: () => Promise<TResult>,
	): Promise<TResult> {
		return this.db.transaction(async (tx) => {
			const result = await fn();
			const resolved = entry instanceof Function ? entry(result) : entry;
			await this.write(resolved, tx);
			return result;
		});
	}

	async query(filter: AuditQuery): Promise<AuditLog[]> {
		const store = context.getStore();
		return this.queryService.query({
			...filter,
			tenantId: filter.tenantId ?? store?.tenantId,
		});
	}

	/** Reconstruct a record's current state by replaying its audited changes in seq order. */
	async reconstructState(
		entityType: string,
		entityId: string,
	): Promise<Record<string, JsonValue> | null> {
		return this.queryService.reconstructState(entityType, entityId);
	}

	async count(filter: AuditQuery): Promise<number> {
		const store = context.getStore();
		return this.queryService.count({
			...filter,
			tenantId: filter.tenantId ?? store?.tenantId,
		});
	}
}
