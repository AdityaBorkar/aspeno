import { and, asc, eq, ilike, or } from "drizzle-orm";

import { masterAddress } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { escapeLikeTerm } from "#/lib/utils";
import { ListAddressesSchema } from "#/types";

export const listAddresses = Workflow.name("address.list")
	.input(ListAddressesSchema)
	.auth({ action: "READ", resource: "ADDRESS" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const { filters } = input;
			const search = filters.search?.trim();
			const scopeFilter =
				input.entityType !== undefined && input.entityId !== undefined
					? and(
							eq(masterAddress.entity_type, input.entityType),
							eq(masterAddress.entity_id, input.entityId),
						)
					: input.entityType !== undefined
						? eq(masterAddress.entity_type, input.entityType)
						: undefined;
			const countryFilter =
				filters.country !== undefined
					? eq(masterAddress.country, filters.country.toUpperCase())
					: undefined;
			const searchFilter = search
				? (() => {
						const term = `%${escapeLikeTerm(search)}%`;
						return or(
							ilike(masterAddress.line1, term),
							ilike(masterAddress.city, term),
							ilike(masterAddress.label, term),
							ilike(masterAddress.postal_code, term),
						);
					})()
				: undefined;
			return ctx.dbUnit.db
				.select()
				.from(masterAddress)
				.where(and(scopeFilter, countryFilter, searchFilter))
				.orderBy(asc(masterAddress.country), asc(masterAddress.id))
				.limit(filters.limit ?? 50)
				.offset(filters.offset ?? 0);
		}),
	);
