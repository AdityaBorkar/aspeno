import { eq } from "drizzle-orm";
import { z } from "zod";

import { commsTemplate } from "#/server/comms/db-schemas";
import { TEMPLATE_EVENTS } from "#/server/comms/pubsub";
import { IdSchema } from "#/server/comms/schemas/utils";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { fetchTemplateStep } from "#/server/comms/workflow-steps/fetch-template";
import { Workflow } from "#/server/workflows";

const DeactivateInputSchema = z.object({ input: z.object({ id: IdSchema }) });
export const deactivateTemplate = Workflow.name("comms.template.deactivate")
	.input(DeactivateInputSchema)
	.handler(async ({ input }, ctx) => {
		const current = await ctx.step.run(fetchTemplateStep, { id: input.id });
		if (!current.is_active) {
			return current;
		}
		const [updated] = await ctx.dbUnit.db
			.update(commsTemplate)
			.set({ is_active: false, updated_at: new Date() })
			.where(eq(commsTemplate.id, input.id))
			.returning();
		if (!updated) {
			throw new Error(`Template with id "${input.id}" not found.`);
		}
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.DEACTIVATED,
			crudAction: "update",
			entityId: updated.id,
			entityType: AUDIT_ENTITY_TYPE.TEMPLATE,
			event: {
				payload: { isActive: false, name: updated.name, templateId: updated.id },
				topic: TEMPLATE_EVENTS.DEACTIVATED,
			},
		});
		return updated;
	});
