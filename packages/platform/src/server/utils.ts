import { AsyncLocalStorage } from "node:async_hooks";

import type { AuditUnit } from "#/server/audit";
import type { AuthUnit } from "#/server/auth";
import type { CommsUnit } from "#/server/comms/unit";
import type { DatabaseUnit, DrizzleDB } from "#/server/db";
import type { KvStoreUnit } from "#/server/kv-store";
import type { LogUnit } from "#/server/log";
import type { PubSubUnit } from "#/server/pubsub";
import type { StorageUnit } from "#/server/storage";

/**
 * The execution surface exposed to `getContext()` callers. The core units
 * (`dbUnit`, `kvStore`, `comms`, `audit`, `auth`, `pubsub`, `log`, `storage`)
 * are strictly defined — they are always populated by the platform when a
 * context scope is entered. `db` stays as the tenant-resolved query handle
 * (same instance as `dbUnit.db`); new code should prefer `dbUnit`.
 * Only the request-scoped metadata identifiers are optional, because they
 * genuinely may be absent (background jobs, system-initiated work, etc.).
 */
export interface Context {
	db: DrizzleDB;
	dbUnit: DatabaseUnit<any>;
	kvStore: KvStoreUnit;
	comms: CommsUnit;
	audit: AuditUnit;
	auth: AuthUnit;
	pubsub: PubSubUnit;
	log: LogUnit;
	storage: StorageUnit;
	actorId?: string;
	tenantId?: string;
	requestId?: string;
	traceId?: string;
}

export const context = new AsyncLocalStorage<Context>();

/**
 * Unit overrides merged over the ambient store by `getContext()`. Each
 * provided field wins over the ambient `context.getStore()` value; omitted
 * fields fall back to it. Supplying a complete set removes the need for an
 * ambient scope (e.g. calling a workflow outside `Platform.run()`).
 */
export interface ContextOverrides {
	actorId?: string;
	audit?: AuditUnit;
	auth?: AuthUnit;
	comms?: CommsUnit;
	db?: DrizzleDB;
	dbUnit?: DatabaseUnit<any>;
	kvStore?: KvStoreUnit;
	log?: LogUnit;
	pubsub?: PubSubUnit;
	storage?: StorageUnit;
	requestId?: string;
	tenantId?: string;
	traceId?: string;
}

/**
 * Returns the active execution context, optionally merged over `overrides`.
 *
 * Without overrides it returns the ambient store, throwing a self-describing
 * error when none is established. Code must run within a `context.run(...)`
 * scope created by `Platform.run()`, a pg-boss `wrapHandler`, or explicit
 * overrides.
 */
export function getContext(overrides?: ContextOverrides): Context {
	const ctx = context.getStore();
	if (!overrides) {
		if (!ctx) {
			const caller =
				new Error("capture context caller").stack?.split("\n")[1]?.trim() ?? "unknown caller";
			throw new Error(
				`Context was not initialized; ${caller} ran outside an execution scope. ` +
					`Ensure the call happens inside Platform.run().`,
			);
		}
		return ctx;
	}
	const audit = overrides.audit ?? ctx?.audit;
	const auth = overrides.auth ?? ctx?.auth;
	// SAFETY: overrides.db and Context.db share the same built-in Postgres drizzle instance type.
	const db = overrides.db ?? ctx?.db;
	const dbUnit = overrides.dbUnit ?? ctx?.dbUnit;
	const kvStore = overrides.kvStore ?? ctx?.kvStore;
	const comms = overrides.comms ?? ctx?.comms;
	const log = overrides.log ?? ctx?.log;
	const pubsub = overrides.pubsub ?? ctx?.pubsub;
	const storage = overrides.storage ?? ctx?.storage;
	if (!audit || !auth || !comms || !db || !dbUnit || !kvStore || !log || !pubsub || !storage) {
		throw new Error(
			"Incomplete execution context; provide audit, auth, comms, db, dbUnit, kvStore, log, pubsub, and storage in overrides or call inside Platform.run().",
		);
	}
	return {
		actorId: overrides.actorId ?? ctx?.actorId,
		audit,
		auth,
		comms,
		db,
		dbUnit,
		kvStore,
		log,
		pubsub,
		requestId: overrides.requestId ?? ctx?.requestId,
		storage,
		tenantId: overrides.tenantId ?? ctx?.tenantId,
		traceId: overrides.traceId ?? ctx?.traceId,
	};
}

export function isGlobalTenantId(tenantId: string | undefined) {
	return tenantId === "$global";
}
