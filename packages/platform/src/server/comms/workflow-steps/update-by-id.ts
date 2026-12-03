import { eq } from "drizzle-orm";
import type { InferInsertModel, InferSelectModel } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";

import type { WorkflowContext } from "#/server/workflows";

/**
 * One helper for every `update ... returning()` + not-found block. Callers
 * pass the full patch (including `updated_at`); the where/returning/throw
 * boilerplate lives here exactly once.
 */
export async function updateReturningOrThrow<TTable extends PgTable & { id: AnyPgColumn }>(
	ctx: WorkflowContext,
	table: TTable,
	id: string,
	patch: Partial<InferInsertModel<TTable>>,
	noun: string,
): Promise<InferSelectModel<TTable>> {
	const rows = await ctx.dbUnit.db.update(table).set(patch).where(eq(table.id, id)).returning();
	// SAFETY: `returning()` selects the table's own rows; the generic builder
	// type does not resolve to an array, so narrow it once here.
	const [updated] = rows as unknown as InferSelectModel<TTable>[];
	if (!updated) {
		throw new Error(`${noun} with id "${id}" not found.`);
	}
	return updated;
}
