import type { PostgresDatabase } from "drizzle-orm/postgres";
import { z } from "zod";

import type { AuditUnit } from "#/server/audit";
import type { AuthUnit } from "#/server/auth";
import type { CommsProvider } from "#/server/comms/db-schemas/provider";
import type { ProviderCredential } from "#/server/comms/schemas/channel";
import { createAdapter } from "#/server/comms/services/adapters/index";
import { resolveProviderCredential } from "#/server/comms/services/credential-service";
import { findFirstActiveProvider } from "#/server/comms/services/providers";
import { getRegisteredTemplates, syncTemplates } from "#/server/comms/templates";
import {
	EMAIL_PROVIDER_KINDS,
	OTP_BODY_TEMPLATE,
	OTP_FALLBACK_SENDER,
	OTP_SUBJECT,
} from "#/server/comms/utils/constants";
import { renderTemplate } from "#/server/comms/workflow-steps/template-renderer";
import { ensureDefaults } from "#/server/comms/workflows/channel/ensure-defaults";
import { createNotify } from "#/server/comms/workflows/notification/notify";
import type { DatabaseUnit } from "#/server/db";
import type { KvStoreUnit } from "#/server/kv-store";
import type { LogUnit } from "#/server/log";
import type { PubSubUnit } from "#/server/pubsub";
import { context, getContext, isGlobalTenantId } from "#/server/utils";
import type { InferSchemaOutput, StandardSchema } from "#/server/workflows";

const ReminderDueEventSchema = z.object({
	remindAt: z.string(),
	reminder: z.object({
		channel: z.optional(z.string()),
		id: z.string(),
		isRecurring: z.optional(z.boolean()),
		message: z.nullish(z.string()),
		targetId: z.optional(z.string()),
		targetType: z.optional(z.string()),
		type: z.optional(z.string()),
		userId: z.string(),
	}),
	tenantId: z.optional(z.string()),
});
const FileExpiredEventSchema = z.object({
	expiryDate: z.nullish(z.string()),
	fileId: z.string(),
	ownerId: z.string(),
});
const AnnouncementPublishedEventSchema = z.object({
	announcement: z.object({
		id: z.string(),
		title: z.string(),
	}),
	recipientUserIds: z.array(z.string()),
	// Tenant database name at publish time. The bridge subscribes in the
	// `$global` scope, so fan-out must re-enter the tenant scope explicitly.
	tenantId: z.string(),
});
const TenantLifecycleEventSchema = z.object({
	tenantId: z.string(),
});
const OtpRequestedEventSchema = z.object({
	email: z.string(),
	tokenRef: z.string(),
	type: z.string(),
});
const DeliveryDueEventSchema = z.object({
	at: z.string(),
	dashboard: z.object({
		id: z.string(),
		name: z.string(),
	}),
	schedule: z.object({
		config: z.object({
			format: z.optional(z.string()),
			recipients: z.optional(z.array(z.string())),
			subject: z.optional(z.nullish(z.string())),
		}),
		cron: z.string(),
		dashboard_id: z.string(),
		id: z.string(),
	}),
});
export interface EventBridgeDeps {
	audit: AuditUnit;
	auth: AuthUnit;
	db: PostgresDatabase;
	dbUnit: DatabaseUnit;
	kvStore: KvStoreUnit;
	log?: LogUnit;
	pubsub: PubSubUnit;
}
async function subscribeValidated<TSchema extends StandardSchema>(
	deps: EventBridgeDeps,
	subscription: {
		handler: (data: InferSchemaOutput<TSchema>, deps: EventBridgeDeps) => Promise<void>;
		schema: TSchema;
		topic: string;
	},
): Promise<boolean> {
	const { handler, schema, topic } = subscription;
	try {
		await deps.pubsub.subscribe(topic, async (message) => {
			const result = await schema["~standard"].validate(message.data);
			if (result.issues) {
				deps.log?.warn(`Ignoring malformed event on "${topic}".`, { topic });
				return;
			}
			try {
				await handler(result.value, deps);
			} catch (error) {
				deps.log?.error(
					`Event handler for "${topic}" failed.`,
					error instanceof Error ? error : new Error(String(error)),
					{ topic },
				);
				throw error;
			}
		});
		return true;
	} catch (error) {
		deps.log?.warn(`Skipping event subscription for "${topic}".`, {
			error: error instanceof Error ? error.message : String(error),
			topic,
		});
		return false;
	}
}
export async function registerEventBridgeSubscriptions(deps: EventBridgeDeps): Promise<string[]> {
	const topics: string[] = [];
	const add = async <TSchema extends StandardSchema>(
		topic: string,
		schema: TSchema,
		handler: (data: InferSchemaOutput<TSchema>, deps: EventBridgeDeps) => Promise<void>,
	): Promise<void> => {
		const subscribed = await subscribeValidated(deps, { handler, schema, topic });
		if (subscribed) {
			topics.push(topic);
		}
	};
	// Single reminder dispatcher: calendar.reminder-scan → calendar.reminder_due
	// All reminder producers (tasks, compliance documents) materialize calendar_reminder rows
	// via calendar bridges; comms consumes only calendar.reminder_due for delivery.
	await add("calendar.reminder_due", ReminderDueEventSchema, (data, target) =>
		handleReminderDue(data, target),
	);
	await add("dms.file_expired", FileExpiredEventSchema, (data, target) =>
		handleFileExpired(data, target),
	);
	await add("announcement.published", AnnouncementPublishedEventSchema, (data, target) =>
		handleAnnouncementPublished(data, target),
	);
	await add("workspace.delivery_due", DeliveryDueEventSchema, (data, target) =>
		handleDeliveryDue(data, target),
	);
	await add("tenant.provisioned", TenantLifecycleEventSchema, (data, target) =>
		handleTenantLifecycle(data.tenantId, target),
	);
	await add("tenant.activated", TenantLifecycleEventSchema, (data, target) =>
		handleTenantLifecycle(data.tenantId, target),
	);
	await add("auth.email_otp_requested", OtpRequestedEventSchema, (data, target) =>
		handleOtpRequested(data, target),
	);
	return topics;
}
export async function unregisterEventBridge(
	topics: string[],
	{ pubsub }: Pick<EventBridgeDeps, "pubsub">,
): Promise<void> {
	await Promise.all(
		topics.map(async (topic) => {
			try {
				await pubsub.unsubscribe(topic);
			} catch (error) {
				console.warn(`Failed to unsubscribe event topic "${topic}": ${String(error)}`);
			}
		}),
	);
}
async function handleReminderDue(
	event: InferSchemaOutput<typeof ReminderDueEventSchema>,
	deps: EventBridgeDeps,
): Promise<void> {
	const notify = createNotify();
	// Single dispatcher path: all reminders (task, compliance_document, custom) fire
	// via calendar.reminder_due and become one comms notification + outbox messages.
	const targetType = event.reminder.targetType ?? "reminder";
	const sourceType = targetType === "compliance_document" ? "compliance_document" : targetType;
	const input = {
		input: {
			recipient: { id: event.reminder.userId, type: "user" },
			sourceEntity: { id: event.reminder.targetId ?? event.reminder.id, type: sourceType },
			sourceModule: "calendar",
			title: event.reminder.message ?? "Reminder",
			type: "reminder_fired",
		},
	} as const;
	// Isolated deployments: reminders live in tenant DBs but this subscription
	// runs in $global. Re-enter the event's tenant so the notification lands in
	// the same database the user reads from (same pattern as announcements).
	if (event.tenantId && !isGlobalTenantId(event.tenantId)) {
		const tenantDb = await deps.dbUnit.getTenantDb(event.tenantId);
		const scope = { ...getContext(), db: tenantDb, tenantId: event.tenantId };
		const notifyOptions = { ...runOptions(deps), db: tenantDb };
		await context.run(scope, async () => {
			await notify.run(input, notifyOptions);
		});
		return;
	}
	await notify.run(input, runOptions(deps));
}
async function handleDeliveryDue(
	event: InferSchemaOutput<typeof DeliveryDueEventSchema>,
	deps: EventBridgeDeps,
): Promise<void> {
	const recipients: string[] = event.schedule.config.recipients ?? [];
	if (recipients.length === 0) {
		deps.log?.warn("Ignoring delivery_due event without recipients.", {
			scheduleId: event.schedule.id,
		});
		return;
	}
	const notify = createNotify();
	// Fan-out like announcements but via single delivery owner (comms sweeper) —
	// no silent drop when host misses the event.
	// Sequential per-recipient notify preserves delivery order and isolates failures.
	// oxlint-disable eslint/no-await-in-loop
	for (const userId of recipients) {
		try {
			await notify.run(
				{
					input: {
						body: `Dashboard "${event.dashboard.name}" scheduled delivery is ready.`,
						recipient: { id: userId, type: "user" },
						sourceEntity: { id: event.schedule.id, type: "delivery_schedule" },
						sourceModule: "workspace",
						title: event.schedule.config.subject ?? `Dashboard delivery: ${event.dashboard.name}`,
						type: "dashboard_delivery",
					},
				},
				runOptions(deps),
			);
		} catch (error) {
			deps.log?.error(
				`Delivery fan-out failed for user "${userId}".`,
				error instanceof Error ? error : new Error(String(error)),
				{ scheduleId: event.schedule.id, userId },
			);
		}
	}
	// oxlint-enable eslint/no-await-in-loop
}
async function handleFileExpired(
	event: InferSchemaOutput<typeof FileExpiredEventSchema>,
	deps: EventBridgeDeps,
): Promise<void> {
	const notify = createNotify();
	await notify.run(
		{
			input: {
				recipient: { id: event.ownerId, type: "user" },
				sourceEntity: { id: event.fileId, type: "dms_file" },
				sourceModule: "dms",
				title: "A file in your workspace has expired",
				type: "file_expired",
			},
		},
		runOptions(deps),
	);
}
const ANNOUNCEMENT_FANOUT = 10;
async function handleAnnouncementPublished(
	event: InferSchemaOutput<typeof AnnouncementPublishedEventSchema>,
	deps: EventBridgeDeps,
): Promise<void> {
	const notify = createNotify();
	// The subscription runs in the `$global` scope (control-plane DB), but
	// notifications, preferences, channels, and settings all live in the tenant
	// DB. Re-enter the tenant scope so `notify` reads/writes the right database.
	const tenantDb = await deps.dbUnit.getTenantDb(event.tenantId);
	const scope = { ...getContext(), db: tenantDb, tenantId: event.tenantId };
	// `runOptions` carries the control-plane `db`; inside the tenant scope the
	// ambient tenant db must win, so override it back explicitly.
	const notifyOptions = { ...runOptions(deps), db: tenantDb };
	await context.run(scope, async () => {
		// oxlint-disable eslint/no-await-in-loop
		for (let index = 0; index < event.recipientUserIds.length; index += ANNOUNCEMENT_FANOUT) {
			const chunk = event.recipientUserIds.slice(index, index + ANNOUNCEMENT_FANOUT);
			const outcomes = await Promise.allSettled(
				chunk.map(async (userId) =>
					notify.run(
						{
							input: {
								recipient: { id: userId, type: "user" },
								sourceEntity: { id: event.announcement.id, type: "announcement" },
								sourceModule: "announcement",
								title: event.announcement.title,
								type: "announcement",
							},
						},
						notifyOptions,
					),
				),
			);
			for (const outcome of outcomes) {
				if (outcome.status === "rejected") {
					const { reason } = outcome;
					deps.log?.error(
						"Announcement fan-out failed for a recipient.",
						reason instanceof Error ? reason : new Error(String(reason)),
					);
				}
			}
		}
		// oxlint-enable eslint/no-await-in-loop
	});
}
async function handleTenantLifecycle(tenantId: string, deps: EventBridgeDeps): Promise<void> {
	if (isGlobalTenantId(tenantId)) {
		return;
	}
	const ensure = ensureDefaults;
	const run = (db: PostgresDatabase) =>
		ensure.run(
			{ input: { entityId: tenantId, entityType: "organization" } },
			{ audit: deps.audit, db, dbUnit: deps.dbUnit, log: deps.log, pubsub: deps.pubsub },
		);
	const tenantDb = await deps.dbUnit.getTenantDb(tenantId);
	await run(tenantDb);
	const scope = { ...getContext(), db: tenantDb, tenantId };
	await context.run(scope, () => syncTemplates(getRegisteredTemplates()));
}
async function handleOtpRequested(
	event: InferSchemaOutput<typeof OtpRequestedEventSchema>,
	deps: EventBridgeDeps,
): Promise<void> {
	const provider = await findFirstActiveProvider(deps.db, [...EMAIL_PROVIDER_KINDS]);
	if (!provider) {
		deps.log?.error(
			"Dropping OTP email: no active email provider.",
			new Error("no active email provider"),
			{ email: event.email },
		);
		throw new Error("Cannot send OTP email: no active email provider.");
	}
	const credential = await resolveOtpCredential(provider, deps);
	const stored = await deps.auth.rest.otp.get(event.tokenRef);
	if (!stored) {
		deps.log?.warn("Dropping OTP email: token expired or unknown.", { tokenRef: event.tokenRef });
		return;
	}
	const senderAddress = provider.default_sender_address ?? OTP_FALLBACK_SENDER;
	if (!provider.default_sender_address) {
		deps.log?.warn("OTP email uses fallback sender address.", { providerId: provider.id });
	}
	// Unified path: create an inbox notification (like all delivery) then
	// out-of-band via the same outbox. We create the notification row first
	// so OTP is never "no notification row", then enqueue a message for the
	// sweeper; we still send inline for low-latency OTP but the sweeper remains
	// the single delivery owner for retries/audit.
	const notify = createNotify();
	try {
		await notify.run(
			{
				input: {
					body: renderTemplate(OTP_BODY_TEMPLATE, { otp: stored.otp }),
					recipient: { email: event.email, id: event.email, name: event.email, type: "contact" },
					sourceEntity: { id: event.tokenRef, type: "otp" },
					sourceModule: "auth",
					title: OTP_SUBJECT,
					type: "otp",
				},
			},
			runOptions(deps),
		);
	} catch (error) {
		deps.log?.warn("OTP notification creation failed, falling back to direct send.", {
			error: error instanceof Error ? error.message : String(error),
		});
	}
	const adapter = createAdapter("email");
	await adapter.send({
		channel: { sender_address: senderAddress },
		credential,
		kind: provider.kind,
		message: {
			body: renderTemplate(OTP_BODY_TEMPLATE, { otp: stored.otp }),
			subject: OTP_SUBJECT,
			to: event.email,
		},
	});
}
async function resolveOtpCredential(
	provider: CommsProvider,
	deps: EventBridgeDeps,
): Promise<ProviderCredential> {
	try {
		return await resolveProviderCredential(provider, deps.kvStore);
	} catch (credentialError) {
		const detail =
			credentialError instanceof Error ? credentialError.message : String(credentialError);
		deps.log?.error(
			`Dropping OTP email: credential failed for provider "${provider.id}".`,
			credentialError instanceof Error ? credentialError : new Error(detail),
			{ providerId: provider.id },
		);
		throw new Error(`Cannot send OTP email: ${detail}`, { cause: credentialError });
	}
}
function runOptions(deps: EventBridgeDeps) {
	return {
		audit: deps.audit,
		auth: deps.auth,
		db: deps.db,
		dbUnit: deps.dbUnit,
		kvStore: deps.kvStore,
		log: deps.log,
		pubsub: deps.pubsub,
	};
}
