import { boolean, index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { commsChannelTypeEnum } from "#/server/comms/db-schemas/enums";
import { uuidv7 } from "#/server/db/schema/data-types";
import type { JsonValue } from "#/server/types";

export const commsTemplate = pgTable(
	"template",
	{
		body: text().notNull(),
		channel_type: commsChannelTypeEnum().notNull(),
		created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
		id: uuidv7().primaryKey(),
		is_active: boolean().notNull().default(true),
		metadata: jsonb().$type<Record<string, JsonValue> | null>(),
		name: text().notNull(),
		provider_template_id: text(),
		subject: text(),
		updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [index("idx_template_channel_name").on(table.channel_type, table.name)],
);

export type CommsTemplate = typeof commsTemplate.$inferSelect;
export type NewCommsTemplate = typeof commsTemplate.$inferInsert;
