export const ORGANIZATION_STATUS = {
	ACTIVE: "active",
	CHURNED: "churned",
	ONBOARDING: "onboarding",
	SUSPENDED: "suspended",
} as const;

export type OrganizationStatus = (typeof ORGANIZATION_STATUS)[keyof typeof ORGANIZATION_STATUS];

export const LOGO_ALLOWED_CONTENT_TYPES = [
	"image/avif",
	"image/gif",
	"image/jpeg",
	"image/png",
	"image/svg+xml",
	"image/webp",
] as const;
export type LogoContentType = (typeof LOGO_ALLOWED_CONTENT_TYPES)[number];
export const MAX_LOGO_SIZE = 2 * 1024 * 1024;
export const LOGO_KEY_PREFIX = "logos/";

/**
 * File names must not contain path separators. Validation (`LogoFileNameSchema`)
 * tests FILE_NAME_PATTERN; `sanitizeFileName` strips FILE_NAME_SEPARATOR_PATTERN.
 * Both live here so the rule has a single home.
 */
export const FILE_NAME_PATTERN = /^[^/\\]+$/;
export const FILE_NAME_SEPARATOR_PATTERN = /[/\\]+/g;
