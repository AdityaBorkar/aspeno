import { eq } from "drizzle-orm";
import type { PostgresDatabase } from "drizzle-orm/postgres";
import { z } from "zod";

import { commsProvider } from "#/server/comms/db-schemas";
import type { CommsChannel, CommsProvider, ProviderCredential } from "#/server/comms/types";
import type { KvStoreUnit } from "#/server/kv-store";

export async function resolveChannelCredential(
	channel: CommsChannel,
	kvStore: KvStoreUnit,
): Promise<ProviderCredential> {
	if (!channel.credential_ref) {
		throw new Error(
			`Channel "${channel.id}" has no credential ref; host channels resolve their provider credential instead.`,
		);
	}
	return resolveCredentialRef(channel.credential_ref, kvStore);
}
export async function resolveProviderCredential(
	provider: CommsProvider,
	kvStore: KvStoreUnit,
): Promise<ProviderCredential> {
	return resolveCredentialRef(provider.credential_ref, kvStore);
}
export async function resolveChannelProvider(
	channel: CommsChannel,
	db: PostgresDatabase,
): Promise<CommsProvider | null> {
	if (!channel.provider_id) {
		return null;
	}
	const [row] = await db
		.select()
		.from(commsProvider)
		.where(eq(commsProvider.id, channel.provider_id))
		.limit(1);
	return row ?? null;
}
export interface DeliveryCredentialInput {
	channel: CommsChannel;
	kvStore: KvStoreUnit;
	provider: CommsProvider | null;
}
/**
 * One home for delivery credential resolution. Host channels resolve their
 * provider credential; tenant channels resolve their own ref. Never returns
 * null and never swallows errors — failures carry channel/provider ids.
 */
export async function resolveDeliveryCredential(
	input: DeliveryCredentialInput,
): Promise<ProviderCredential> {
	const { channel, kvStore, provider } = input;
	if (channel.source === "host") {
		if (!provider) {
			throw new Error(`Host channel "${channel.id}" has no provider; cannot resolve credential.`);
		}
		try {
			return await resolveProviderCredential(provider, kvStore);
		} catch (error) {
			const detail = error instanceof Error ? error.message : String(error);
			throw new Error(
				`Provider credential for channel "${channel.id}" (provider "${provider.id}") could not be resolved: ${detail}`,
				{ cause: error },
			);
		}
	}
	try {
		return await resolveChannelCredential(channel, kvStore);
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error);
		throw new Error(`Credential for channel "${channel.id}" could not be resolved: ${detail}`, {
			cause: error,
		});
	}
}
async function resolveCredentialRef(
	credentialRef: string,
	kvStore: KvStoreUnit,
): Promise<ProviderCredential> {
	const value = await kvStore.get(credentialRef);
	if (value === null) {
		throw new Error(`Credential "${credentialRef}" not found in kvStore.`);
	}
	const parsed = z.safeParse(z.record(z.string(), z.string()), value);
	if (!parsed.success) {
		throw new Error(`Credential "${credentialRef}" is not a string record.`);
	}
	return parsed.data;
}
