import { z } from "zod";

import { ChannelTypeSchema, MessageStatusSchema } from "#/server/comms/schemas/enums";
import { IdSchema } from "#/server/comms/schemas/utils";

export const MessageFiltersSchema = z.object({
	channelId: z.optional(IdSchema),
	channelType: z.optional(ChannelTypeSchema),
	limit: z.optional(z.number().int()),
	notificationId: z.optional(IdSchema),
	offset: z.optional(z.number().int()),
	status: z.optional(MessageStatusSchema),
});
export type MessageFilters = z.infer<typeof MessageFiltersSchema>;
export const ListMessagesSchema = z.object({
	filters: z.optional(MessageFiltersSchema),
});
export type ListMessagesInput = z.infer<typeof ListMessagesSchema>;
export const RetryMessageSchema = z.object({
	id: IdSchema,
});
export type RetryMessageInput = z.infer<typeof RetryMessageSchema>;
