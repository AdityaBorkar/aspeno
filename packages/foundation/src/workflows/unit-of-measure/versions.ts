import { desc, eq } from "drizzle-orm";
import { z } from "zod";

import { masterUomVersion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";

export const listUnitOfMeasureVersions = Workflow.name("unit-of-measure.versions")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "READ", resource: "UNIT_OF_MEASURE" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () =>
			ctx.dbUnit.db
				.select()
				.from(masterUomVersion)
				.where(eq(masterUomVersion.uom_id, input.id))
				.orderBy(desc(masterUomVersion.effective_from), desc(masterUomVersion.created_at))
				.limit(100),
		),
	);
