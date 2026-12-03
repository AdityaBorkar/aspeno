import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterPaymentMethod } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { assertPaymentMethodTypeFields } from "#/lib/payment-method-rules";
import { stripUndefined } from "#/lib/utils";
import { IdSchema, UpdatePaymentMethodSchema } from "#/types";
import { getPaymentMethod } from "#/workflows/payment-method/get";
import { unsetPrimaryPaymentMethods } from "#/workflows/utils";

export const updatePaymentMethod = Workflow.name("payment-method.update")
	.input(
		z.object({
			id: IdSchema,
			patch: UpdatePaymentMethodSchema,
		}),
	)
	.auth({ action: "UPDATE", resource: "PAYMENT_METHOD" })
	.handler(async (input, ctx) => {
		const { id, patch } = input;
		const current = await ctx.runWorkflow(getPaymentMethod, { id });
		assertPaymentMethodTypeFields({
			accountHolderName:
				patch.accountHolderName !== undefined
					? patch.accountHolderName
					: current.account_holder_name,
			accountNumber:
				patch.accountNumber !== undefined ? patch.accountNumber : current.account_number,
			bankName: patch.bankName !== undefined ? patch.bankName : current.bank_name,
			cardBrand: patch.cardBrand !== undefined ? patch.cardBrand : current.card_brand,
			cardExpiryMonth:
				patch.cardExpiryMonth !== undefined ? patch.cardExpiryMonth : current.card_expiry_month,
			cardExpiryYear:
				patch.cardExpiryYear !== undefined ? patch.cardExpiryYear : current.card_expiry_year,
			cardLast4: patch.cardLast4 !== undefined ? patch.cardLast4 : current.card_last4,
			type: patch.type ?? current.type,
			upiId: patch.upiId !== undefined ? patch.upiId : current.upi_id,
		});
		if (patch.isPrimary === true) {
			await ctx.step.run("unset-primary", () =>
				unsetPrimaryPaymentMethods({
					db: ctx.dbUnit.db,
					direction: patch.direction ?? current.direction,
					entityId: current.entity_id,
					entityType: current.entity_type,
				}),
			);
		}
		const data = stripUndefined({
			account_holder_name: patch.accountHolderName,
			account_number: patch.accountNumber,
			account_type: patch.accountType,
			bank_name: patch.bankName,
			branch_name: patch.branchName,
			card_brand: patch.cardBrand,
			card_expiry_month: patch.cardExpiryMonth,
			card_expiry_year: patch.cardExpiryYear,
			card_last4: patch.cardLast4,
			cheque_series: patch.chequeSeries,
			code: patch.code,
			currency: patch.currency,
			details: patch.details,
			direction: patch.direction,
			is_active: patch.isActive,
			is_primary: patch.isPrimary,
			metadata: patch.metadata,
			name: patch.name,
			routing_number: patch.routingNumber,
			status: patch.status,
			swift_code: patch.swiftCode,
			type: patch.type,
			upi_id: patch.upiId,
		});
		if (Object.keys(data).length === 0) {
			return current;
		}
		await ctx.step.run("update-payment-method", async () => {
			const [updated] = await ctx.dbUnit.db
				.update(masterPaymentMethod)
				.set({ ...data, updated_at: new Date() })
				.where(eq(masterPaymentMethod.id, id))
				.returning({ id: masterPaymentMethod.id });
			if (!updated) {
				throw new Error(`Payment method with id "${id}" not found.`);
			}
		});
		const result = await ctx.runWorkflow(getPaymentMethod, { id }, { stepName: "fetch-updated" });
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: data,
			entityId: id,
			entityType: "PAYMENT_METHOD",
			newData: result,
			prevData: current,
		});
		return result;
	});
