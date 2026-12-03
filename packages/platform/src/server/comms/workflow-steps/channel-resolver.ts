import { and, eq } from "drizzle-orm";
import type { PostgresDatabase } from "drizzle-orm/postgres";
import { z } from "zod";

import { commsChannel } from "#/server/comms/db-schemas";
import type { CommsChannel } from "#/server/comms/db-schemas/channel";
import type { EnsureDefaultsInput } from "#/server/comms/schemas/channel";
import type { ChannelType, MasterEntityType } from "#/server/comms/utils/constants";
import { SETTING_KEYS } from "#/server/comms/utils/constants";
import { getSetting } from "#/server/comms/workflow-steps/settings-service";

export interface ChannelScope {
	entityId: string;
	entityType: MasterEntityType;
}
export interface ChannelResolverDeps {
	db: PostgresDatabase;
	ensureDefaults: {
		run: (input: { input: EnsureDefaultsInput }) => Promise<{
			materialized: number;
		}>;
	};
}
export async function resolveDefaultChannel(
	type: ChannelType,
	scope: ChannelScope,
	deps: ChannelResolverDeps,
): Promise<CommsChannel | null> {
	const overrideId = await resolveOverrideId(type, deps.db);
	if (overrideId) {
		const overridden = await fetchActiveById(overrideId, scope, deps.db);
		if (overridden) {
			return overridden;
		}
	}
	const current = await fetchActiveDefault(type, scope, deps.db);
	if (current) {
		return current;
	}
	await deps.ensureDefaults.run({
		input: {
			channelTypes: [type],
			entityId: scope.entityId,
			entityType: scope.entityType,
		},
	});
	return fetchActiveDefault(type, scope, deps.db);
}
async function resolveOverrideId(type: ChannelType, db: PostgresDatabase): Promise<string | null> {
	const value = await getSetting(db, SETTING_KEYS.DEFAULT_CHANNELS);
	if (value === null) {
		return null;
	}
	// Primary validation happens at setting-write time (SetSettingSchema variant);
	// a parse failure here is treated as unset.
	const parsed = z.safeParse(z.record(z.string(), z.string()), value);
	if (!parsed.success) {
		return null;
	}
	return parsed.data[type] ?? null;
}
async function fetchActiveById(
	id: string,
	scope: ChannelScope,
	db: PostgresDatabase,
): Promise<CommsChannel | null> {
	const [row] = await db
		.select()
		.from(commsChannel)
		.where(
			and(
				eq(commsChannel.id, id),
				eq(commsChannel.entity_type, scope.entityType),
				eq(commsChannel.entity_id, scope.entityId),
				eq(commsChannel.status, "active"),
			),
		)
		.limit(1);
	return row ?? null;
}
async function fetchActiveDefault(
	type: ChannelType,
	scope: ChannelScope,
	db: PostgresDatabase,
): Promise<CommsChannel | null> {
	const [row] = await db
		.select()
		.from(commsChannel)
		.where(
			and(
				eq(commsChannel.type, type),
				eq(commsChannel.entity_type, scope.entityType),
				eq(commsChannel.entity_id, scope.entityId),
				eq(commsChannel.is_default, true),
				eq(commsChannel.status, "active"),
			),
		)
		.limit(1);
	return row ?? null;
}
