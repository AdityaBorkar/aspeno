import type { PostgresDatabase } from "drizzle-orm/postgres";
import { z } from "zod";

import type { DatabaseUnit } from "#/server/db";
import type { JsonValue } from "#/server/types";
import { isGlobalTenantId } from "#/server/utils";
/**
 * Canonical tenant routing for comms background work. `tenantId` is
 * load-bearing (it selects the database), so every reader goes through here:
 * - `tenantIdFromMetadata` returns null when absent (fail closed at call site).
 * - `requireTenantIdFromMetadata` throws instead of defaulting to "default".
 */
const TenantMetadataSchema = z.object({ tenantId: z.optional(z.string()) });
export function tenantIdFromMetadata(
	metadata: Record<string, JsonValue> | null | undefined,
): string | null {
	const parsed = z.safeParse(TenantMetadataSchema, metadata ?? {});
	if (!parsed.success || !parsed.data.tenantId) {
		return null;
	}
	return parsed.data.tenantId;
}
export function requireTenantIdFromMetadata(
	metadata: Record<string, JsonValue> | null | undefined,
	scope: string,
): string {
	const tenantId = tenantIdFromMetadata(metadata);
	if (!tenantId) {
		throw new Error(`Cannot route ${scope}: message metadata is missing tenantId.`);
	}
	return tenantId;
}
export async function runInTenantContext<TValue>(
	dbUnit: DatabaseUnit,
	tenantId: string,
	fn: (db: PostgresDatabase) => Promise<TValue>,
): Promise<TValue> {
	if (isGlobalTenantId(tenantId)) {
		return fn(dbUnit.controlPlaneDb);
	}
	const db = await dbUnit.getTenantDb(tenantId);
	return fn(db);
}
