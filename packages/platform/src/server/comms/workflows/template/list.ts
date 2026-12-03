import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { commsTemplate } from "#/server/comms/db-schemas";
import { ListTemplatesSchema } from "#/server/comms/schemas/template";
import { listPagination } from "#/server/comms/workflow-steps/lists";
import { Workflow } from "#/server/workflows";

const ListInputSchema = z.object({ input: ListTemplatesSchema });
export const listTemplates = Workflow.name("comms.template.list")
	.input(ListInputSchema)
	.handler(async ({ input }, ctx) => {
		const { filters } = input;
		const where = [];
		if (filters?.channelType) {
			where.push(eq(commsTemplate.channel_type, filters.channelType));
		}
		if (filters?.name) {
			where.push(eq(commsTemplate.name, filters.name));
		}
		if (filters?.isActive !== undefined) {
			where.push(eq(commsTemplate.is_active, filters.isActive));
		}
		const { limit, offset } = listPagination(filters ?? undefined);
		// `and()` with no conditions returns undefined, and `.where(undefined)`
		// is a no-op — one chain covers the filtered and unfiltered cases.
		return ctx.dbUnit.db
			.select()
			.from(commsTemplate)
			.where(and(...where))
			.orderBy(desc(commsTemplate.created_at))
			.limit(limit)
			.offset(offset);
	});
