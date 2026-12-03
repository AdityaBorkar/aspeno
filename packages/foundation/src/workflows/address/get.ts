import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterAddress } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";

export const getAddress = Workflow.name("address.get")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "READ", resource: "ADDRESS" })
	.handler(async (input, ctx) => {
		const [row] = await ctx.dbUnit.db
			.select()
			.from(masterAddress)
			.where(eq(masterAddress.id, input.id))
			.limit(1);
		if (!row) {
			throw new Error(`Address with id "${input.id}" not found.`);
		}
		return row;
	});
