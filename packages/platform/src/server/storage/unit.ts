import { z } from "zod";

import type { DatabaseUnit } from "#/server/db";
import { context, isGlobalTenantId } from "#/server/utils";
import { FileMetadataService } from "./file-metadata-service";
import { S3Adapter } from "./s3-adapter";
import { StorageConfigSchema } from "./types";
import type {
	FileObject,
	FileUploadInput,
	ListOptions,
	SignedPutUrlOptions,
	SignedUrlOptions,
	StorageConfig,
} from "./types";

function sanitizeBucketSegment(tenantId: string): string {
	const cleaned = tenantId
		.toLowerCase()
		.replace(/[^a-z0-9-]/g, "-")
		.replace(/-+/g, "-")
		.replace(/^-+|-+$/g, "");
	return cleaned || "tenant";
}

/**
 * S3-compatible object storage with Postgres metadata tracking and one
 * bucket per tenant (mirroring isolated Postgres databases).
 *
 * Key contract: every public method takes and returns **logical keys**
 * (caller-owned paths such as `documents/report.pdf`; never the config
 * prefix). The unit maps them to physical S3 keys as `<prefix>/<logical>`
 * inside the caller tenant's bucket. Callers must never embed the tenant
 * or prefix themselves.
 */
export class StorageUnit {
	readonly $name = "storage";
	private readonly config: StorageConfig;
	private readonly ops: S3Adapter;
	private readonly metadata: FileMetadataService;
	constructor(
		config: StorageConfig,
		{
			db,
		}: {
			db: DatabaseUnit<any>;
		},
	) {
		this.config = z.parse(StorageConfigSchema, config);
		this.metadata = new FileMetadataService(db.db);
		const getBucket = (): string =>
			this.resolveBucketName(context.getStore()?.tenantId ?? "$global");
		const getKey = (key: string): string => {
			const prefix = this.config.prefix ? `${this.config.prefix}/` : "";
			return `${prefix}${key}`;
		};
		this.ops = new S3Adapter({
			...this.config,
			getBucket,
			getKey,
			getKeyPrefix: () => getKey(""),
		});
	}
	async $cleanup(): Promise<void> {}

	/** Control-plane bucket used for `$global` context. */
	get controlBucket(): string {
		return this.config.bucket;
	}

	/** Base name tenant buckets are derived from; defaults to the control bucket. */
	get tenantBucketPrefix(): string {
		return this.config.tenantBucketPrefix ?? this.config.bucket;
	}

	/**
	 * Single source of truth for isolated tenant buckets, mirroring
	 * `DatabaseUnit.resolveDatabaseName`. `$global` (and `default`) map to the
	 * control bucket; every other tenant maps to
	 * `<tenantBucketPrefix>-<sanitizedTenantId>` (S3-safe, max 63 chars).
	 * Already-resolved bucket names pass through idempotently.
	 */
	resolveBucketName(tenantId: string): string {
		if (isGlobalTenantId(tenantId) || tenantId === "default" || tenantId === this.config.bucket) {
			return this.config.bucket;
		}
		const base = this.tenantBucketPrefix;
		if (tenantId.startsWith(`${base}-`)) {
			return tenantId;
		}
		const candidate = `${base}-${sanitizeBucketSegment(tenantId)}`;
		if (candidate.length <= 63) {
			return candidate;
		}
		return candidate.slice(0, 63).replace(/-+$/g, "") || base;
	}

	/** Buckets managed by this repo: control bucket + tenant prefix. */
	isManagedBucket(bucket: string): boolean {
		return bucket === this.config.bucket || bucket.startsWith(`${this.tenantBucketPrefix}-`);
	}

	/** Bucket for the ambient context tenant (or `$global` outside a scope). */
	getBucketForCurrentContext(): string {
		return this.resolveBucketName(context.getStore()?.tenantId ?? "$global");
	}

	/** Create the tenant's bucket when missing; returns the bucket name. */
	async provisionTenantBucket(tenantId: string): Promise<string> {
		const bucket = this.resolveBucketName(tenantId);
		await this.ops.ensureBucket(bucket);
		return bucket;
	}

	async ensureControlBucket(): Promise<string> {
		await this.ops.ensureBucket(this.config.bucket);
		return this.config.bucket;
	}

	async bucketExists(bucket: string): Promise<boolean> {
		return this.ops.bucketExists(bucket);
	}

	async listBuckets(): Promise<string[]> {
		return this.ops.listBuckets();
	}

	async getBucketUsage(bucket: string): Promise<{ objectCount: number; totalBytes: number }> {
		return this.ops.getBucketUsage(bucket, this.config.prefix);
	}

	async archive(key: string, archiveKey?: string): Promise<FileObject> {
		const destKey = archiveKey ?? `archive/${key}`;
		await this.ops.copy(key, destKey);
		const file = await this.ops.getMetadata(destKey);
		await this.syncDestMetadata(destKey, file);
		await this.metadata.markArchived(key, destKey);
		await this.ops.remove(key);
		return file;
	}
	async copy(sourceKey: string, destinationKey: string): Promise<FileObject> {
		await this.ops.copy(sourceKey, destinationKey);
		const file = await this.ops.getMetadata(destinationKey);
		await this.syncDestMetadata(destinationKey, file);
		return file;
	}
	async exists(key: string): Promise<boolean> {
		return this.ops.exists(key);
	}
	async get(key: string): Promise<Buffer> {
		return this.ops.get(key);
	}
	async getMetadata(key: string): Promise<FileObject> {
		return this.ops.getMetadata(key);
	}
	async getMetadataRow(key: string) {
		return this.metadata.getMetadata(key);
	}
	async getSignedGetUrl(key: string, options?: SignedUrlOptions): Promise<string> {
		return this.ops.getSignedGetUrl(key, options);
	}
	async getSignedPutUrl(key: string, options?: SignedPutUrlOptions): Promise<string> {
		return this.ops.getSignedPutUrl(key, options);
	}
	/** Lists logical keys under a logical prefix; bare `list()` scopes to the caller tenant bucket. */
	async list(
		prefix?: string,
		options?: ListOptions,
	): Promise<{
		files: FileObject[];
		nextContinuationToken?: string;
	}> {
		return this.ops.list(prefix, options);
	}
	async move(sourceKey: string, destinationKey: string): Promise<FileObject> {
		const file = await this.copy(sourceKey, destinationKey);
		await this.remove(sourceKey);
		return file;
	}
	async remove(key: string): Promise<void> {
		await this.ops.remove(key);
		await this.metadata.deleteMetadata(key);
	}
	private async syncDestMetadata(key: string, file: FileObject): Promise<void> {
		await this.metadata.upsertMetadata({
			bucket: this.getBucketForCurrentContext(),
			contentType: file.contentType,
			etag: file.etag,
			key,
			metadata: file.metadata,
			size: file.size,
		});
	}
	async upload(input: FileUploadInput): Promise<FileObject> {
		const { head } = await this.ops.upload(input);
		await this.metadata.upsertMetadata({
			bucket: this.getBucketForCurrentContext(),
			contentType: input.contentType,
			etag: head.etag,
			key: input.key,
			metadata: input.metadata,
			size: head.contentLength,
		});
		return {
			contentType: input.contentType,
			etag: head.etag,
			key: input.key,
			lastModified: head.lastModified,
			metadata: input.metadata,
			size: head.contentLength,
		};
	}
}
