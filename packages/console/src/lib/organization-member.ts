import type { OrganizationMemberDto, OrganizationMemberRow } from "#/schemas/organization-member";

/**
 * Single mapper for organization members. `createdAt` is serialized to ISO here
 * so server-direct and HTTP callers observe the same shape.
 */
export function toOrganizationMemberDto(row: OrganizationMemberRow): OrganizationMemberDto {
	return {
		createdAt: row.createdAt.toISOString(),
		email: row.email,
		id: row.id,
		name: row.name,
		role: row.role,
		userId: row.userId,
	};
}
