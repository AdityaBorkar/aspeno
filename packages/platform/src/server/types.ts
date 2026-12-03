import type { PgSchema, PgTable } from "drizzle-orm/pg-core";
import type { AnyRelations } from "drizzle-orm/relations";

import type { AuditUnit } from "#/server/audit";
import type { AuthUnit, RoleGrants } from "#/server/auth";
import type { CommsTemplateDefinition } from "#/server/comms/templates";
import type { CommsUnit } from "#/server/comms/unit";
import type { DatabaseUnit } from "#/server/db";
import type { KvStoreUnit } from "#/server/kv-store";
import type { LogUnit } from "#/server/log";
import type { PubSubUnit } from "#/server/pubsub";
import type { RpcUnit } from "#/server/rpc";
import type { StorageUnit } from "#/server/storage";

export type SchemaMap = Record<
	string,
	PgTable | PgSchema | AnyRelations | { readonly enumValues: readonly [string, ...string[]] }
>;

export type JsonValue =
	| boolean
	| number
	| string
	| null
	| undefined
	| Date
	| JsonValue[]
	| { [key: string]: JsonValue };

export interface TenantResolver {
	resolve: (tenantId: string) => Promise<string>;
	list: () => Promise<string[]>;
}

export interface ModuleDefs<TCP extends SchemaMap = SchemaMap, TT extends SchemaMap = SchemaMap> {
	auth: {
		acl: Record<string, readonly string[]>;
		roles?: RoleGrants;
	};
	comms?: {
		templates: readonly CommsTemplateDefinition[];
	};
	db: {
		control_plane_schemas: TCP;
		tenant_schemas: TT;
	};
}

/** @deprecated Use `ModuleDefs`. Kept so migrated modules keep working until renamed. */
export type ModuleInfra<
	TCP extends SchemaMap = SchemaMap,
	TT extends SchemaMap = SchemaMap,
> = ModuleDefs<TCP, TT>;

export interface Unit {
	$cleanup: () => Promise<void>;
	readonly $name: string;
	$prepareInfra?: () => Promise<void>;
}

/**
 * Domain module instance (new architecture).
 *
 * Instances are created via `initialize()` on a `ModuleDefinition` (returned
 * by `Module.create(config)`), never constructed directly by the platform.
 * They expose workflow groups as getters / readonly properties and carry no
 * lifecycle methods — all infra comes from `prepare()` (`ModuleDefs`), all
 * runtime access via `ctx` (`dbUnit`, `storage`, `notify`, ...).
 */
export interface Module<TName extends string = string> {
	readonly $name: TName;
	/**
	 * Hard module dependencies: other module `$name` values that must be
	 * provided to `TenantPlatform.create()`. Validated at creation time.
	 */
	readonly $dependencies: readonly string[];
	readonly $config?: unknown;
}

/**
 * What `Module.create(config)` returns and what `TenantPlatform.create()`
 * accepts (new architecture).
 *
 * - `prepare()` returns `defs` (`auth.acl` + `db` schemas, optionally
 *   `auth.roles` / `comms.templates`) for infra collection.
 * - `initialize()` returns the module instance (workflow groups).
 * - `cleanup()` releases module resources (usually a no-op).
 */
export interface ModuleDefinition<
	TName extends string = string,
	TDefs extends ModuleDefs = ModuleDefs,
> {
	cleanup: () => void | Promise<void>;
	initialize: () => Module<TName>;
	prepare: () => TDefs;
}

export interface PlatformUnits<TSchemas extends SchemaMap = Record<string, never>> {
	audit: AuditUnit;
	auth: AuthUnit;
	comms: CommsUnit;
	db: DatabaseUnit<TSchemas>;
	kvStore: KvStoreUnit;
	logs: LogUnit;
	pubsub: PubSubUnit;
	rpc: RpcUnit;
	storage: StorageUnit;
}

export type UnitAccessors<TSchemas extends SchemaMap = Record<string, never>> = {
	[TKey in keyof PlatformUnits<TSchemas>]: PlatformUnits<TSchemas>[TKey];
};

export type ModuleAccessors<TModules extends Record<string, Module>> = {
	[TKey in keyof TModules]: TModules[TKey];
};

export type ArrayModuleAccessors<
	TModules extends Module[],
	Names extends TModules[number]["$name"],
> = {
	[TKey in Names]: Extract<TModules[number], { $name: TKey }>;
};
