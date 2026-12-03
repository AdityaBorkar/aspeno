import { and, asc, eq, ilike, or } from "drizzle-orm";

import { masterEntity } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { toLikeTerm } from "#/lib/utils";
import { ListEntitiesSchema } from "#/types";

export const listEntities = Workflow.name("entity.list")
	.input(ListEntitiesSchema)
	.auth({ action: "READ", resource: "ENTITY" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const { filters } = input;
			const term = toLikeTerm(filters.search);
			const searchFilter = term
				? or(
						ilike(masterEntity.name, term),
						ilike(masterEntity.code, term),
						ilike(masterEntity.registration_number, term),
					)
				: undefined;
			return ctx.dbUnit.db
				.select()
				.from(masterEntity)
				.where(
					and(
						filters.type !== undefined ? eq(masterEntity.type, filters.type) : undefined,
						filters.status !== undefined ? eq(masterEntity.status, filters.status) : undefined,
						filters.organizationId !== undefined
							? eq(masterEntity.organization_id, filters.organizationId)
							: undefined,
						searchFilter,
					),
				)
				.orderBy(asc(masterEntity.name), asc(masterEntity.id))
				.limit(filters.limit ?? 50)
				.offset(filters.offset ?? 0);
		}),
	);
