import { organizations } from "@aspeno/platform/server/db-schemas";

import { organizationCompanion } from "#/definitions/db";

/**
 * Shared projection of an organization: `name`, `slug`, `logo`, `metadata`,
 * and `createdAt` come from the better-auth `organization` row; lifecycle and
 * companion fields come from `managed_organization`. Every organization read
 * joins through this shape so the two tables stay consistent.
 */
export const organizationProjection = {
	branding: organizationCompanion.branding,
	contractorId: organizationCompanion.contractor_id,
	createdAt: organizations.createdAt,
	id: organizations.id,
	logo: organizations.logo,
	metadata: organizations.metadata,
	name: organizations.name,
	plan: organizationCompanion.plan,
	signupAt: organizationCompanion.signup_at,
	slug: organizations.slug,
	status: organizationCompanion.status,
	suspendedAt: organizationCompanion.suspended_at,
	suspendedReason: organizationCompanion.suspended_reason,
	updatedAt: organizationCompanion.updated_at,
} as const;
