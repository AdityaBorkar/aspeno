import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { commsProvider } from "#/server/comms/db-schemas";
import { ListProvidersSchema } from "#/server/comms/schemas/provider";
import { listPagination } from "#/server/comms/workflow-steps/lists";
import { Workflow } from "#/server/workflows";

const ListInputSchema = z.object({ input: ListProvidersSchema });
export const listProviders = Workflow.name("comms.provider.list")
	.input(ListInputSchema)
	.handler(async ({ input }, ctx) => {
		const { filters } = input;
		const where = [];
		if (filters?.kind) {
			where.push(eq(commsProvider.kind, filters.kind));
		}
		if (filters?.isActive !== undefined) {
			where.push(eq(commsProvider.is_active, filters.isActive));
		}
		const { limit, offset } = listPagination(filters ?? undefined);
		// `and()` with no conditions returns undefined, and `.where(undefined)`
		// is a no-op — one chain covers the filtered and unfiltered cases.
		return ctx.dbUnit.db
			.select()
			.from(commsProvider)
			.where(and(...where))
			.orderBy(desc(commsProvider.created_at))
			.limit(limit)
			.offset(offset);
	});
