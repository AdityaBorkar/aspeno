import { z } from "zod";

import { commsTemplate } from "#/server/comms/db-schemas";
import { TEMPLATE_EVENTS } from "#/server/comms/pubsub";
import { CreateTemplateSchema } from "#/server/comms/schemas/template";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { Workflow } from "#/server/workflows";

const CreateInputSchema = z.object({ input: CreateTemplateSchema });
export const createTemplate = Workflow.name("comms.template.create")
	.input(CreateInputSchema)
	.handler(async ({ input }, ctx) => {
		const [row] = await ctx.dbUnit.db
			.insert(commsTemplate)
			.values({
				body: input.body,
				channel_type: input.channelType,
				metadata: input.metadata ?? null,
				name: input.name,
				provider_template_id: input.providerTemplateId ?? null,
				subject: input.subject ?? null,
			})
			.returning();
		if (!row) {
			throw new Error("Failed to create template.");
		}
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.CREATED,
			crudAction: "create",
			entityId: row.id,
			entityType: AUDIT_ENTITY_TYPE.TEMPLATE,
			event: {
				payload: { is_active: row.is_active, name: row.name, templateId: row.id },
				topic: TEMPLATE_EVENTS.CREATED,
			},
			newState: { channel_type: row.channel_type, name: row.name },
		});
		return row;
	});
