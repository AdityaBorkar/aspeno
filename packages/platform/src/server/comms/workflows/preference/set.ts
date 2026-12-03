import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { commsPreference } from "#/server/comms/db-schemas";
import { PREFERENCE_EVENTS } from "#/server/comms/pubsub";
import { SetPreferenceSchema } from "#/server/comms/schemas/preference";
import {
	AUDIT_ACTION,
	AUDIT_ENTITY_TYPE,
	channelTypePriority,
} from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { Workflow } from "#/server/workflows";

const SetInputSchema = z.object({ input: SetPreferenceSchema });
export const setPreference = Workflow.name("comms.preference.set")
	.input(SetInputSchema)
	.handler(async ({ input }, ctx) => {
		const type = input.type ?? null;
		const existing = await ctx.dbUnit.db
			.select({ id: commsPreference.id, priority: commsPreference.priority })
			.from(commsPreference)
			.where(
				and(
					eq(commsPreference.user_id, input.userId),
					type === null ? isNull(commsPreference.type) : eq(commsPreference.type, type),
					eq(commsPreference.channel_type, input.channelType),
				),
			)
			.limit(1);
		const [row] = existing;
		const [updated] = row
			? await ctx.dbUnit.db
					.update(commsPreference)
					.set({
						enabled: input.enabled,
						priority: input.priority ?? row.priority ?? channelTypePriority(input.channelType),
						type,
						updated_at: new Date(),
					})
					.where(eq(commsPreference.id, row.id))
					.returning()
			: await ctx.dbUnit.db
					.insert(commsPreference)
					.values({
						channel_type: input.channelType,
						enabled: input.enabled,
						priority: input.priority ?? channelTypePriority(input.channelType),
						type,
						user_id: input.userId,
					})
					.returning();
		if (!updated) {
			throw new Error("Failed to upsert preference.");
		}
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.UPDATED,
			crudAction: "update",
			entityId: updated.id,
			entityType: AUDIT_ENTITY_TYPE.PREFERENCE,
			event: {
				payload: {
					channelType: updated.channel_type,
					enabled: updated.enabled,
					type: updated.type,
					userId: updated.user_id,
				},
				topic: PREFERENCE_EVENTS.UPDATED,
			},
			newState: {
				channelType: updated.channel_type,
				enabled: updated.enabled,
				type: updated.type,
				userId: updated.user_id,
			},
		});
		return updated;
	});
