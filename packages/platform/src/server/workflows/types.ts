import type { StandardSchemaV1 } from "@standard-schema/spec";
import type { PostgresDatabase } from "drizzle-orm/postgres";

import type { AuditUnit } from "#/server/audit";
import type { AuthUnit } from "#/server/auth";
import type { CommsUnit } from "#/server/comms/unit";
import type { DatabaseUnit } from "#/server/db";
import type { KvStoreUnit } from "#/server/kv-store";
import type { ChildLogger } from "#/server/log";
import type { PubSubUnit } from "#/server/pubsub";
import type { StorageUnit } from "#/server/storage";
import type { JsonValue, SchemaMap } from "#/server/types";
import type { ContextOverrides } from "#/server/utils";

type DrizzleDB = PostgresDatabase;

/** A Standard Schema v1 compatible schema. */
export type StandardSchema<Input = unknown, Output = Input> = StandardSchemaV1<Input, Output>;

/** Infers the validated output type of a Standard Schema. */
export type InferSchemaOutput<TSchema extends StandardSchema> =
	StandardSchemaV1.InferOutput<TSchema>;

/**
 * Structural shape of a module `defs` object for workflow typing. Modules
 * only declare the slices they own (e.g. console declares `auth` + `db`);
 * extra slices are ignored by inference.
 */
export interface WorkflowDefsConstraint {
	auth?: { acl?: Record<string, readonly string[]> };
	db?: { control_plane_schemas?: SchemaMap; tenant_schemas?: SchemaMap };
}

/**
 * Merged schemas for a `defs` object (`control_plane_schemas` + `tenant_schemas`).
 * Passes plain `SchemaMap` values through unchanged so existing
 * `WorkflowContext<MySchemas>` call sites keep working.
 */
export type ResolveWorkflowSchemas<T> = T extends {
	db: infer TDb;
}
	? TDb extends { control_plane_schemas: infer TCP; tenant_schemas: infer TT }
		? TCP extends SchemaMap
			? TT extends SchemaMap
				? TCP & TT
				: TCP
			: TT extends SchemaMap
				? TT
				: Record<string, never>
		: TDb extends { control_plane_schemas: infer TCP }
			? TCP extends SchemaMap
				? TCP
				: Record<string, never>
			: TDb extends { tenant_schemas: infer TT }
				? TT extends SchemaMap
					? TT
					: Record<string, never>
				: Record<string, never>
	: T extends SchemaMap
		? T
		: Record<string, never>;

/** Resource names declared in `defs.auth.acl`; `string` when unbound. */
export type WorkflowResources<TDefs> = TDefs extends { auth: { acl: infer TAcl } }
	? TAcl extends Record<string, readonly string[]>
		? Extract<keyof TAcl, string>
		: string
	: string;

/** Allowed actions for one resource; `string` when unbound or unknown. */
export type WorkflowActions<TDefs, TResource extends string> = TDefs extends {
	auth: { acl: infer TAcl };
}
	? TAcl extends Record<string, readonly string[]>
		? TResource extends keyof TAcl
			? TAcl[TResource][number] & string
			: string
		: string
	: string;

export interface StepOptions {
	retries?: number;
}

export interface WorkflowStepInstance<TInput, TOutput, TSchemasOrDefs = Record<string, never>> {
	readonly handler: (input: TInput, ctx: WorkflowContext<TSchemasOrDefs>) => Promise<TOutput>;
	readonly name: string;
	readonly schema?: StandardSchema;
}

export interface StepRunner<TSchemasOrDefs = SchemaMap> {
	run: {
		<TValue>(
			name: string,
			fn: () => TValue | Promise<TValue>,
			options?: StepOptions,
		): Promise<TValue>;
		<TInput, TOutput>(
			step: WorkflowStepInstance<TInput, TOutput, TSchemasOrDefs>,
			input: TInput,
			options?: StepOptions,
		): Promise<TOutput>;
	};
	sleep: (ms: number) => Promise<void>;
}

export interface WorkflowContext<TSchemasOrDefs = Record<string, never>> {
	actorId?: string;
	audit: AuditUnit;
	auth: AuthUnit;
	comms: CommsUnit;
	config: Record<string, JsonValue>;
	/**
	 * @deprecated Use `dbUnit.db` (tenant queries) or `dbUnit.controlPlaneDb`.
	 * Kept so modules outside platform/console keep working until migrated.
	 */
	db: DrizzleDB;
	dbUnit: DatabaseUnit<ResolveWorkflowSchemas<TSchemasOrDefs>>;
	kvStore: KvStoreUnit;
	log: ChildLogger;
	/** Unified audit + pubsub notification; auto-fills id, timestamp, tenantId, actorId, workflowId, status. */
	notify: (input: NotifyInput) => Promise<void>;
	pubsub: PubSubUnit;
	runId: string;
	/**
	 * Run another workflow inline as a step of this run (no child run row).
	 * The child handler executes with this run's context; use `stepName` when
	 * calling the same workflow twice with different inputs.
	 */
	runWorkflow: <TInput, TOutput>(
		workflow: WorkflowInstance<TInput, TOutput, any>,
		input: TInput,
		options?: RunWorkflowOptions,
	) => Promise<TOutput>;
	step: StepRunner<TSchemasOrDefs>;
	/** Platform Storage unit; the single owner of bucket naming and objects. */
	storage: StorageUnit;
	tenantId?: string;
}

/**
 * ACL requirement enforced before a workflow runs: the actor must hold
 * `action` on `resource` (vocabulary from `defineAcl`), resolved through the
 * platform `AuthUnit` role grants. Runs without an actor (schedules, pubsub
 * handlers, system work) bypass the check.
 *
 * Pass an array to require several permissions at once; the actor must hold
 * every listed permission (AND). A single object stays shorthand for one.
 *
 * Bound to a module `defs` object, `resource` completes from
 * `defs.auth.acl` keys and `action` from that resource's actions:
 * `WorkflowAuthRequirement<typeof defs>`. Unbound (no type argument) it stays
 * `{ action: string; resource: string }` for backwards compatibility.
 */
export type WorkflowAuthRequirement<TDefs = unknown> = [WorkflowResources<TDefs>] extends [never]
	? { action: string; resource: string }
	: string extends WorkflowResources<TDefs>
		? { action: string; resource: string }
		: {
				[R in WorkflowResources<TDefs>]: {
					action: WorkflowActions<TDefs, R>;
					resource: R;
				};
			}[WorkflowResources<TDefs>];

/**
 * Array form of `.auth()`: every listed permission is required (AND).
 * Accepts the empty array (no requirement, same as omitting `.auth()`).
 */
export type WorkflowAuthRequirements<TDefs = unknown> = readonly WorkflowAuthRequirement<TDefs>[];

export interface WorkflowConfig<TInput, TOutput, TSchemasOrDefs = Record<string, never>> {
	auth?: WorkflowAuthRequirement<TSchemasOrDefs> | WorkflowAuthRequirements<TSchemasOrDefs>;
	handler: (input: TInput, ctx: WorkflowContext<TSchemasOrDefs>) => Promise<TOutput>;
	name: string;
	schema?: StandardSchema<unknown, TInput>;
}

export interface RunOptions extends ContextOverrides {
	config?: Record<string, JsonValue>;
}

export interface WorkflowInstance<TInput, TOutput, TDefs = unknown> {
	readonly auth?: WorkflowAuthRequirement<TDefs> | WorkflowAuthRequirements<TDefs>;
	readonly handler: (input: TInput, ctx: WorkflowContext<any>) => Promise<TOutput>;
	readonly name: string;
	readonly schema?: StandardSchema<unknown, TInput>;
	run: (input: TInput, options?: RunOptions) => Promise<TOutput>;
}

/**
 * Fluent builder for `Workflow.name(...)` bound to a module `defs` object.
 * The `defs` type parameter flows into `ctx` (`defs.db` schemas) and into
 * `.auth()` (`defs.auth.acl` resources/actions). See `createWorkflow`.
 */
export interface TypedWorkflowHandler<TIn, TDefs> {
	handler: <TOut>(
		fn: (input: TIn, ctx: WorkflowContext<TDefs>) => Promise<TOut>,
	) => WorkflowInstance<TIn, TOut, TDefs>;
}

export interface TypedWorkflowAuthThen<TDefs> {
	handler: <TIn, TOut>(
		fn: (input: TIn, ctx: WorkflowContext<TDefs>) => Promise<TOut>,
	) => WorkflowInstance<TIn, TOut, TDefs>;
	input: <TSchema extends StandardSchema>(
		schema: TSchema,
	) => TypedWorkflowHandler<InferSchemaOutput<TSchema>, TDefs>;
}

export interface TypedWorkflowInput<TIn, TDefs> {
	auth: {
		<TResource extends WorkflowResources<TDefs>>(requirement: {
			action: WorkflowActions<TDefs, TResource>;
			resource: TResource;
		}): TypedWorkflowHandler<TIn, TDefs>;
		(requirements: WorkflowAuthRequirements<TDefs>): TypedWorkflowHandler<TIn, TDefs>;
	};
	handler: <TOut>(
		fn: (input: TIn, ctx: WorkflowContext<TDefs>) => Promise<TOut>,
	) => WorkflowInstance<TIn, TOut, TDefs>;
}

export interface TypedWorkflowName<TDefs> {
	auth: {
		<TResource extends WorkflowResources<TDefs>>(requirement: {
			action: WorkflowActions<TDefs, TResource>;
			resource: TResource;
		}): TypedWorkflowAuthThen<TDefs>;
		(requirements: WorkflowAuthRequirements<TDefs>): TypedWorkflowAuthThen<TDefs>;
	};
	handler: <TIn, TOut>(
		fn: (input: TIn, ctx: WorkflowContext<TDefs>) => Promise<TOut>,
	) => WorkflowInstance<TIn, TOut, TDefs>;
	input: <TSchema extends StandardSchema>(
		schema: TSchema,
	) => TypedWorkflowInput<InferSchemaOutput<TSchema>, TDefs>;
}

/** `{ name }` factory returned by `createWorkflow<TDefs>()` / `Workflow.withDefs<TDefs>()`. */
export interface TypedWorkflowFactory<TDefs> {
	name: (workflowName: string) => TypedWorkflowName<TDefs>;
}

/** Options for running a workflow inline as a step of the current run. */
export interface RunWorkflowOptions extends StepOptions {
	/**
	 * Step name to persist under. Defaults to the workflow name. Reuse of the
	 * same workflow with different inputs in one run needs distinct names —
	 * step output is cached by (run, step name), so a repeated name returns
	 * the first call's output without re-running.
	 */
	stepName?: string;
}

/** CRUD-style action for `ctx.notify()`. Maps to audit crud actions. */
export type NotifyAction = "CREATED" | "UPDATED" | "DELETED";

/** Unified audit + event payload for `ctx.notify()`. */
export interface NotifyInput {
	action: NotifyAction;
	diffData?: unknown;
	entityId: string;
	entityType: string;
	newData?: unknown;
	prevData?: unknown;
}

export type WorkflowRunStatus = "pending" | "running" | "completed" | "failed" | "skipped";
export type WorkflowStepStatus = WorkflowRunStatus;
