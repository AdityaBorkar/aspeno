import { JsonValueSchema } from "@aspeno/platform/server";
import { z } from "zod";

export const GetSettingSchema = z.object({
	key: z.string(),
});
export type GetSettingInput = z.infer<typeof GetSettingSchema>;
export const SetSettingSchema = z.object({
	key: z.string(),
	value: JsonValueSchema,
});
export type SetSettingInput = z.infer<typeof SetSettingSchema>;
/** Per-user UI theme; `auto` follows the operating-system preference. */
export const ThemeSettingSchema = z.enum(["auto", "light", "dark"]);
export type ThemeSetting = z.infer<typeof ThemeSettingSchema>;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
/** Shape of the `org.branding` setting value. */
export const OrgBrandingSchema = z.object({
	accentColor: z.optional(z.string().regex(HEX_COLOR_REGEX, "Must be a 6-digit hex color")),
	name: z.optional(z.string()),
});
export type OrgBranding = z.infer<typeof OrgBrandingSchema>;
