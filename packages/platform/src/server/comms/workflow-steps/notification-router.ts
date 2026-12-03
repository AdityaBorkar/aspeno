import { and, asc, eq, isNull, or } from "drizzle-orm";
import type { PostgresDatabase } from "drizzle-orm/postgres";
import { z } from "zod";

import { commsPreference } from "#/server/comms/db-schemas";
import type { CommsChannel } from "#/server/comms/db-schemas/channel";
import type { EnsureDefaultsInput } from "#/server/comms/schemas/channel";
import type { NotifyInput } from "#/server/comms/schemas/notification";
import type { ChannelType, NotificationChannelType } from "#/server/comms/utils/constants";
import {
	CHANNEL_TYPE,
	DEFAULT_REQUESTED_CHANNEL_TYPES,
	MASTER_ENTITY_TYPE,
	SETTING_KEYS,
} from "#/server/comms/utils/constants";
import { resolveDefaultChannel } from "#/server/comms/workflow-steps/channel-resolver";
import type { ChannelScope } from "#/server/comms/workflow-steps/channel-resolver";
import type { ResolvedRecipient } from "#/server/comms/workflow-steps/recipient-resolver";
import { getSetting } from "#/server/comms/workflow-steps/settings-service";

export interface RoutedOutOfBand {
	channelType: ChannelType;
	channel: CommsChannel | null;
}
export interface RoutingResult {
	channelTypes: NotificationChannelType[];
	outOfBand: RoutedOutOfBand[];
}
export interface NotificationRouterDeps {
	db: PostgresDatabase;
	ensureDefaults: {
		run: (input: { input: EnsureDefaultsInput }) => Promise<{
			materialized: number;
		}>;
	};
	tenantId?: string;
}
export async function routeNotification(
	input: NotifyInput,
	resolved: ResolvedRecipient,
	deps: NotificationRouterDeps,
): Promise<RoutingResult> {
	const requested = input.channelTypes ?? [...DEFAULT_REQUESTED_CHANNEL_TYPES];
	const suppressOutOfBand = await readSuppressOutOfBand(deps.db);
	const preferenceRules = await loadPreferenceRules(resolved, input.type, deps.db);
	const scope = tenantScope(deps.tenantId);
	// Push has no per-tenant channel: fan-out targets the recipient's stored
	// browser subscriptions, so it joins `outOfBand` with a null channel instead
	// of going through channel resolution.
	const pushRequested =
		requested.includes(CHANNEL_TYPE.PUSH) &&
		!suppressOutOfBand &&
		isEnabled(preferenceRules, CHANNEL_TYPE.PUSH);
	const channelTypesToResolve = requested.filter(
		(channelType): channelType is ChannelType =>
			channelType !== "inapp" &&
			channelType !== CHANNEL_TYPE.PUSH &&
			!suppressOutOfBand &&
			isEnabled(preferenceRules, channelType),
	);
	const channelOutOfBand: RoutedOutOfBand[] = await Promise.all(
		channelTypesToResolve.map(async (channelType) => {
			const channel = await resolveDefaultChannel(channelType, scope, {
				db: deps.db,
				ensureDefaults: deps.ensureDefaults,
			});
			return { channel, channelType };
		}),
	);
	const outOfBand: RoutedOutOfBand[] = pushRequested
		? [...channelOutOfBand, { channel: null, channelType: CHANNEL_TYPE.PUSH }]
		: channelOutOfBand;
	const channelTypes = requested.filter((channelType) =>
		channelType === "inapp"
			? isEnabled(preferenceRules, channelType)
			: outOfBand.some((decision) => decision.channelType === channelType),
	);
	return { channelTypes, outOfBand };
}
interface PreferenceRule {
	channelType: string;
	enabled: boolean;
	priority: number;
}
async function loadPreferenceRules(
	resolved: ResolvedRecipient,
	type: string,
	db: PostgresDatabase,
): Promise<Map<string, PreferenceRule>> {
	const rules = new Map<string, PreferenceRule>();
	if (resolved.recipientType !== "user") {
		return rules;
	}
	const rows = await db
		.select()
		.from(commsPreference)
		.where(
			and(
				eq(commsPreference.user_id, resolved.recipientId),
				or(eq(commsPreference.type, type), isNull(commsPreference.type)),
			),
		)
		// Specific (non-null type) rows sort after defaults so they overwrite
		// deterministically; channel ordering keeps the merge stable.
		.orderBy(asc(commsPreference.type), asc(commsPreference.channel_type));
	for (const row of rows) {
		const current = rules.get(row.channel_type);
		if (current && !row.type) {
			continue;
		}
		rules.set(row.channel_type, {
			channelType: row.channel_type,
			enabled: row.enabled,
			priority: row.priority,
		});
	}
	return rules;
}
function isEnabled(
	rules: Map<string, PreferenceRule>,
	channelType: NotificationChannelType,
): boolean {
	const rule = rules.get(channelType);
	return rule ? rule.enabled : true;
}
function tenantScope(tenantId?: string): ChannelScope {
	return {
		entityId: tenantId ?? "default",
		entityType: MASTER_ENTITY_TYPE.ORGANIZATION,
	};
}
async function readSuppressOutOfBand(db: PostgresDatabase): Promise<boolean> {
	const value = await getSetting(db, SETTING_KEYS.SUPPRESS_OUT_OF_BAND);
	if (value === null) {
		return false;
	}
	const parsed = z.safeParse(z.boolean(), value);
	return parsed.success ? parsed.data : false;
}
