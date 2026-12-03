import { organizations } from "@aspen-os/platform/server/db-schemas";
import { and, asc, eq, ilike, or } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { z } from "zod";

import { organizationCompanion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { escapeLikeTerm } from "#/lib/utils";
import { OrganizationFiltersSchema } from "#/types";
import { organizationProjection } from "#/workflows/utils";

export const listOrganizations = Workflow.name("organization.list")
	.input(
		z.object({
			filters: OrganizationFiltersSchema,
		}),
	)
	.auth({ action: "READ", resource: "ORGANIZATION" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const parsed = input.filters;
			const conditions: SQL[] = [];
			if (parsed.status) {
				conditions.push(eq(organizationCompanion.status, parsed.status));
			}
			if (parsed.contractorId) {
				conditions.push(eq(organizationCompanion.contractor_id, parsed.contractorId));
			}
			if (parsed.plan) {
				conditions.push(eq(organizationCompanion.plan, parsed.plan));
			}
			if (parsed.search) {
				const term = `%${escapeLikeTerm(parsed.search)}%`;
				const searchCondition = or(
					ilike(organizations.name, term),
					ilike(organizations.slug, term),
				);
				if (searchCondition) {
					conditions.push(searchCondition);
				}
			}
			const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
			return ctx.dbUnit.db
				.select(organizationProjection)
				.from(organizations)
				.leftJoin(organizationCompanion, eq(organizationCompanion.id, organizations.id))
				.where(whereClause)
				.orderBy(asc(organizations.name))
				.limit(parsed.limit)
				.offset(parsed.offset);
		}),
	);
