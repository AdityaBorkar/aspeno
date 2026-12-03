import { z } from "zod";

import { LimitSchema, OffsetSchema } from "#/schemas/primitives";
import { HexColorSchema, IdSchema } from "#/schemas/utils";

export const LabelNameSchema = z
	.string()
	.min(1, "Label name is required")
	.max(100, "Must be at most 100 characters");
export const CreateLabelSchema = z
	.object({
		color: z.optional(z.nullable(HexColorSchema)),
		name: LabelNameSchema,
		scopeId: z.optional(z.nullable(IdSchema)),
		scopeType: z.optional(z.nullable(z.string().max(64, "Must be at most 64 characters"))),
	})
	.refine(
		(value) =>
			(value.scopeType == null && value.scopeId == null) ||
			(value.scopeType != null && value.scopeId != null),
		"scopeType and scopeId must both be set or both be null for global labels",
	);
export type CreateLabelInput = z.infer<typeof CreateLabelSchema>;
export const UpdateLabelSchema = z
	.object({
		color: z.optional(z.nullable(HexColorSchema)),
		name: z.optional(LabelNameSchema),
		scopeId: z.optional(z.nullable(IdSchema)),
		scopeType: z.optional(z.nullable(z.string().max(64, "Must be at most 64 characters"))),
	})
	.refine(
		(value) =>
			value.scopeType === undefined ||
			value.scopeId === undefined ||
			(value.scopeType == null && value.scopeId == null) ||
			(value.scopeType != null && value.scopeId != null),
		"scopeType and scopeId must both be set or both be null",
	);
export type UpdateLabelInput = z.infer<typeof UpdateLabelSchema>;
export const LabelFiltersSchema = z.object({
	limit: LimitSchema,
	offset: OffsetSchema,
	scopeId: z.optional(z.nullable(IdSchema)),
	scopeType: z.optional(z.nullable(z.string())),
	search: z.optional(z.string()),
});
export type LabelFilters = z.infer<typeof LabelFiltersSchema>;
export const ListLabelsSchema = z.object({
	filters: LabelFiltersSchema,
	includeGlobal: z.optional(z.boolean()).default(true),
	limit: z.optional(z.number().int().min(1)),
	offset: z.optional(z.number().int().min(0)),
	scopeId: z.optional(z.nullable(IdSchema)),
	scopeType: z.optional(z.nullable(z.string())),
});
export type ListLabelsInput = z.infer<typeof ListLabelsSchema>;
export const ApplyLabelSchema = z.object({
	appliedBy: z.string().min(1, "appliedBy is required"),
	entityId: z.string().min(1, "entityId is required"),
	entityType: z.string().min(1, "entityType is required"),
	labelId: z.string().min(1, "labelId is required"),
});
export type ApplyLabelInput = z.infer<typeof ApplyLabelSchema>;
export const RemoveLabelSchema = z.object({
	entityId: z.string().min(1, "entityId is required"),
	entityType: z.string().min(1, "entityType is required"),
	labelId: z.string().min(1, "labelId is required"),
});
export type RemoveLabelInput = z.infer<typeof RemoveLabelSchema>;
