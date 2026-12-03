import { commsChannel } from "#/server/comms/db-schemas/channel";
import {
	commsChannelSourceEnum,
	commsChannelStatusEnum,
	commsChannelTypeEnum,
	commsMessageStatusEnum,
	commsNotificationSeverityEnum,
	commsNotificationStatusEnum,
	commsPreferenceChannelTypeEnum,
	commsProviderKindEnum,
	commsRecipientTypeEnum,
} from "#/server/comms/db-schemas/enums";
import { commsMessage } from "#/server/comms/db-schemas/message";
import { commsNotification } from "#/server/comms/db-schemas/notification";
import { commsPreference } from "#/server/comms/db-schemas/preference";
import { commsProvider } from "#/server/comms/db-schemas/provider";
import { commsPushSubscription } from "#/server/comms/db-schemas/push-subscription";
import { commsSetting } from "#/server/comms/db-schemas/setting";
import { commsTemplate } from "#/server/comms/db-schemas/template";

export { commsChannel } from "#/server/comms/db-schemas/channel";
export {
	commsChannelSourceEnum,
	commsChannelStatusEnum,
	commsChannelTypeEnum,
	commsMessageStatusEnum,
	commsNotificationSeverityEnum,
	commsNotificationStatusEnum,
	commsPreferenceChannelTypeEnum,
	commsProviderKindEnum,
	commsRecipientTypeEnum,
} from "#/server/comms/db-schemas/enums";
export { commsMessage } from "#/server/comms/db-schemas/message";
export { commsNotification } from "#/server/comms/db-schemas/notification";
export { commsPreference } from "#/server/comms/db-schemas/preference";
export { commsProvider } from "#/server/comms/db-schemas/provider";
export { commsPushSubscription } from "#/server/comms/db-schemas/push-subscription";
export { commsSetting } from "#/server/comms/db-schemas/setting";
export { commsTemplate } from "#/server/comms/db-schemas/template";

export const commsTables = {
	commsChannel,
	commsMessage,
	commsNotification,
	commsPreference,
	commsSetting,
	commsTemplate,
} as const;

/**
 * Provider rows and push subscriptions are host-global (control plane).
 * Everything else is per-tenant. Do not query commsProvider or
 * commsPushSubscription on a tenant `ctx.dbUnit.db` — use the control-plane handle
 * (see findFirstActiveProvider / ensure-defaults / services/push).
 *
 * drizzle-kit's push only creates enum types listed as top-level values of
 * the schema map, so every enum used by the co-located tables is included.
 */
export const control_plane_schemas = {
	commsProvider,
	commsProviderKindEnum,
	commsPushSubscription,
} as const;

export const tenant_schemas = {
	commsChannel,
	commsChannelSourceEnum,
	commsChannelStatusEnum,
	commsChannelTypeEnum,
	commsMessage,
	commsMessageStatusEnum,
	commsNotification,
	commsNotificationSeverityEnum,
	commsNotificationStatusEnum,
	commsPreference,
	commsPreferenceChannelTypeEnum,
	commsRecipientTypeEnum,
	commsSetting,
	commsTemplate,
} as const;
