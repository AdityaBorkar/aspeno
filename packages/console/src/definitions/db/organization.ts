import type { JsonValue } from "@aspen-os/platform/server";
import { organizations } from "@aspen-os/platform/server/db-schemas";
import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { organizationStatusEnum } from "#/definitions/db/enums";

/**
 * Control-plane companion to a better-auth `organization` row, sharing its
 * primary key 1:1. Holds what better-auth does not: branding, lifecycle
 * status, plan, contractor assignment, and signup/suspension stamps.
 * `name`, `slug`, `logo`, and `createdAt` live on the better-auth organization.
 * `contractor_id` is the assigned contractor's `contractor.id`.
 */
export const organizationCompanion = pgTable(
	"managed_organization",
	{
		branding: jsonb().$type<JsonValue>(),
		contractor_id: text(),
		id: text()
			.primaryKey()
			.references(() => organizations.id, { onDelete: "cascade" }),
		plan: text(),
		signup_at: timestamp({ withTimezone: true }).notNull(),
		status: organizationStatusEnum().notNull().default("onboarding"),
		suspended_at: timestamp({ withTimezone: true }),
		suspended_reason: text(),
		updated_at: timestamp({ withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date()),
	},
	(table) => [
		index("idx_managed_organization_status").on(table.status),
		index("idx_managed_organization_contractor").on(table.contractor_id),
		index("idx_managed_organization_plan").on(table.plan),
	],
);

export type OrganizationCompanion = typeof organizationCompanion.$inferSelect;
export type NewOrganizationCompanion = typeof organizationCompanion.$inferInsert;
