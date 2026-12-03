import { setTimeout as sleep } from "node:timers/promises";

import { SchemaError } from "@standard-schema/utils";
import { and, eq } from "drizzle-orm";
import type { PostgresDatabase } from "drizzle-orm/postgres";

import type { DatabaseUnit } from "#/server/db";
import { workflowExecutions, workflowLogs } from "#/server/db/schema";
import { RunLogger } from "#/server/log";
import type { ChildLogger } from "#/server/log";
import type { JsonValue } from "#/server/types";
import { context, getContext, isGlobalTenantId } from "#/server/utils";
import type { Context } from "#/server/utils";
import type {
	InferSchemaOutput,
	NotifyInput,
	ResolveWorkflowSchemas,
	RunOptions,
	RunWorkflowOptions,
	StandardSchema,
	StepOptions,
	StepRunner,
	TypedWorkflowFactory,
	TypedWorkflowName,
	WorkflowAuthRequirement,
	WorkflowAuthRequirements,
	WorkflowConfig,
	WorkflowContext,
	WorkflowInstance,
	WorkflowStepInstance,
} from "./types";

type DrizzleDB = PostgresDatabase;

function durationMs(startedAt: Date, completedAt: Date): number {
	return completedAt.getTime() - startedAt.getTime();
}

/** NULL tenant for control-plane (`$global`) or ambient-less actions, else the tenant id. */
function resolveWorkflowTenantId(tenantId: string | undefined): string | null {
	return !tenantId || isGlobalTenantId(tenantId) ? null : tenantId;
}

function normalizeError(cause: unknown): Error {
	return cause instanceof Error ? cause : new Error(String(cause));
}

function isWorkflowStep<TSchemasOrDefs>(
	value: string | WorkflowStepInstance<any, any, TSchemasOrDefs>,
): value is WorkflowStepInstance<any, any, TSchemasOrDefs> {
	return value instanceof Object && "handler" in value;
}

/** The JSON-serializable error envelope stored on workflow step/run rows. */
interface SerializedError {
	attempts?: number;
	cause?: SerializedError;
	message: string;
	name: string;
	stack?: string;
}

function serializeError(error: Error, depth = 0): SerializedError {
	const base: SerializedError = { message: error.message, name: error.name };
	if (error.stack) {
		base.stack = error.stack;
	}
	if (depth < 5) {
		const { cause } = error;
		// Only non-Error causes (e.g. thrown primitives) are omitted from the chain.
		if (cause instanceof Error) {
			base.cause = serializeError(cause, depth + 1);
		}
	}
	return base;
}

async function validateInput<TInput, TOutput>(
	schema: StandardSchema<TInput, TOutput>,
	input: TInput,
): Promise<TOutput> {
	const result = await schema["~standard"].validate(input);

	if (result.issues) {
		throw new SchemaError(result.issues);
	}

	return result.value;
}

/** JSON-normalize a notify payload (Dates become ISO strings); null stays null. */
function normalizeNotifyData(data: unknown): Record<string, JsonValue> | null {
	if (data === undefined || data === null) {
		return null;
	}
	// SAFETY: pubsub payloads must be JSON; the
	// round-trip normalizes Dates to ISO strings (structuredClone would keep
	// them as Dates) and drops non-JSON values.
	const serialized = JSON.stringify(data);
	return JSON.parse(serialized) as Record<string, JsonValue>;
}

/** Field-level diff between two states; used for pubsub `diffData` when omitted. */
function diffNotifyStates(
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

/**
 * Shared implementation of `ctx.notify()`: one pubsub event with id,
 * timestamp, tenantId, actorId, workflowId and status filled in. The topic
 * derives from the entity and action (`contractor.created`-style,
 * lowercase). Audit trail writes live in the foundation module
 * (`p.foundation.audit`); callers that need an audit entry write it
 * explicitly alongside `notify()`.
 */
async function notifyWorkflowEvent(
	deps: {
		actorId: string | undefined;
		pubsub: WorkflowContext["pubsub"];
		runId: string;
		tenantId: string | undefined;
	},
	input: NotifyInput,
): Promise<void> {
	const topic = `${input.entityType.toLowerCase()}.${input.action.toLowerCase()}`;
	const previousState = normalizeNotifyData(input.prevData);
	const newState = normalizeNotifyData(input.newData);
	const changes =
		input.diffData === undefined
			? normalizeNotifyData(diffNotifyStates(previousState, newState) ?? null)
			: normalizeNotifyData(input.diffData);
	await deps.pubsub.publish(topic, {
		action: input.action,
		actorId: deps.actorId ?? "system",
		diffData: changes,
		entityId: input.entityId,
		entityType: input.entityType,
		id: crypto.randomUUID(),
		newData: newState,
		prevData: previousState,
		status: newState?.status ?? previousState?.status ?? null,
		tenantId: deps.tenantId ?? null,
		timestamp: new Date().toISOString(),
		workflowId: deps.runId,
	});
}

/** Thrown when the actor fails a workflow `.auth()` requirement. */
export class ForbiddenError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "ForbiddenError";
	}
}

/**
 * A workflow definition.
 *
 * Instances are created through the `Workflow.name(...)` fluent builder (forwards-compatible
 * with the pre-class API) or directly via `new Workflow({ name, handler, schema })`.
 *
 * Bind a module `defs` object for typed `ctx` (`defs.db` schemas) and typed
 * `.auth()` (`defs.auth.acl` resources/actions):
 * ```ts
 * import { createWorkflow } from "@aspen-os/platform/server";
 * import type { defs } from "../defs.ts";
 *
 * export const Workflow = createWorkflow<typeof defs>();
 * ```
 * `Workflow.withDefs<TDefs>()` is the same factory through the class.
 */
export class Workflow<
	TInput,
	TOutput,
	TSchemasOrDefs = Record<string, never>,
> implements WorkflowInstance<TInput, TOutput, TSchemasOrDefs> {
	readonly auth?:
		| WorkflowAuthRequirement<TSchemasOrDefs>
		| WorkflowAuthRequirements<TSchemasOrDefs>;
	/**
	 * Public so workflows can run each other inline via `ctx.runWorkflow()`;
	 * prefer `run()` (durable run row + input validation + auth) for top-level calls.
	 */
	readonly handler: (input: TInput, ctx: WorkflowContext<TSchemasOrDefs>) => Promise<TOutput>;
	/** Public alongside `handler` for the same inline-run use. */
	readonly schema?: StandardSchema<unknown, TInput>;
	readonly name: string;

	constructor(config: WorkflowConfig<TInput, TOutput, TSchemasOrDefs>) {
		this.auth = config.auth;
		this.name = config.name;
		this.handler = config.handler;
		this.schema = config.schema;
	}

	/** Executes this workflow against the ambient context (or the supplied one). */
	run(input: TInput, options?: RunOptions): Promise<TOutput> {
		return new WorkflowEngine(options).run(
			{ auth: this.auth, handler: this.handler, name: this.name, schema: this.schema },
			input,
			options,
		);
	}

	static name(workflowName: string): TypedWorkflowName<Record<string, never>> {
		return baseWorkflowNameBuilder(workflowName);
	}

	/**
	 * Defs-bound factory: `Workflow.withDefs<typeof defs>()` returns
	 * `{ name }` with the same runtime as `Workflow.name` but typed `ctx`
	 * and `.auth()` from `defs`. Prefer the `createWorkflow` function.
	 */
	static withDefs<TDefs>(): TypedWorkflowFactory<TDefs> {
		return {
			name: (workflowName: string) =>
				baseWorkflowNameBuilder(workflowName) as unknown as TypedWorkflowName<TDefs>,
		};
	}
}

/**
 * Defs-bound workflow factory (type-only binding; erased at runtime).
 * `createWorkflow<typeof defs>()` returns `{ name }` mirroring
 * `Workflow.name` with typed `ctx` and `.auth()`.
 */
export function createWorkflow<TDefs>(): TypedWorkflowFactory<TDefs> {
	return {
		name: (workflowName: string) =>
			baseWorkflowNameBuilder(workflowName) as unknown as TypedWorkflowName<TDefs>,
	};
}

/** Shared runtime for `Workflow.name` and every defs-bound factory. */
function baseWorkflowNameBuilder(workflowName: string) {
	return {
		auth(requirement: WorkflowAuthRequirement | WorkflowAuthRequirements) {
			return {
				handler<TIn, TOut>(
					fn: (input: TIn, ctx: WorkflowContext) => Promise<TOut>,
				): Workflow<TIn, TOut> {
					return new Workflow<TIn, TOut>({
						auth: requirement,
						handler: fn,
						name: workflowName,
					});
				},
				input<TSchema extends StandardSchema>(schema: TSchema) {
					type TIn = InferSchemaOutput<TSchema>;
					return {
						handler<TOut>(
							fn: (input: TIn, ctx: WorkflowContext) => Promise<TOut>,
						): Workflow<TIn, TOut> {
							return new Workflow<TIn, TOut>({
								auth: requirement,
								handler: fn,
								name: workflowName,
								schema,
							});
						},
					};
				},
			};
		},
		handler<TIn, TOut>(
			fn: (input: TIn, ctx: WorkflowContext) => Promise<TOut>,
		): Workflow<TIn, TOut> {
			return new Workflow<TIn, TOut>({ handler: fn, name: workflowName });
		},
		input<TSchema extends StandardSchema>(schema: TSchema) {
			type TIn = InferSchemaOutput<TSchema>;
			return {
				auth(requirement: WorkflowAuthRequirement | WorkflowAuthRequirements) {
					return {
						handler<TOut>(
							fn: (input: TIn, ctx: WorkflowContext) => Promise<TOut>,
						): Workflow<TIn, TOut> {
							return new Workflow<TIn, TOut>({
								auth: requirement,
								handler: fn,
								name: workflowName,
								schema,
							});
						},
					};
				},
				handler<TOut>(
					fn: (input: TIn, ctx: WorkflowContext) => Promise<TOut>,
				): Workflow<TIn, TOut> {
					return new Workflow<TIn, TOut>({
						handler: fn,
						name: workflowName,
						schema,
					});
				},
			};
		},
	};
}

/**
 * A reusable workflow step definition.
 *
 * Instances are created through the `WorkflowStep.name(...)` fluent builder (forwards-compatible
 * with the pre-class API) or directly via `new WorkflowStep(name, handler, schema?)`.
 * Steps are executed by the workflow engine through `ctx.step.run(step, input)`.
 */
export class WorkflowStep<
	TInput,
	TOutput,
	TSchemasOrDefs = Record<string, never>,
> implements WorkflowStepInstance<TInput, TOutput, TSchemasOrDefs> {
	readonly name: string;
	readonly handler: (input: TInput, ctx: WorkflowContext<TSchemasOrDefs>) => Promise<TOutput>;
	readonly schema?: StandardSchema;

	constructor(
		name: string,
		handler: (input: TInput, ctx: WorkflowContext<TSchemasOrDefs>) => Promise<TOutput>,
		schema?: StandardSchema,
	) {
		this.name = name;
		this.handler = handler;
		this.schema = schema;
	}

	static name(stepName: string) {
		return {
			handler<TIn, TOut>(
				fn: (input: TIn, ctx: WorkflowContext) => Promise<TOut>,
			): WorkflowStep<TIn, TOut> {
				return new WorkflowStep<TIn, TOut>(stepName, fn);
			},
			input<TSchema extends StandardSchema>(schema: TSchema) {
				type TIn = InferSchemaOutput<TSchema>;
				return {
					handler<TOut>(
						fn: (input: TIn, ctx: WorkflowContext) => Promise<TOut>,
					): WorkflowStep<TIn, TOut> {
						return new WorkflowStep<TIn, TOut>(stepName, fn, schema);
					},
				};
			},
		};
	}

	/** Defs-bound steps with typed `ctx`; same runtime as `WorkflowStep.name`. */
	static withDefs<TDefs>() {
		return {
			name: (stepName: string) => ({
				handler: <TIn, TOut>(
					fn: (input: TIn, ctx: WorkflowContext<TDefs>) => Promise<TOut>,
				): WorkflowStep<TIn, TOut, TDefs> => new WorkflowStep<TIn, TOut, TDefs>(stepName, fn),
				input: <TSchema extends StandardSchema>(schema: TSchema) => ({
					handler: <TOut>(
						fn: (input: InferSchemaOutput<TSchema>, ctx: WorkflowContext<TDefs>) => Promise<TOut>,
					): WorkflowStep<InferSchemaOutput<TSchema>, TOut, TDefs> =>
						new WorkflowStep<InferSchemaOutput<TSchema>, TOut, TDefs>(stepName, fn, schema),
				}),
			}),
		};
	}
}

/**
 * Orchestrates workflow runs and steps against a single database.
 *
 * `WorkflowEngine` queues run/step rows, applies retries, and persists outcomes. Create one per
 * database; concurrent runs are safe because per-run state lives in the run context, not here.
 */
class WorkflowEngine {
	private readonly defaultOptions?: RunOptions;

	constructor(options?: RunOptions) {
		this.defaultOptions = options;
	}

	private resolveDb(): DrizzleDB {
		const storeDb = context.getStore()?.db;
		// SAFETY: RunOptions.db and the engine db share the same built-in Postgres drizzle instance type.
		const fallbackDb = this.defaultOptions?.db;
		const db = storeDb ?? fallbackDb;
		if (!db) {
			throw new Error(
				"WorkflowEngine has no database; call inside Platform.run() or provide db in RunOptions.",
			);
		}
		return db;
	}

	/** Append one lifecycle event to `workflow_logs`. */
	private async appendLog(input: {
		executionId: string;
		level: string;
		logsJsonl?: string | null;
		message: string;
		metadata?: unknown;
		stepName?: string | null;
	}): Promise<void> {
		await this.resolveDb()
			.insert(workflowLogs)
			.values({
				execution_id: input.executionId,
				level: input.level,
				logs_jsonl: input.logsJsonl ?? null,
				message: input.message,
				metadata: input.metadata ?? {},
				step_name: input.stepName ?? null,
				tenant_id: resolveWorkflowTenantId(context.getStore()?.tenantId),
			});
	}

	/**
	 * Enforce a workflow `.auth()` requirement before the run starts (no run
	 * row is recorded for denied attempts). Actor-less runs — schedules,
	 * pubsub handlers, system work — run as the platform itself and bypass
	 * per-user checks.
	 */
	private async assertAuthorized(
		workflowName: string,
		requirement: WorkflowAuthRequirement<any> | WorkflowAuthRequirements<any>,
		store: Context,
	): Promise<void> {
		const requirements = Array.isArray(requirement) ? requirement : [requirement];
		const { actorId } = store;
		if (!actorId) {
			return;
		}
		const permissions: Record<string, string[]> = {};
		for (const { action, resource } of requirements) {
			permissions[resource] = [...(permissions[resource] ?? []), action];
		}
		const allowed = await store.auth.hasPermission({ permissions, userId: actorId });
		if (!allowed) {
			const missing = requirements.map(({ action, resource }) => `${resource}:${action}`);
			throw new ForbiddenError(
				`Actor "${actorId}" lacks ${missing.join(", ")} for workflow "${workflowName}"`,
			);
		}
	}

	/** Runs a step (with input validation and retries) and persists its outcome. */
	public async executeStep<TResult>(input: {
		runId: string;
		name: string;
		fn: () => TResult | Promise<TResult>;
		options?: StepOptions;
		log?: ChildLogger;
	}): Promise<TResult> {
		const { runId, name, fn, options, log } = input;
		const maxAttempts = (options?.retries ?? 0) + 1;
		const db = this.resolveDb();

		const [existing] = await db
			.select({ output: workflowExecutions.output })
			.from(workflowExecutions)
			.where(
				and(
					eq(workflowExecutions.parent_id, runId),
					eq(workflowExecutions.step_name, name),
					eq(workflowExecutions.status, "completed"),
				),
			)
			.limit(1);

		if (existing) {
			// SAFETY: a completed step row's output was produced by this step's own handler in a prior run.
			return existing.output as TResult;
		}

		const stepId = crypto.randomUUID();
		const startedAt = new Date();

		await db.insert(workflowExecutions).values({
			id: stepId,
			parent_id: runId,
			started_at: startedAt,
			status: "running",
			step_name: name,
			tenant_id: resolveWorkflowTenantId(context.getStore()?.tenantId),
			workflow_name: name,
		});
		await this.appendLog({
			executionId: runId,
			level: "info",
			message: `Step "${name}" started`,
			stepName: name,
		});

		// oxlint-disable eslint/no-await-in-loop
		for (let attempt = 1; attempt <= maxAttempts; attempt++) {
			try {
				const result = await fn();
				await this.markStepCompleted(stepId, { attempt, result, startedAt });
				await this.appendLog({
					executionId: runId,
					level: "info",
					message: `Step "${name}" completed`,
					metadata: { attempt },
					stepName: name,
				});
				return result;
			} catch (error) {
				const normalized = normalizeError(error);

				if (attempt < maxAttempts) {
					await this.markStepRetrying(stepId, { attempt, error: normalized });
					await this.appendLog({
						executionId: runId,
						level: "warn",
						message: `Step "${name}" retrying (attempt ${attempt})`,
						metadata: { attempt, error: serializeError(normalized) },
						stepName: name,
					});
				} else {
					await this.markStepFailed(stepId, {
						attempts: maxAttempts,
						error: normalized,
						startedAt,
					});
					await this.appendLog({
						executionId: runId,
						level: "error",
						message: `Step "${name}" failed after ${maxAttempts} attempt(s)`,
						metadata: { attempts: maxAttempts, error: serializeError(normalized) },
						stepName: name,
					});
					log?.error(`Workflow step "${name}" failed after ${maxAttempts} attempt(s)`, normalized, {
						attempts: maxAttempts,
						runId,
						stepName: name,
					});
					throw normalized;
				}
			}
		}
		// oxlint-enable eslint/no-await-in-loop

		throw new Error(`Workflow step "${name}" exhausted all ${maxAttempts} attempt(s)`);
	}

	private async markStepCompleted(
		stepId: string,
		outcome: {
			attempt: number;
			result: typeof workflowExecutions.$inferInsert.output;
			startedAt: Date;
		},
	): Promise<void> {
		const { attempt, result, startedAt } = outcome;
		const completedAt = new Date();
		await this.resolveDb()
			.update(workflowExecutions)
			.set({
				attempt,
				completed_at: completedAt,
				duration_ms: durationMs(startedAt, completedAt),
				output: result ?? null,
				status: "completed",
			})
			.where(eq(workflowExecutions.id, stepId));
	}

	private async markStepRetrying(
		stepId: string,
		outcome: { attempt: number; error: Error },
	): Promise<void> {
		await this.resolveDb()
			.update(workflowExecutions)
			.set({ attempt: outcome.attempt, error: serializeError(outcome.error), status: "running" })
			.where(eq(workflowExecutions.id, stepId));
	}

	private async markStepFailed(
		stepId: string,
		outcome: { attempts: number; error: Error; startedAt: Date },
	): Promise<void> {
		const { attempts: maxAttempts, error, startedAt } = outcome;
		const completedAt = new Date();
		const serialized = serializeError(error);
		serialized.attempts = maxAttempts;
		await this.resolveDb()
			.update(workflowExecutions)
			.set({
				attempt: maxAttempts,
				completed_at: completedAt,
				duration_ms: durationMs(startedAt, completedAt),
				error: serialized,
				status: "failed",
			})
			.where(eq(workflowExecutions.id, stepId));
	}

	/** Executes a workflow from start to (completed or failed) persistence. */
	public async run<TInput, TOutput, TSchemasOrDefs = Record<string, never>>(
		config: WorkflowConfig<TInput, TOutput, TSchemasOrDefs>,
		input: TInput,
		options?: RunOptions,
	): Promise<TOutput> {
		const effectiveOptions = { ...this.defaultOptions, ...options };
		const hasOverrides = Object.keys(effectiveOptions).length > 0;
		const store = getContext(hasOverrides ? effectiveOptions : undefined);
		return context.run(store, async () => {
			const { actorId, db, kvStore, pubsub, auth, storage } = store;

			let currentInput = input;
			if (config.schema) {
				currentInput = await validateInput(config.schema, currentInput);
			}
			if (config.auth) {
				await this.assertAuthorized(config.name, config.auth, store);
			}
			const runId = crypto.randomUUID();
			const startedAt = new Date();
			const runLogger = new RunLogger();
			const log = runLogger.child({ runId, workflowName: config.name });
			log.info(`Workflow "${config.name}" started`, { runId });

			await db.insert(workflowExecutions).values({
				id: runId,
				input: currentInput ?? null,
				parent_id: null,
				started_at: startedAt,
				status: "running",
				step_name: null,
				tenant_id: resolveWorkflowTenantId(store.tenantId),
				workflow_name: config.name,
			});
			await this.appendLog({
				executionId: runId,
				level: "info",
				message: `Workflow "${config.name}" started`,
				metadata: { workflowName: config.name },
			});

			const stepRunner = new WorkflowRunner<TSchemasOrDefs>(this, () => ctx, runId);
			const ctx: WorkflowContext<TSchemasOrDefs> = {
				actorId,
				auth,
				config: effectiveOptions.config ?? {},
				// SAFETY: the resolved db is a valid built-in Postgres drizzle instance for the merged schemas.
				db: store.db,
				dbUnit: store.dbUnit as DatabaseUnit<ResolveWorkflowSchemas<TSchemasOrDefs>>,
				kvStore,
				log,
				notify: (notifyInput) =>
					notifyWorkflowEvent(
						{
							actorId,
							pubsub,
							runId,
							tenantId: store.tenantId,
						},
						notifyInput,
					),
				pubsub,
				runId,
				runWorkflow: (workflow, workflowInput, workflowOptions) =>
					stepRunner.runWorkflow(workflow, workflowInput, workflowOptions),
				// SAFETY: the step runner resolves the same context and db for every step invocation.
				step: stepRunner,
				storage,
				tenantId: store.tenantId,
			};

			try {
				const output = await config.handler(currentInput, ctx);
				const completedAt = new Date();

				log.info(`Workflow "${config.name}" completed`, {
					durationMs: durationMs(startedAt, completedAt),
					runId,
				});

				await db
					.update(workflowExecutions)
					.set({
						completed_at: completedAt,
						duration_ms: durationMs(startedAt, completedAt),
						output: output ?? null,
						status: "completed",
					})
					.where(eq(workflowExecutions.id, runId));
				await this.appendLog({
					executionId: runId,
					level: "info",
					logsJsonl: runLogger.toJSONL() || null,
					message: `Workflow "${config.name}" completed`,
					metadata: { durationMs: durationMs(startedAt, completedAt) },
				});

				return output;
			} catch (error) {
				const completedAt = new Date();
				const normalized = normalizeError(error);

				log.error(`Workflow "${config.name}" failed`, normalized, {
					durationMs: durationMs(startedAt, completedAt),
					runId,
				});

				await db
					.update(workflowExecutions)
					.set({
						completed_at: completedAt,
						duration_ms: durationMs(startedAt, completedAt),
						error: serializeError(normalized),
						status: "failed",
					})
					.where(eq(workflowExecutions.id, runId));
				await this.appendLog({
					executionId: runId,
					level: "error",
					logsJsonl: runLogger.toJSONL() || null,
					message: `Workflow "${config.name}" failed`,
					metadata: {
						durationMs: durationMs(startedAt, completedAt),
						error: serializeError(normalized),
					},
				});

				throw normalized;
			}
		});
	}
}

/** Per-run step runner: dispatches named or structured steps onto the engine, plus `sleep`. */
class WorkflowRunner<TSchemasOrDefs> implements StepRunner<TSchemasOrDefs> {
	private readonly engine: WorkflowEngine;
	private readonly getCtx: () => WorkflowContext<TSchemasOrDefs>;
	private readonly runId: string;

	constructor(
		engine: WorkflowEngine,
		getCtx: () => WorkflowContext<TSchemasOrDefs>,
		runId: string,
	) {
		this.engine = engine;
		this.getCtx = getCtx;
		this.runId = runId;
	}

	async run<TValue>(
		name: string,
		fn: () => TValue | Promise<TValue>,
		options?: StepOptions,
	): Promise<TValue>;
	async run<TInput, TOutput>(
		step: WorkflowStepInstance<TInput, TOutput, TSchemasOrDefs>,
		input: TInput,
		options?: StepOptions,
	): Promise<TOutput>;
	async run<TValue>(
		nameOrStep: string | WorkflowStepInstance<any, any, TSchemasOrDefs>,
		fnOrInput: (() => TValue | Promise<TValue>) | TValue,
		options?: StepOptions,
	): Promise<TValue> {
		if (isWorkflowStep(nameOrStep)) {
			const step = nameOrStep;
			const input = fnOrInput;
			return this.engine.executeStep({
				fn: async () => {
					const validated = step.schema ? await validateInput(step.schema, input) : input;
					return step.handler(validated, this.getCtx());
				},
				log: this.getCtx().log,
				name: step.name,
				options,
				runId: this.runId,
			});
		}
		if (!(fnOrInput instanceof Function)) {
			throw new Error(`Step "${nameOrStep}" requires a function handler`);
		}
		return this.engine.executeStep({
			fn: fnOrInput,
			log: this.getCtx().log,
			name: nameOrStep,
			options,
			runId: this.runId,
		});
	}

	/**
	 * Run another workflow inline as a step of this run (no child run row).
	 * The child handler executes with this run's context under `stepName`
	 * (default: the workflow name) with that step's retries and output caching.
	 * Nested auth is not re-checked — the entry workflow already passed it.
	 */
	async runWorkflow<TInput, TOutput>(
		workflow: WorkflowInstance<TInput, TOutput, any>,
		input: TInput,
		options?: RunWorkflowOptions,
	): Promise<TOutput> {
		const validated =
			workflow.schema !== undefined ? await validateInput(workflow.schema, input) : input;
		return this.run(
			options?.stepName ?? workflow.name,
			() => workflow.handler(validated, this.getCtx()),
			options === undefined ? undefined : { retries: options.retries },
		);
	}

	async sleep(ms: number): Promise<void> {
		await sleep(ms);
	}
}
