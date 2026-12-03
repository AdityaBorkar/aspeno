import { z } from "zod";

import { NotificationChannelTypeSchema } from "#/server/comms/schemas/enums";
import { IdSchema } from "#/server/comms/schemas/utils";

export const SetPreferenceSchema = z.object({
	channelType: NotificationChannelTypeSchema,
	enabled: z.boolean(),
	priority: z.optional(z.number().int()),
	type: z.optional(z.nullable(z.string())),
	userId: IdSchema,
});
export type SetPreferenceInput = z.infer<typeof SetPreferenceSchema>;
export const PreferenceFiltersSchema = z.object({
	channelType: z.optional(NotificationChannelTypeSchema),
	limit: z.optional(z.number().int()),
	offset: z.optional(z.number().int()),
	type: z.optional(z.string()),
	userId: z.optional(IdSchema),
});
export type PreferenceFilters = z.infer<typeof PreferenceFiltersSchema>;
export const ListPreferencesSchema = z.object({
	filters: z.optional(PreferenceFiltersSchema),
});
export type ListPreferencesInput = z.infer<typeof ListPreferencesSchema>;
export const GetPreferenceSchema = z.object({
	channelType: NotificationChannelTypeSchema,
	type: z.optional(z.nullable(z.string())),
	userId: IdSchema,
});
export type GetPreferenceInput = z.infer<typeof GetPreferenceSchema>;
