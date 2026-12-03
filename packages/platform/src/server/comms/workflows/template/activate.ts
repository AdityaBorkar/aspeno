import { z } from "zod";

import { commsTemplate } from "#/server/comms/db-schemas";
import { TEMPLATE_EVENTS } from "#/server/comms/pubsub";
import { IdSchema } from "#/server/comms/schemas/utils";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { fetchTemplateStep } from "#/server/comms/workflow-steps/fetch-template";
import { updateReturningOrThrow } from "#/server/comms/workflow-steps/update-by-id";
import { Workflow } from "#/server/workflows";

const ActivateInputSchema = z.object({ input: z.object({ id: IdSchema }) });
export const activateTemplate = Workflow.name("comms.template.activate")
	.input(ActivateInputSchema)
	.handler(async ({ input }, ctx) => {
		const current = await ctx.step.run(fetchTemplateStep, { id: input.id });
		if (current.is_active) {
			return current;
		}
		const updated = await updateReturningOrThrow(
			ctx,
			commsTemplate,
			input.id,
			{ is_active: true, updated_at: new Date() },
			"Template",
		);
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.ACTIVATED,
			crudAction: "update",
			entityId: updated.id,
			entityType: AUDIT_ENTITY_TYPE.TEMPLATE,
			event: {
				payload: { isActive: true, name: updated.name, templateId: updated.id },
				topic: TEMPLATE_EVENTS.ACTIVATED,
			},
		});
		return updated;
	});
