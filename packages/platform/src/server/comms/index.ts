export { CommsUnit } from "./unit";
export type { CommsUnitConfig, CommsUnitDeps } from "./unit";
export * from "./types";
export { CHANNEL_EVENTS, MESSAGE_EVENTS, NOTIFICATION_EVENTS } from "./pubsub";
export { PREFERENCE_EVENTS, PROVIDER_EVENTS, SETTING_EVENTS, TEMPLATE_EVENTS } from "./pubsub";
export type {
	CommsEventMap,
	NotificationCreatedEvent,
	NotificationDismissedEvent,
	NotificationReadEvent,
	TemplateEvent,
} from "./pubsub";
export {
	defineCommsTemplates,
	getRegisteredTemplates,
	registerTemplates,
	syncTemplates,
} from "./templates";
export type { CommsTemplateDefinition, CommsTemplateSyncResult } from "./templates";
// Wiring pieces for the parent platform integration (schemas, ACL, event map).
export { acl } from "./auth";
export { control_plane_schemas, tenant_schemas } from "./db-schemas";
export { events } from "./pubsub";
