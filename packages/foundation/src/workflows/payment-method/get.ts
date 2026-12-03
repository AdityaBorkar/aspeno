import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterPaymentMethod } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";

export const getPaymentMethod = Workflow.name("payment-method.get")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "READ", resource: "PAYMENT_METHOD" })
	.handler(async (input, ctx) => {
		const [row] = await ctx.dbUnit.db
			.select()
			.from(masterPaymentMethod)
			.where(eq(masterPaymentMethod.id, input.id))
			.limit(1);
		if (!row) {
			throw new Error(`Payment method with id "${input.id}" not found.`);
		}
		return row;
	});
