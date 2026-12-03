import { organizations } from "@aspen-os/platform/server/db-schemas";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import { organizationCompanion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { requireContractor } from "#/lib/require-contractor";
import { IdSchema, LimitSchema, OffsetSchema } from "#/types";
import { organizationProjection } from "#/workflows/utils";

/**
 * Organizations assigned to a contractor. It checks `organization:read`.
 */
export const listOrganizationsByContractor = Workflow.name("organization.list-by-contractor")
	.input(
		z.object({
			contractorId: IdSchema,
			limit: LimitSchema,
			offset: OffsetSchema,
		}),
	)
	.auth({ action: "READ", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		const { contractorId } = input;
		await requireContractor(ctx, contractorId);
		return ctx.step.run("query", async () =>
			ctx.dbUnit.db
				.select(organizationProjection)
				.from(organizationCompanion)
				.innerJoin(organizations, eq(organizations.id, organizationCompanion.id))
				.where(eq(organizationCompanion.contractor_id, contractorId))
				.orderBy(asc(organizationCompanion.id))
				.limit(input.limit)
				.offset(input.offset),
		);
	});
