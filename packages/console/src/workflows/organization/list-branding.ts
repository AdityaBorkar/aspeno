import { organizations } from "@aspen-os/platform/server/db-schemas";
import { asc } from "drizzle-orm";
import { z } from "zod";

import { Workflow } from "#/definitions/workflow";
import { LimitSchema, OffsetSchema } from "#/types";

/**
 * Public branding list of organizations, for the login page and organization
 * picker. Public: actor-less runs (no session) bypass `.auth()` per the
 * engine, while actor runs still require `organization:read`.
 */
export const listOrganizationBranding = Workflow.name("organization.list-branding")
	.input(z.object({ limit: LimitSchema, offset: OffsetSchema }))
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
				.from(organizations)
				.orderBy(asc(organizations.name))
				.limit(input.limit)
				.offset(input.offset),
		),
	);
