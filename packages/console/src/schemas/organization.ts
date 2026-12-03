import { z } from "zod";

import { OrganizationStatusSchema } from "#/schemas/enums";
import { LogoStorageKeySchema } from "#/schemas/logo";
import {
	HexColorSchema,
	IdSchema,
	LimitSchema,
	NameSchema,
	OffsetSchema,
	SlugSchema,
} from "#/schemas/primitives";

export const OrganizationBrandingSettingsSchema = z.object({
	primaryColor: z.optional(HexColorSchema),
});
export type OrganizationBrandingSettings = z.infer<typeof OrganizationBrandingSettingsSchema>;

export const CreateOrganizationSchema = z.object({
	contractorId: z.optional(z.nullable(IdSchema)),
	logo: z.optional(z.nullable(LogoStorageKeySchema)),
	name: NameSchema,
	plan: z.optional(z.nullable(z.string())),
	slug: SlugSchema,
	userId: IdSchema,
});
export type CreateOrganizationInput = z.infer<typeof CreateOrganizationSchema>;

export const UpdateOrganizationSchema = z.object({
	branding: z.optional(z.nullable(OrganizationBrandingSettingsSchema)),
	contractorId: z.optional(z.nullable(IdSchema)),
	logo: z.optional(z.nullable(LogoStorageKeySchema)),
	name: z.optional(NameSchema),
	plan: z.optional(z.nullable(z.string())),
	slug: z.optional(SlugSchema),
	status: z.optional(OrganizationStatusSchema),
	suspendedReason: z.optional(z.nullable(z.string())),
});
export type UpdateOrganizationInput = z.infer<typeof UpdateOrganizationSchema>;

export const OrganizationFiltersSchema = z.object({
	contractorId: z.optional(IdSchema),
	limit: LimitSchema,
	offset: OffsetSchema,
	plan: z.optional(z.string()),
	search: z.optional(z.string()),
	status: z.optional(OrganizationStatusSchema),
});
export type OrganizationFilters = z.infer<typeof OrganizationFiltersSchema>;
