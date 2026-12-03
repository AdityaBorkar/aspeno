import { z } from "zod";

import {
	isPaymentMethodTypeComplete,
	PAYMENT_METHOD_TYPE_REQUIREMENTS_MESSAGE,
} from "#/lib/payment-method-rules";
import {
	CardBrandSchema,
	MasterEntityTypeSchema,
	PaymentMethodDirectionSchema,
	PaymentMethodStatusSchema,
	PaymentMethodTypeSchema,
} from "#/schemas/enums";
import { LimitSchema, OffsetSchema } from "#/schemas/primitives";
import { IdSchema, MetadataSchema, NameSchema } from "#/schemas/utils";

const CARD_LAST4_REGEX = /^\d{4}$/;
const CardExpiryMonthSchema = z
	.number()
	.int()
	.min(1, "Must be between 1 and 12")
	.max(12, "Must be between 1 and 12");
const CardExpiryYearSchema = z
	.number()
	.int()
	.min(2000, "Must be a 4-digit year")
	.max(2100, "Must be a 4-digit year");
const CardLast4Schema = z.string().regex(CARD_LAST4_REGEX, "Must be exactly 4 digits");
export const CreatePaymentMethodSchema = z
	.object({
		accountHolderName: z.optional(z.nullable(z.string())),
		accountNumber: z.optional(z.nullable(z.string())),
		accountType: z.optional(
			z.nullable(z.string().max(50, "Account type must be at most 50 characters")),
		),
		bankName: z.optional(z.nullable(z.string())),
		branchName: z.optional(z.nullable(z.string())),
		cardBrand: z.optional(z.nullable(CardBrandSchema)),
		cardExpiryMonth: z.optional(z.nullable(CardExpiryMonthSchema)),
		cardExpiryYear: z.optional(z.nullable(CardExpiryYearSchema)),
		cardLast4: z.optional(z.nullable(CardLast4Schema)),
		chequeSeries: z.optional(z.nullable(z.string())),
		code: z.optional(z.nullable(z.string())),
		currency: z.optional(z.nullable(z.string().min(1, "Currency is required"))),
		details: z.optional(z.nullable(MetadataSchema)),
		direction: PaymentMethodDirectionSchema,
		entityId: IdSchema,
		entityType: MasterEntityTypeSchema,
		isActive: z.optional(z.boolean()).default(true),
		isPrimary: z.optional(z.boolean()).default(false),
		metadata: z.optional(z.nullable(MetadataSchema)),
		name: NameSchema,
		routingNumber: z.optional(z.nullable(z.string())),
		status: z.optional(PaymentMethodStatusSchema).default("active"),
		swiftCode: z.optional(
			z.nullable(z.string().max(11, "SWIFT code must be at most 11 characters")),
		),
		type: PaymentMethodTypeSchema,
		upiId: z.optional(z.nullable(z.string())),
	})
	.refine((input) => isPaymentMethodTypeComplete(input), PAYMENT_METHOD_TYPE_REQUIREMENTS_MESSAGE);
export type CreatePaymentMethodInput = z.infer<typeof CreatePaymentMethodSchema>;
export const UpdatePaymentMethodSchema = z
	.object({
		accountHolderName: z.optional(z.nullable(z.string())),
		accountNumber: z.optional(z.nullable(z.string())),
		accountType: z.optional(
			z.nullable(z.string().max(50, "Account type must be at most 50 characters")),
		),
		bankName: z.optional(z.nullable(z.string())),
		branchName: z.optional(z.nullable(z.string())),
		cardBrand: z.optional(z.nullable(CardBrandSchema)),
		cardExpiryMonth: z.optional(z.nullable(CardExpiryMonthSchema)),
		cardExpiryYear: z.optional(z.nullable(CardExpiryYearSchema)),
		cardLast4: z.optional(z.nullable(CardLast4Schema)),
		chequeSeries: z.optional(z.nullable(z.string())),
		code: z.optional(z.nullable(z.string())),
		currency: z.optional(z.nullable(z.string())),
		details: z.optional(z.nullable(MetadataSchema)),
		direction: z.optional(PaymentMethodDirectionSchema),
		isActive: z.optional(z.boolean()),
		isPrimary: z.optional(z.boolean()),
		metadata: z.optional(z.nullable(MetadataSchema)),
		name: z.optional(NameSchema),
		routingNumber: z.optional(z.nullable(z.string())),
		status: z.optional(PaymentMethodStatusSchema),
		swiftCode: z.optional(
			z.nullable(z.string().max(11, "SWIFT code must be at most 11 characters")),
		),
		type: z.optional(PaymentMethodTypeSchema),
		upiId: z.optional(z.nullable(z.string())),
	})
	.refine((input) => {
		if (input.type === undefined) {
			return true;
		}
		return isPaymentMethodTypeComplete({
			accountHolderName: input.accountHolderName,
			accountNumber: input.accountNumber,
			bankName: input.bankName,
			cardBrand: input.cardBrand,
			cardExpiryMonth: input.cardExpiryMonth,
			cardExpiryYear: input.cardExpiryYear,
			cardLast4: input.cardLast4,
			type: input.type,
			upiId: input.upiId,
		});
	}, PAYMENT_METHOD_TYPE_REQUIREMENTS_MESSAGE);
export type UpdatePaymentMethodInput = z.infer<typeof UpdatePaymentMethodSchema>;
export const PaymentMethodFiltersSchema = z.object({
	direction: z.optional(PaymentMethodDirectionSchema),
	limit: LimitSchema,
	offset: OffsetSchema,
	search: z.optional(z.string()),
	status: z.optional(PaymentMethodStatusSchema),
	type: z.optional(PaymentMethodTypeSchema),
});
export type PaymentMethodFilters = z.infer<typeof PaymentMethodFiltersSchema>;
export const ListPaymentMethodsSchema = z.object({
	entityId: IdSchema,
	entityType: MasterEntityTypeSchema,
	filters: PaymentMethodFiltersSchema,
});
export type ListPaymentMethodsInput = z.infer<typeof ListPaymentMethodsSchema>;
