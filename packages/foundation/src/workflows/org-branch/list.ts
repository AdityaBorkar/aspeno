import { and, asc, eq, ilike, or } from "drizzle-orm";
import { z } from "zod";

import { orgBranch } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { toLikeTerm } from "#/lib/utils";
import { OrgBranchFiltersSchema } from "#/types";

export const listOrgBranches = Workflow.name("org-branch.list")
	.input(z.object({ filters: OrgBranchFiltersSchema }))
	.auth({ action: "READ", resource: "ORG_BRANCH" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const { filters } = input;
			const term = toLikeTerm(filters.search);
			const searchFilter = term
				? or(ilike(orgBranch.name, term), ilike(orgBranch.code, term))
				: undefined;
			return ctx.dbUnit.db
				.select()
				.from(orgBranch)
				.where(
					and(
						filters.type !== undefined ? eq(orgBranch.type, filters.type) : undefined,
						filters.parentOrgBranch !== undefined
							? eq(orgBranch.parent_org_branch, filters.parentOrgBranch)
							: undefined,
						searchFilter,
					),
				)
				.orderBy(asc(orgBranch.name), asc(orgBranch.id))
				.limit(filters.limit ?? 50)
				.offset(filters.offset ?? 0);
		}),
	);
