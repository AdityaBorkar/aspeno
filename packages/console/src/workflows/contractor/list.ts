import { asc, ilike, or } from "drizzle-orm";
import { z } from "zod";

import { contractor } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { escapeLikeTerm } from "#/lib/utils";
import { ContractorFiltersSchema } from "#/types";

export const listContractors = Workflow.name("contractor.list")
	.input(
		z.object({
			filters: ContractorFiltersSchema,
		}),
	)
	.auth({ action: "READ", resource: "CONTRACTOR" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const parsed = input.filters;
			const search = parsed.search?.trim();
			const whereClause = search
				? (() => {
						const term = `%${escapeLikeTerm(search)}%`;
						return or(
							ilike(contractor.name, term),
							ilike(contractor.email, term),
							ilike(contractor.company, term),
						);
					})()
				: undefined;
			return ctx.dbUnit.db
				.select({
					company: contractor.company,
					createdAt: contractor.created_at,
					email: contractor.email,
					id: contractor.id,
					name: contractor.name,
					notes: contractor.notes,
					phone: contractor.phone,
					updatedAt: contractor.updated_at,
				})
				.from(contractor)
				.where(whereClause)
				.orderBy(asc(contractor.name))
				.limit(parsed.limit)
				.offset(parsed.offset);
		}),
	);
