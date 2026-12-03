import { desc, eq } from "drizzle-orm";
import { z } from "zod";

import { masterUomAlias, masterUomVersion, masterUnitOfMeasure } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";

export const getUnitOfMeasure = Workflow.name("unit-of-measure.get")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "READ", resource: "UNIT_OF_MEASURE" })
	.handler(async (input, ctx) => {
		const [unit] = await ctx.dbUnit.db
			.select()
			.from(masterUnitOfMeasure)
			.where(eq(masterUnitOfMeasure.id, input.id))
			.limit(1);
		if (!unit) {
			throw new Error(`Unit of measure with id "${input.id}" not found.`);
		}
		const versions = await ctx.step.run("fetch-versions", async () =>
			ctx.dbUnit.db
				.select()
				.from(masterUomVersion)
				.where(eq(masterUomVersion.uom_id, input.id))
				.orderBy(desc(masterUomVersion.effective_from), desc(masterUomVersion.created_at))
				.limit(100),
		);
		const aliases = await ctx.step.run("fetch-aliases", async () =>
			ctx.dbUnit.db
				.select()
				.from(masterUomAlias)
				.where(eq(masterUomAlias.uom_id, input.id))
				.limit(50),
		);
		return { aliases, unit, versions };
	});
