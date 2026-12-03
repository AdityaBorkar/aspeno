import { z } from "zod";

import { orgBranch } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { buildOrgBranchTree } from "#/workflows/org-branch/utils";

export const getOrgBranchTree = Workflow.name("org-branch.tree")
	.input(z.object({}))
	.auth({ action: "READ", resource: "ORG_BRANCH" })
	.handler(async (_input, ctx) =>
		ctx.step.run("query", async () => {
			const allBranches = await ctx.dbUnit.db
				.select({
					id: orgBranch.id,
					name: orgBranch.name,
					parentOrgBranch: orgBranch.parent_org_branch,
				})
				.from(orgBranch);
			return buildOrgBranchTree(allBranches);
		}),
	);
