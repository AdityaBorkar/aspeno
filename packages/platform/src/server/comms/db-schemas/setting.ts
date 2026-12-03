import { index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { uuidv7 } from "#/server/db/schema/data-types";
import type { JsonValue } from "#/server/types";

export const commsSetting = pgTable(
	"setting",
	{
		created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
		id: uuidv7().primaryKey(),
		key: text().notNull().unique(),
		updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
		value: jsonb().notNull().$type<JsonValue>(),
	},
	(table) => [index("idx_setting_key").on(table.key)],
);

export type CommsSetting = typeof commsSetting.$inferSelect;
export type NewCommsSetting = typeof commsSetting.$inferInsert;
