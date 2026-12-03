import type { TenantResolver } from "#/server/types";

/** Per-tenant connection overrides; falls back to the control-plane connection. */
export interface TenantDbDefaults {
	host?: string;
	password?: string;
	port?: number;
	ssl?: boolean;
	user?: string;
}

export interface DatabaseConfig {
	database: string;
	host: string;
	maxConnections?: number;
	password: string;
	port: number;
	ssl?: boolean;
	user: string;
	controlPlaneDbName?: string;
	resolver?: TenantResolver;
	tenantDbDefaults?: TenantDbDefaults;
	tenantDbPrefix?: string;
}

export interface TenantDbConfig {
	database: string;
	host: string;
	password: string;
	port: number;
	ssl: boolean;
	user: string;
}

export type TenantProvisioningResult = {
	tenancyMode: "isolated";
} & TenantDbConfig;

export interface TenantDatabaseConfig {
	/**
	 * Admin bootstrap database used only for `CREATE DATABASE` when provisioning
	 * tenants. Defaults to `"postgres"`. This is not the control-plane database.
	 */
	controlPlaneDbName?: string;
	connection: {
		host: string;
		password: string;
		port: number;
		ssl: boolean;
		user: string;
	};
	/** Control-plane database name. Maps to `DatabaseConfig.database`. */
	controlDbName: string;
	pool?: {
		maxConnections?: number;
	};
	tenantDbDefaults?: TenantDbDefaults;
	tenantDbPrefix: string;
	/**
	 * Tenant resolver. When omitted, the `tenantDbPrefix_tenantId` naming
	 * convention is used and `list()` reports no tenants, so `$prepareInfra`
	 * skips per-tenant preparation until a real resolver is provided.
	 */
	resolver?: TenantResolver;
}

/** Connection overrides accepted by `provisionTenant` and related helpers. */
export interface TenantConnectionOverrides {
	databaseName?: string;
	host?: string;
	password?: string;
	port?: number;
	ssl?: boolean;
	user?: string;
}

/**
 * Default resolver used when `TenantDatabaseConfig.resolver` is omitted.
 * Mirrors `DatabaseUnit.resolveDatabaseName` so `resolveDatabase`,
 * `provisionTenant`, and `getTenantDb` agree. `list()` is empty until a real
 * resolver is configured.
 */
function defaultTenantResolver(prefix: string): TenantResolver {
	return {
		// SAFETY: empty list is the complete tenant set until a real resolver is configured.
		list: async () => [] as string[],
		resolve: async (tenantId: string) =>
			prefix && tenantId.startsWith(`${prefix}_`)
				? tenantId
				: prefix
					? `${prefix}_${tenantId}`
					: tenantId,
	};
}

/**
 * Single adapter from the user-facing isolated config to the canonical
 * `DatabaseConfig`. All field mapping lives here so `create()` never
 * hand-copies connection fields.
 */
export function toDatabaseConfig(isolated: TenantDatabaseConfig): DatabaseConfig {
	let { resolver } = isolated;
	if (!resolver) {
		console.warn(
			"TenantDatabaseConfig.resolver is not configured; using the " +
				"`tenantDbPrefix_tenantId` naming convention and reporting no tenants " +
				"for $prepareTenant until a resolver is provided.",
		);
		resolver = defaultTenantResolver(isolated.tenantDbPrefix);
	}
	return {
		controlPlaneDbName: isolated.controlPlaneDbName,
		database: isolated.controlDbName,
		host: isolated.connection.host,
		maxConnections: isolated.pool?.maxConnections,
		password: isolated.connection.password,
		port: isolated.connection.port,
		resolver,
		ssl: isolated.connection.ssl,
		tenantDbDefaults: isolated.tenantDbDefaults,
		tenantDbPrefix: isolated.tenantDbPrefix,
		user: isolated.connection.user,
	};
}

/**
 * First defined value wins. Collapses the `overrides ?? defaults ?? base`
 * fallback chain to a single call site per field so callers stay flat.
 */
function pickDefined<T>(primary: T | undefined, secondary: T | undefined, fallback: T): T {
	if (primary !== undefined) {
		return primary;
	}
	return secondary !== undefined ? secondary : fallback;
}

/**
 * Resolve the full connection for a tenant database. Single source for the
 * `tenantDbDefaults ?? control-plane ?? overrides` fallback chain used by
 * `getTenantDb`, `provisionTenant`, and the CLI.
 */
export function resolveTenantConnection(
	config: DatabaseConfig,
	database: string,
	overrides?: TenantConnectionOverrides,
): TenantDbConfig {
	const o: TenantConnectionOverrides = overrides ?? {};
	const defaults: TenantDbDefaults = config.tenantDbDefaults ?? {};
	return {
		database: pickDefined(o.databaseName, undefined, database),
		host: pickDefined(o.host, defaults.host, config.host),
		password: pickDefined(o.password, defaults.password, config.password),
		port: pickDefined(o.port, defaults.port, config.port),
		ssl: pickDefined(o.ssl, defaults.ssl, config.ssl === true),
		user: pickDefined(o.user, defaults.user, config.user),
	};
}
