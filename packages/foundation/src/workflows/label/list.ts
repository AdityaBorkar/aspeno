import { and, asc, eq, ilike, isNull } from "drizzle-orm";

import { masterLabel } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { escapeLikeTerm } from "#/lib/utils";
import { ListLabelsSchema } from "#/types";

export const listLabels = Workflow.name("label.list")
	.input(ListLabelsSchema)
	.auth({ action: "READ", resource: "LABEL" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const { filters } = input;
			const search = filters.search?.trim();
			const scopeId = input.scopeId ?? filters.scopeId ?? undefined;
			const scopeType = input.scopeType ?? filters.scopeType ?? undefined;
			const includeGlobal = input.includeGlobal ?? true;
			const scopeFilter =
				scopeType !== undefined && scopeId !== undefined
					? and(eq(masterLabel.scope_type, scopeType), eq(masterLabel.scope_id, scopeId))
					: includeGlobal
						? and(isNull(masterLabel.scope_type), isNull(masterLabel.scope_id))
						: undefined;
			const searchFilter = search
				? ilike(masterLabel.name, `%${escapeLikeTerm(search)}%`)
				: undefined;
			return ctx.dbUnit.db
				.select()
				.from(masterLabel)
				.where(and(scopeFilter, searchFilter))
				.orderBy(asc(masterLabel.name), asc(masterLabel.id))
				.limit(input.limit ?? filters.limit ?? 50)
				.offset(input.offset ?? filters.offset ?? 0);
		}),
	);
