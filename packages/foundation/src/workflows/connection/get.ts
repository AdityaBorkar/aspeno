import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterConnection } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";

export const getConnection = Workflow.name("connection.get")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "READ", resource: "CONNECTION" })
	.handler(async (input, ctx) => {
		const [row] = await ctx.dbUnit.db
			.select()
			.from(masterConnection)
			.where(eq(masterConnection.id, input.id))
			.limit(1);
		if (!row) {
			throw new Error(`Connection with id "${input.id}" not found.`);
		}
		return row;
	});
