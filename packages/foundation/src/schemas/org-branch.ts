import { z } from "zod";

import { OrgBranchTypeSchema } from "#/schemas/enums";
import { LimitSchema, OffsetSchema } from "#/schemas/primitives";
import { GstinSchema, IdSchema, NameSchema, OrgBranchCodeSchema } from "#/schemas/utils";
/**
 * Org branch identity only. Postal addresses live in `master_address`
 * (`entityType: "org_branch"`, canonical `AddressSchema` in `@aspeno/foundation`),
 * contacts in `master_contact` (`entityType: "org_branch"`), and free-text notes
 * in `note` (org_branch scope). Do not re-add inline address/contact/note fields here.
 *
 * Billing/location pointers reference an address/contact row anywhere in the
 * tenant; `null` clears the pointer.
 */
export const CreateOrgBranchSchema = z.object({
	billingAddressId: z.optional(z.nullable(IdSchema)),
	billingContactId: z.optional(z.nullable(IdSchema)),
	code: OrgBranchCodeSchema,
	gstin: z.optional(z.nullable(GstinSchema)),
	locationAddressId: z.optional(z.nullable(IdSchema)),
	locationContactId: z.optional(z.nullable(IdSchema)),
	metadata: z.optional(z.nullable(z.object({}))),
	name: NameSchema,
	parentOrgBranch: z.optional(z.nullable(z.string())),
	type: OrgBranchTypeSchema,
});
export type CreateOrgBranchInput = z.infer<typeof CreateOrgBranchSchema>;
export const UpdateOrgBranchSchema = z.object({
	billingAddressId: z.optional(z.nullable(IdSchema)),
	billingContactId: z.optional(z.nullable(IdSchema)),
	code: z.optional(OrgBranchCodeSchema),
	gstin: z.optional(z.nullable(GstinSchema)),
	locationAddressId: z.optional(z.nullable(IdSchema)),
	locationContactId: z.optional(z.nullable(IdSchema)),
	metadata: z.optional(z.nullable(z.object({}))),
	name: z.optional(NameSchema),
	parentOrgBranch: z.optional(z.nullable(z.string())),
	type: z.optional(OrgBranchTypeSchema),
});
export type UpdateOrgBranchInput = z.infer<typeof UpdateOrgBranchSchema>;
export const OrgBranchFiltersSchema = z.object({
	limit: LimitSchema,
	offset: OffsetSchema,
	parentOrgBranch: z.optional(z.string()),
	search: z.optional(z.string()),
	type: z.optional(OrgBranchTypeSchema),
});
export type OrgBranchFilters = z.infer<typeof OrgBranchFiltersSchema>;
export interface OrgBranchTreeNode {
	children: OrgBranchTreeNode[];
	id: string;
	name: string;
}
