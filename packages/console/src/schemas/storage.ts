import { z } from "zod";

import { IdSchema, LimitSchema, OffsetSchema } from "#/schemas/primitives";

export const StorageBucketKindSchema = z.enum(["control-plane", "tenant", "other"]);
export type StorageBucketKind = z.infer<typeof StorageBucketKindSchema>;

export const StorageBucketFiltersSchema = z.object({
	limit: LimitSchema.default(200),
	offset: OffsetSchema,
	search: z.optional(z.string()),
});
export type StorageBucketFilters = z.infer<typeof StorageBucketFiltersSchema>;

export const ProvisionStorageBucketSchema = z.object({
	id: IdSchema,
});
export type ProvisionStorageBucketInput = z.infer<typeof ProvisionStorageBucketSchema>;
