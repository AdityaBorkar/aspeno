import { members } from "@aspen-os/platform/server/db-schemas";
import { and, eq } from "drizzle-orm";

import { Workflow } from "#/definitions/workflow";
import { OrganizationMemberKeySchema } from "#/schemas/organization-member";

export const removeOrganizationMember = Workflow.name("organization.member.remove")
	.input(OrganizationMemberKeySchema)
	.auth({ action: "UPDATE", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		const { organizationId, userId } = input;
		const [current] = await ctx.step.run("fetch-current", async () =>
			ctx.dbUnit.db
				.select({ id: members.id, userId: members.userId })
				.from(members)
				.where(and(eq(members.organizationId, organizationId), eq(members.userId, userId)))
				.limit(1),
		);
		if (!current) {
			throw new Error("User not found in this organization");
		}
		await ctx.step.run("remove-member", async () => {
			await ctx.dbUnit.db
				.delete(members)
				.where(and(eq(members.organizationId, organizationId), eq(members.userId, userId)));
		});
		await ctx.notify({
			action: "DELETED",
			entityId: current.id,
			entityType: "ORGANIZATION_MEMBER",
			newData: null,
			prevData: { organizationId, userId },
		});
		return { id: current.id };
	});
