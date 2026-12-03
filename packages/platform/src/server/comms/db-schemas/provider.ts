import { boolean, index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { commsProviderKindEnum } from "#/server/comms/db-schemas/enums";
import { uuidv7 } from "#/server/db/schema/data-types";
import type { JsonValue } from "#/server/types";

export const commsProvider = pgTable(
	"provider",
	{
		created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
		credential_ref: text().notNull(),
		default_sender_address: text(),
		id: uuidv7().primaryKey(),
		is_active: boolean().notNull().default(true),
		kind: commsProviderKindEnum().notNull(),
		metadata: jsonb().$type<Record<string, JsonValue> | null>(),
		name: text().notNull(),
		updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		index("idx_provider_kind").on(table.kind),
		index("idx_provider_active").on(table.is_active),
	],
);

export type CommsProvider = typeof commsProvider.$inferSelect;
export type NewCommsProvider = typeof commsProvider.$inferInsert;
