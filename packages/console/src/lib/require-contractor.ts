import type { SchemaMap, WorkflowContext } from "@aspeno/platform/server";
import { eq } from "drizzle-orm";

import { contractor } from "#/definitions/db";

/**
 * Require the contractor profile to exist. Contractors are contact profiles,
 * not login users — this checks the `contractor` table. Use this wherever a
 * contractor id is accepted (organization assignment, contractor-scoped
 * listings).
 */
export async function requireContractor<TSchemas extends SchemaMap>(
	ctx: WorkflowContext<TSchemas>,
	contractorId: string,
): Promise<void> {
	const [row] = await ctx.dbUnit.db
		.select({ id: contractor.id })
		.from(contractor)
		.where(eq(contractor.id, contractorId))
		.limit(1);
	if (!row) {
		throw new Error(`Contractor with id "${contractorId}" not found.`);
	}
}
