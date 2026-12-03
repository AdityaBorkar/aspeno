import { eq } from "drizzle-orm";
import type { InferSelectModel } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import { z } from "zod";

import { IdSchema } from "#/server/comms/schemas/utils";
import { WorkflowStep } from "#/server/workflows";

export const IdInputSchema = z.object({ id: IdSchema });
/**
 * One factory for every `fetch-*` step. The five fetch files remain as thin
 * call sites so existing imports keep working, but the query + not-found
 * logic lives here exactly once.
 */
export function makeFetchStep<
	TTable extends PgTable & {
		id: AnyPgColumn;
	},
>(
	table: TTable,
	stepName: string,
	noun: string,
): WorkflowStep<
	{
		id: string;
	},
	InferSelectModel<TTable>
> {
	// SAFETY: the generic table is a concrete drizzle PgTable at every call site,
	// so widening only satisfies the `from()` conditional-table check.
	const source: PgTable = table;
	return WorkflowStep.name(stepName)
		.input(IdInputSchema)
		.handler(async (input, ctx) => {
			const [row] = await ctx.dbUnit.db
				.select()
				.from(source)
				.where(eq(table.id, input.id))
				.limit(1);
			if (!row) {
				throw new Error(`${noun} with id "${input.id}" not found.`);
			}
			// SAFETY: `source` aliases `table`, so the selected row is the table's row type.
			return row as InferSelectModel<TTable>;
		});
}
