import { z } from "zod";

import { commsProvider } from "#/server/comms/db-schemas";
import { PROVIDER_EVENTS } from "#/server/comms/pubsub";
import { IdSchema } from "#/server/comms/schemas/utils";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { fetchProviderStep } from "#/server/comms/workflow-steps/fetch-provider";
import { updateReturningOrThrow } from "#/server/comms/workflow-steps/update-by-id";
import { Workflow } from "#/server/workflows";

const DeactivateInputSchema = z.object({ input: z.object({ id: IdSchema }) });
export const deactivateProvider = Workflow.name("comms.provider.deactivate")
	.input(DeactivateInputSchema)
	.handler(async ({ input }, ctx) => {
		const current = await ctx.step.run(fetchProviderStep, { id: input.id });
		if (!current.is_active) {
			return current;
		}
		const updated = await updateReturningOrThrow(
			ctx,
			commsProvider,
			input.id,
			{ is_active: false, updated_at: new Date() },
			"Provider",
		);
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.DEACTIVATED,
			crudAction: "update",
			entityId: updated.id,
			entityType: AUDIT_ENTITY_TYPE.PROVIDER,
			event: {
				payload: { isActive: false, providerId: updated.id },
				topic: PROVIDER_EVENTS.STATUS_CHANGED,
			},
		});
		return updated;
	});
