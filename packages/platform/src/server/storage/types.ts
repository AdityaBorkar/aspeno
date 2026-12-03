import { z } from "zod";

export interface StorageConfig {
	bucket: string;
	prefix?: string;
	/** Base name for per-tenant buckets; defaults to `bucket`. */
	tenantBucketPrefix?: string;
	provider: StorageProvider;
}
export interface StorageProvider {
	credentials: {
		accessKeyId: string;
		secretAccessKey: string;
	};
	endpoint: string;
	forcePathStyle: boolean;
	region: string;
	type: "s3";
}
export const StorageProviderSchema = z.object({
	credentials: z.object({
		accessKeyId: z.string().min(1),
		secretAccessKey: z.string().min(1),
	}),
	endpoint: z.string().url(),
	forcePathStyle: z.boolean(),
	region: z.string().min(1),
	type: z.literal("s3"),
});
export const StorageConfigSchema = z.object({
	bucket: z
		.string()
		.min(3)
		.max(63)
		.regex(/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/, "Must be a valid S3 bucket name"),
	prefix: z.optional(
		z
			.string()
			.min(1)
			.max(1024)
			.regex(
				/^(?!.*\.\.)(?![/])(?!.*\/$)[A-Za-z0-9._/-]+$/,
				"Must not start/end with / and must not contain ..",
			),
	),
	provider: StorageProviderSchema,
	tenantBucketPrefix: z.optional(
		z
			.string()
			.min(1)
			.max(50)
			.regex(/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/, "Must be a valid S3 bucket name prefix"),
	),
});
export interface FileUploadInput {
	body: Buffer | ReadableStream | string;
	cacheControl?: string;
	contentType?: string;
	key: string;
	metadata?: Record<string, string>;
}
export interface FileObject {
	contentType?: string;
	etag: string;
	key: string;
	lastModified: Date;
	metadata?: Record<string, string>;
	size: number;
}
export interface SignedUrlOptions {
	expiresIn?: number;
	responseContentDisposition?: string;
	responseContentType?: string;
}
export interface SignedPutUrlOptions {
	cacheControl?: string;
	contentType?: string;
	expiresIn?: number;
}
export interface ListOptions {
	continuationToken?: string;
	maxKeys?: number;
}
