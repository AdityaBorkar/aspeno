import { z } from "zod";

import {
	CHANNEL_SOURCE,
	CHANNEL_STATUS,
	CHANNEL_TYPE,
	MASTER_ENTITY_TYPE,
	MESSAGE_STATUS,
	NOTIFICATION_CHANNEL_TYPE,
	NOTIFICATION_SEVERITY,
	NOTIFICATION_STATUS,
	PROVIDER_KIND,
	RECIPIENT_TYPE,
} from "#/server/comms/utils/constants";

export const ChannelTypeSchema = z.enum(Object.values(CHANNEL_TYPE));
export const NotificationChannelTypeSchema = z.enum(Object.values(NOTIFICATION_CHANNEL_TYPE));
export const ChannelSourceSchema = z.enum(Object.values(CHANNEL_SOURCE));
export const ChannelStatusSchema = z.enum(Object.values(CHANNEL_STATUS));
export const ProviderKindSchema = z.enum(Object.values(PROVIDER_KIND));
export const RecipientTypeSchema = z.enum(Object.values(RECIPIENT_TYPE));
export const NotificationStatusSchema = z.enum(Object.values(NOTIFICATION_STATUS));
export const NotificationSeveritySchema = z.enum(Object.values(NOTIFICATION_SEVERITY));
export const MessageStatusSchema = z.enum(Object.values(MESSAGE_STATUS));
export const MasterEntityTypeSchema = z.enum(Object.values(MASTER_ENTITY_TYPE));
export {
	CHANNEL_SOURCE,
	CHANNEL_STATUS,
	CHANNEL_TYPE,
	MASTER_ENTITY_TYPE,
	MESSAGE_STATUS,
	NOTIFICATION_CHANNEL_TYPE,
	NOTIFICATION_SEVERITY,
	NOTIFICATION_STATUS,
	PROVIDER_KIND,
	RECIPIENT_TYPE,
};
