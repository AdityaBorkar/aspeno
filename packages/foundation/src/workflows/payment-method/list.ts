import { and, asc, desc, eq, ilike, or } from "drizzle-orm";

import { masterPaymentMethod } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { toLikeTerm } from "#/lib/utils";
import { ListPaymentMethodsSchema } from "#/types";

export const listPaymentMethods = Workflow.name("payment-method.list")
	.input(ListPaymentMethodsSchema)
	.auth({ action: "READ", resource: "PAYMENT_METHOD" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () => {
			const { filters } = input;
			const term = toLikeTerm(filters.search);
			const searchFilter = term
				? or(ilike(masterPaymentMethod.name, term), ilike(masterPaymentMethod.code, term))
				: undefined;
			return ctx.dbUnit.db
				.select()
				.from(masterPaymentMethod)
				.where(
					and(
						eq(masterPaymentMethod.entity_type, input.entityType),
						eq(masterPaymentMethod.entity_id, input.entityId),
						filters.direction !== undefined
							? eq(masterPaymentMethod.direction, filters.direction)
							: undefined,
						filters.status !== undefined
							? eq(masterPaymentMethod.status, filters.status)
							: undefined,
						filters.type !== undefined ? eq(masterPaymentMethod.type, filters.type) : undefined,
						searchFilter,
					),
				)
				.orderBy(desc(masterPaymentMethod.created_at), asc(masterPaymentMethod.id))
				.limit(filters.limit ?? 50)
				.offset(filters.offset ?? 0);
		}),
	);
