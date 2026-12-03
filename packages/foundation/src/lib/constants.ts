export const CONTACT_TYPE = {
	BANK: "bank",
	CLIENT: "client",
	INSURER: "insurer",
	INVESTOR: "investor",
	OTHER: "other",
	PARENT_COMPANY: "parent_company",
	PARTNER: "partner",
	REGULATOR: "regulator",
	SUBSIDIARY: "subsidiary",
	VENDOR: "vendor",
} as const;

export type ContactType = (typeof CONTACT_TYPE)[keyof typeof CONTACT_TYPE];

export const INTEGRATION_TYPE = {
	API_KEY: "api_key",
	BASIC_AUTH: "basic_auth",
	DATABASE: "database",
	OAUTH2: "oauth2",
	OTHER: "other",
	WEBHOOK: "webhook",
} as const;

export type IntegrationType = (typeof INTEGRATION_TYPE)[keyof typeof INTEGRATION_TYPE];

export const CONNECTION_STATUS = {
	ACTIVE: "active",
	EXPIRED: "expired",
	INACTIVE: "inactive",
	REVOKED: "revoked",
} as const;

export type ConnectionStatus = (typeof CONNECTION_STATUS)[keyof typeof CONNECTION_STATUS];

export const MASTER_ENTITY_TYPE = {
	BRANCH: "branch",
	CONNECTION: "connection",
	CONTACT: "contact",
	ENTITY: "entity",
	ORGANIZATION: "organization",
	ORG_BRANCH: "org_branch",
} as const;

export type MasterEntityType = (typeof MASTER_ENTITY_TYPE)[keyof typeof MASTER_ENTITY_TYPE];

export const MASTER_ENTITY_KIND = {
	BANK: "bank",
	CLINIC: "clinic",
	CUSTOMER: "customer",
	GOVERNMENT: "government",
	HOSPITAL: "hospital",
	INSURER: "insurer",
	LABORATORY: "laboratory",
	OTHER: "other",
	PARTNER: "partner",
	PHARMACY: "pharmacy",
	REGULATOR: "regulator",
	STAFFING_AGENCY: "staffing_agency",
	TRAINING_INSTITUTE: "training_institute",
	VENDOR: "vendor",
} as const;

export type MasterEntityKind = (typeof MASTER_ENTITY_KIND)[keyof typeof MASTER_ENTITY_KIND];

export const ENTITY_STATUS = {
	ACTIVE: "active",
	ARCHIVED: "archived",
	INACTIVE: "inactive",
} as const;

export type EntityStatus = (typeof ENTITY_STATUS)[keyof typeof ENTITY_STATUS];

export const UOM_CATEGORY = {
	AREA: "area",
	COUNT: "count",
	DATA: "data",
	LENGTH: "length",
	MASS: "mass",
	OTHER: "other",
	SESSION: "session",
	TEMPERATURE: "temperature",
	TIME: "time",
	VOLUME: "volume",
} as const;

export type UomCategory = (typeof UOM_CATEGORY)[keyof typeof UOM_CATEGORY];

export const PAYMENT_METHOD_TYPE = {
	BANK_ACCOUNT: "bank_account",
	CARD: "card",
	CHEQUE: "cheque",
	IMPS: "imps",
	UPI: "upi",
} as const;

export type PaymentMethodType = (typeof PAYMENT_METHOD_TYPE)[keyof typeof PAYMENT_METHOD_TYPE];

export const PAYMENT_METHOD_STATUS = {
	ACTIVE: "active",
	ARCHIVED: "archived",
	INACTIVE: "inactive",
} as const;

export type PaymentMethodStatus =
	(typeof PAYMENT_METHOD_STATUS)[keyof typeof PAYMENT_METHOD_STATUS];

export const PAYMENT_METHOD_DIRECTION = {
	BOTH: "both",
	INBOUND: "inbound",
	OUTBOUND: "outbound",
} as const;

export type PaymentMethodDirection =
	(typeof PAYMENT_METHOD_DIRECTION)[keyof typeof PAYMENT_METHOD_DIRECTION];

export const CARD_BRAND = {
	AMEX: "amex",
	MASTERCARD: "mastercard",
	OTHER: "other",
	RUPAY: "rupay",
	VISA: "visa",
} as const;

export type CardBrand = (typeof CARD_BRAND)[keyof typeof CARD_BRAND];

export const ORG_BRANCH_TYPE = {
	FACTORY: "factory",
	HEADQUARTERS: "headquarters",
	OFFICE: "office",
	OTHER: "other",
	REMOTE: "remote",
	STORE: "store",
	WAREHOUSE: "warehouse",
} as const;

export type OrgBranchType = (typeof ORG_BRANCH_TYPE)[keyof typeof ORG_BRANCH_TYPE];

export const CHANNEL_TYPE = {
	EMAIL: "email",
	OTHER: "other",
	PUSH: "push",
	SMS: "sms",
	WHATSAPP: "whatsapp",
} as const;

export type ChannelType = (typeof CHANNEL_TYPE)[keyof typeof CHANNEL_TYPE];

export const CHANNEL_SOURCE = {
	HOST: "host",
	TENANT: "tenant",
} as const;

export type ChannelSource = (typeof CHANNEL_SOURCE)[keyof typeof CHANNEL_SOURCE];

export const CHANNEL_STATUS = {
	ACTIVE: "active",
	EXPIRED: "expired",
	INACTIVE: "inactive",
	REVOKED: "revoked",
} as const;

export type ChannelStatus = (typeof CHANNEL_STATUS)[keyof typeof CHANNEL_STATUS];

export const PROVIDER_KIND = {
	OTHER: "other",
	POSTMARK: "postmark",
	RESEND: "resend",
	SES: "ses",
	SMTP: "smtp",
	TWILIO: "twilio",
	WHATSAPP_BUSINESS_API: "whatsapp_business_api",
} as const;

export type ProviderKind = (typeof PROVIDER_KIND)[keyof typeof PROVIDER_KIND];

export const RECIPIENT_TYPE = {
	CONTACT: "contact",
	USER: "user",
} as const;

export type RecipientType = (typeof RECIPIENT_TYPE)[keyof typeof RECIPIENT_TYPE];

export const NOTIFICATION_STATUS = {
	DISMISSED: "dismissed",
	READ: "read",
	UNREAD: "unread",
} as const;

export type NotificationStatus = (typeof NOTIFICATION_STATUS)[keyof typeof NOTIFICATION_STATUS];

export const NOTIFICATION_SEVERITY = {
	IMPORTANT: "important",
	NORMAL: "normal",
	URGENT: "urgent",
} as const;

export type NotificationSeverity =
	(typeof NOTIFICATION_SEVERITY)[keyof typeof NOTIFICATION_SEVERITY];

export const MESSAGE_STATUS = {
	DELIVERED: "delivered",
	FAILED: "failed",
	QUEUED: "queued",
	SENDING: "sending",
	SENT: "sent",
} as const;

export type MessageStatus = (typeof MESSAGE_STATUS)[keyof typeof MESSAGE_STATUS];

export const NOTE_TYPE = {
	CALL: "call",
	CONTRACT_RENEWAL: "contract_renewal",
	EMAIL: "email",
	GENERAL: "general",
	ISSUE: "issue",
	MEETING: "meeting",
} as const;

export type NoteType = (typeof NOTE_TYPE)[keyof typeof NOTE_TYPE];

export const COMPLIANCE_CATEGORY = {
	AUDIT: "audit",
	CERTIFICATE: "certificate",
	DATA_PRIVACY: "data_privacy",
	ENVIRONMENTAL: "environmental",
	FINANCIAL: "financial",
	HR: "hr",
	INSURANCE: "insurance",
	LEGAL: "legal",
	LICENSE: "license",
	OTHER: "other",
	PERMIT: "permit",
	PROPERTY: "property",
	REGULATORY: "regulatory",
	SAFETY: "safety",
	TAX: "tax",
	VEHICLE: "vehicle",
} as const;

export type ComplianceCategory = (typeof COMPLIANCE_CATEGORY)[keyof typeof COMPLIANCE_CATEGORY];

export const RENEWAL_FREQUENCY = {
	ANNUAL: "annual",
	BIENNIAL: "biennial",
	MONTHLY: "monthly",
	ONE_TIME: "one_time",
	QUARTERLY: "quarterly",
	SEMI_ANNUAL: "semi_annual",
	TRIENNIAL: "triennial",
} as const;

export type RenewalFrequency = (typeof RENEWAL_FREQUENCY)[keyof typeof RENEWAL_FREQUENCY];

/**
 * Keys under this prefix are tenant-wide settings (org.*); every other key is
 * scoped to the acting user.
 */
export const SETTING_KEY_PREFIX = {
	ORG: "org.",
} as const;

/**
 * Settings keys, namespaced by scope: `org.*` keys are tenant-wide, all other
 * keys are per-user.
 */
export const SETTING_KEYS = {
	DEFAULT_RANGE: "default_range",
	DEFAULT_VIEW: "default_view",
	HOME_DASHBOARD: "home_dashboard",
	ORG_BRANDING: "org.branding",
	ORG_ID: "org.id",
	ORG_LOGO: "org.logo",
	THEME: "theme",
	TIMEZONE: "timezone",
} as const;

export type SettingKey = (typeof SETTING_KEYS)[keyof typeof SETTING_KEYS];
