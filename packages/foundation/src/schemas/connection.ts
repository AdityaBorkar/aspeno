import { z } from "zod";

import {
	ConnectionStatusSchema,
	IntegrationTypeSchema,
	MasterEntityTypeSchema,
} from "#/schemas/enums";
import { LimitSchema, OffsetSchema } from "#/schemas/primitives";
import { IdSchema, MetadataSchema, NameSchema } from "#/schemas/utils";

export const ConnectionCredentialSchema = z.record(z.string(), z.string());
export type ConnectionCredential = z.infer<typeof ConnectionCredentialSchema>;
export const CreateConnectionSchema = z.object({
	baseUrl: z.optional(z.nullable(z.string())),
	credential: ConnectionCredentialSchema,
	description: z.optional(z.nullable(z.string())),
	entityId: IdSchema,
	entityType: MasterEntityTypeSchema,
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: NameSchema,
	status: z.optional(ConnectionStatusSchema).default("active"),
	type: IntegrationTypeSchema,
});
export type CreateConnectionInput = z.infer<typeof CreateConnectionSchema>;
export const UpdateConnectionSchema = z.object({
	baseUrl: z.optional(z.nullable(z.string())),
	description: z.optional(z.nullable(z.string())),
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: z.optional(NameSchema),
	status: z.optional(ConnectionStatusSchema),
	type: z.optional(IntegrationTypeSchema),
});
export type UpdateConnectionInput = z.infer<typeof UpdateConnectionSchema>;
export const ConnectionFiltersSchema = z.object({
	limit: LimitSchema,
	offset: OffsetSchema,
	search: z.optional(z.string()),
	status: z.optional(ConnectionStatusSchema),
	type: z.optional(IntegrationTypeSchema),
});
export type ConnectionFilters = z.infer<typeof ConnectionFiltersSchema>;
export const ListConnectionsSchema = z.object({
	entityId: IdSchema,
	entityType: MasterEntityTypeSchema,
	filters: ConnectionFiltersSchema,
});
export type ListConnectionsInput = z.infer<typeof ListConnectionsSchema>;
export const RotateConnectionCredentialSchema = z.object({
	credential: ConnectionCredentialSchema,
	id: IdSchema,
});
export type RotateConnectionCredentialInput = z.infer<typeof RotateConnectionCredentialSchema>;
