import { eq } from "drizzle-orm";
import { z } from "zod";

import { commsChannel } from "#/server/comms/db-schemas";
import { CHANNEL_EVENTS } from "#/server/comms/pubsub";
import { TestChannelSchema } from "#/server/comms/schemas/channel";
import { createAdapter } from "#/server/comms/services/adapters/index";
import { providerKindForChannel } from "#/server/comms/services/adapters/shared";
import { resolveChannelCredential } from "#/server/comms/services/credential-service";
import {
	AUDIT_ACTION,
	AUDIT_ENTITY_TYPE,
	CHANNEL_SOURCE,
	CHANNEL_TYPE,
} from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { fetchChannelStep } from "#/server/comms/workflow-steps/fetch-channel";
import { Workflow } from "#/server/workflows";

const TestInputSchema = z.object({ input: TestChannelSchema });
export const testChannel = Workflow.name("comms.channel.test")
	.input(TestInputSchema)
	.handler(async ({ input }, ctx) => {
		const channel = await ctx.step.run(fetchChannelStep, { id: input.id });
		if (channel.source === CHANNEL_SOURCE.HOST) {
			throw new Error(
				"Host channels are provisioned by the system and are already verified; run channels.test on a tenant (BYOC) channel.",
			);
		}
		if (channel.type === CHANNEL_TYPE.PUSH || channel.type === CHANNEL_TYPE.OTHER) {
			throw new Error(
				`Channel type "${channel.type}" has no delivery adapter; test is not supported.`,
			);
		}
		if (!input.recipientAddress) {
			throw new Error("recipientAddress is required to verify a channel.");
		}
		const credential = await resolveChannelCredential(channel, ctx.kvStore);
		const kind = providerKindForChannel(channel.type, credential);
		const adapter = createAdapter(channel.type);
		if (!adapter.test) {
			throw new Error(
				`Channel type "${channel.type}" does not implement a test verification path.`,
			);
		}
		const testedAt = new Date();
		try {
			await adapter.test({
				channel,
				credential,
				kind,
				recipientAddress: input.recipientAddress,
			});
			const [row] = await ctx.dbUnit.db
				.update(commsChannel)
				.set({ last_tested_at: testedAt, updated_at: testedAt, verified_at: testedAt })
				.where(eq(commsChannel.id, input.id))
				.returning();
			if (!row) {
				throw new Error(`Channel with id "${input.id}" not found.`);
			}
			await auditAndPublish(ctx, {
				action: AUDIT_ACTION.TESTED,
				crudAction: "update",
				entityId: row.id,
				entityType: AUDIT_ENTITY_TYPE.CHANNEL,
				event: {
					payload: { at: testedAt.toISOString(), channelId: row.id, ok: true },
					topic: CHANNEL_EVENTS.TESTED,
				},
				newState: { ok: true },
			});
			return row;
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			await ctx.dbUnit.db
				.update(commsChannel)
				.set({
					last_tested_at: testedAt,
					metadata: { ...channel.metadata, lastTestError: message },
					updated_at: testedAt,
				})
				.where(eq(commsChannel.id, input.id));
			await ctx.pubsub.publish(CHANNEL_EVENTS.TESTED, {
				at: testedAt.toISOString(),
				channelId: input.id,
				ok: false,
			});
			throw error;
		}
	});
