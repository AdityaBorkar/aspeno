import { eq } from "drizzle-orm";
import { z } from "zod";

import { commsChannel } from "#/server/comms/db-schemas";
import { CHANNEL_EVENTS } from "#/server/comms/pubsub";
import { DeactivateChannelSchema } from "#/server/comms/schemas/channel";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { fetchChannelStep } from "#/server/comms/workflow-steps/fetch-channel";
import { Workflow } from "#/server/workflows";

const DeactivateInputSchema = z.object({ input: DeactivateChannelSchema });
export const deactivateChannel = Workflow.name("comms.channel.deactivate")
	.input(DeactivateInputSchema)
	.handler(async ({ input }, ctx) => {
		const current = await ctx.step.run(fetchChannelStep, { id: input.id });
		if (current.status === "inactive") {
			return current;
		}
		const [updated] = await ctx.dbUnit.db
			.update(commsChannel)
			.set({ is_default: false, status: "inactive", updated_at: new Date() })
			.where(eq(commsChannel.id, input.id))
			.returning();
		if (!updated) {
			throw new Error(`Channel with id "${input.id}" not found.`);
		}
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.DEACTIVATED,
			crudAction: "update",
			entityId: updated.id,
			entityType: AUDIT_ENTITY_TYPE.CHANNEL,
			event: {
				payload: { channelId: updated.id, from: current.status, to: "inactive" },
				topic: CHANNEL_EVENTS.STATUS_CHANGED,
			},
		});
		return updated;
	});
