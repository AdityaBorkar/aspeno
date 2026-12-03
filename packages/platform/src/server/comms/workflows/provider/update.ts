import { z } from "zod";

import { commsProvider } from "#/server/comms/db-schemas";
import { UpdateProviderSchema } from "#/server/comms/schemas/provider";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { metadataEqual } from "#/server/comms/utils/metadata";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { fetchProviderStep } from "#/server/comms/workflow-steps/fetch-provider";
import { updateReturningOrThrow } from "#/server/comms/workflow-steps/update-by-id";
import type { JsonValue } from "#/server/types";
import { Workflow } from "#/server/workflows";

const UpdateInputSchema = z.object({ input: UpdateProviderSchema });
export const updateProvider = Workflow.name("comms.provider.update")
	.input(UpdateInputSchema)
	.handler(async ({ input }, ctx) => {
		const current = await ctx.step.run(fetchProviderStep, { id: input.id });
		const changes: Record<string, JsonValue> = {};
		if (input.name !== undefined && input.name !== current.name) {
			changes.name = input.name;
		}
		if (
			input.defaultSenderAddress !== undefined &&
			input.defaultSenderAddress !== current.default_sender_address
		) {
			changes.defaultSenderAddress = input.defaultSenderAddress;
		}
		if (input.metadata !== undefined && !metadataEqual(input.metadata, current.metadata)) {
			changes.metadata = input.metadata ?? null;
		}
		if (Object.keys(changes).length === 0) {
			return current;
		}
		const updated = await updateReturningOrThrow(
			ctx,
			commsProvider,
			input.id,
			{ ...changes, updated_at: new Date() },
			"Provider",
		);
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.UPDATED,
			crudAction: "update",
			entityId: updated.id,
			entityType: AUDIT_ENTITY_TYPE.PROVIDER,
			newState: {
				defaultSenderAddress: updated.default_sender_address,
				kind: updated.kind,
				name: updated.name,
			},
		});
		return updated;
	});
