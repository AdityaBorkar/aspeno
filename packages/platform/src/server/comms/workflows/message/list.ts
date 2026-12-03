import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { commsMessage } from "#/server/comms/db-schemas";
import { ListMessagesSchema } from "#/server/comms/schemas/message";
import { listPagination } from "#/server/comms/workflow-steps/lists";
import { Workflow } from "#/server/workflows";

const ListInputSchema = z.object({ input: ListMessagesSchema });
export const listMessages = Workflow.name("comms.message.list")
	.input(ListInputSchema)
	.handler(async ({ input }, ctx) => {
		const { filters } = input;
		const where = [];
		if (filters?.status) {
			where.push(eq(commsMessage.status, filters.status));
		}
		if (filters?.channelType) {
			where.push(eq(commsMessage.channel_type, filters.channelType));
		}
		if (filters?.channelId) {
			where.push(eq(commsMessage.channel_id, filters.channelId));
		}
		if (filters?.notificationId) {
			where.push(eq(commsMessage.notification_id, filters.notificationId));
		}
		const { limit, offset } = listPagination(filters ?? undefined);
		// `and()` with no conditions returns undefined, and `.where(undefined)`
		// is a no-op — one chain covers the filtered and unfiltered cases.
		return ctx.dbUnit.db
			.select()
			.from(commsMessage)
			.where(and(...where))
			.orderBy(desc(commsMessage.created_at))
			.limit(limit)
			.offset(offset);
	});
