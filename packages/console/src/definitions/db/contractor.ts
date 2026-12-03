import { uuidv7 } from "@aspen-os/platform/server";
import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * Control-plane contact profile for an implementation partner. A contractor
 * is not a login user — it holds profile/contact information only (name,
 * email, phone, company, notes) and never appears in the auth `user` table.
 * Organizations link to their contractor via
 * `managed_organization.contractor_id` (soft link, workflow-enforced).
 */
export const contractor = pgTable(
	"contractor",
	{
		company: text(),
		created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
		email: text(),
		id: uuidv7().primaryKey(),
		name: text().notNull(),
		notes: text(),
		phone: text(),
		updated_at: timestamp({ withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date()),
	},
	(table) => [
		index("idx_contractor_email").on(table.email),
		index("idx_contractor_name").on(table.name),
	],
);

export type Contractor = typeof contractor.$inferSelect;
export type NewContractor = typeof contractor.$inferInsert;
