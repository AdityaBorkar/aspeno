import type { AuditUnit } from "#/server/audit";
import type { AuthUnit } from "#/server/auth";
import type { DatabaseUnit } from "#/server/db";
import type { KvStoreUnit } from "#/server/kv-store";
import type { LogUnit } from "#/server/log";
import type { PubSubUnit } from "#/server/pubsub";
import type { StorageUnit } from "#/server/storage";
import type { Unit } from "#/server/types";
import { context, isGlobalTenantId } from "#/server/utils";
import {
	registerMessageSweeper,
	registerMessageSweepHandler,
	unregisterMessageSweeper,
} from "./services/delivery-worker";
import { registerEventBridgeSubscriptions, unregisterEventBridge } from "./services/event-bridge";
import { registerHealthcareBridge, unregisterHealthcareBridge } from "./services/healthcare-bridge";
import type { CommsPushConfig } from "./services/push";
import {
	defineCommsTemplates,
	getRegisteredTemplates,
	registerTemplates as registerSeedTemplates,
	syncTemplates as syncSeedTemplates,
} from "./templates";
import type { CommsTemplateDefinition, CommsTemplateSyncResult } from "./templates";
import * as wf from "./workflows";
import { createChannel } from "./workflows/channel/create";
import { deleteChannel } from "./workflows/channel/delete";
import { ensureDefaults } from "./workflows/channel/ensure-defaults";
import { rotateChannelCredential } from "./workflows/channel/rotate-credential";
import { testChannel } from "./workflows/channel/test";
import { createNotify } from "./workflows/notification/notify";
import { createProvider } from "./workflows/provider/create";

export interface CommsUnitConfig {
	/**
	 * Self-hosted Web Push VAPID identity. Omit to leave push disabled —
	 * notify() then skips the `push` channel type with a `push_not_configured`
	 * reason instead of failing.
	 */
	push?: CommsPushConfig;
}

export interface CommsUnitDeps {
	audit: AuditUnit;
	auth: AuthUnit;
	db: DatabaseUnit;
	kvStore: KvStoreUnit;
	logs: LogUnit;
	pubsub: PubSubUnit;
	storage: StorageUnit;
}

/**
 * Platform comms unit. Port of the `@aspen-os/comms` module: same table
 * names/columns, same `Workflow.name("comms.*")` names, same pubsub topics —
 * only the wiring changed from module `$initialize` to constructor deps.
 */
export class CommsUnit implements Unit {
	readonly $name = "comms";
	readonly $dependencies: readonly string[] = [];
	/**
	 * Optional peer topics consumed by the event bridge. Introspection-only —
	 * never validated, so comms runs solo or in any subset. A missing producer
	 * means its bridge handler silently no-ops.
	 */
	readonly $consumes: readonly string[] = [
		"calendar.reminder_due",
		"dms.file_expired",
		"announcement.published",
		"workspace.delivery_due",
		"tenant.provisioned",
		"tenant.activated",
		"auth.email_otp_requested",
		"healthcare.records_created",
		"inpatient.resident_updated",
	];
	readonly $config: CommsUnitConfig | undefined;

	private readonly audit: AuditUnit;
	private readonly auth: AuthUnit;
	private readonly db: DatabaseUnit;
	private readonly kvStore: KvStoreUnit;
	private readonly logs: LogUnit;
	private readonly pubsub: PubSubUnit;
	private readonly storage: StorageUnit;

	private sweeperTopic: string | null = null;
	private bridgeTopics: string[] = [];
	private healthcareTopics: string[] = [];

	readonly channels: ReturnType<CommsUnit["buildChannels"]>;
	readonly providers: ReturnType<CommsUnit["buildProviders"]>;
	readonly notifications: ReturnType<CommsUnit["buildNotifications"]>;
	readonly preferences = wf.preferences;
	readonly push = wf.push;
	readonly templates = wf.templates;
	readonly settings = wf.settings;
	readonly messages = wf.messages;

	constructor(deps: CommsUnitDeps, config?: CommsUnitConfig) {
		this.audit = deps.audit;
		this.auth = deps.auth;
		this.db = deps.db;
		this.kvStore = deps.kvStore;
		this.logs = deps.logs;
		this.pubsub = deps.pubsub;
		this.storage = deps.storage;
		this.$config = config;
		this.channels = this.buildChannels();
		this.providers = this.buildProviders();
		this.notifications = this.buildNotifications();
	}

	async $prepareInfra(): Promise<void> {
		this.sweeperTopic = await registerMessageSweeper(this.pubsub);
		await registerMessageSweepHandler(this.sweeperTopic, {
			batchSize: 100,
			db: this.db,
			kvStore: this.kvStore,
			log: this.logs,
			pubsub: this.pubsub,
		});

		this.bridgeTopics = await registerEventBridgeSubscriptions({
			audit: this.audit,
			auth: this.auth,
			db: this.db.controlPlaneDb,
			dbUnit: this.db,
			kvStore: this.kvStore,
			log: this.logs,
			pubsub: this.pubsub,
		});

		this.healthcareTopics = await registerHealthcareBridge({
			db: this.db.controlPlaneDb,
			log: this.logs,
			pubsub: this.pubsub,
		});
	}

	async $cleanup(): Promise<void> {
		await unregisterMessageSweeper(this.sweeperTopic, { pubsub: this.pubsub });
		await unregisterEventBridge(this.bridgeTopics, { pubsub: this.pubsub });
		await unregisterHealthcareBridge(this.healthcareTopics, { pubsub: this.pubsub });
		this.bridgeTopics = [];
		this.healthcareTopics = [];
		this.sweeperTopic = null;
	}

	private buildChannels() {
		return {
			...wf.channelActions,
			create: createChannel,
			delete: deleteChannel,
			ensureDefaults,
			rotateCredential: rotateChannelCredential,
			test: testChannel,
		};
	}

	private buildProviders() {
		return {
			...wf.providerActions,
			create: createProvider,
		};
	}

	private buildNotifications() {
		return {
			...wf.notifications,
			notify: createNotify(this.$config?.push),
		};
	}

	/** Validate + stage seed templates (same shape as `defineCommsTemplates`). */
	registerTemplates(defs: readonly CommsTemplateDefinition[]) {
		return registerSeedTemplates(defs);
	}

	getRegisteredTemplates(): readonly CommsTemplateDefinition[] {
		return getRegisteredTemplates();
	}

	/**
	 * Sync staged templates into a tenant DB. Without `tenantId` the ambient
	 * `TenantPlatform.run(tenantId)` context supplies the tenant db; with one, the
	 * tenant DB is resolved and entered explicitly (no ambient scope needed).
	 */
	async syncTemplates(tenantId?: string): Promise<CommsTemplateSyncResult> {
		const defs = getRegisteredTemplates();
		if (!tenantId || isGlobalTenantId(tenantId)) {
			return syncSeedTemplates(defs);
		}
		const db = await this.db.getTenantDb(tenantId);
		return context.run(
			{
				audit: this.audit,
				auth: this.auth,
				comms: this,
				db,
				dbUnit: this.db,
				kvStore: this.kvStore,
				log: this.logs,
				pubsub: this.pubsub,
				storage: this.storage,
				tenantId,
			},
			() => syncSeedTemplates(defs),
		);
	}
}

export { defineCommsTemplates };
export type { CommsTemplateDefinition, CommsTemplateSyncResult };
