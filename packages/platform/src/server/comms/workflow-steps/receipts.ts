import { and, eq, inArray, ne, sql } from "drizzle-orm";
import type { PostgresDatabase } from "drizzle-orm/postgres";

import { commsMessage } from "#/server/comms/db-schemas";
import { MESSAGE_EVENTS } from "#/server/comms/pubsub";
import { runInTenantContext, tenantIdFromMetadata } from "#/server/comms/services/tenant";
import type { DatabaseUnit } from "#/server/db";
import type { PubSubUnit } from "#/server/pubsub";

export interface ProviderReceiptInput {
	error?: string;
	providerMessageId: string;
	status: "delivered" | "failed";
}

export interface ReceiptDeps {
	db: DatabaseUnit;
	pubsub: PubSubUnit;
}

/**
 * Correlates a provider receipt (webhook payload from SES SNS, Twilio status
 * callback, or Meta WhatsApp delivery status) with the outbound message by its
 * provider-side id. The host app wires adapter-specific webhook routes to this
 * handler; the receipt body is parsed at the route boundary before being passed
 * here.
 */
export async function handleProviderReceipt(
	input: ProviderReceiptInput,
	deps: ReceiptDeps,
): Promise<boolean> {
	const [message] = await deps.db.db
		.select()
		.from(commsMessage)
		.where(eq(commsMessage.provider_message_id, input.providerMessageId))
		.limit(1);

	if (!message) {
		return false;
	}

	const tenantId = message.tenant_id ?? tenantIdFromMetadata(message.metadata);
	if (!tenantId) {
		return false;
	}
	await runInTenantContext(deps.db, tenantId, async (db) => {
		const failure = input.error ?? "Provider reported a delivery failure.";
		if (input.status === "delivered") {
			await markDelivered(db, message);
			await deps.pubsub.publish(MESSAGE_EVENTS.DELIVERED, {
				at: new Date().toISOString(),
				messageId: message.id,
			});
		} else {
			await markFailed(db, message, failure);
			await deps.pubsub.publish(MESSAGE_EVENTS.FAILED, {
				attempts: message.attempts + 1,
				error: failure,
				messageId: message.id,
			});
		}
	});

	return true;
}

async function markDelivered(
	db: PostgresDatabase,
	message: typeof commsMessage.$inferSelect,
): Promise<void> {
	const at = new Date();
	await db
		.update(commsMessage)
		.set({ delivered_at: at, status: "delivered" })
		.where(and(eq(commsMessage.id, message.id), inArray(commsMessage.status, ["sent", "sending"])));
}

async function markFailed(
	db: PostgresDatabase,
	message: typeof commsMessage.$inferSelect,
	error: string,
): Promise<void> {
	await db
		.update(commsMessage)
		// SAFETY: atomic increment avoids lost updates on concurrent receipts.
		.set({ attempts: sql`${commsMessage.attempts} + 1`, last_error: error, status: "failed" })
		.where(and(eq(commsMessage.id, message.id), ne(commsMessage.status, "delivered")));
}
