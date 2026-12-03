import { uuidv7 } from "@aspeno/platform/server";
import { boolean, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import {
	masterCardBrandEnum,
	masterEntityTypeEnum,
	masterPaymentMethodDirectionEnum,
	masterPaymentMethodStatusEnum,
	masterPaymentMethodTypeEnum,
} from "#/definitions/db/enums";

export const masterPaymentMethod = pgTable(
	"master_payment_method",
	{
		account_holder_name: text(),
		account_number: text(),
		account_type: text(),
		bank_name: text(),
		branch_name: text(),
		card_brand: masterCardBrandEnum(),
		card_expiry_month: integer(),
		card_expiry_year: integer(),
		card_last4: text(),
		cheque_series: text(),
		code: text(),
		created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
		currency: text(),
		details: jsonb(),
		direction: masterPaymentMethodDirectionEnum().notNull(),
		entity_id: text().notNull(),
		entity_type: masterEntityTypeEnum().notNull(),
		id: uuidv7().primaryKey(),
		is_active: boolean().notNull().default(true),
		is_primary: boolean().notNull().default(false),
		metadata: jsonb(),
		name: text().notNull(),
		routing_number: text(),
		status: masterPaymentMethodStatusEnum().notNull().default("active"),
		swift_code: text(),
		type: masterPaymentMethodTypeEnum().notNull(),
		updated_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
		upi_id: text(),
	},
	(table) => [
		index("idx_master_payment_method_entity").on(table.entity_type, table.entity_id),
		index("idx_master_payment_method_is_active").on(table.is_active),
		index("idx_master_payment_method_is_primary").on(table.is_primary),
		index("idx_master_payment_method_name").on(table.name),
		index("idx_master_payment_method_type").on(table.type),
	],
);

export type MasterPaymentMethod = typeof masterPaymentMethod.$inferSelect;
export type NewMasterPaymentMethod = typeof masterPaymentMethod.$inferInsert;
