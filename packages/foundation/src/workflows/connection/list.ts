import { and, asc, eq, ilike, or } from "drizzle-orm";

import { masterConnection } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { toLikeTerm } from "#/lib/utils";
import { ListConnectionsSchema } from "#/types";

export const listConnections = Workflow.name("connection.list")
	.input(ListConnectionsSchema)
	.auth({ action: "READ", resource: "CONNECTION" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const { filters } = input;
			const term = toLikeTerm(filters.search);
			const searchFilter = term
				? or(
						ilike(masterConnection.name, term),
						ilike(masterConnection.base_url, term),
						ilike(masterConnection.description, term),
					)
				: undefined;
			return ctx.dbUnit.db
				.select()
				.from(masterConnection)
				.where(
					and(
						eq(masterConnection.entity_type, input.entityType),
						eq(masterConnection.entity_id, input.entityId),
						filters.type !== undefined ? eq(masterConnection.type, filters.type) : undefined,
						filters.status !== undefined ? eq(masterConnection.status, filters.status) : undefined,
						searchFilter,
					),
				)
				.orderBy(asc(masterConnection.name), asc(masterConnection.id))
				.limit(filters.limit ?? 50)
				.offset(filters.offset ?? 0);
		}),
	);
