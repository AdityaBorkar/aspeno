import { organizations } from "@aspen-os/platform/server/db-schemas";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { organizationCompanion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";
import { organizationProjection } from "#/workflows/utils";

export const getOrganization = Workflow.name("organization.get")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "READ", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		const [row] = await ctx.dbUnit.db
			.select(organizationProjection)
			.from(organizations)
			.innerJoin(organizationCompanion, eq(organizationCompanion.id, organizations.id))
			.where(eq(organizations.id, input.id))
			.limit(1);
		if (!row) {
			throw new Error(`Organization with id "${input.id}" not found.`);
		}
		return row;
	});
