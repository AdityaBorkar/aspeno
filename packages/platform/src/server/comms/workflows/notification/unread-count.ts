import { and, count, eq } from "drizzle-orm";

import { commsNotification } from "#/server/comms/db-schemas";
import { Workflow } from "#/server/workflows";

export const unreadCount = Workflow.name("comms.notification.unread-count").handler(
	async (_input: Record<string, never>, ctx) => {
		if (!ctx.actorId) {
			throw new Error("Unread count requires an authenticated actor.");
		}
		const [row] = await ctx.dbUnit.db
			.select({ value: count() })
			.from(commsNotification)
			.where(
				and(
					eq(commsNotification.recipient_id, ctx.actorId),
					eq(commsNotification.status, "unread"),
				),
			);
		return { unread: row?.value ?? 0 };
	},
);
