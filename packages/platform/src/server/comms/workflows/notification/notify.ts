import { and, eq } from "drizzle-orm";
import type { PostgresDatabase } from "drizzle-orm/postgres";
import { z } from "zod";

import { commsMessage, commsNotification, commsTemplate } from "#/server/comms/db-schemas";
import type { CommsTemplate } from "#/server/comms/db-schemas/template";
import { MESSAGE_EVENTS, NOTIFICATION_EVENTS } from "#/server/comms/pubsub";
import { JsonValueSchema } from "#/server/comms/schemas/json";
import { NotifySchema } from "#/server/comms/schemas/notification";
import type { NotifyInput } from "#/server/comms/schemas/notification";
import type { CommsPushConfig, PushPayload } from "#/server/comms/services/push";
import { sendPushToSubscriptions } from "#/server/comms/services/push";
import type { ChannelType } from "#/server/comms/utils/constants";
import {
	AUDIT_ACTION,
	AUDIT_ENTITY_TYPE,
	CHANNEL_ADDRESS_FIELD,
	CHANNEL_TYPE,
} from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { routeNotification } from "#/server/comms/workflow-steps/notification-router";
import type { RoutedOutOfBand } from "#/server/comms/workflow-steps/notification-router";
import { resolveRecipient } from "#/server/comms/workflow-steps/recipient-resolver";
import type { ResolvedRecipient } from "#/server/comms/workflow-steps/recipient-resolver";
import { renderTemplate } from "#/server/comms/workflow-steps/template-renderer";
import { ensureDefaults } from "#/server/comms/workflows/channel/ensure-defaults";
import type { DatabaseUnit } from "#/server/db";
import type { ChildLogger } from "#/server/log";
import type { PubSubUnit } from "#/server/pubsub";
import type { JsonValue } from "#/server/types";
import { Workflow } from "#/server/workflows";

const NotifyInputSchema = z.object({ input: NotifySchema });
export interface DispatchSkipped {
	channelType: string;
	reason: string;
}
export interface DispatchedMessage {
	channelType: string;
	messageId: string;
}
export interface NotifyResult {
	dispatched: DispatchedMessage[];
	notification: typeof commsNotification.$inferSelect;
	skipped: DispatchSkipped[];
}
/**
 * Factory because notify needs the Web Push VAPID config. Unit access
 * (tenant db, control-plane provider lookup, push fan-out) comes from ctx.
 */
export function createNotify(pushConfig?: CommsPushConfig) {
	return Workflow.name("comms.notification.notify")
		.input(NotifyInputSchema)
		.handler(async ({ input }, ctx): Promise<NotifyResult> => {
			if (!ctx.auth) {
				throw new Error("Notify requires auth; call inside Platform.run().");
			}
			const resolved = await resolveRecipient(input.recipient, ctx.auth);
			if (!resolved) {
				throw new Error(
					`Recipient "${input.recipient.type}:${input.recipient.id}" could not be resolved.`,
				);
			}
			const routed = await routeNotification(input, resolved, {
				db: ctx.dbUnit.db,
				ensureDefaults,
				tenantId: ctx.tenantId,
			});
			const [row] = await ctx.dbUnit.db
				.insert(commsNotification)
				.values({
					body: input.body ?? null,
					channel_types: routed.channelTypes,
					metadata: input.metadata ?? null,
					recipient_id: resolved.recipientId,
					recipient_type: resolved.recipientType,
					severity: input.severity ?? "normal",
					source_entity: input.sourceEntity ?? null,
					source_module: input.sourceModule ?? "comms",
					title: input.title,
					to: resolved.to,
					type: input.type,
				})
				.returning();
			if (!row) {
				throw new Error("Failed to create notification.");
			}
			const template = await fetchTemplate(ctx.dbUnit.db, {
				templateId: input.templateId ?? null,
				templateRef: input.templateRef ?? undefined,
			});
			const { dispatched, skipped } = await enqueueOutOfBandMessages({
				db: ctx.dbUnit.db,
				dbUnit: ctx.dbUnit,
				log: ctx.log,
				notificationId: row.id,
				parsed: input,
				pubsub: ctx.pubsub,
				pushConfig,
				resolved,
				routed: routed.outOfBand,
				template,
				tenantId: ctx.tenantId,
			});
			if (skipped.length > 0) {
				ctx.log.warn(`notify skipped ${skipped.length} out-of-band channel(s).`, {
					notificationId: row.id,
					skipped: skipped.map((entry) => `${entry.channelType}:${entry.reason}`),
				});
			}
			await auditAndPublish(ctx, {
				action: AUDIT_ACTION.NOTIFIED,
				crudAction: "create",
				entityId: row.id,
				entityType: AUDIT_ENTITY_TYPE.NOTIFICATION,
				event: {
					payload: {
						channelTypes: row.channel_types,
						notificationId: row.id,
						recipientId: row.recipient_id,
						recipientType: row.recipient_type,
						type: row.type,
					},
					topic: NOTIFICATION_EVENTS.CREATED,
				},
				newState: {
					recipientId: row.recipient_id,
					recipientType: row.recipient_type,
					type: row.type,
				},
			});
			return { dispatched, notification: row, skipped };
		});
}
interface EnqueueContext {
	db: PostgresDatabase;
	dbUnit: DatabaseUnit;
	log: ChildLogger;
	notificationId: string;
	parsed: NotifyInput;
	pubsub: PubSubUnit;
	pushConfig?: CommsPushConfig;
	resolved: ResolvedRecipient;
	routed: RoutedOutOfBand[];
	template: CommsTemplate | null;
	tenantId?: string;
}
interface EnqueueOutcome {
	dispatched: DispatchedMessage | null;
	skipped: DispatchSkipped | null;
}
interface EnqueueResult {
	dispatched: DispatchedMessage[];
	skipped: DispatchSkipped[];
}
async function fetchTemplate(
	db: PostgresDatabase,
	ref: {
		templateId: string | null;
		templateRef: NotifyInput["templateRef"];
	},
): Promise<CommsTemplate | null> {
	if (ref.templateId) {
		const [template] = await db
			.select()
			.from(commsTemplate)
			.where(eq(commsTemplate.id, ref.templateId))
			.limit(1);
		if (template) {
			return template;
		}
	}
	if (!ref.templateRef) {
		return null;
	}
	const [template] = await db
		.select()
		.from(commsTemplate)
		.where(
			and(
				eq(commsTemplate.channel_type, ref.templateRef.channelType),
				eq(commsTemplate.name, ref.templateRef.name),
			),
		)
		.limit(1);
	return template ?? null;
}
interface PendingMessage {
	body: string;
	channel: NonNullable<RoutedOutOfBand["channel"]>;
	channelType: ChannelType;
	subject: string | null;
	to: string;
}
async function enqueueOutOfBandMessages(ctx: EnqueueContext): Promise<EnqueueResult> {
	const { db, notificationId, parsed, pubsub, resolved, routed, template, tenantId } = ctx;
	if (template && !template.is_active) {
		return {
			dispatched: [],
			skipped: routed.map((decision) => ({
				channelType: decision.channelType,
				reason: "template_inactive",
			})),
		};
	}
	const now = new Date();
	const pushOutcomes = await dispatchPush(ctx);
	const channelDecisions = routed.filter((decision) => decision.channelType !== CHANNEL_TYPE.PUSH);
	// Partition skips before touching the database so one multi-row statement
	// carries every outbox row for this notification.
	const { pending, skipped } = partitionChannelDecisions(
		channelDecisions,
		resolved.to,
		template,
		parsed,
	);
	const messageValues: (typeof commsMessage.$inferInsert)[] = pending.map((item) => ({
		body: item.body,
		channel_id: item.channel.id,
		channel_type: item.channelType,
		metadata: parsed.metadata ?? null,
		notification_id: notificationId,
		provider_id: item.channel.provider_id ?? null,
		queued_at: now,
		status: "queued",
		subject: item.subject,
		template_id: template?.id ?? parsed.templateId ?? null,
		tenant_id: tenantId ?? null,
		to: item.to,
	}));
	const inserted: (typeof commsMessage.$inferSelect)[] =
		messageValues.length === 0
			? []
			: await db.insert(commsMessage).values(messageValues).returning();
	const dispatched = await publishQueuedMessages(pubsub, inserted);
	mergePushOutcomes(dispatched, skipped, pushOutcomes);
	return { dispatched, skipped };
}
function toPendingMessage(
	decision: RoutedOutOfBand,
	resolvedTo: ResolvedRecipient["to"],
	template: CommsTemplate | null,
	parsed: NotifyInput,
	params: Record<string, JsonValue>,
): { message: PendingMessage | null; skipReason: string | null } {
	if (!decision.channel) {
		return { message: null, skipReason: "no_channel" };
	}
	const to = addressFor(decision.channelType, resolvedTo);
	if (!to) {
		return { message: null, skipReason: "no_address" };
	}
	if (decision.channelType === "whatsapp" && !template?.provider_template_id) {
		return { message: null, skipReason: "whatsapp_requires_provider_template" };
	}
	const body = template ? renderTemplate(template.body, params) : (parsed.body ?? parsed.title);
	const subject = template?.subject != null ? renderTemplate(template.subject, params) : null;
	return {
		message: { body, channel: decision.channel, channelType: decision.channelType, subject, to },
		skipReason: null,
	};
}
function partitionChannelDecisions(
	decisions: RoutedOutOfBand[],
	resolvedTo: ResolvedRecipient["to"],
	template: CommsTemplate | null,
	parsed: NotifyInput,
): { pending: PendingMessage[]; skipped: DispatchSkipped[] } {
	const params = templateParams(parsed);
	const pending: PendingMessage[] = [];
	const skipped: DispatchSkipped[] = [];
	for (const decision of decisions) {
		const { message, skipReason } = toPendingMessage(
			decision,
			resolvedTo,
			template,
			parsed,
			params,
		);
		if (skipReason) {
			skipped.push({ channelType: decision.channelType, reason: skipReason });
			continue;
		}
		if (message) {
			pending.push(message);
		}
	}
	return { pending, skipped };
}
async function publishQueuedMessages(
	pubsub: PubSubUnit,
	inserted: (typeof commsMessage.$inferSelect)[],
): Promise<DispatchedMessage[]> {
	return Promise.all(
		inserted.map(async (row): Promise<DispatchedMessage> => {
			await pubsub.publish(MESSAGE_EVENTS.QUEUED, {
				channelType: row.channel_type,
				messageId: row.id,
				to: row.to,
			});
			return { channelType: row.channel_type, messageId: row.id };
		}),
	);
}
function mergePushOutcomes(
	dispatched: DispatchedMessage[],
	skipped: DispatchSkipped[],
	pushOutcomes: EnqueueOutcome[],
): void {
	for (const outcome of pushOutcomes) {
		if (outcome.dispatched) {
			dispatched.push(outcome.dispatched);
		}
		if (outcome.skipped) {
			skipped.push(outcome.skipped);
		}
	}
}
function pushSkip(reason: string): EnqueueOutcome {
	return {
		dispatched: null,
		skipped: { channelType: CHANNEL_TYPE.PUSH, reason },
	};
}
/**
 * Sends the notification to every stored Web Push subscription for the
 * recipient and records one outbox row per device. Push never queues: the
 * tenant message sweeper is a background process that this app does not run,
 * so a pushed notification would otherwise sit `queued` forever. Failures are
 * reported per endpoint and never fail the whole notify.
 */
async function dispatchPush(ctx: EnqueueContext): Promise<EnqueueOutcome[]> {
	const { db, dbUnit, log, notificationId, parsed, pushConfig, resolved, routed, template } = ctx;
	if (!routed.some((decision) => decision.channelType === CHANNEL_TYPE.PUSH)) {
		return [];
	}
	if (resolved.recipientType !== "user") {
		return [pushSkip("push_requires_user_recipient")];
	}
	if (!pushConfig) {
		return [pushSkip("push_not_configured")];
	}
	const params = templateParams(parsed);
	const payload: PushPayload = {
		body: template ? renderTemplate(template.body, params) : (parsed.body ?? parsed.title),
		data: { notificationId, type: parsed.type },
		tag: `notification-${notificationId}`,
		title: template?.subject != null ? renderTemplate(template.subject, params) : parsed.title,
		url: "/",
	};
	const sendResult = await (async () => {
		try {
			return {
				ok: true as const,
				value: await sendPushToSubscriptions({
					config: pushConfig,
					db: dbUnit.controlPlaneDb,
					log,
					payload,
					userId: resolved.recipientId,
				}),
			};
		} catch (error) {
			return { error, ok: false as const };
		}
	})();
	if (!sendResult.ok) {
		return [pushSkip(sendResult.error instanceof Error ? sendResult.error.message : "push_failed")];
	}
	const outcomes = sendResult.value;
	if (outcomes.length === 0) {
		return [pushSkip("push_no_subscriptions")];
	}
	const { tenantId } = ctx;
	const now = new Date();
	// One multi-row statement for every device outcome; rows pair back to
	// outcomes by index (multi-row RETURNING preserves VALUES order).
	const pushValues: (typeof commsMessage.$inferInsert)[] = outcomes.map((outcome) => ({
		body: payload.body ?? parsed.title,
		channel_type: CHANNEL_TYPE.PUSH,
		delivered_at: outcome.ok ? now : null,
		last_error: outcome.ok ? null : (outcome.error ?? "push_failed"),
		metadata: { pushSubscriptionId: outcome.subscriptionId },
		notification_id: notificationId,
		sent_at: outcome.ok ? now : null,
		status: outcome.ok ? "delivered" : "failed",
		subject: payload.title,
		template_id: template?.id ?? parsed.templateId ?? null,
		tenant_id: tenantId ?? null,
		to: outcome.endpoint,
	}));
	const inserted: (typeof commsMessage.$inferSelect)[] = await db
		.insert(commsMessage)
		.values(pushValues)
		.returning();
	return inserted.map((row, index): EnqueueOutcome => {
		const outcome = outcomes[index];
		if (outcome?.ok) {
			return {
				dispatched: {
					channelType: CHANNEL_TYPE.PUSH,
					messageId: row?.id ?? outcome.subscriptionId,
				},
				skipped: null,
			};
		}
		return {
			dispatched: null,
			skipped: {
				channelType: CHANNEL_TYPE.PUSH,
				reason:
					outcome && !outcome.ok && outcome.statusCode
						? `push_delivery_failed_${outcome.statusCode}`
						: "push_delivery_failed",
			},
		};
	});
}
function addressFor(
	channelType: ChannelType,
	to: {
		email?: string;
		phone?: string;
	} | null,
): string | null {
	if (!to) {
		return null;
	}
	if (!Object.hasOwn(CHANNEL_ADDRESS_FIELD, channelType)) {
		return null;
	}
	// SAFETY: hasOwn above proves channelType is a present key of the closed map.
	const field = CHANNEL_ADDRESS_FIELD[channelType as keyof typeof CHANNEL_ADDRESS_FIELD];
	return to[field] ?? null;
}
function templateParams(input: NotifyInput): Record<string, JsonValue> {
	if (input.templateParams) {
		return input.templateParams;
	}
	const { metadata } = input;
	if (!metadata || Array.isArray(metadata)) {
		return {};
	}
	const parsed = z.safeParse(z.record(z.string(), JsonValueSchema), metadata.templateParams);
	// `record()` also accepts arrays at runtime; those are not valid param maps.
	if (parsed.success && !Array.isArray(parsed.data)) {
		return parsed.data;
	}
	return {};
}
