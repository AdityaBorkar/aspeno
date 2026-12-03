import { AuditUnit } from "#/server/audit";
import { AuthUnit } from "#/server/auth";
import type { AuthConfig } from "#/server/auth";
import { acl as commsAcl } from "#/server/comms/auth";
import type { CommsTemplateDefinition } from "#/server/comms/templates";
import { CommsUnit } from "#/server/comms/unit";
import type { CommsUnitConfig } from "#/server/comms/unit";
import { DatabaseUnit, toDatabaseConfig } from "#/server/db";
import type { TenantDatabaseConfig } from "#/server/db";
import { KvStoreUnit } from "#/server/kv-store";
import type { KvStoreConfig } from "#/server/kv-store";
import { LogUnit } from "#/server/log";
import type { LogConfig } from "#/server/log";
import { PubSubUnit } from "#/server/pubsub";
import type { PubSubConfig } from "#/server/pubsub";
import { RpcUnit } from "#/server/rpc";
import type { RpcConfig } from "#/server/rpc";
import { StorageUnit } from "#/server/storage";
import type { StorageConfig } from "#/server/storage";
import type {
	ArrayModuleAccessors,
	Module,
	ModuleDefinition,
	PlatformUnits,
	SchemaMap,
	UnitAccessors,
} from "#/server/types";
import { context, isGlobalTenantId } from "#/server/utils";
import type { Context } from "#/server/utils";

export type ExtractModuleNames<TModules extends Module[]> = {
	[TKey in keyof TModules]: TModules[TKey] extends { $name: infer TName extends string }
		? TName
		: never;
};

export type ModuleByName<
	TModules extends Module[],
	TKey extends TModules[number]["$name"],
> = Extract<TModules[number], { $name: TKey }>;

type UnionToIntersection<TValue> = (
	TValue extends unknown ? (value: TValue) => void : never
) extends (value: infer TResult) => void
	? TResult
	: never;

export type InferControlPlaneSchemas<TDefs extends ModuleDefinition[]> = UnionToIntersection<
	TDefs[number] extends ModuleDefinition<infer _N, infer TModuleDefs>
		? TModuleDefs extends { db: { control_plane_schemas: infer TCP } }
			? TCP
			: never
		: never
>;

export type InferTenantSchemas<TDefs extends ModuleDefinition[]> = UnionToIntersection<
	TDefs[number] extends ModuleDefinition<infer _N, infer TModuleDefs>
		? TModuleDefs extends { db: { tenant_schemas: infer TT } }
			? TT
			: never
		: never
>;

export type MergedSchemas<TDefs extends ModuleDefinition[]> = InferControlPlaneSchemas<TDefs> &
	InferTenantSchemas<TDefs> &
	Record<string, never>;

export type InferModuleInstances<TDefs extends ModuleDefinition[]> = {
	[K in keyof TDefs]: TDefs[K] extends ModuleDefinition<infer N, any>
		? Module<N> & Readonly<Record<string, unknown>>
		: never;
};

/** Units + modules assembled by {@link TenantPlatform.create}. */
export interface CoreUnits<TModules extends Module[], TSchemas extends SchemaMap> {
	definitions: ModuleDefinition[];
	modules: TModules;
	units: PlatformUnits<TSchemas>;
}

export interface CommonConfig {
	auth: AuthConfig;
	comms?: CommsUnitConfig;
	kvStore: KvStoreConfig;
	logs: LogConfig;
	pubsub: PubSubConfig;
	rpc: RpcConfig;
	storage: StorageConfig;
}

export type TenantConfig = CommonConfig & {
	db: TenantDatabaseConfig;
};

export type TenantPlatformInstance<
	TModules extends Module[],
	TSchemas extends SchemaMap = Record<string, never>,
> = TenantPlatform<TModules, TSchemas> &
	UnitAccessors<TSchemas> &
	ArrayModuleAccessors<TModules, ExtractModuleNames<TModules>[number]>;

interface CollectedInfra {
	acl: Record<string, readonly string[]>;
	commsTemplates: CommsTemplateDefinition[];
	controlPlaneSchemas: SchemaMap;
	roles: Record<string, Record<string, readonly string[]>>;
	tenantSchemas: SchemaMap;
}

function mergeSchemas(target: SchemaMap, source: SchemaMap, origin: string): void {
	for (const [key, schema] of Object.entries(source)) {
		if (key in target && target[key] !== schema) {
			throw new Error(
				`Schema collision: ${origin} schema "${key}" is already provided by another module`,
			);
		}
		target[key] = schema;
	}
}

/**
 * Single aggregation for module schemas and ACLs. Used by both `create()` and
 * `$prepareInfra()` so eager provisioning and infra preparation never drift.
 * Schema collisions throw; ACL actions are deduped per resource.
 *
 * New architecture: `prepare()` returns `defs` (no `$prepareInfra`,
 * no events). Owner names come from initialized instances for error messages.
 */
function collectModuleInfra(
	definitions: readonly ModuleDefinition[],
	instances: readonly Module[],
): CollectedInfra {
	const controlPlaneSchemas: SchemaMap = {};
	const tenantSchemas: SchemaMap = {};
	const actionsByResource = new Map<string, Set<string>>();
	const grantsByRole = new Map<string, Map<string, Set<string>>>();
	const commsByKey = new Map<string, { def: CommsTemplateDefinition; owner: string }>();
	for (const [resource, actions] of Object.entries(commsAcl)) {
		actionsByResource.set(resource, new Set(actions));
	}
	for (let i = 0; i < definitions.length; i++) {
		const def = definitions[i]?.prepare();
		const owner = instances[i]?.$name ?? `#${i}`;
		if (!def) {
			continue;
		}
		mergeSchemas(
			controlPlaneSchemas,
			def.db.control_plane_schemas,
			`module "${owner}" control-plane`,
		);
		mergeSchemas(tenantSchemas, def.db.tenant_schemas, `module "${owner}" tenant`);
		for (const [resource, actions] of Object.entries(def.auth.acl)) {
			let seen = actionsByResource.get(resource);
			if (!seen) {
				seen = new Set();
				actionsByResource.set(resource, seen);
			}
			for (const action of actions) {
				seen.add(action);
			}
		}
		for (const [roleName, grants] of Object.entries(def.auth.roles ?? {})) {
			let byResource = grantsByRole.get(roleName);
			if (!byResource) {
				byResource = new Map();
				grantsByRole.set(roleName, byResource);
			}
			for (const [resource, actions] of Object.entries(grants)) {
				let seen = byResource.get(resource);
				if (!seen) {
					seen = new Set();
					byResource.set(resource, seen);
				}
				for (const action of actions) {
					seen.add(action);
				}
			}
		}
		for (const template of def.comms?.templates ?? []) {
			const key = `${template.channelType}:${template.name}`;
			const prior = commsByKey.get(key);
			if (prior) {
				const same =
					prior.def.body === template.body &&
					(prior.def.subject ?? null) === (template.subject ?? null) &&
					(prior.def.providerTemplateId ?? null) === (template.providerTemplateId ?? null);
				if (!same) {
					throw new Error(
						`Template collision: "${key}" is provided by both "${prior.owner}" and "${owner}" with different content`,
					);
				}
				continue;
			}
			commsByKey.set(key, { def: template, owner });
		}
	}
	const acl: Record<string, readonly string[]> = {};
	for (const [resource, seen] of actionsByResource) {
		acl[resource] = [...seen];
	}
	const roles: Record<string, Record<string, readonly string[]>> = {};
	for (const [roleName, byResource] of grantsByRole) {
		const grants: Record<string, readonly string[]> = {};
		for (const [resource, seen] of byResource) {
			grants[resource] = [...seen];
		}
		roles[roleName] = grants;
	}
	return {
		acl,
		commsTemplates: [...commsByKey.values()].map((entry) => entry.def),
		controlPlaneSchemas,
		roles,
		tenantSchemas,
	};
}

async function prepareWithLabel(name: string, fn: () => Promise<void>): Promise<void> {
	try {
		await fn();
	} catch (error) {
		throw new Error(
			`Failed to prepare unit "${name}": ${error instanceof Error ? error.message : String(error)}`,
			{ cause: error },
		);
	}
}

export class TenantPlatform<
	TModules extends Module[],
	TSchemas extends SchemaMap = Record<string, never>,
> implements UnitAccessors<TSchemas> {
	declare readonly audit: PlatformUnits<TSchemas>["audit"];
	declare readonly auth: PlatformUnits<TSchemas>["auth"];
	declare readonly comms: PlatformUnits<TSchemas>["comms"];
	declare readonly db: PlatformUnits<TSchemas>["db"];
	declare readonly kvStore: PlatformUnits<TSchemas>["kvStore"];
	declare readonly logs: PlatformUnits<TSchemas>["logs"];
	declare readonly pubsub: PlatformUnits<TSchemas>["pubsub"];
	declare readonly rpc: PlatformUnits<TSchemas>["rpc"];
	declare readonly storage: PlatformUnits<TSchemas>["storage"];

	protected readonly definitions: ModuleDefinition[];
	protected readonly modules: TModules;
	protected readonly units: PlatformUnits<TSchemas>;
	readonly #moduleByName = new Map<string, Module>();

	constructor(
		units: PlatformUnits<TSchemas>,
		modules: TModules,
		definitions: ModuleDefinition[] = [],
	) {
		this.units = units;
		this.modules = modules;
		this.definitions = definitions;
		for (const mod of modules) {
			this.#moduleByName.set(mod.$name, mod);
		}
		return new Proxy(this, {
			get(target, prop, _receiver) {
				if (prop in target.units) {
					// SAFETY: proxy access for a unit name resolves to the matching unit.
					return target.units[prop as keyof PlatformUnits<TSchemas>];
				}
				// SAFETY: module `$name` keys are strings; symbol keys miss the map
				// and fall through to the wrapped instance below.
				const mod = target.#moduleByName.get(prop as string);
				if (mod) {
					return mod;
				}
				// SAFETY: fall through to the wrapped platform instance's own members.
				return target[prop as keyof typeof target];
			},
		});
	}

	static create<TModules extends Module[]>(
		config: TenantConfig,
		definitions: ModuleDefinition[],
	): TenantPlatformInstance<TModules> {
		const db = new DatabaseUnit(toDatabaseConfig(config.db));
		const core = TenantPlatform.createCore<TModules>(db, config, definitions);
		// Aggregate module schemas eagerly so `provisionTenant` pushes complete
		// tenant databases in any process — not only ones that ran $prepareInfra.
		const { commsTemplates, controlPlaneSchemas, tenantSchemas } = collectModuleInfra(
			definitions,
			core.modules,
		);
		core.units.comms.registerTemplates(commsTemplates);
		db.setStoredSchemas(controlPlaneSchemas, tenantSchemas);
		// SAFETY: create() assembled instances whose $name keys match the proxy contract.
		return new TenantPlatform<TModules>(
			core.units,
			core.modules,
			core.definitions,
		) as TenantPlatformInstance<TModules>;
	}

	protected static createCore<
		TModules extends Module[],
		TSchemas extends SchemaMap = Record<string, never>,
	>(
		db: DatabaseUnit<TSchemas>,
		config: CommonConfig,
		definitions: ModuleDefinition[],
	): CoreUnits<TModules, TSchemas> {
		const logs = new LogUnit(config.logs, { db });
		const audit = new AuditUnit({ db });
		const storage = new StorageUnit(config.storage, { db });
		const kvStore = new KvStoreUnit(config.kvStore, { db });
		const pubsub = new PubSubUnit(config.pubsub, { audit, db, kvStore, log: logs, storage });
		const auth = new AuthUnit(config.auth, { db, pubsub });
		pubsub.setAuth(auth);
		const rpc = new RpcUnit({ auth, db, logs, pubsub }, config.rpc);
		const comms = new CommsUnit({ audit, auth, db, kvStore, logs, pubsub, storage }, config.comms);
		pubsub.setComms(comms);

		const units = { audit, auth, comms, db, kvStore, logs, pubsub, rpc, storage };

		const modules = definitions.map((definition) => definition.initialize()) as unknown as TModules;
		const moduleNames = new Set(modules.map((module) => module.$name));
		for (const mod of modules) {
			for (const dep of mod.$dependencies) {
				if (!moduleNames.has(dep)) {
					throw new Error(`Module "${mod.$name}" depends on "${dep}", but it was not provided`);
				}
			}
		}

		return { definitions, modules, units };
	}

	async $prepareInfra(): Promise<void> {
		const { acl, commsTemplates, controlPlaneSchemas, roles, tenantSchemas } = collectModuleInfra(
			this.definitions,
			this.modules,
		);
		this.units.comms.registerTemplates(commsTemplates);
		await this.prepareUnits(controlPlaneSchemas, tenantSchemas, acl, roles);
		await this.prepareTenantModules();
	}

	private async prepareUnits(
		controlPlaneSchemas: SchemaMap,
		tenantSchemas: SchemaMap,
		acl: Record<string, readonly string[]>,
		roles: Record<string, Record<string, readonly string[]>>,
	): Promise<void> {
		// db and auth have no ordering dependency; remaining units are independent.
		await Promise.all([
			prepareWithLabel(this.units.db.$name, () =>
				this.units.db.$prepareInfra(controlPlaneSchemas, tenantSchemas),
			),
			prepareWithLabel(this.units.auth.$name, () => this.units.auth.$prepareInfra(acl, roles)),
		]);
		const rest = Object.values(this.units).filter(
			(unit) => unit.$name !== "db" && unit.$name !== "auth",
		);
		await Promise.all(
			rest.map((unit) =>
				prepareWithLabel(unit.$name, () => unit.$prepareInfra?.() ?? Promise.resolve()),
			),
		);
	}

	private async prepareTenantModules(): Promise<void> {
		const tenantIds = (await this.units.db.resolver?.list()) ?? [];
		const outcomes = await Promise.allSettled(
			tenantIds.map((tenantId) => this.prepareOneTenant(tenantId)),
		);
		const failures: unknown[] = [];
		for (const outcome of outcomes) {
			if (outcome.status === "rejected") {
				failures.push(outcome.reason);
			}
		}
		if (failures.length > 0) {
			throw new AggregateError(failures, `Failed to prepare ${failures.length} tenant(s)`);
		}
	}

	private async prepareOneTenant(tenantId: string): Promise<void> {
		await this.run(tenantId, async () => {
			// New architecture: modules expose no `$prepareTenant` hooks.
			// Per-tenant work is unit-level (comms template sync).
			await this.units.comms.syncTemplates();
		});
	}

	async $cleanup(): Promise<void> {
		const moduleResults = await Promise.allSettled(
			this.definitions.map((definition) => this.run("$global", () => definition.cleanup())),
		);
		const unitResults = await Promise.allSettled(
			Object.values(this.units).map((unit) => unit.$cleanup()),
		);
		const failures = [...moduleResults, ...unitResults].flatMap((result) =>
			result.status === "rejected" ? [result.reason] : [],
		);
		if (failures.length > 0) {
			throw new AggregateError(failures, `Failed to clean up ${failures.length} unit(s)/module(s)`);
		}
	}

	getModule<TKey extends TModules[number]["$name"]>(name: TKey): ModuleByName<TModules, TKey> {
		const mod = this.#moduleByName.get(name);
		if (!mod) {
			throw new Error(`Module "${name}" not found`);
		}
		// SAFETY: the by-name map is built from this.modules, so a hit for `name`
		// is the module whose `$name` equals `name`.
		return mod as ModuleByName<TModules, TKey>;
	}

	getUnit<TKey extends keyof PlatformUnits<TSchemas>>(name: TKey): PlatformUnits<TSchemas>[TKey] {
		return this.units[name];
	}

	async run<TValue>(tenantId: string, fn: () => TValue | Promise<TValue>): Promise<TValue> {
		const parent = context.getStore();
		const ctx: Context = {
			actorId: parent?.actorId,
			audit: this.units.audit,
			auth: this.units.auth,
			comms: this.units.comms,
			// SAFETY: the Context db surface is schema-agnostic; the platform's merged-schema
			// drizzle instances share the same runtime query/select surface, so this cast only
			// narrows/loosens the static schema type without changing behaviour.
			db: isGlobalTenantId(tenantId)
				? this.units.db.controlPlaneDb
				: await this.units.db.getTenantDb(tenantId),
			dbUnit: this.units.db,
			kvStore: this.units.kvStore,
			log: this.units.logs,
			pubsub: this.units.pubsub,
			requestId: parent?.requestId,
			storage: this.units.storage,
			tenantId,
			traceId: parent?.traceId,
		};
		return context.run(ctx, fn);
	}
}
