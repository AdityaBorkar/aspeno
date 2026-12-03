import { organizations } from "@aspen-os/platform/server/db-schemas";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { organizationCompanion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { SlugSchema } from "#/types";
import { organizationProjection } from "#/workflows/utils";

/**
 * Full organization read by slug with a left-joined companion, returning
 * `null` when no organization uses the slug. Companion fields arrive as null
 * for organizations created outside provisioning.
 */
export const getOrganizationBySlug = Workflow.name("organization.get-by-slug")
	.input(z.object({ slug: SlugSchema }))
	.auth({ action: "READ", resource: "ORGANIZATION" })
	.handler(async ({ slug }, ctx) => {
		const [row] = await ctx.dbUnit.db
			.select(organizationProjection)
			.from(organizations)
			.leftJoin(organizationCompanion, eq(organizationCompanion.id, organizations.id))
			.where(eq(organizations.slug, slug))
			.limit(1);
		return row ?? null;
	});
