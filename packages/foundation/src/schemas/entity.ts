import { z } from "zod";

import { EntityStatusSchema, EntityTypeSchema } from "#/schemas/enums";
import { LimitSchema, OffsetSchema } from "#/schemas/primitives";
import { EmailSchema, IdSchema, MetadataSchema, NameSchema } from "#/schemas/utils";

export const CreateEntitySchema = z.object({
	code: z.optional(z.nullable(z.string())),
	email: z.optional(z.nullable(EmailSchema)),
	foundedDate: z.optional(z.nullable(z.date())),
	industry: z.optional(z.nullable(z.string())),
	locale: z.optional(z.nullable(z.string())),
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: NameSchema,
	organizationId: z.optional(z.nullable(IdSchema)),
	phone: z.optional(z.nullable(z.string())),
	registrationNumber: z.optional(z.nullable(z.string())),
	status: z.optional(EntityStatusSchema).default("active"),
	taxId: z.optional(z.nullable(z.string())),
	timezone: z.optional(z.nullable(z.string())),
	type: EntityTypeSchema,
	website: z.optional(z.nullable(z.string())),
});
export type CreateEntityInput = z.infer<typeof CreateEntitySchema>;
export const UpdateEntitySchema = z.object({
	code: z.optional(z.string()),
	email: z.optional(EmailSchema),
	foundedDate: z.optional(z.date()),
	industry: z.optional(z.string()),
	locale: z.optional(z.string()),
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: z.optional(NameSchema),
	organizationId: z.optional(IdSchema),
	phone: z.optional(z.string()),
	registrationNumber: z.optional(z.string()),
	status: z.optional(EntityStatusSchema),
	taxId: z.optional(z.string()),
	timezone: z.optional(z.string()),
	type: z.optional(EntityTypeSchema),
	website: z.optional(z.string()),
});
export type UpdateEntityInput = z.infer<typeof UpdateEntitySchema>;
export const EntityFiltersSchema = z.object({
	limit: LimitSchema,
	offset: OffsetSchema,
	organizationId: z.optional(IdSchema),
	search: z.optional(z.string()),
	status: z.optional(EntityStatusSchema),
	type: z.optional(EntityTypeSchema),
});
export type EntityFilters = z.infer<typeof EntityFiltersSchema>;
export const ListEntitiesSchema = z.object({
	filters: EntityFiltersSchema,
});
export type ListEntitiesInput = z.infer<typeof ListEntitiesSchema>;
