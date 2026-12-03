import type { FileObject, StorageUnit } from "@aspeno/platform/server";

import { FILE_NAME_SEPARATOR_PATTERN } from "#/lib/constants";

export type FileUploadBody = Buffer | ReadableStream | string;

/** Accept workflow file input as bytes: pass through Buffer/stream, decode data-URL strings. */
export function toFileUploadBody(body: unknown): FileUploadBody {
	if (body instanceof Buffer || body instanceof ReadableStream) {
		return body;
	}
	if (typeof body === "string") {
		const dataUrl = /^data:(?<mime>[^;,]+)?;base64,(?<payload>.*)$/s.exec(body);
		if (dataUrl) {
			return Buffer.from(dataUrl.groups?.payload ?? "", "base64");
		}
		return body;
	}
	throw new Error("Invalid file body: expected a string, Buffer, or ReadableStream.");
}

interface ComputeFileKeyInput {
	fallback?: string;
	fileName: string;
	ownerId: string;
	ownerType: string;
	prefix: string;
}

export function sanitizeFileName(fileName: string, fallback = "file"): string {
	const withoutPaths = fileName
		.replaceAll(FILE_NAME_SEPARATOR_PATTERN, "_")
		.replaceAll("\0", "")
		.trim();
	const collapsed = withoutPaths.replaceAll(/\s+/g, "-");
	return collapsed.slice(0, 255) || fallback;
}

export function computeFileKey(input: ComputeFileKeyInput): string {
	const safeName = sanitizeFileName(input.fileName, input.fallback);
	const prefix =
		input.prefix === "" || input.prefix.endsWith("/") ? input.prefix : `${input.prefix}/`;
	return `${prefix}${input.ownerType}/${input.ownerId}/${safeName}`;
}

export function assertContentType(
	contentType: string,
	allowedContentTypes: readonly string[],
	label = "file",
): void {
	if (!allowedContentTypes.includes(contentType)) {
		throw new Error(`Content type "${contentType}" is not allowed for ${label}.`);
	}
}

export function assertBodySize(body: FileUploadBody, maxSize: number, label = "File"): void {
	if (body instanceof ReadableStream) {
		return;
	}
	const size = body instanceof Buffer ? body.byteLength : Buffer.byteLength(body);
	if (size > maxSize) {
		throw new Error(`${label} exceeds maximum size of ${maxSize} bytes.`);
	}
	if (size === 0) {
		throw new Error(`${label} body must not be empty.`);
	}
}

interface UploadFileObjectInput {
	allowedContentTypes?: readonly string[];
	body: FileUploadBody;
	contentType: string;
	key: string;
	label?: string;
	maxSize?: number;
	metadata?: Record<string, string>;
}

export async function uploadFileObject(
	storage: StorageUnit,
	input: UploadFileObjectInput,
): Promise<FileObject> {
	if (input.allowedContentTypes) {
		assertContentType(
			input.contentType,
			input.allowedContentTypes,
			input.label?.toLowerCase() ?? "file",
		);
	}
	if (input.maxSize !== undefined) {
		assertBodySize(input.body, input.maxSize, input.label ?? "File");
	}
	return storage.upload({
		body: input.body,
		contentType: input.contentType,
		key: input.key,
		metadata: input.metadata,
	});
}

export async function getFileSignedUrl(
	storage: StorageUnit,
	key: string,
	expiresIn = 3600,
): Promise<string> {
	return storage.getSignedGetUrl(key, { expiresIn });
}

interface GetFileUploadUrlOptions {
	allowedContentTypes?: readonly string[];
	expiresIn?: number;
	label?: string;
}

export async function getFileUploadUrl(
	storage: StorageUnit,
	key: string,
	contentType: string,
	options?: GetFileUploadUrlOptions,
): Promise<string> {
	if (options?.allowedContentTypes) {
		assertContentType(
			contentType,
			options.allowedContentTypes,
			options.label?.toLowerCase() ?? "file",
		);
	}
	return storage.getSignedPutUrl(key, {
		contentType,
		expiresIn: options?.expiresIn ?? 1800,
	});
}

export async function removeFileObject(storage: StorageUnit, key: string): Promise<void> {
	await storage.remove(key);
}

export async function fileObjectExists(storage: StorageUnit, key: string): Promise<boolean> {
	return storage.exists(key);
}
