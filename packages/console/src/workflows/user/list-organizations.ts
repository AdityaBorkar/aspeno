import { members, organizations } from "@aspen-os/platform/server/db-schemas";
import { asc, eq } from "drizzle-orm";

import { Workflow } from "#/definitions/workflow";
import { UserOrganizationFiltersSchema } from "#/schemas/organization-member";

/**
 * Organizations a user belongs to, for the authenticated organization picker.
 * Scoped by `userId` from the session; no headers required.
 */
export const listUserOrganizations = Workflow.name("user.list-organizations")
	.input(UserOrganizationFiltersSchema)
	.auth({ action: "READ", resource: "ORGANIZATION" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () =>
			ctx.dbUnit.db
				.select({
					id: organizations.id,
					logo: organizations.logo,
					name: organizations.name,
					slug: organizations.slug,
				})
				.from(members)
				.innerJoin(organizations, eq(members.organizationId, organizations.id))
				.where(eq(members.userId, input.userId))
				.orderBy(asc(organizations.name))
				.limit(input.limit)
				.offset(input.offset),
		),
	);
