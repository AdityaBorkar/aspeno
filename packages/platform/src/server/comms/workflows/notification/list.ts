import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { commsNotification } from "#/server/comms/db-schemas";
import { ListNotificationsSchema } from "#/server/comms/schemas/notification";
import { listPagination } from "#/server/comms/workflow-steps/lists";
import { Workflow } from "#/server/workflows";

const ListInputSchema = z.object({ input: ListNotificationsSchema });
export const listNotifications = Workflow.name("comms.notification.list")
	.input(ListInputSchema)
	.handler(async ({ input }, ctx) => {
		const { filters } = input;
		const where = [];
		if (filters?.recipientType) {
			where.push(eq(commsNotification.recipient_type, filters.recipientType));
		}
		if (filters?.recipientId) {
			where.push(eq(commsNotification.recipient_id, filters.recipientId));
		}
		if (filters?.type) {
			where.push(eq(commsNotification.type, filters.type));
		}
		if (filters?.severity) {
			where.push(eq(commsNotification.severity, filters.severity));
		}
		if (filters?.status) {
			where.push(eq(commsNotification.status, filters.status));
		}
		const { limit, offset } = listPagination(filters ?? undefined);
		// `and()` with no conditions returns undefined, and `.where(undefined)`
		// is a no-op — one chain covers the filtered and unfiltered cases.
		return ctx.dbUnit.db
			.select()
			.from(commsNotification)
			.where(and(...where))
			.orderBy(desc(commsNotification.created_at))
			.limit(limit)
			.offset(offset);
	});
