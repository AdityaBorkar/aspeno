import { z } from "zod";

import { ProviderCredentialSchema } from "#/server/comms/schemas/channel";
import { ProviderKindSchema } from "#/server/comms/schemas/enums";
import { MetadataSchema } from "#/server/comms/schemas/json";
import { IdSchema, NameSchema } from "#/server/comms/schemas/utils";

export const CreateProviderSchema = z.object({
	credential: ProviderCredentialSchema,
	defaultSenderAddress: z.optional(z.nullable(z.string())),
	kind: ProviderKindSchema,
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: NameSchema,
});
export type CreateProviderInput = z.infer<typeof CreateProviderSchema>;
export const UpdateProviderSchema = z.object({
	defaultSenderAddress: z.optional(z.nullable(z.string())),
	id: IdSchema,
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: z.optional(NameSchema),
});
export type UpdateProviderInput = z.infer<typeof UpdateProviderSchema>;
export const ProviderFiltersSchema = z.object({
	isActive: z.optional(z.boolean()),
	kind: z.optional(ProviderKindSchema),
	limit: z.optional(z.number().int()),
	offset: z.optional(z.number().int()),
});
export type ProviderFilters = z.infer<typeof ProviderFiltersSchema>;
export const ListProvidersSchema = z.object({
	filters: z.optional(ProviderFiltersSchema),
});
export type ListProvidersInput = z.infer<typeof ListProvidersSchema>;
