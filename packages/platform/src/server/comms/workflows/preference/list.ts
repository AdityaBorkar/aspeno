import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { commsPreference } from "#/server/comms/db-schemas";
import { ListPreferencesSchema } from "#/server/comms/schemas/preference";
import { listPagination } from "#/server/comms/workflow-steps/lists";
import { Workflow } from "#/server/workflows";

const ListInputSchema = z.object({ input: ListPreferencesSchema });
export const listPreferences = Workflow.name("comms.preference.list")
	.input(ListInputSchema)
	.handler(async ({ input }, ctx) => {
		const { filters } = input;
		const where = [];
		if (filters?.userId) {
			where.push(eq(commsPreference.user_id, filters.userId));
		}
		if (filters?.type) {
			where.push(eq(commsPreference.type, filters.type));
		}
		if (filters?.channelType) {
			where.push(eq(commsPreference.channel_type, filters.channelType));
		}
		const { limit, offset } = listPagination(filters ?? undefined);
		// `and()` with no conditions returns undefined, and `.where(undefined)`
		// is a no-op — one chain covers the filtered and unfiltered cases.
		return ctx.dbUnit.db
			.select()
			.from(commsPreference)
			.where(and(...where))
			.orderBy(desc(commsPreference.created_at))
			.limit(limit)
			.offset(offset);
	});
