import { z } from "zod";

import { IdSchema, LimitSchema, NameSchema, OffsetSchema } from "#/schemas/primitives";
import { EmailSchema, PasswordSchema } from "#/schemas/utils";

export const OrganizationMemberRoleSchema = z.enum(["admin", "member"]);
export type OrganizationMemberRole = z.infer<typeof OrganizationMemberRoleSchema>;

export interface OrganizationMemberRow {
	createdAt: Date;
	email: string;
	id: string;
	name: string;
	role: string;
	userId: string;
}

export interface OrganizationMemberDto {
	createdAt: string;
	email: string;
	id: string;
	name: string;
	role: string;
	userId: string;
}

export const AddOrganizationMemberSchema = z.object({
	email: z.optional(EmailSchema),
	name: z.optional(NameSchema),
	organizationId: IdSchema,
	password: z.optional(PasswordSchema),
	role: OrganizationMemberRoleSchema,
	userId: z.optional(IdSchema),
});
export type AddOrganizationMemberInput = z.infer<typeof AddOrganizationMemberSchema>;

export const UpdateOrganizationMemberSchema = z.object({
	organizationId: IdSchema,
	role: OrganizationMemberRoleSchema,
	userId: IdSchema,
});
export type UpdateOrganizationMemberInput = z.infer<typeof UpdateOrganizationMemberSchema>;

export const OrganizationMemberKeySchema = z.object({
	organizationId: IdSchema,
	userId: IdSchema,
});
export type OrganizationMemberKey = z.infer<typeof OrganizationMemberKeySchema>;

export const OrganizationMemberFiltersSchema = z.object({
	limit: LimitSchema,
	offset: OffsetSchema,
	organizationId: IdSchema,
});
export type OrganizationMemberFilters = z.infer<typeof OrganizationMemberFiltersSchema>;

export const UserOrganizationFiltersSchema = z.object({
	limit: LimitSchema,
	offset: OffsetSchema,
	userId: IdSchema,
});
export type UserOrganizationFilters = z.infer<typeof UserOrganizationFiltersSchema>;
