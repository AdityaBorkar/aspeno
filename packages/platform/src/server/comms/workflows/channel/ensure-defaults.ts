import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { commsChannel } from "#/server/comms/db-schemas";
import { CHANNEL_EVENTS } from "#/server/comms/pubsub";
import { EnsureDefaultsSchema } from "#/server/comms/schemas/channel";
import { findFirstActiveProvider } from "#/server/comms/services/providers";
import {
	AUDIT_ACTION,
	AUDIT_ENTITY_TYPE,
	DEFAULT_CHANNEL_TYPES,
	providerKindsForChannelType,
	SETTING_KEYS,
} from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { getSetting } from "#/server/comms/workflow-steps/settings-service";
import { Workflow } from "#/server/workflows";

const EnsureDefaultsInputSchema = z.object({ input: EnsureDefaultsSchema });
export const ensureDefaults = Workflow.name("comms.channel.ensure-defaults")
	.input(EnsureDefaultsInputSchema)
	.handler(async ({ input }, ctx) => {
		const entityType = input.entityType ?? "organization";
		const entityId = input.entityId ?? ctx.tenantId ?? "default";
		const types = input.channelTypes ?? DEFAULT_CHANNEL_TYPES;
		const senderOverride = await getSetting(
			ctx.dbUnit.db,
			SETTING_KEYS.HOST_DEFAULT_SENDER_ADDRESS_OVERRIDE,
		);
		const parsedOverride = z.safeParse(z.string(), senderOverride);
		const defaultSenderAddress = parsedOverride.success ? parsedOverride.data : null;
		const results = await Promise.all(
			types.map(async (type) => {
				const existing = await ctx.dbUnit.db
					.select({ id: commsChannel.id })
					.from(commsChannel)
					.where(
						and(
							eq(commsChannel.entity_id, entityId),
							eq(commsChannel.entity_type, entityType),
							eq(commsChannel.status, "active"),
							eq(commsChannel.type, type),
						),
					)
					.limit(1);
				if (existing.length > 0) {
					return null;
				}
				const providerKinds = providerKindsForChannelType(type);
				if (!providerKinds) {
					ctx.log.warn(`ensure-defaults skips unsupported channel type "${type}".`, {
						entityId,
						type,
					});
					return null;
				}
				const provider = await findFirstActiveProvider(
					// SAFETY: providers live on the control plane; tenant rows go through ctx.dbUnit.db.
					ctx.dbUnit.controlPlaneDb,
					providerKinds,
				);
				if (!provider) {
					return null;
				}
				const senderAddress = defaultSenderAddress ?? provider.default_sender_address;
				if (!senderAddress) {
					ctx.log.warn(`ensure-defaults skips "${type}": provider has no sender address.`, {
						providerId: provider.id,
						type,
					});
					return null;
				}
				const [row] = await ctx.dbUnit.db
					.insert(commsChannel)
					.values({
						entity_id: entityId,
						entity_type: entityType,
						is_default: true,
						name: `Default ${type}`,
						provider_id: provider.id,
						sender_address: senderAddress,
						source: "host",
						status: "active",
						type,
						verified_at: new Date(),
					})
					.returning();
				if (!row) {
					return null;
				}
				await auditAndPublish(ctx, {
					action: AUDIT_ACTION.CREATED,
					crudAction: "create",
					entityId: row.id,
					entityType: AUDIT_ENTITY_TYPE.CHANNEL,
					event: {
						payload: { channelId: row.id, isDefault: true, type },
						topic: CHANNEL_EVENTS.DEFAULT_CHANGED,
					},
					newState: {
						entityId,
						entityType,
						name: row.name,
						providerId: provider.id,
						source: "host",
						type,
					},
				});
				return row.id;
			}),
		);
		const materialized = results.filter((id) => id !== null).length;
		return { entityId, entityType, materialized };
	});
