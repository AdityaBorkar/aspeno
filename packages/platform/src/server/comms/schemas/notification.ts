import { z } from "zod";

import {
	ChannelTypeSchema,
	NotificationChannelTypeSchema,
	NotificationSeveritySchema,
	NotificationStatusSchema,
	RecipientTypeSchema,
} from "#/server/comms/schemas/enums";
import { JsonValueSchema, MetadataSchema } from "#/server/comms/schemas/json";
import { EmailSchema, IdSchema, NameSchema, PhoneSchema } from "#/server/comms/schemas/utils";

export const RecipientSchema = z.object({
	email: z.optional(EmailSchema),
	id: IdSchema,
	name: z.optional(NameSchema),
	phone: z.optional(PhoneSchema),
	type: RecipientTypeSchema,
});
export type Recipient = z.infer<typeof RecipientSchema>;
export const NotifySchema = z.object({
	body: z.optional(z.string()),
	channelTypes: z.optional(z.array(NotificationChannelTypeSchema)),
	metadata: z.optional(z.nullable(MetadataSchema)),
	recipient: RecipientSchema,
	severity: z.optional(NotificationSeveritySchema),
	sourceEntity: z.optional(
		z.object({
			id: z.string(),
			type: z.string(),
		}),
	),
	sourceModule: z.optional(z.string()),
	templateId: z.optional(IdSchema),
	templateParams: z.optional(z.record(z.string(), JsonValueSchema)),
	templateRef: z.optional(
		z.object({
			channelType: ChannelTypeSchema,
			name: NameSchema,
		}),
	),
	title: z.string(),
	type: z.string(),
});
export type NotifyInput = z.infer<typeof NotifySchema>;
export const InboxFiltersSchema = z.object({
	fromDate: z.optional(z.string()),
	limit: z.optional(z.number().int()),
	offset: z.optional(z.number().int()),
	severity: z.optional(NotificationSeveritySchema),
	toDate: z.optional(z.string()),
	type: z.optional(z.string()),
	unreadOnly: z.optional(z.boolean()),
});
export type InboxFilters = z.infer<typeof InboxFiltersSchema>;
export const GetInboxSchema = z.object({
	filters: z.optional(InboxFiltersSchema),
});
export type GetInboxInput = z.infer<typeof GetInboxSchema>;
export const NotificationFiltersSchema = z.object({
	limit: z.optional(z.number().int()),
	offset: z.optional(z.number().int()),
	recipientId: z.optional(IdSchema),
	recipientType: z.optional(RecipientTypeSchema),
	severity: z.optional(NotificationSeveritySchema),
	status: z.optional(NotificationStatusSchema),
	type: z.optional(z.string()),
});
export type NotificationFilters = z.infer<typeof NotificationFiltersSchema>;
export const ListNotificationsSchema = z.object({
	filters: z.optional(NotificationFiltersSchema),
});
export type ListNotificationsInput = z.infer<typeof ListNotificationsSchema>;
