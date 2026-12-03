import type { StorageUnit } from "@aspeno/platform/server";
import { organizations } from "@aspeno/platform/server/db-schemas";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

import { organizationCompanion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { StorageBucketFiltersSchema } from "#/schemas/storage";

export interface StorageBucketRow {
	bucket: string;
	error?: string;
	exists: boolean;
	kind: "control-plane" | "tenant" | "other";
	objectCount: number | null;
	tenantId: string | null;
	tenantName: string | null;
	tenantSlug: string | null;
	totalBytes: number | null;
}

/**
 * List S3 buckets managed by this repo: the control bucket plus one
 * bucket per tenant (mirroring isolated tenant databases). Tenant rows
 * come from the control-plane database; existence and usage are probed
 * via the platform Storage unit, the single owner of bucket naming.
 */
function bucketRank(kind: StorageBucketRow["kind"]): number {
	return kind === "control-plane" ? 0 : kind === "tenant" ? 1 : 2;
}

interface BucketOwner {
	name: string;
	slug: string;
	tenantId: string;
}

type ProbeStorage = Pick<StorageUnit, "bucketExists" | "getBucketUsage">;

function resolveBucketKind(
	bucket: string,
	controlBucket: string,
	owner: BucketOwner,
): StorageBucketRow["kind"] {
	if (bucket === controlBucket) {
		return "control-plane";
	}
	if (owner.tenantId) {
		return "tenant";
	}
	return "other";
}

function ownerColumns(
	owner: BucketOwner,
): Pick<StorageBucketRow, "tenantId" | "tenantName" | "tenantSlug"> {
	return {
		tenantId: owner.tenantId || null,
		tenantName: owner.name || null,
		tenantSlug: owner.slug || null,
	};
}

async function probeBucket(
	storage: ProbeStorage,
	controlBucket: string,
	bucket: string,
	owner: BucketOwner,
): Promise<StorageBucketRow> {
	const kind = resolveBucketKind(bucket, controlBucket, owner);
	const ownership = ownerColumns(owner);
	try {
		const exists = await storage.bucketExists(bucket);
		if (!exists) {
			return { bucket, exists: false, kind, objectCount: null, ...ownership, totalBytes: null };
		}
		const usage = await storage.getBucketUsage(bucket);
		return {
			bucket,
			exists: true,
			kind,
			objectCount: usage.objectCount,
			...ownership,
			totalBytes: usage.totalBytes,
		};
	} catch (error) {
		return {
			bucket,
			error: error instanceof Error ? error.message : String(error),
			exists: false,
			kind,
			objectCount: null,
			...ownership,
			totalBytes: null,
		};
	}
}
export const listStorageBuckets = Workflow.name("storage.list")
	.input(
		z.object({
			filters: StorageBucketFiltersSchema,
		}),
	)
	.auth({ action: "READ", resource: "STORAGE" })
	.handler(async (input, ctx): Promise<StorageBucketRow[]> => {
		const { storage } = ctx;
		const tenants = await ctx.step.run("query-tenants", async () =>
			ctx.dbUnit.db
				.select({
					id: organizations.id,
					name: organizations.name,
					slug: organizations.slug,
					status: organizationCompanion.status,
				})
				.from(organizationCompanion)
				.innerJoin(organizations, eq(organizations.id, organizationCompanion.id))
				.orderBy(asc(organizations.name))
				.limit(500)
				.offset(0),
		);

		const known = new Map<string, { name: string; slug: string; tenantId: string }>();
		const { controlBucket } = storage;
		known.set(controlBucket, { name: "", slug: "", tenantId: "$global" });
		for (const tenant of tenants) {
			known.set(storage.resolveBucketName(tenant.id), {
				name: tenant.name,
				slug: tenant.slug,
				tenantId: tenant.id,
			});
		}

		const s3Buckets = await ctx.step.run("list-buckets", async () => {
			try {
				return await storage.listBuckets();
			} catch (error) {
				ctx.log.error(
					"Storage bucket listing failed",
					error instanceof Error ? error : new Error(String(error)),
					{ phase: "list-buckets" },
				);
				return null;
			}
		});
		if (s3Buckets === null) {
			throw new Error("S3 bucket listing failed; is the storage endpoint reachable?");
		}
		for (const bucket of s3Buckets) {
			if (storage.isManagedBucket(bucket) && !known.has(bucket)) {
				known.set(bucket, { name: "", slug: "", tenantId: "" });
			}
		}

		const rows = await ctx.step.run("probe-buckets", async () => {
			const entries = [...known.entries()];
			const probed = await Promise.all(
				entries.map(([bucket, owner]) => probeBucket(storage, controlBucket, bucket, owner)),
			);
			probed.sort(
				(a, b) => bucketRank(a.kind) - bucketRank(b.kind) || a.bucket.localeCompare(b.bucket),
			);
			return probed;
		});

		const parsed = input.filters;
		const search = parsed.search?.trim().toLowerCase();
		const filtered = search
			? rows.filter((row) =>
					[row.bucket, row.tenantName ?? "", row.tenantSlug ?? ""]
						.join(" ")
						.toLowerCase()
						.includes(search),
				)
			: rows;
		const { offset } = parsed;
		const { limit } = parsed;
		return filtered.slice(offset, offset + limit);
	});
