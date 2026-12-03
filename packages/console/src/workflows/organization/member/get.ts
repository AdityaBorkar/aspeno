import { members, users } from "@aspen-os/platform/server/db-schemas";
import { and, eq } from "drizzle-orm";

import { Workflow } from "#/definitions/workflow";
import { toOrganizationMemberDto } from "#/lib/organization-member";
import { OrganizationMemberKeySchema } from "#/schemas/organization-member";

export const getOrganizationMember = Workflow.name("organization.member.get")
	.input(OrganizationMemberKeySchema)
	.auth({ action: "READ", resource: "ORGANIZATION" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const [row] = await ctx.dbUnit.db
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
				.where(
					and(eq(members.organizationId, input.organizationId), eq(members.userId, input.userId)),
				)
				.limit(1);
			if (!row) {
				throw new Error("User not found in this organization");
			}
			return toOrganizationMemberDto(row);
		}),
	);
