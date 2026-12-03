import { z } from "zod";

import { JsonValueSchema } from "#/server/comms/schemas/json";
import { SETTING_KEYS } from "#/server/comms/utils/constants";

export const SettingKeySchema = z.enum(Object.values(SETTING_KEYS));
export const DefaultChannelsValueSchema = z.nullable(z.record(z.string(), z.string()));
export const SuppressOutOfBandValueSchema = z.boolean();
export const SenderOverrideValueSchema = z.nullable(z.string());
export const GetSettingSchema = z.object({
	key: SettingKeySchema,
});
export type GetSettingInput = z.infer<typeof GetSettingSchema>;
export const SetSettingSchema = z.discriminatedUnion("key", [
	z.object({ key: z.literal(SETTING_KEYS.DEFAULT_CHANNELS), value: DefaultChannelsValueSchema }),
	z.object({
		key: z.literal(SETTING_KEYS.SUPPRESS_OUT_OF_BAND),
		value: SuppressOutOfBandValueSchema,
	}),
	z.object({
		key: z.literal(SETTING_KEYS.HOST_DEFAULT_SENDER_ADDRESS_OVERRIDE),
		value: SenderOverrideValueSchema,
	}),
]);
export type SetSettingInput = z.infer<typeof SetSettingSchema>;
export const ListSettingsSchema = z.record(z.string(), z.never());
export type ListSettingsInput = z.infer<typeof ListSettingsSchema>;
export const SettingValueSchema = JsonValueSchema;
export type SettingValue = z.infer<typeof SettingValueSchema>;
