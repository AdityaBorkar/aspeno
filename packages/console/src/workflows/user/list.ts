import { users } from "@aspen-os/platform/server/db-schemas";
import { asc } from "drizzle-orm";
import { z } from "zod";

import { Workflow } from "#/definitions/workflow";
import { UserFiltersSchema } from "#/types";

export const listUsers = Workflow.name("user.list")
	.input(
		z.object({
			filters: UserFiltersSchema,
		}),
	)
	.auth({ action: "READ", resource: "USER" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const parsed = input.filters;
			return ctx.dbUnit.db
				.select({
					createdAt: users.createdAt,
					email: users.email,
					id: users.id,
					name: users.name,
					updatedAt: users.updatedAt,
				})
				.from(users)
				.orderBy(asc(users.name))
				.limit(parsed.limit)
				.offset(parsed.offset);
		}),
	);
