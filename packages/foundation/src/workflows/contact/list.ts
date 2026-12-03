import { and, asc, eq, ilike, or } from "drizzle-orm";

import { masterContact } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { escapeLikeTerm } from "#/lib/utils";
import { ListContactsSchema } from "#/types";

export const listContacts = Workflow.name("contact.list")
	.input(ListContactsSchema)
	.auth({ action: "READ", resource: "CONTACT" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const { filters } = input;
			const search = filters.search?.trim();
			const scopeFilter =
				input.entityType !== undefined && input.entityId !== undefined
					? and(
							eq(masterContact.entity_type, input.entityType),
							eq(masterContact.entity_id, input.entityId),
						)
					: undefined;
			const isRemoved = filters.isRemoved ?? false;
			const searchFilter = search
				? (() => {
						const term = `%${escapeLikeTerm(search)}%`;
						return or(
							ilike(masterContact.name, term),
							ilike(masterContact.email, term),
							ilike(masterContact.company, term),
							ilike(masterContact.phone, term),
						);
					})()
				: undefined;
			return ctx.dbUnit.db
				.select()
				.from(masterContact)
				.where(
					and(
						scopeFilter,
						eq(masterContact.is_removed, isRemoved),
						filters.type !== undefined ? eq(masterContact.type, filters.type) : undefined,
						searchFilter,
					),
				)
				.orderBy(asc(masterContact.name), asc(masterContact.id))
				.limit(filters.limit ?? 50)
				.offset(filters.offset ?? 0);
		}),
	);
