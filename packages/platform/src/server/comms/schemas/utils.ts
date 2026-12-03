import { z } from "zod";

export { EmailSchema, IdSchema, NameSchema, WithIdSchema } from "#/server/schemas";
const PHONE_REGEX = /^\+?[0-9][0-9\s().-]{7,}$/;
export const PhoneSchema = z.string().regex(PHONE_REGEX, "Must be a valid phone number");
