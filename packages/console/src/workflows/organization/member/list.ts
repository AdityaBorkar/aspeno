import { members, users } from "@aspen-os/platform/server/db-schemas";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import { Workflow } from "#/definitions/workflow";
import { toOrganizationMemberDto } from "#/lib/organization-member";
import { OrganizationMemberFiltersSchema } from "#/schemas/organization-member";

export const listOrganizationMembers = Workflow.name("organization.member.list")
	.input(
		z.object({
			filters: OrganizationMemberFiltersSchema,
		}),
	)
	.auth({ action: "READ", resource: "ORGANIZATION" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const parsed = input.filters ?? {};
			const rows = await ctx.dbUnit.db
				.select({
					createdAt: members.createdAt,
					email: users.email,
					id: members.id,
					name: users.name,
					role: members.role,
					userId: members.userId,
				})
				.from(members)
				.innerJoin(users, eq(members.userId, users.id))
				.where(eq(members.organizationId, parsed.organizationId))
				.orderBy(asc(users.name))
				.limit(parsed.limit)
				.offset(parsed.offset);
			return rows.map(toOrganizationMemberDto);
		}),
	);
