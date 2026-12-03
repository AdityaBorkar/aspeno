import { z } from "zod";

import { Workflow } from "#/definitions/workflow";
import { SlugSchema } from "#/types";
import { getOrganizationBySlug } from "#/workflows/organization/get-by-slug";

/**
 * Resolve an organization slug to its isolated tenant database name for
 * middleware routing. Public: actor-less runs (no session) bypass `.auth()`
 * per the engine, while actor runs still require `organization:read`.
 */
export const resolveOrganizationDatabase = Workflow.name("organization.resolve-database")
	.input(z.object({ slug: SlugSchema }))
	.auth({ action: "READ", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		const organization = await ctx.runWorkflow(getOrganizationBySlug, input);
		if (!organization) {
			throw new Error(`Organization with slug "${input.slug}" not found.`);
		}
		const databaseName = await ctx.dbUnit.resolveDatabaseName(organization.id);
		return { databaseName };
	});
