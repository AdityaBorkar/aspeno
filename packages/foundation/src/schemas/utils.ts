import { JsonValueSchema } from "@aspeno/platform/server";
import { z } from "zod";

import { isValidCountryCode } from "#/lib/country-codes";

export { EmailSchema, HexColorSchema, IdSchema } from "@aspeno/platform/server";
export { LimitSchema, OffsetSchema } from "#/schemas/primitives";
export { NameSchema } from "@aspeno/platform/server";
export const OrgBranchCodeSchema = z
	.string()
	.min(2, "Must be at least 2 characters")
	.max(20, "Must be at most 20 characters")
	.regex(/^[A-Za-z0-9]+(?<suffix>-[A-Za-z0-9]+)*$/, "Must be alphanumeric with hyphens");
export const MetadataSchema = z.record(z.string(), JsonValueSchema);
const ISO_COUNTRY_CODE_REGEX = /^[A-Za-z]{2}$/;
export const CountryCodeSchema = z
	.string()
	.regex(ISO_COUNTRY_CODE_REGEX, "Must be a valid ISO 3166-1 alpha-2 code")
	.transform((value) => value.toUpperCase())
	.refine((value) => isValidCountryCode(value), "Must be a valid ISO 3166-1 alpha-2 code");
// 2-digit state code + 10-char PAN + entity number + "Z" + checksum.
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const GstinSchema = z
	.string()
	.transform((value) => value.toUpperCase())
	.refine((value) => GSTIN_REGEX.test(value), "Must be a valid 15-character GSTIN");
