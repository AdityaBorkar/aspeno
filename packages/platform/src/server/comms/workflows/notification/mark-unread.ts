import { z } from "zod";

import { commsNotification } from "#/server/comms/db-schemas";
import { IdSchema } from "#/server/comms/schemas/utils";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { fetchNotificationStep } from "#/server/comms/workflow-steps/fetch-notification";
import { updateReturningOrThrow } from "#/server/comms/workflow-steps/update-by-id";
import { Workflow } from "#/server/workflows";

const MarkUnreadInputSchema = z.object({ input: z.object({ id: IdSchema }) });
export const markUnread = Workflow.name("comms.notification.mark-unread")
	.input(MarkUnreadInputSchema)
	.handler(async ({ input }, ctx) => {
		const current = await ctx.step.run(fetchNotificationStep, { id: input.id });
		if (current.status === "unread") {
			return current;
		}
		const updated = await updateReturningOrThrow(
			ctx,
			commsNotification,
			input.id,
			{ read_at: null, status: "unread", updated_at: new Date() },
			"Notification",
		);
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.MARKED_UNREAD,
			crudAction: "update",
			entityId: updated.id,
			entityType: AUDIT_ENTITY_TYPE.NOTIFICATION,
		});
		return updated;
	});
