import { z } from "zod";

import { commsChannel } from "#/server/comms/db-schemas";
import { CHANNEL_EVENTS } from "#/server/comms/pubsub";
import { RotateChannelCredentialSchema } from "#/server/comms/schemas/channel";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { fetchChannelStep } from "#/server/comms/workflow-steps/fetch-channel";
import { updateReturningOrThrow } from "#/server/comms/workflow-steps/update-by-id";
import { Workflow } from "#/server/workflows";

const RotateInputSchema = z.object({ input: RotateChannelCredentialSchema });
export const rotateChannelCredential = Workflow.name("comms.channel.rotate-credential")
	.input(RotateInputSchema)
	.handler(async ({ input }, ctx) => {
		const current = await ctx.step.run(fetchChannelStep, { id: input.id });
		if (current.source !== "tenant") {
			throw new Error("Host channels do not carry tenant credentials and cannot be rotated.");
		}
		const newRef = `comms:channel:${crypto.randomUUID()}:credential`;
		await ctx.step.run("store-credential", () => ctx.kvStore.set(newRef, input.credential, 0));
		const oldRef = current.credential_ref;
		if (oldRef) {
			await ctx.step.run("delete-old-credential", () => ctx.kvStore.del(oldRef));
		}
		const updated = await updateReturningOrThrow(
			ctx,
			commsChannel,
			input.id,
			{ credential_ref: newRef, updated_at: new Date() },
			"Channel",
		);
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.CREDENTIAL_ROTATED,
			entityId: updated.id,
			entityType: AUDIT_ENTITY_TYPE.CHANNEL,
			event: {
				payload: { channelId: updated.id },
				topic: CHANNEL_EVENTS.CREDENTIAL_ROTATED,
			},
		});
		return updated;
	});
