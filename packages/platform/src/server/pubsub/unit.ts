import { PgBoss } from "pg-boss";
import type { WorkHandler } from "pg-boss";

import type { AuditUnit } from "#/server/audit";
import type { AuthUnit } from "#/server/auth";
import type { CommsUnit } from "#/server/comms/unit";
import type { DatabaseUnit } from "#/server/db";
import type { DatabaseConfig } from "#/server/db/types";
import type { KvStoreUnit } from "#/server/kv-store";
import type { LogUnit } from "#/server/log";
import type { StorageUnit } from "#/server/storage";
import { context, isGlobalTenantId } from "#/server/utils";
import type {
	MessageData,
	MessageHandler,
	PublishOptions,
	PubSubConfig,
	ScheduleOptions,
} from "./types";

export class PubSubUnit {
	readonly $name = "pubsub" as const;

	private readonly dbUnit: DatabaseUnit<any>;
	private authInstance: AuthUnit | null = null;
	private commsInstance: CommsUnit | null = null;
	private readonly auditInstance: AuditUnit;
	private readonly kvStoreInstance: KvStoreUnit;
	private readonly logInstance: LogUnit;
	private readonly storageInstance: StorageUnit;
	private readonly monitorIntervalSeconds: number;

	private readonly boss: PgBoss;
	private readonly subscriptions = new Map<string, WorkHandler<object>>();
	private readonly producedTopics = new Map<string, number>();
	private bossStarted: Promise<void> | null = null;

	constructor(
		config: PubSubConfig,
		{
			audit,
			db,
			kvStore,
			log,
			storage,
		}: {
			audit: AuditUnit;
			db: DatabaseUnit<any>;
			kvStore: KvStoreUnit;
			log: LogUnit;
			storage: StorageUnit;
		},
	) {
		this.dbUnit = db;
		this.auditInstance = audit;
		this.kvStoreInstance = kvStore;
		this.storageInstance = storage;
		this.monitorIntervalSeconds = config.monitorIntervalSeconds ?? 30;
		this.boss = this.createBoss(db.config);
		this.logInstance = log;
	}

	setAuth(auth: AuthUnit): void {
		this.authInstance = auth;
	}

	setComms(comms: CommsUnit): void {
		this.commsInstance = comms;
	}

	async $prepareInfra(): Promise<void> {
		// No-op: the single control-plane pg-boss is started lazily on first use.
		// $prepareInfra runs at deploy time, before the server starts.
	}

	async $cleanup(): Promise<void> {
		await Promise.all(
			[...this.subscriptions.keys()].map(async (topic) => {
				try {
					await this.boss.offWork(topic);
				} catch {
					// Ignore — topic may not be registered on the control-plane boss
				}
			}),
		);
		this.subscriptions.clear();
		await this.boss.stop();
	}

	async getQueueSize(topic: string): Promise<number> {
		await this.ensureStarted();
		const queue = await this.boss.getQueue(topic);
		return queue?.readyCount ?? 0;
	}

	async publish(topic: string, data: MessageData, options?: PublishOptions) {
		await this.ensureStarted();
		try {
			const opts = this.toBossOptions(options);
			const id = await this.withQueueEnsured(topic, () => this.boss.send(topic, data, opts));
			this.recordProduced(topic);
			if (!id) {
				console.warn(
					`Failed to publish message to topic "${topic}": pg-boss send() returned no job id, so the message was NOT inserted.`,
				);
			}
			return id;
		} catch (error) {
			const msg = `Failed to publish message to topic "${topic}"`;
			console.error(msg, error);
			throw new Error(`${msg}: ${error instanceof Error ? error.message : String(error)}`, {
				cause: error,
			});
		}
	}

	async publishBatch(
		topic: string,
		messages: { data: MessageData; options?: PublishOptions }[],
	): Promise<string[]> {
		await this.ensureStarted();
		const jobs = messages.map((msg) => ({
			data: msg.data,
			...this.toBossOptions(msg.options),
		}));
		try {
			const result = await this.withQueueEnsured(topic, () => this.boss.insert(topic, jobs));
			this.recordProduced(topic, jobs.length);
			return result ?? [];
		} catch (error) {
			const msg = `Failed to publish batch of ${messages.length} message(s) to topic "${topic}"`;
			console.error(msg, error);
			throw new Error(`${msg}: ${error instanceof Error ? error.message : String(error)}`, {
				cause: error,
			});
		}
	}

	async purgeQueue(topic: string): Promise<void> {
		await this.ensureStarted();
		await this.boss.deleteQueue(topic);
	}

	async subscribe(topic: string, handler: MessageHandler): Promise<void> {
		const tenantId = context.getStore()?.tenantId;
		const wrappedHandler = await this.wrapHandler(handler, tenantId);
		this.subscriptions.set(topic, wrappedHandler);

		await this.ensureStarted();
		// Create idempotently first: without an existing queue row the worker
		// poll loop emits unhandled `Queue <name> does not exist` errors
		// (seen in `dev:prepare` via hr-core reconciliation subscriptions).
		await this.boss.createQueue(topic);
		await this.boss.work(topic, wrappedHandler);
	}

	async unsubscribe(topic: string): Promise<void> {
		await this.ensureStarted();
		await this.boss.offWork(topic);
		this.subscriptions.delete(topic);
	}

	async schedule(input: {
		topic: string;
		cron: string;
		data?: MessageData;
		options?: ScheduleOptions;
	}): Promise<void> {
		const { topic, cron, data, options } = input;
		await this.ensureStarted();
		// pg-boss `schedule()` FK-requires the queue row to exist; `work()`
		// creates it implicitly but these cron jobs have no worker yet, so
		// create idempotently first (same as `withQueueEnsured` for publish).
		await this.boss.createQueue(topic);
		await this.boss.schedule(topic, cron, data, {
			...this.toBossOptions(options),
			tz: options?.tz,
		});
	}

	async unschedule(topic: string): Promise<void> {
		await this.ensureStarted();
		await this.boss.unschedule(topic);
	}

	async getSchedules(): Promise<unknown[]> {
		return this.boss.getSchedules();
	}

	// -------------------------------------------------

	/**
	 * pg-boss `send()`/`insert()` throw `Queue <name> does not exist` when no
	 * queue was created by a prior `work()`/`schedule()` call. Domain events
	 * are fire-and-forget, so auto-create the queue and retry once instead of
	 * failing the publishing workflow step.
	 */
	private async withQueueEnsured<TValue>(
		topic: string,
		operation: () => Promise<TValue>,
	): Promise<TValue> {
		try {
			return await operation();
		} catch (error) {
			if (!(error instanceof Error) || !/Queue .* does not exist/.test(error.message)) {
				throw error;
			}
			await this.boss.createQueue(topic);
			return await operation();
		}
	}

	private createBoss(dbConfig: DatabaseConfig): PgBoss {
		return new PgBoss({
			database: dbConfig.database,
			host: dbConfig.host,
			monitorIntervalSeconds: this.monitorIntervalSeconds,
			password: dbConfig.password,
			port: dbConfig.port,
			schema: dbConfig.ssl ? "pgboss" : undefined,
			user: dbConfig.user,
		});
	}

	private async ensureStarted(): Promise<void> {
		if (!this.bossStarted) {
			this.bossStarted = this.startBoss();
		}
		await this.bossStarted;
	}

	private async startBoss(): Promise<void> {
		try {
			await this.boss.start();
		} catch (error) {
			this.bossStarted = null;
			throw error;
		}
	}

	private async wrapHandler(
		handler: MessageHandler,
		tenantId: string | undefined,
	): Promise<WorkHandler<object>> {
		const auth = this.authInstance;
		if (!auth) {
			throw new Error(
				"PubSubUnit is not initialized with auth; call setAuth() before subscribing.",
			);
		}
		const comms = this.commsInstance;
		if (!comms) {
			throw new Error(
				"PubSubUnit is not initialized with comms; call setComms() before subscribing.",
			);
		}
		const workHandler: WorkHandler<object> = async (jobs) => {
			// oxlint-disable eslint/no-await-in-loop
			for (const job of jobs) {
				const handlerDb =
					tenantId && !isGlobalTenantId(tenantId)
						? await this.dbUnit.getTenantDb(tenantId)
						: this.dbUnit.controlPlaneDb;

				await context.run(
					{
						audit: this.auditInstance,
						auth,
						comms,
						db: handlerDb,
						dbUnit: this.dbUnit,
						kvStore: this.kvStoreInstance,
						log: this.logInstance,
						pubsub: this,
						storage: this.storageInstance,
						tenantId,
					},
					async () => {
						await handler({
							createdOn: new Date(),
							data: job.data,
							id: job.id,
							name: job.name,
						});
					},
				);
			}
			// oxlint-enable eslint/no-await-in-loop
		};
		return workHandler;
	}

	/**
	 * Track that a message was published to `topic`. Used by the health check to
	 * detect topics that were produced to but have no registered consumer (jobs
	 * queue durably until a subscriber appears).
	 */
	private recordProduced(topic: string, count = 1): void {
		this.producedTopics.set(topic, (this.producedTopics.get(topic) ?? 0) + count);
	}

	/**
	 * Topics that have been produced to but currently have no registered
	 * subscriber. Messages queue durably until a consumer subscribes, so this
	 * flags a likely missing bridge rather than a dropped message.
	 */
	getUnsubscribedProducedTopics(): string[] {
		return [...this.producedTopics.keys()].filter((topic) => !this.subscriptions.has(topic));
	}

	private toBossOptions(options?: PublishOptions) {
		if (!options) {
			return {};
		}
		// pg-boss asserts `!('priority' in options) || Number.isInteger(...)`,
		// so undefined-valued keys must be omitted, not passed through.
		const bossOptions: Record<string, unknown> = {};
		if (options.expireInMinutes !== undefined) {
			bossOptions.expireInSeconds = options.expireInMinutes * 60;
		}
		if (options.priority !== undefined) {
			bossOptions.priority = options.priority;
		}
		if (options.retryBackoff !== undefined) {
			bossOptions.retryBackoff = options.retryBackoff;
		}
		if (options.retryDelay !== undefined) {
			bossOptions.retryDelay = options.retryDelay;
		}
		if (options.retryLimit !== undefined) {
			bossOptions.retryLimit = options.retryLimit;
		}
		if (options.startAfter !== undefined) {
			bossOptions.startAfter = options.startAfter;
		}
		return bossOptions;
	}
}
