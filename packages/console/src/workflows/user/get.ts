import { users } from "@aspen-os/platform/server/db-schemas";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";

export const getUser = Workflow.name("user.get")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "READ", resource: "USER" })
	.handler(async (input, ctx) => {
		const [result] = await ctx.dbUnit.db
			.select({
				createdAt: users.createdAt,
				email: users.email,
				id: users.id,
				name: users.name,
				updatedAt: users.updatedAt,
			})
			.from(users)
			.where(eq(users.id, input.id))
			.limit(1);
		if (!result) {
			throw new Error(`User with id "${input.id}" not found.`);
		}
		return result;
	});
