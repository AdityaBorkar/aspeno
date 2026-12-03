import type { JsonValue } from "@aspeno/platform/server";

export function escapeLikeTerm(value: string): string {
	return value
		.replaceAll("\\", String.raw`\\`)
		.replaceAll("%", String.raw`\%`)
		.replaceAll("_", String.raw`\_`);
}

export function stripUndefined<TValue extends Record<string, JsonValue>>(
	obj: TValue,
): Partial<TValue> {
	const result: Partial<TValue> = {};
	for (const [key, value] of Object.entries(obj)) {
		if (value !== undefined) {
			Object.assign(result, { [key]: value });
		}
	}
	return result;
}
