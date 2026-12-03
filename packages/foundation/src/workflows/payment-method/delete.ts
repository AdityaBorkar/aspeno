import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterPaymentMethod } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { IdSchema } from "#/types";
import { getPaymentMethod } from "#/workflows/payment-method/get";

export const deletePaymentMethod = Workflow.name("payment-method.delete")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "DELETE", resource: "PAYMENT_METHOD" })
	.handler(async (input, ctx) => {
		const { id } = input;
		const current = await ctx.runWorkflow(getPaymentMethod, { id });
		await ctx.step.run("delete-payment-method", async () => {
			await ctx.dbUnit.db.delete(masterPaymentMethod).where(eq(masterPaymentMethod.id, id));
		});
		await writeAuditAndNotify(ctx, {
			action: "DELETED",
			entityId: id,
			entityType: "PAYMENT_METHOD",
			newData: null,
			prevData: current,
		});
		return { id };
	});
