import { z } from "zod";

import {
	FILE_NAME_PATTERN,
	LOGO_ALLOWED_CONTENT_TYPES,
	LOGO_KEY_PREFIX,
	MAX_LOGO_SIZE,
} from "#/lib/constants";
import { IdSchema } from "#/schemas/primitives";

export { FILE_NAME_PATTERN, LOGO_ALLOWED_CONTENT_TYPES, LOGO_KEY_PREFIX, MAX_LOGO_SIZE };
export type { LogoContentType } from "#/lib/constants";

export const LogoContentTypeSchema = z.enum([...LOGO_ALLOWED_CONTENT_TYPES]);
/**
 * Storage reference for a logo.
 *
 * Logos are binary objects owned by the platform Storage unit. The database
 * never stores bytes, data URLs, or external URLs — it stores the Storage
 * logical key (for example `logos/organization/<id>/logo.png`). Use the logo
 * upload workflows to write bytes through Storage, then persist the returned
 * key. Resolve a display URL with the logo download-url workflows.
 */
export const LogoStorageKeySchema = z
	.string()
	.min(1, "Logo storage key is required")
	.max(1024, "Logo storage key must be at most 1024 characters")
	.regex(
		/^logos\//,
		"Logo must be a Storage key starting with logos/ — upload via the logo upload workflow",
	);
export type LogoStorageKey = z.infer<typeof LogoStorageKeySchema>;
export const LogoFileNameSchema = z
	.string()
	.min(1, "File name is required")
	.max(255, "File name must be at most 255 characters")
	.regex(FILE_NAME_PATTERN, "File name must not contain path separators");
export const UploadLogoSchema = z.object({
	body: z.unknown(),
	contentType: LogoContentTypeSchema,
	fileName: LogoFileNameSchema,
	id: IdSchema,
});
export type UploadLogoInput = z.infer<typeof UploadLogoSchema>;
export const RemoveLogoSchema = z.object({
	id: IdSchema,
});
export type RemoveLogoInput = z.infer<typeof RemoveLogoSchema>;
export const LogoUrlSchema = z.object({
	expiresIn: z.optional(z.number().int()),
	id: IdSchema,
});
export type LogoUrlInput = z.infer<typeof LogoUrlSchema>;
export const IssueLogoUploadUrlSchema = z.object({
	contentType: LogoContentTypeSchema,
	expiresIn: z.optional(z.number().int()),
	fileName: LogoFileNameSchema,
	id: IdSchema,
});
export type IssueLogoUploadUrlInput = z.infer<typeof IssueLogoUploadUrlSchema>;
export const AttachLogoSchema = z.object({
	id: IdSchema,
	storageKey: LogoStorageKeySchema,
});
export type AttachLogoInput = z.infer<typeof AttachLogoSchema>;
