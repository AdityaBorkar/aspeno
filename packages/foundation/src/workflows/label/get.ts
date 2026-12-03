import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterLabel } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";

export const getLabel = Workflow.name("label.get")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "READ", resource: "LABEL" })
	.handler(async (input, ctx) => {
		const [row] = await ctx.dbUnit.db
			.select()
			.from(masterLabel)
			.where(eq(masterLabel.id, input.id))
			.limit(1);
		if (!row) {
			throw new Error(`Label with id "${input.id}" not found.`);
		}
		return row;
	});
