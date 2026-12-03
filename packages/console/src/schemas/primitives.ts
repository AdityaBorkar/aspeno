import { z } from "zod";

export { HexColorSchema, IdSchema, NameSchema, SlugSchema } from "@aspeno/platform/server";
export const LimitSchema = z.number().int().min(1).max(500).optional().default(50);
export const OffsetSchema = z.number().int().min(0).optional().default(0);
