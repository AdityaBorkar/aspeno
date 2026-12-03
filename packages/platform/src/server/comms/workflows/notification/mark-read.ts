import { eq } from "drizzle-orm";
import { z } from "zod";

import { commsNotification } from "#/server/comms/db-schemas";
import { NOTIFICATION_EVENTS } from "#/server/comms/pubsub";
import { IdSchema } from "#/server/comms/schemas/utils";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "#/server/comms/utils/constants";
import { auditAndPublish } from "#/server/comms/workflow-steps/audit";
import { fetchNotificationStep } from "#/server/comms/workflow-steps/fetch-notification";
import { Workflow } from "#/server/workflows";

const MarkReadInputSchema = z.object({ input: z.object({ id: IdSchema }) });
export const markRead = Workflow.name("comms.notification.mark-read")
	.input(MarkReadInputSchema)
	.handler(async ({ input }, ctx) => {
		const current = await ctx.step.run(fetchNotificationStep, { id: input.id });
		if (current.status === "read") {
			return current;
		}
		const at = new Date();
		const [updated] = await ctx.dbUnit.db
			.update(commsNotification)
			.set({ read_at: at, status: "read", updated_at: at })
			.where(eq(commsNotification.id, input.id))
			.returning();
		if (!updated) {
			throw new Error(`Notification with id "${input.id}" not found.`);
		}
		await auditAndPublish(ctx, {
			action: AUDIT_ACTION.MARKED_READ,
			crudAction: "update",
			entityId: updated.id,
			entityType: AUDIT_ENTITY_TYPE.NOTIFICATION,
			event: {
				payload: { at: at.toISOString(), notificationId: updated.id, userId: updated.recipient_id },
				topic: NOTIFICATION_EVENTS.READ,
			},
		});
		return updated;
	});
