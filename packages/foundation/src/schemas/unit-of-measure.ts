import { z } from "zod";

import { UomCategorySchema } from "#/schemas/enums";
import { LimitSchema, OffsetSchema } from "#/schemas/primitives";
import { IdSchema, MetadataSchema, NameSchema } from "#/schemas/utils";

export const UomStatusSchema = z
	.string()
	.min(1, "Status is required")
	.max(20, "Status must be at most 20 characters");
export const CreateUnitOfMeasureSchema = z.object({
	baseUnitId: z.optional(z.nullable(IdSchema)),
	category: UomCategorySchema,
	code: z.string().min(1, "Code is required").max(20, "Code must be at most 20 characters"),
	conversionFactor: z.optional(z.nullable(z.number().gt(0, "Must be greater than 0"))),
	decimalPlaces: z.optional(z.number().int().min(0, "Must be 0 or more")).default(2),
	isActive: z.optional(z.boolean()).default(true),
	isBaseUnit: z.optional(z.boolean()).default(false),
	isDefault: z.optional(z.boolean()).default(false),
	isIndivisible: z.optional(z.boolean()).default(false),
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: NameSchema,
	symbol: z.optional(z.nullable(z.string().min(1).max(20))),
});
export type CreateUnitOfMeasureInput = z.infer<typeof CreateUnitOfMeasureSchema>;
export const UpdateUnitOfMeasureSchema = z.object({
	baseUnitId: z.optional(z.nullable(IdSchema)),
	category: z.optional(UomCategorySchema),
	code: z.optional(
		z.string().min(1, "Code is required").max(20, "Code must be at most 20 characters"),
	),
	conversionFactor: z.optional(z.nullable(z.number().gt(0, "Must be greater than 0"))),
	decimalPlaces: z.optional(z.number().int().min(0, "Must be 0 or more")),
	factorChangeReason: z.optional(z.string().min(1).max(500)),
	isActive: z.optional(z.boolean()),
	isBaseUnit: z.optional(z.boolean()),
	isDefault: z.optional(z.boolean()),
	isIndivisible: z.optional(z.boolean()),
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: z.optional(NameSchema),
	symbol: z.optional(z.nullable(z.string().min(1).max(20))),
});
export type UpdateUnitOfMeasureInput = z.infer<typeof UpdateUnitOfMeasureSchema>;
export const UnitOfMeasureFiltersSchema = z.object({
	category: z.optional(UomCategorySchema),
	isActive: z.optional(z.boolean()),
	limit: LimitSchema,
	offset: OffsetSchema,
	search: z.optional(z.string().min(1).max(100)),
	status: z.optional(UomStatusSchema),
});
export type UnitOfMeasureFilters = z.infer<typeof UnitOfMeasureFiltersSchema>;
export const ListUnitsOfMeasureSchema = z.object({
	filters: UnitOfMeasureFiltersSchema,
	limit: z.optional(z.number().int().min(1).max(1000)),
	offset: z.optional(z.number().int().min(0)),
});
export type ListUnitsOfMeasureInput = z.infer<typeof ListUnitsOfMeasureSchema>;
export const RetireUnitOfMeasureSchema = z.object({
	id: IdSchema,
	reason: z.optional(z.string().min(1).max(500)),
});
export type RetireUnitOfMeasureInput = z.infer<typeof RetireUnitOfMeasureSchema>;
export const SetDefaultUnitOfMeasureSchema = z.object({
	id: IdSchema,
});
export type SetDefaultUnitOfMeasureInput = z.infer<typeof SetDefaultUnitOfMeasureSchema>;
export const ConvertQuantitySchema = z.object({
	fromUomId: IdSchema,
	quantity: z.number().min(0, "Quantity cannot be negative"),
	toUomId: z.optional(z.nullable(IdSchema)),
});
export type ConvertQuantityInput = z.infer<typeof ConvertQuantitySchema>;
