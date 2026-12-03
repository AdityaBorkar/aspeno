import { z } from "zod";

import { ContactTypeSchema, MasterEntityTypeSchema } from "#/schemas/enums";
import { LimitSchema, OffsetSchema } from "#/schemas/primitives";
import { EmailSchema, IdSchema, MetadataSchema, NameSchema } from "#/schemas/utils";

export const CreateContactSchema = z
	.object({
		company: z.optional(z.nullable(z.string())),
		createdBy: z.optional(IdSchema),
		email: z.optional(z.nullable(EmailSchema)),
		entityId: z.optional(IdSchema),
		entityType: z.optional(MasterEntityTypeSchema),
		firstName: z.optional(NameSchema),
		lastName: z.optional(NameSchema),
		linkedUserId: z.optional(z.nullable(IdSchema)),
		metadata: z.optional(z.nullable(MetadataSchema)),
		name: z.optional(NameSchema),
		phone: z.optional(z.nullable(z.string())),
		title: z.optional(z.nullable(z.string().max(255, "Must be at most 255 characters"))),
		type: z.optional(ContactTypeSchema).default("other"),
	})
	.refine(
		(value) =>
			value.name !== undefined || (value.firstName !== undefined && value.lastName !== undefined),
		"Either name or both firstName and lastName are required",
	);
export type CreateContactInput = z.infer<typeof CreateContactSchema>;
export const UpdateContactSchema = z.object({
	company: z.optional(z.nullable(z.string())),
	email: z.optional(z.nullable(EmailSchema)),
	firstName: z.optional(z.nullable(NameSchema)),
	lastName: z.optional(z.nullable(NameSchema)),
	linkedUserId: z.optional(z.nullable(IdSchema)),
	metadata: z.optional(z.nullable(MetadataSchema)),
	name: z.optional(NameSchema),
	phone: z.optional(z.nullable(z.string())),
	title: z.optional(z.nullable(z.string())),
	type: z.optional(ContactTypeSchema),
});
export type UpdateContactInput = z.infer<typeof UpdateContactSchema>;
export const RemoveContactSchema = z.object({
	reason: z.string().refine((value) => value.length > 0, "Deletion reason is required"),
});
export type RemoveContactInput = z.infer<typeof RemoveContactSchema>;
export const ContactFiltersSchema = z.object({
	isRemoved: z.optional(
		z.union([z.boolean(), z.string().transform((value) => value.toLowerCase() === "true")]),
	),
	limit: LimitSchema,
	offset: OffsetSchema,
	search: z.optional(z.string()),
	type: z.optional(ContactTypeSchema),
});
export type ContactFilters = z.infer<typeof ContactFiltersSchema>;
export const ListContactsSchema = z.object({
	entityId: z.optional(IdSchema),
	entityType: z.optional(MasterEntityTypeSchema),
	filters: ContactFiltersSchema,
});
export type ListContactsInput = z.infer<typeof ListContactsSchema>;
