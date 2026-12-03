import { eq } from "drizzle-orm";
import { z } from "zod";

import { orgBranch } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";

export const getOrgBranch = Workflow.name("org-branch.get")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "READ", resource: "ORG_BRANCH" })
	.handler(async (input, ctx) => {
		const [row] = await ctx.dbUnit.db
			.select()
			.from(orgBranch)
			.where(eq(orgBranch.id, input.id))
			.limit(1);
		if (!row) {
			throw new Error(`Org branch with id "${input.id}" not found.`);
		}
		return row;
	});
