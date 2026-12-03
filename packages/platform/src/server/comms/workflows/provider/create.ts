import { z } from "zod";

import { commsProvider } from "#/server/comms/db-schemas";
import { PROVIDER_EVENTS } from "#/server/comms/pubsub";
import { CreateProviderSchema } from "#/server/comms/schemas/provider";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { Workflow } from "#/server/workflows";

const CreateInputSchema = z.object({ input: CreateProviderSchema });
export const createProvider = Workflow.name("comms.provider.create")
	.input(CreateInputSchema)
	.handler(async ({ input }, ctx) => {
		const credentialRef = `comms:provider:${crypto.randomUUID()}:credential`;
		await ctx.step.run("store-credential", () =>
			ctx.kvStore.set(credentialRef, input.credential, 0),
		);
		const [row] = await ctx.dbUnit.db
			.insert(commsProvider)
			.values({
				credential_ref: credentialRef,
				default_sender_address: input.defaultSenderAddress ?? null,
				kind: input.kind,
				metadata: input.metadata ?? null,
				name: input.name,
			})
			.returning();
		if (!row) {
			throw new Error("Failed to create provider.");
		}
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.CREATED,
			crudAction: "create",
			entityId: row.id,
			entityType: AUDIT_ENTITY_TYPE.PROVIDER,
			event: {
				payload: {
					provider: { id: row.id, kind: row.kind, name: row.name },
				},
				topic: PROVIDER_EVENTS.CREATED,
			},
			newState: { kind: row.kind, name: row.name },
		});
		return row;
	});
