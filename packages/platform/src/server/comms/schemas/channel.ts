import { z } from "zod";

import {
	ChannelSourceSchema,
	ChannelStatusSchema,
	ChannelTypeSchema,
	MasterEntityTypeSchema,
} from "#/server/comms/schemas/enums";
import { MetadataSchema } from "#/server/comms/schemas/json";
import { IdSchema, NameSchema } from "#/server/comms/schemas/utils";

export const ProviderCredentialSchema = z.record(z.string(), z.string());
export type ProviderCredential = z.infer<typeof ProviderCredentialSchema>;
export const CreateChannelSchema = z.object({
	credential: ProviderCredentialSchema,
	entityId: IdSchema,
	entityType: MasterEntityTypeSchema,
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: NameSchema,
	senderAddress: z.string(),
	type: ChannelTypeSchema,
});
export type CreateChannelInput = z.infer<typeof CreateChannelSchema>;
export const UpdateChannelSchema = z.object({
	id: IdSchema,
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: z.optional(NameSchema),
	senderAddress: z.optional(z.string()),
});
export type UpdateChannelInput = z.infer<typeof UpdateChannelSchema>;
export const ChannelFiltersSchema = z.object({
	entityId: z.optional(IdSchema),
	entityType: z.optional(MasterEntityTypeSchema),
	isDefault: z.optional(z.boolean()),
	limit: z.optional(z.number().int()),
	offset: z.optional(z.number().int()),
	source: z.optional(ChannelSourceSchema),
	status: z.optional(ChannelStatusSchema),
	type: z.optional(ChannelTypeSchema),
});
export type ChannelFilters = z.infer<typeof ChannelFiltersSchema>;
export const ListChannelsSchema = z.object({
	filters: z.optional(ChannelFiltersSchema),
});
export type ListChannelsInput = z.infer<typeof ListChannelsSchema>;
export const TestChannelSchema = z.object({
	id: IdSchema,
	recipientAddress: z.optional(z.string()),
});
export type TestChannelInput = z.infer<typeof TestChannelSchema>;
export const SetDefaultChannelSchema = z.object({
	id: IdSchema,
});
export type SetDefaultChannelInput = z.infer<typeof SetDefaultChannelSchema>;
export const RotateChannelCredentialSchema = z.object({
	credential: ProviderCredentialSchema,
	id: IdSchema,
});
export type RotateChannelCredentialInput = z.infer<typeof RotateChannelCredentialSchema>;
export const DeleteChannelSchema = z.object({
	id: IdSchema,
});
export type DeleteChannelInput = z.infer<typeof DeleteChannelSchema>;
export const EnsureDefaultsSchema = z.object({
	channelTypes: z.optional(z.array(ChannelTypeSchema)),
	entityId: z.optional(IdSchema),
	entityType: z.optional(MasterEntityTypeSchema),
});
export type EnsureDefaultsInput = z.infer<typeof EnsureDefaultsSchema>;
export const ActivateChannelSchema = z.object({ id: IdSchema });
export type ActivateChannelInput = z.infer<typeof ActivateChannelSchema>;
export const DeactivateChannelSchema = z.object({ id: IdSchema });
export type DeactivateChannelInput = z.infer<typeof DeactivateChannelSchema>;
