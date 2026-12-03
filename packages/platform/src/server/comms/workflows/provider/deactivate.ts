import { eq } from "drizzle-orm";
import { z } from "zod";

import { commsProvider } from "#/server/comms/db-schemas";
import { PROVIDER_EVENTS } from "#/server/comms/pubsub";
import { IdSchema } from "#/server/comms/schemas/utils";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { fetchProviderStep } from "#/server/comms/workflow-steps/fetch-provider";
import { Workflow } from "#/server/workflows";

const DeactivateInputSchema = z.object({ input: z.object({ id: IdSchema }) });
export const deactivateProvider = Workflow.name("comms.provider.deactivate")
	.input(DeactivateInputSchema)
	.handler(async ({ input }, ctx) => {
		const current = await ctx.step.run(fetchProviderStep, { id: input.id });
		if (!current.is_active) {
			return current;
		}
		const [updated] = await ctx.dbUnit.db
			.update(commsProvider)
			.set({ is_active: false, updated_at: new Date() })
			.where(eq(commsProvider.id, input.id))
			.returning();
		if (!updated) {
			throw new Error(`Provider with id "${input.id}" not found.`);
		}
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
