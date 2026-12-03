import { z } from "zod";

import { ChannelTypeSchema } from "#/server/comms/schemas/enums";
import { MetadataSchema } from "#/server/comms/schemas/json";
import { IdSchema, NameSchema } from "#/server/comms/schemas/utils";

export const CreateTemplateSchema = z.object({
	body: z.string(),
	channelType: ChannelTypeSchema,
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: NameSchema,
	providerTemplateId: z.optional(z.nullable(z.string())),
	subject: z.optional(z.nullable(z.string())),
});
export type CreateTemplateInput = z.infer<typeof CreateTemplateSchema>;
export const UpdateTemplateSchema = z.object({
	body: z.optional(z.string()),
	id: IdSchema,
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: z.optional(NameSchema),
	providerTemplateId: z.optional(z.nullable(z.string())),
	subject: z.optional(z.nullable(z.string())),
});
export type UpdateTemplateInput = z.infer<typeof UpdateTemplateSchema>;
export const TemplateFiltersSchema = z.object({
	channelType: z.optional(ChannelTypeSchema),
	isActive: z.optional(z.boolean()),
	limit: z.optional(z.number().int()),
	name: z.optional(z.string()),
	offset: z.optional(z.number().int()),
});
export type TemplateFilters = z.infer<typeof TemplateFiltersSchema>;
export const ListTemplatesSchema = z.object({
	filters: z.optional(TemplateFiltersSchema),
});
export type ListTemplatesInput = z.infer<typeof ListTemplatesSchema>;
