import { masterPaymentMethod } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { CreatePaymentMethodSchema } from '#/types';
import type { CreatePaymentMethodInput } from '#/types';
import { getPaymentMethod } from "#/workflows/payment-method/get";
import { unsetPrimaryPaymentMethods } from "#/workflows/utils";

function orNull<T>(value: T | null | undefined): T | null {
	return value ?? null;
}

function toPaymentMethodInsert(input: CreatePaymentMethodInput) {
	return {
		account_holder_name: orNull(input.accountHolderName),
		account_number: orNull(input.accountNumber),
		account_type: orNull(input.accountType),
		bank_name: orNull(input.bankName),
		branch_name: orNull(input.branchName),
		card_brand: orNull(input.cardBrand),
		card_expiry_month: orNull(input.cardExpiryMonth),
		card_expiry_year: orNull(input.cardExpiryYear),
		card_last4: orNull(input.cardLast4),
		cheque_series: orNull(input.chequeSeries),
		code: orNull(input.code),
		currency: orNull(input.currency),
		details: orNull(input.details),
		direction: input.direction,
		entity_id: input.entityId,
		entity_type: input.entityType,
		is_active: input.isActive,
		is_primary: input.isPrimary,
		metadata: orNull(input.metadata),
		name: input.name,
		routing_number: orNull(input.routingNumber),
		status: input.status,
		swift_code: orNull(input.swiftCode),
		type: input.type,
		upi_id: orNull(input.upiId),
	};
}

export const createPaymentMethod = Workflow.name("payment-method.create")
	.input(CreatePaymentMethodSchema)
	.auth({ action: "CREATE", resource: "PAYMENT_METHOD" })
	.handler(async (input, ctx) => {
		if (input.isPrimary) {
			await ctx.step.run("unset-primary", () =>
				unsetPrimaryPaymentMethods({
					db: ctx.dbUnit.db,
					direction: input.direction,
					entityId: input.entityId,
					entityType: input.entityType,
				}),
			);
		}
		const created = await ctx.step.run("create-payment-method", async () => {
			const [row] = await ctx.dbUnit.db
				.insert(masterPaymentMethod)
				.values(toPaymentMethodInsert(input))
				.returning({ id: masterPaymentMethod.id });
			if (!row) {
				throw new Error("Failed to create payment method.");
			}
			return row;
		});
		const result = await ctx.runWorkflow(
			getPaymentMethod,
			{ id: created.id },
			{ stepName: "fetch-created" },
		);
		await writeAuditAndNotify(ctx, {
			action: "CREATED",
			entityId: result.id,
			entityType: "PAYMENT_METHOD",
			newData: { name: result.name, type: result.type },
		});
		return result;
	});
