import { members, users } from "@aspen-os/platform/server/db-schemas";
import { and, eq } from "drizzle-orm";

import { Workflow } from "#/definitions/workflow";
import { toOrganizationMemberDto } from "#/lib/organization-member";
import { UpdateOrganizationMemberSchema } from "#/schemas/organization-member";

const memberSelect = {
	createdAt: members.createdAt,
	email: users.email,
	id: members.id,
	name: users.name,
	role: members.role,
	userId: members.userId,
};

export const updateOrganizationMember = Workflow.name("organization.member.update")
	.input(UpdateOrganizationMemberSchema)
	.auth({ action: "UPDATE", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		const { organizationId, userId, role } = input;
		const readMember = async () => {
			const [row] = await ctx.dbUnit.db
				.select(memberSelect)
				.from(members)
				.innerJoin(users, eq(members.userId, users.id))
				.where(and(eq(members.organizationId, organizationId), eq(members.userId, userId)))
				.limit(1);
			if (!row) {
				throw new Error("User not found in this organization");
			}
			return toOrganizationMemberDto(row);
		};
		const current = await ctx.step.run("fetch-current", readMember);
		if (current.role === role) {
			return current;
		}
		await ctx.step.run("update-member-role", async () => {
			await ctx.dbUnit.db
				.update(members)
				.set({ role })
				.where(and(eq(members.organizationId, organizationId), eq(members.userId, userId)));
		});
		const member = await ctx.step.run("fetch-updated", readMember);
		await ctx.notify({
			action: "UPDATED",
			diffData: { role },
			entityId: member.id,
			entityType: "ORGANIZATION_MEMBER",
			newData: member,
			prevData: null,
		});
		return member;
	});
