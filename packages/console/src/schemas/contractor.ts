import { z } from "zod";

import { LimitSchema, NameSchema, OffsetSchema } from "#/schemas/primitives";
import { EmailSchema } from "#/schemas/utils";

const ContractorContactSchema = z.object({
	company: z.optional(z.nullable(z.string())),
	email: z.optional(z.nullable(EmailSchema)),
	name: NameSchema,
	notes: z.optional(z.nullable(z.string())),
	phone: z.optional(z.nullable(z.string())),
});

export const CreateContractorSchema = ContractorContactSchema;
export type CreateContractorInput = z.infer<typeof CreateContractorSchema>;

export const UpdateContractorSchema = ContractorContactSchema.partial();
export type UpdateContractorInput = z.infer<typeof UpdateContractorSchema>;

export const ContractorFiltersSchema = z.object({
	limit: LimitSchema,
	offset: OffsetSchema,
	search: z.optional(z.string()),
});
export type ContractorFilters = z.infer<typeof ContractorFiltersSchema>;
