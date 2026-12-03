import { z } from "zod";

import { commsNotification } from "#/server/comms/db-schemas";
import { NOTIFICATION_EVENTS } from "#/server/comms/pubsub";
import { IdSchema } from "#/server/comms/schemas/utils";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { fetchNotificationStep } from "#/server/comms/workflow-steps/fetch-notification";
import { updateReturningOrThrow } from "#/server/comms/workflow-steps/update-by-id";
import { Workflow } from "#/server/workflows";

const DismissInputSchema = z.object({ input: z.object({ id: IdSchema }) });
export const dismiss = Workflow.name("comms.notification.dismiss")
	.input(DismissInputSchema)
	.handler(async ({ input }, ctx) => {
		const current = await ctx.step.run(fetchNotificationStep, { id: input.id });
		if (current.status === "dismissed") {
			return current;
		}
		const at = new Date();
		const updated = await updateReturningOrThrow(
			ctx,
			commsNotification,
			input.id,
			{ status: "dismissed", updated_at: at },
			"Notification",
		);
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.DISMISSED,
			crudAction: "update",
			entityId: updated.id,
			entityType: AUDIT_ENTITY_TYPE.NOTIFICATION,
			event: {
				payload: { at: at.toISOString(), notificationId: updated.id, userId: updated.recipient_id },
				topic: NOTIFICATION_EVENTS.DISMISSED,
			},
		});
		return updated;
	});
