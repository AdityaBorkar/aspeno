import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterPaymentMethod } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { IdSchema } from "#/types";
import { getPaymentMethod } from "#/workflows/payment-method/get";

export const activatePaymentMethod = Workflow.name("payment-method.activate")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "ACTIVATE", resource: "PAYMENT_METHOD" })
	.handler(async (input, ctx) => {
		const current = await ctx.runWorkflow(getPaymentMethod, { id: input.id });
		if (current.is_active) {
			return current;
		}
		await ctx.step.run("activate-payment-method", async () => {
			await ctx.dbUnit.db
				.update(masterPaymentMethod)
				.set({ is_active: true, updated_at: new Date() })
				.where(eq(masterPaymentMethod.id, input.id));
		});
		const result = await ctx.runWorkflow(
			getPaymentMethod,
			{ id: input.id },
			{ stepName: "fetch-updated" },
		);
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: { is_active: true },
			entityId: input.id,
			entityType: "PAYMENT_METHOD",
			newData: result,
			prevData: current,
		});
		return result;
	});
