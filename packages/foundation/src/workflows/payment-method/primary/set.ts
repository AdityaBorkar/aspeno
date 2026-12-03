import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterPaymentMethod } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { IdSchema } from "#/types";
import { getPaymentMethod } from "#/workflows/payment-method/get";
import { unsetPrimaryPaymentMethods } from "#/workflows/utils";

export const setPrimaryPaymentMethod = Workflow.name("payment-method.set-primary")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "SET_PRIMARY", resource: "PAYMENT_METHOD" })
	.handler(async (input, ctx) => {
		const current = await ctx.runWorkflow(getPaymentMethod, { id: input.id });
		await ctx.step.run("unset-primary", () =>
			unsetPrimaryPaymentMethods({
				db: ctx.dbUnit.db,
				direction: current.direction,
				entityId: current.entity_id,
				entityType: current.entity_type,
			}),
		);
		await ctx.step.run("set-primary", async () => {
			await ctx.dbUnit.db
				.update(masterPaymentMethod)
				.set({ is_primary: true, updated_at: new Date() })
				.where(eq(masterPaymentMethod.id, input.id));
		});
		const result = await ctx.runWorkflow(
			getPaymentMethod,
			{ id: input.id },
			{ stepName: "fetch-updated" },
		);
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: { is_primary: true },
			entityId: input.id,
			entityType: "PAYMENT_METHOD",
			newData: result,
			prevData: current,
		});
		return result;
	});
