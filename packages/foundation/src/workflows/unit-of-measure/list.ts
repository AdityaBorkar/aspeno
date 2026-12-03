import { and, asc, eq, ilike, or } from "drizzle-orm";

import { masterUnitOfMeasure } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { toLikeTerm } from "#/lib/utils";
import { ListUnitsOfMeasureSchema } from "#/types";

export const listUnitsOfMeasure = Workflow.name("unit-of-measure.list")
	.input(ListUnitsOfMeasureSchema)
	.auth({ action: "READ", resource: "UNIT_OF_MEASURE" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const { filters } = input;
			const term = toLikeTerm(filters.search);
			const searchFilter = term
				? or(
						ilike(masterUnitOfMeasure.code, term),
						ilike(masterUnitOfMeasure.name, term),
						ilike(masterUnitOfMeasure.symbol, term),
					)
				: undefined;
			return ctx.dbUnit.db
				.select()
				.from(masterUnitOfMeasure)
				.where(
					and(
						filters.category !== undefined
							? eq(masterUnitOfMeasure.category, filters.category)
							: undefined,
						filters.isActive !== undefined
							? eq(masterUnitOfMeasure.is_active, filters.isActive)
							: undefined,
						filters.status !== undefined
							? eq(masterUnitOfMeasure.status, filters.status)
							: undefined,
						searchFilter,
					),
				)
				.orderBy(asc(masterUnitOfMeasure.category), asc(masterUnitOfMeasure.code))
				.limit(input.limit ?? filters.limit ?? 100)
				.offset(input.offset ?? filters.offset ?? 0);
		}),
	);
