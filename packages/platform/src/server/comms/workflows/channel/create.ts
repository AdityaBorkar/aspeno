import { z } from "zod";

import { commsChannel } from "#/server/comms/db-schemas";
import { CHANNEL_EVENTS } from "#/server/comms/pubsub";
import { CreateChannelSchema } from "#/server/comms/schemas/channel";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { Workflow } from "#/server/workflows";

const CreateInputSchema = z.object({ input: CreateChannelSchema });
export const createChannel = Workflow.name("comms.channel.create")
	.input(CreateInputSchema)
	.handler(async ({ input }, ctx) => {
		const credentialRef = `comms:channel:${crypto.randomUUID()}:credential`;
		await ctx.step.run("store-credential", () =>
			ctx.kvStore.set(credentialRef, input.credential, 0),
		);
		const [row] = await ctx.dbUnit.db
			.insert(commsChannel)
			.values({
				credential_ref: credentialRef,
				entity_id: input.entityId,
				entity_type: input.entityType,
				metadata: input.metadata ?? null,
				name: input.name,
				sender_address: input.senderAddress,
				source: "tenant",
				status: "inactive",
				type: input.type,
			})
			.returning();
		if (!row) {
			throw new Error("Failed to create channel.");
		}
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.CREATED,
			crudAction: "create",
			entityId: row.id,
			entityType: AUDIT_ENTITY_TYPE.CHANNEL,
			event: {
				payload: {
					channel: {
						id: row.id,
						name: row.name,
						source: row.source,
						status: row.status,
						type: row.type,
					},
				},
				topic: CHANNEL_EVENTS.CREATED,
			},
			newState: {
				entityId: row.entity_id,
				entityType: row.entity_type,
				name: row.name,
				senderAddress: row.sender_address,
				status: row.status,
				type: row.type,
			},
		});
		return row;
	});
