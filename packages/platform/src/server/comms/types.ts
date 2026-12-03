export type { CommsChannel, NewCommsChannel } from "#/server/comms/db-schemas/channel";
export type { CommsMessage, NewCommsMessage } from "#/server/comms/db-schemas/message";
export type {
	CommsNotification,
	NewCommsNotification,
} from "#/server/comms/db-schemas/notification";
export type { CommsPreference, NewCommsPreference } from "#/server/comms/db-schemas/preference";
export type { CommsProvider, NewCommsProvider } from "#/server/comms/db-schemas/provider";
export type {
	CommsPushSubscription,
	NewCommsPushSubscription,
} from "#/server/comms/db-schemas/push-subscription";
export type { CommsSetting, NewCommsSetting } from "#/server/comms/db-schemas/setting";
export type { CommsTemplate, NewCommsTemplate } from "#/server/comms/db-schemas/template";

export type {
	ChannelCreatedEvent,
	ChannelCredentialRotatedEvent,
	ChannelDefaultChangedEvent,
	ChannelStatusChangedEvent,
	ChannelTestedEvent,
	ChannelUpdatedEvent,
	CommsEventMap,
	MessageDeliveredEvent,
	MessageEventMap,
	MessageFailedEvent,
	MessageQueuedEvent,
	MessageSentEvent,
	NotificationCreatedEvent,
	NotificationDismissedEvent,
	NotificationEventMap,
	NotificationReadEvent,
	PreferenceEventMap,
	PreferenceUpdatedEvent,
	ProviderCreatedEvent,
	ProviderEventMap,
	ProviderStatusChangedEvent,
	SettingsUpdatedEvent,
	SettingEventMap,
	TemplateEvent,
	TemplateEventMap,
} from "#/server/comms/pubsub";
export {
	CHANNEL_EVENTS,
	MESSAGE_EVENTS,
	NOTIFICATION_EVENTS,
	PREFERENCE_EVENTS,
	PROVIDER_EVENTS,
	SETTING_EVENTS,
	TEMPLATE_EVENTS,
} from "#/server/comms/pubsub";

export type {
	ActivateChannelInput,
	ChannelFilters,
	CreateChannelInput,
	DeactivateChannelInput,
	DeleteChannelInput,
	EnsureDefaultsInput,
	ListChannelsInput,
	ProviderCredential,
	RotateChannelCredentialInput,
	SetDefaultChannelInput,
	TestChannelInput,
	UpdateChannelInput,
} from "#/server/comms/schemas/channel";
export {
	ActivateChannelSchema,
	ChannelFiltersSchema,
	CreateChannelSchema,
	DeactivateChannelSchema,
	DeleteChannelSchema,
	EnsureDefaultsSchema,
	ListChannelsSchema,
	ProviderCredentialSchema,
	RotateChannelCredentialSchema,
	SetDefaultChannelSchema,
	TestChannelSchema,
	UpdateChannelSchema,
} from "#/server/comms/schemas/channel";
export type {
	GetInboxInput,
	InboxFilters,
	ListNotificationsInput,
	NotificationFilters,
	NotifyInput,
	Recipient,
} from "#/server/comms/schemas/notification";
export {
	GetInboxSchema,
	InboxFiltersSchema,
	ListNotificationsSchema,
	NotificationFiltersSchema,
	NotifySchema,
	RecipientSchema,
} from "#/server/comms/schemas/notification";
export type {
	ListMessagesInput,
	MessageFilters,
	RetryMessageInput,
} from "#/server/comms/schemas/message";
export {
	ListMessagesSchema,
	MessageFiltersSchema,
	RetryMessageSchema,
} from "#/server/comms/schemas/message";
export type {
	CreateProviderInput,
	ListProvidersInput,
	ProviderFilters,
	UpdateProviderInput,
} from "#/server/comms/schemas/provider";
export {
	CreateProviderSchema,
	ListProvidersSchema,
	ProviderFiltersSchema,
	UpdateProviderSchema,
} from "#/server/comms/schemas/provider";
export type {
	GetPreferenceInput,
	ListPreferencesInput,
	PreferenceFilters,
	SetPreferenceInput,
} from "#/server/comms/schemas/preference";
export {
	GetPreferenceSchema,
	ListPreferencesSchema,
	PreferenceFiltersSchema,
	SetPreferenceSchema,
} from "#/server/comms/schemas/preference";
export type {
	ListPushSubscriptionsInput,
	SubscribeInput,
	UnsubscribeInput,
} from "#/server/comms/schemas/push";
export {
	ListPushSubscriptionsSchema,
	SubscribeSchema,
	UnsubscribeSchema,
} from "#/server/comms/schemas/push";
export type {
	GetSettingInput,
	ListSettingsInput,
	SettingValue,
	SetSettingInput,
} from "#/server/comms/schemas/setting";
export {
	DefaultChannelsValueSchema,
	GetSettingSchema,
	ListSettingsSchema,
	SenderOverrideValueSchema,
	SettingKeySchema,
	SettingValueSchema,
	SetSettingSchema,
	SuppressOutOfBandValueSchema,
} from "#/server/comms/schemas/setting";
export type {
	CreateTemplateInput,
	ListTemplatesInput,
	TemplateFilters,
	UpdateTemplateInput,
} from "#/server/comms/schemas/template";
export {
	CreateTemplateSchema,
	ListTemplatesSchema,
	TemplateFiltersSchema,
	UpdateTemplateSchema,
} from "#/server/comms/schemas/template";
export {
	EmailSchema,
	IdSchema,
	NameSchema,
	PhoneSchema,
	WithIdSchema,
} from "#/server/comms/schemas/utils";

export type {
	ChannelSource,
	ChannelStatus,
	ChannelType,
	MasterEntityType,
	MessageStatus,
	NotificationSeverity,
	NotificationStatus,
	ProviderKind,
	RecipientType,
} from "#/server/comms/utils/constants";
export type { NotificationChannelType } from "#/server/comms/utils/constants";
export {
	AUDIT_ACTION,
	AUDIT_ENTITY_TYPE,
	CHANNEL_SOURCE,
	CHANNEL_STATUS,
	CHANNEL_TYPE,
	MASTER_ENTITY_TYPE,
	MESSAGE_STATUS,
	NOTIFICATION_CHANNEL_TYPE,
	NOTIFICATION_SEVERITY,
	NOTIFICATION_STATUS,
	OUT_OF_BAND_CHANNEL_TYPES,
	PROVIDER_KIND,
	RECIPIENT_TYPE,
	SCHEDULED_JOBS,
	SETTING_KEYS,
} from "#/server/comms/utils/constants";

export type {
	ChannelScope,
	ChannelResolverDeps,
} from "#/server/comms/workflow-steps/channel-resolver";
export type {
	NotificationRouterDeps,
	RoutedOutOfBand,
	RoutingResult,
} from "#/server/comms/workflow-steps/notification-router";
export type { ResolvedRecipient } from "#/server/comms/workflow-steps/recipient-resolver";
export type { ProviderReceiptInput, ReceiptDeps } from "#/server/comms/workflow-steps/receipts";
export { handleProviderReceipt } from "#/server/comms/workflow-steps/receipts";
export { renderTemplate } from "#/server/comms/workflow-steps/template-renderer";
export type {
	CommsPushConfig,
	PushDispatchOutcome,
	PushPayload,
} from "#/server/comms/services/push";
export type { DispatchSkipped, NotifyResult } from "#/server/comms/workflows/notification/notify";
