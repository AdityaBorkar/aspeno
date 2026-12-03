import { z } from "zod";

import { MasterEntityTypeSchema } from "#/schemas/enums";
import { LimitSchema, OffsetSchema } from "#/schemas/primitives";
import { CountryCodeSchema, IdSchema, MetadataSchema } from "#/schemas/utils";
/**
 * Single canonical address shape. Every other module must reference this
 * instead of redefining address columns or inline address fields.
 */
const AddressFields = {
	city: z.optional(z.nullable(z.string())),
	country: CountryCodeSchema,
	label: z.optional(z.nullable(z.string().max(100, "Label must be at most 100 characters"))),
	line1: z.string().min(1, "Address line 1 is required"),
	line2: z.optional(z.nullable(z.string())),
	metadata: z.optional(z.nullable(MetadataSchema)),
	postalCode: z.optional(z.nullable(z.string())),
	state: z.optional(z.nullable(z.string())),
};
export const AddressSchema = z.object(AddressFields);
export type Address = z.infer<typeof AddressSchema>;
const AddressPatchFields = {
	city: z.optional(z.nullable(z.string())),
	country: z.optional(CountryCodeSchema),
	label: z.optional(z.nullable(z.string().max(100, "Label must be at most 100 characters"))),
	line1: z.optional(z.string()),
	line2: z.optional(z.nullable(z.string())),
	metadata: z.optional(z.nullable(MetadataSchema)),
	postalCode: z.optional(z.nullable(z.string())),
	state: z.optional(z.nullable(z.string())),
};
export const CreateAddressSchema = z.object({
	entityId: IdSchema,
	entityType: MasterEntityTypeSchema,
	...AddressFields,
});
export type CreateAddressInput = z.infer<typeof CreateAddressSchema>;
export const UpdateAddressSchema = z.object(AddressPatchFields);
export type UpdateAddressInput = z.infer<typeof UpdateAddressSchema>;
export const AddressFiltersSchema = z.object({
	country: z.optional(CountryCodeSchema),
	limit: LimitSchema,
	offset: OffsetSchema,
	search: z.optional(z.string()),
});
export type AddressFilters = z.infer<typeof AddressFiltersSchema>;
export const ListAddressesSchema = z.object({
	entityId: z.optional(IdSchema),
	entityType: z.optional(MasterEntityTypeSchema),
	filters: AddressFiltersSchema,
});
export type ListAddressesInput = z.infer<typeof ListAddressesSchema>;
