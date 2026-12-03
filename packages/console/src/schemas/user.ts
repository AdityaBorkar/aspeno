import { z } from "zod";

import { LimitSchema, NameSchema, OffsetSchema } from "#/schemas/primitives";
import { EmailSchema, PasswordSchema } from "#/schemas/utils";

export const CreateUserSchema = z.object({
	email: EmailSchema,
	name: NameSchema,
	password: PasswordSchema,
});
export type CreateUserInput = z.infer<typeof CreateUserSchema>;
export const UpdateUserSchema = z.object({
	name: z.optional(NameSchema),
});
export type UpdateUserInput = z.infer<typeof UpdateUserSchema>;
export const UserFiltersSchema = z.object({
	limit: LimitSchema,
	offset: OffsetSchema,
});
export type UserFilters = z.infer<typeof UserFiltersSchema>;
