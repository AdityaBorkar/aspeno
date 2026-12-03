import { z } from "zod";

import { SETTING_EVENTS } from "#/server/comms/pubsub";
import { SetSettingSchema } from "#/server/comms/schemas/setting";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { setSetting } from "#/server/comms/workflow-steps/settings-service";
import { Workflow } from "#/server/workflows";

const SetInputSchema = z.object({ input: SetSettingSchema });
export const setSettingWorkflow = Workflow.name("comms.settings.set")
	.input(SetInputSchema)
	.handler(async ({ input }, ctx) => {
		await setSetting(ctx.dbUnit.db, input.key, input.value);
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.UPDATED,
			crudAction: "update",
			entityId: input.key,
			entityType: AUDIT_ENTITY_TYPE.SETTING,
			event: {
				payload: { changes: { [input.key]: input.value } },
				topic: SETTING_EVENTS.UPDATED,
			},
			newState: { key: input.key, value: input.value },
		});
		return { key: input.key };
	});
