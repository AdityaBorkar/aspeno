import { organizations } from "@aspen-os/platform/server/db-schemas";
import { eq } from "drizzle-orm";

import { Workflow } from "#/definitions/workflow";
import { getFileSignedUrl } from "#/lib/file-storage";
import { LogoUrlSchema } from "#/schemas/logo";

/**
 * Resolve a signed display URL for an organization logo.
 *
 * Reads the Storage reference from `organization.logo` and mints a short-lived
 * GET URL. Returns `{ key: null, url: null }` when no logo is set.
 */
export const getOrganizationLogoUrl = Workflow.name("organization.logo.get-url")
	.input(LogoUrlSchema)
	.auth({ action: "READ", resource: "ORGANIZATION" })
	.handler(async (input, ctx) =>
		ctx.step.run("resolve-url", async () => {
			const [row] = await ctx.dbUnit.db
				.select({ logo: organizations.logo })
				.from(organizations)
				.where(eq(organizations.id, input.id))
				.limit(1);
			if (!row) {
				throw new Error(`Organization with id "${input.id}" not found.`);
			}
			if (!row.logo) {
				return { key: null, url: null };
			}
			const url = await getFileSignedUrl(ctx.storage, row.logo, input.expiresIn ?? 3600);
			return { key: row.logo, url };
		}),
	);
