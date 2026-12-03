import { pushSchema } from "drizzle-kit/api-postgres";
import type { Hint, MissingHint } from "drizzle-kit/api-postgres";
import { sql } from "drizzle-orm";
import { createPool, drizzle } from "drizzle-orm/postgres";
import type { Pool, PoolConfig, PostgresDatabase } from "drizzle-orm/postgres";

import * as db_schemas from "#/server/db/schema";
import type {
	DatabaseConfig,
	TenantConnectionOverrides,
	TenantDbConfig,
	TenantProvisioningResult,
} from "#/server/db/types";
import { resolveTenantConnection } from "#/server/db/types";
import type { SchemaMap, TenantResolver } from "#/server/types";
import { context } from "#/server/utils";

export type DrizzleDB = PostgresDatabase;

/** Bound on cached per-tenant pools; the least-recently-used entry is evicted. */
const MAX_TENANT_POOLS = 50;

/**
 * Schemas drizzle-kit must ignore when diffing. pg-boss (owned by PubSubUnit,
 * created on `boss.start()`) manages its own `pgboss` schema; without this
 * exclusion every push sees pgboss tables as unexpected drops/renames and
 * demands hints, so `$prepareInfra` fails on any database pg-boss has touched.
 */
const IGNORED_PUSH_SCHEMAS = ["pgboss"] as const;

/** Retries for hint-guided pushes; every round must resolve at least one hint. */
const MAX_PUSH_ATTEMPTS = 5;

function toPostgresOptions(connection: TenantDbConfig & { maxConnections?: number }): PoolConfig {
	return {
		database: connection.database,
		host: connection.host,
		max: connection.maxConnections ?? 20,
		password: connection.password,
		port: connection.port,
		// The built-in driver encrypts without CA verification on `true`,
		// matching the previous `{ rejectUnauthorized: false }` behavior.
		ssl: connection.ssl,
		user: connection.user,
	};
}

export class DatabaseUnit<_TSchemas extends SchemaMap = Record<string, never>> {
	readonly $name = "db";
	readonly config: DatabaseConfig;
	readonly resolver: TenantResolver | undefined;
	readonly tenantDbPrefix: string | undefined;
	readonly controlPlaneDbName: string | undefined;
	readonly tenantDbDefaults: DatabaseConfig["tenantDbDefaults"];

	protected controlPlanePool: Pool;
	protected controlPlaneDbInstance: DrizzleDB;
	protected storedControlPlaneSchemas: SchemaMap = {};
	protected storedTenantSchemas: SchemaMap = {};

	private readonly tenantPools = new Map<string, { db: DrizzleDB; pool: Pool }>();
	private readonly dbWrapper: DrizzleDB;

	constructor(config: DatabaseConfig) {
		this.config = config;
		this.resolver = config.resolver;
		this.controlPlaneDbName = config.controlPlaneDbName;
		this.tenantDbPrefix = config.tenantDbPrefix;
		this.tenantDbDefaults = config.tenantDbDefaults;

		this.controlPlanePool = createPool(
			toPostgresOptions({
				database: config.database,
				host: config.host,
				maxConnections: config.maxConnections,
				password: config.password,
				port: config.port,
				ssl: config.ssl ?? false,
				user: config.user,
			}),
		);
		this.controlPlaneDbInstance = drizzle({
			client: this.controlPlanePool,
			jit: true,
		});

		this.dbWrapper = this.createDbWrapper();
	}

	get db(): DrizzleDB {
		return this.dbWrapper;
	}

	get controlPlaneDb(): DrizzleDB {
		return this.controlPlaneDbInstance;
	}

	get pool(): Pool {
		return this.controlPlanePool;
	}

	/**
	 * Record the aggregated module schemas for later tenant provisioning.
	 * Called eagerly at platform construction (so `provisionTenant` works in
	 * any process) and again by `$prepareInfra`. Both call sites pass the full
	 * aggregation; there are no partial updates.
	 */
	setStoredSchemas(controlPlaneSchemas: SchemaMap, tenantSchemas: SchemaMap): void {
		this.storedControlPlaneSchemas = controlPlaneSchemas;
		this.storedTenantSchemas = tenantSchemas;
	}

	/**
	 * Push control-plane schemas. Existing tenant databases are not
	 * auto-migrated here; provision new tenants via `provisionTenant` (which
	 * uses the stored schemas) and migrate existing ones via
	 * `pushSchemasToTenant`.
	 */
	async $prepareInfra(controlPlaneSchemas: SchemaMap = {}, tenantSchemas: SchemaMap = {}) {
		this.setStoredSchemas(controlPlaneSchemas, tenantSchemas);
		const schemas = { ...this.getSchemas(), ...controlPlaneSchemas };
		await this.pushSchemasTo(this.controlPlaneDbInstance, schemas);
	}

	async $cleanup() {
		await this.controlPlanePool.end();
		await Promise.all(
			[...this.tenantPools.values()].map(async ({ pool }) => {
				await pool.end();
			}),
		);
		this.tenantPools.clear();
	}

	async getTenantDb(tenantId: string): Promise<DrizzleDB> {
		const database = await this.resolveDatabaseName(tenantId);
		const cached = this.tenantPools.get(database);
		if (cached) {
			this.tenantPools.delete(database);
			this.tenantPools.set(database, cached);
			return cached.db;
		}
		const connection = resolveTenantConnection(this.config, database);
		const pool = createPool(toPostgresOptions(connection));
		const db = drizzle({
			client: pool,
			jit: true,
		});
		if (this.tenantPools.size >= MAX_TENANT_POOLS) {
			const oldest = this.tenantPools.keys().next().value;
			if (oldest !== undefined) {
				const evicted = this.tenantPools.get(oldest);
				this.tenantPools.delete(oldest);
				await evicted?.pool.end().catch(() => {});
			}
		}
		this.tenantPools.set(database, { db, pool });
		return db;
	}

	/**
	 * Single source of truth for isolated tenant database names.
	 *
	 * Accepts either a tenant id or an already-resolved database name
	 * (idempotent: a `tenantDbPrefix_` input is returned as-is so callers
	 * passing a `resolveDatabase` result into `pm.run`/`getTenantDb` never
	 * double-apply the prefix). Otherwise the configured resolver wins when
	 * it returns a non-empty name, falling back to the
	 * `tenantDbPrefix_tenantId` convention — the same derivation
	 * `provisionTenant` uses. Resolver failures are logged and fall back so a
	 * misconfigured resolver degrades visibly instead of silently misrouting.
	 */
	async resolveDatabaseName(tenantId: string): Promise<string> {
		if (this.tenantDbPrefix && tenantId.startsWith(`${this.tenantDbPrefix}_`)) {
			return tenantId;
		}
		try {
			const resolved = await this.resolver?.resolve(tenantId);
			if (resolved) {
				return resolved;
			}
		} catch (error) {
			console.warn(
				`Tenant database resolution failed for "${tenantId}", falling back to naming convention (${error instanceof Error ? error.message : String(error)})`,
			);
		}
		return this.tenantDbPrefix ? `${this.tenantDbPrefix}_${tenantId}` : tenantId;
	}

	async pushSchemasToTenant(tenantId: string, tenantSchemas: SchemaMap): Promise<void> {
		const db = await this.getTenantDb(tenantId);
		const allTenantSchemas = { ...this.getSchemas(), ...tenantSchemas };
		await this.pushSchemasTo(db, allTenantSchemas);
	}

	async provisionTenant(
		tenantId: string,
		options?: TenantConnectionOverrides,
	): Promise<TenantProvisioningResult> {
		const database = options?.databaseName ?? (await this.resolveDatabaseName(tenantId));
		const dbConfig = resolveTenantConnection(this.config, database, options);

		await this.createTenantDatabase(dbConfig);

		const pool = createPool(toPostgresOptions(dbConfig));
		const tenantDb = drizzle({
			client: pool,
			jit: true,
		});
		try {
			const allTenantSchemas = {
				...this.getSchemas(),
				...this.storedTenantSchemas,
			};
			await this.pushSchemasTo(tenantDb, allTenantSchemas);
		} finally {
			await pool.end();
		}

		return {
			tenancyMode: "isolated",
			...dbConfig,
		} satisfies TenantProvisioningResult;
	}

	async seedTenantDb(
		dbConfig: TenantDbConfig,
		fn: (db: DrizzleDB) => Promise<void>,
	): Promise<void> {
		const pool = createPool(toPostgresOptions(dbConfig));
		try {
			const db = drizzle({
				client: pool,
				jit: true,
			});
			await fn(db);
		} finally {
			await pool.end();
		}
	}

	getSchemas() {
		return db_schemas;
	}

	protected async pushSchemasTo(db: DrizzleDB, schemas: SchemaMap): Promise<void> {
		const adapter = {
			execute: async (query: Parameters<DrizzleDB["execute"]>[0]) => {
				// SAFETY: the built-in driver resolves execute() to a QueryResult
				// object; pushSchema only reads `.rows`, which this returns.
				const { rows } = await db.execute(query);
				return { rows: rows as unknown[] };
			},
		};

		// SAFETY: pushSchema expects a Drizzle instance; the adapter only implements
		// `execute`, which is all pushSchema uses.
		const result = await resolvePushWithTtyHints((hints) =>
			pushSchema(
				schemas,
				adapter as unknown as DrizzleDB,
				{
					entities: undefined,
					extensions: [],
					schemas: ["*", ...IGNORED_PUSH_SCHEMAS.map((name) => `!${name}`)],
					tables: [],
				},
				undefined,
				{ hints },
			),
		);
		if (result.sqlStatements.length > 0) {
			console.log(`Applying ${result.sqlStatements.length} Statements`);
			if (result.hints.length > 0) {
				console.warn("Schema push hints:", result.hints);
			}
			await result.apply();
		}
		await this.applyAuditTrailAppendOnly(db);
	}

	/**
	 * Enforce `audit_trail` as append-only after every schema push. The table
	 * now lives in the foundation module's tenant schemas, so control-plane
	 * DBs (and tenants without foundation) skip enforcement. The table owner
	 * keeps full rights, so GRANT/REVOKE alone cannot stop an UPDATE/DELETE —
	 * the trigger aborts them for every role, while the REVOKE/GRANT lines
	 * harden deployments that connect through a dedicated least-privilege
	 * application role (INSERT + SELECT only).
	 */
	protected async applyAuditTrailAppendOnly(db: DrizzleDB): Promise<void> {
		const exists = await db.execute(sql.raw(`SELECT to_regclass('public.audit_trail') AS oid`));
		const oid = (exists.rows as { oid: string | null }[])[0]?.oid;
		if (!oid) {
			return;
		}
		await db.execute(
			sql.raw(`CREATE OR REPLACE FUNCTION prevent_audit_trail_modification() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_trail is append-only: % not allowed', TG_OP;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql`),
		);
		await db.execute(sql.raw(`DROP TRIGGER IF EXISTS audit_trail_no_update_delete ON audit_trail`));
		await db.execute(
			sql.raw(
				`CREATE TRIGGER audit_trail_no_update_delete BEFORE UPDATE OR DELETE ON audit_trail FOR EACH ROW EXECUTE FUNCTION prevent_audit_trail_modification()`,
			),
		);
		// Least-privilege surface for setups with a separate app role. No-op for
		// the table owner (owners bypass GRANT/REVOKE) — the trigger above is
		// the enforcement that also covers the owner.
		await db.execute(sql.raw(`REVOKE UPDATE, DELETE ON audit_trail FROM PUBLIC`));
		for (const role of this.appRoles()) {
			await db.execute(sql.raw(`REVOKE UPDATE, DELETE ON audit_trail FROM "${role}"`));
			await db.execute(sql.raw(`GRANT SELECT, INSERT ON audit_trail TO "${role}"`));
			// INSERT needs sequence usage for non-owner roles; resolve the backing
			// sequence dynamically since the exact name is an implementation detail.
			await db.execute(
				sql.raw(`DO $$
DECLARE
  seq_name text := pg_get_serial_sequence('"audit_trail"', 'seq');
BEGIN
  IF seq_name IS NOT NULL THEN
    EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO "${role}"', seq_name);
  END IF;
END
$$`),
			);
		}
	}

	/** DB roles the application connects as (control-plane + tenant default). */
	private appRoles(): string[] {
		const roles = new Set<string>();
		for (const user of [this.config.user, this.config.tenantDbDefaults?.user]) {
			if (user) {
				roles.add(user.replaceAll('"', '""'));
			}
		}
		return [...roles];
	}

	private async createTenantDatabase(dbConfig: TenantDbConfig): Promise<void> {
		const admin = createPool(
			toPostgresOptions({
				database: this.controlPlaneDbName ?? "postgres",
				host: this.config.host,
				password: this.config.password,
				port: this.config.port,
				ssl: this.config.ssl ?? false,
				user: this.config.user,
			}),
		);

		try {
			const escapedName = `"${dbConfig.database.replaceAll('"', '""')}"`;
			await admin.execute(`CREATE DATABASE ${escapedName}`);
		} catch (error) {
			if (error instanceof Error && error.message.includes("already exists")) {
				return;
			}
			throw error;
		} finally {
			await admin.end();
		}
	}

	private createDbWrapper(): DrizzleDB {
		const handler: ProxyHandler<DrizzleDB> = {
			get: (_target, prop) => {
				const ctx = context.getStore();
				const realDb = ctx?.db ?? this.controlPlaneDbInstance;
				// SAFETY: proxy trap keys resolve to members of the wrapped db instance.
				const value = realDb[prop as keyof typeof realDb];
				return value instanceof Function ? value.bind(realDb) : value;
			},
		};
		return new Proxy(this.controlPlaneDbInstance, handler);
	}
}

type PushResult = Awaited<ReturnType<typeof pushSchema>>;

type RenameMissingHint = Extract<MissingHint, { type: "rename_or_create" }>;
type ConfirmMissingHint = Extract<MissingHint, { type: "confirm_data_loss" }>;

/**
 * Run a drizzle-kit `pushSchema` call, resolving `missing_hints` failures by
 * prompting on the shared terminal (stdin/stdout are inherited, so `bun
 * dev:prepare` prompts land on the user's TTY) and retrying with the answers
 * as hints. Non-interactive runs rethrow with a pointer to run in a terminal.
 */
async function resolvePushWithTtyHints(
	push: (hints: Hint[]) => Promise<PushResult>,
): Promise<PushResult> {
	const hints: Hint[] = [];
	for (let attempt = 1; ; attempt += 1) {
		try {
			return await push(hints);
		} catch (error) {
			const missing = missingHintsFrom(error);
			if (!missing || attempt >= MAX_PUSH_ATTEMPTS) {
				throw error;
			}
			if (!process.stdin.isTTY) {
				throw needsTtyError(missing);
			}
			const resolved = await resolveMissingHintsViaTty(missing);
			if (!resolved) {
				throw error;
			}
			hints.push(...resolved);
		}
	}
}

/** Duck-typed read of drizzle-kit's `MissingHintsError` (code `missing_hints`). */
function missingHintsFrom(error: unknown): MissingHint[] | null {
	if (typeof error !== "object" || error === null) {
		return null;
	}
	const candidate = error as {
		code?: unknown;
		meta?: { unresolved?: unknown };
		missingHints?: unknown;
	};
	if (candidate.code !== "missing_hints") {
		return null;
	}
	const missing = Array.isArray(candidate.missingHints)
		? candidate.missingHints
		: candidate.meta && Array.isArray(candidate.meta.unresolved)
			? candidate.meta.unresolved
			: null;
	if (!missing || missing.length === 0) {
		return null;
	}
	return missing as MissingHint[];
}

function describeMissingHint(hint: MissingHint): string {
	const target = `${hint.kind} ${hint.entity.join(".")}`;
	if (hint.type === "confirm_data_loss") {
		return `${target} (data loss: ${hint.reason})`;
	}
	return `${target} (new, or renamed from a dropped ${hint.kind}?)`;
}

/** Error for non-TTY runs: drizzle-kit needs answers it cannot prompt for. */
function needsTtyError(missing: MissingHint[]): Error {
	const renames = missing.filter((hint) => hint.type === "rename_or_create");
	const losses = missing.filter((hint) => hint.type === "confirm_data_loss");
	const preview = [...renames, ...losses].slice(0, 5).map(describeMissingHint).join("\n");
	return new Error(
		`Schema push needs confirmation for ${missing.length} change(s) but stdin is not a TTY, so drizzle-kit cannot prompt.\n${preview}${missing.length > 5 ? `\n… and ${missing.length - 5} more` : ""}\nRe-run in a terminal (e.g. \`bun dev:prepare\`) and answer the prompts.`,
	);
}

/**
 * Prompt on the shared terminal without `node:readline`: its `question()`
 * drops lines that arrive before the prompt is shown (piped or pasted
 * input), so multi-round confirmations lose answers. This minimal line
 * reader buffers everything and hands out one line per prompt; EOF (Ctrl+D)
 * resolves `null` (user abort).
 */
interface StdinLineState {
	buffer: string;
	ended: boolean;
	listening: boolean;
	waiters: ((line: string | null) => void)[];
}

/** Process-wide buffer so sequential prompts never lose type-ahead input. */
const stdinLines: StdinLineState = { buffer: "", ended: false, listening: false, waiters: [] };

async function askLine(prompt: string): Promise<string | null> {
	process.stdout.write(prompt);
	const buffered = takeStdinLine();
	if (buffered !== undefined) {
		return buffered;
	}
	if (stdinLines.ended) {
		return null;
	}
	const { promise, resolve } = Promise.withResolvers<string | null>();
	stdinLines.waiters.push(resolve);
	startStdinListening();
	return promise;
}

function takeStdinLine(): string | undefined {
	const index = stdinLines.buffer.indexOf("\n");
	if (index === -1) {
		return undefined;
	}
	const line = stdinLines.buffer.slice(0, index);
	stdinLines.buffer = stdinLines.buffer.slice(index + 1);
	return line.replace(/\r$/, "");
}

function startStdinListening(): void {
	if (stdinLines.listening) {
		return;
	}
	stdinLines.listening = true;
	const { stdin } = process;
	stdin.setEncoding("utf8");
	stdin.on("data", (chunk) => {
		stdinLines.buffer += String(chunk);
		drainStdinLines();
	});
	stdin.on("end", () => {
		stdinLines.ended = true;
		drainStdinLines();
	});
}

function drainStdinLines(): void {
	for (;;) {
		const [waiter] = stdinLines.waiters;
		if (!waiter) {
			return;
		}
		const line = takeStdinLine();
		if (line === undefined) {
			if (stdinLines.ended) {
				stdinLines.waiters.shift();
				waiter(null);
				continue;
			}
			return;
		}
		stdinLines.waiters.shift();
		waiter(line);
	}
}

async function resolveMissingHintsViaTty(missing: MissingHint[]): Promise<Hint[] | null> {
	const renames = missing.filter(
		(hint): hint is RenameMissingHint => hint.type === "rename_or_create",
	);
	const losses = missing.filter(
		(hint): hint is ConfirmMissingHint => hint.type === "confirm_data_loss",
	);
	const hints: Hint[] = [];
	if (renames.length > 0) {
		console.log(`Drizzle-kit found ${renames.length} new object(s) alongside dropped ones:`);
		for (const hint of renames) {
			console.log(`  - ${describeMissingHint(hint)}`);
		}
		const created = await resolveRenames(renames);
		if (!created) {
			return null;
		}
		hints.push(...created);
	}
	if (losses.length > 0) {
		console.log(`Drizzle-kit flagged ${losses.length} potentially destructive change(s):`);
		for (const hint of losses) {
			console.log(`  - ${describeMissingHint(hint)}`);
		}
		const answer = await askLine("Allow the data loss above and continue? [y/N] ");
		const normalized = answer?.trim().toLowerCase() ?? "";
		if (normalized !== "y" && normalized !== "yes") {
			console.log("Aborted by user; schema push not applied.");
			return null;
		}
		for (const hint of losses) {
			hints.push({ entity: hint.entity, kind: hint.kind, type: "confirm_data_loss" } as Hint);
		}
	}
	return hints;
}

async function resolveRenames(renames: RenameMissingHint[]): Promise<Hint[] | null> {
	const mode = await askLine(
		`Treat all ${renames.length} as NEW objects? [Y]es / [n]o ask each / [a]bort (default: Y) `,
	);
	if (mode === null) {
		console.log("Aborted by user; schema push not applied.");
		return null;
	}
	const normalized = mode.trim().toLowerCase();
	if (normalized === "a" || normalized === "abort") {
		console.log("Aborted by user; schema push not applied.");
		return null;
	}
	if (normalized === "" || normalized === "y" || normalized === "yes") {
		return renames.map(
			(hint) => ({ entity: hint.entity, kind: hint.kind, type: "create" }) as Hint,
		);
	}
	const hints: Hint[] = [];
	for (const hint of renames) {
		const resolved = await resolveOneRename(hint);
		if (!resolved) {
			return null;
		}
		hints.push(resolved);
	}
	return hints;
}

/** Dot-separated parts per drizzle-kit hint kind (`schema` is 1, tables 2, columns 3). */
const RENAME_ARITY: Record<string, number> = {
	check: 3,
	column: 3,
	default: 3,
	enum: 2,
	"foreign key": 3,
	index: 3,
	policy: 3,
	primary_key: 3,
	role: 1,
	schema: 1,
	sequence: 2,
	table: 2,
	unique: 3,
	view: 2,
};

async function resolveOneRename(hint: RenameMissingHint): Promise<Hint | null> {
	const label = `${hint.kind} ${hint.entity.join(".")}`;
	const expected = RENAME_ARITY[hint.kind] ?? 2;
	const format =
		expected === 1 ? "<name>" : expected === 2 ? "<schema>.<name>" : "<schema>.<table>.<name>";
	for (;;) {
		const answer = await askLine(
			`"${label}" — [C]reate new, rename from <source ${format}>, or [a]bort (default: C) `,
		);
		if (answer === null) {
			console.log("Aborted by user; schema push not applied.");
			return null;
		}
		const normalized = answer.trim().toLowerCase();
		if (normalized === "" || normalized === "c" || normalized === "create") {
			return { entity: hint.entity, kind: hint.kind, type: "create" } as Hint;
		}
		if (normalized === "a" || normalized === "abort") {
			console.log("Aborted by user; schema push not applied.");
			return null;
		}
		const parts = answer
			.trim()
			.split(".")
			.map((part) => part.trim())
			.filter(Boolean);
		if (parts.length === expected) {
			return {
				from: parts,
				kind: hint.kind,
				to: [...hint.entity],
				type: "rename",
			} as unknown as Hint;
		}
		console.log(`Expected ${expected} dot-separated part(s) (${format}); got "${answer.trim()}".`);
	}
}
