import type { JsonValue } from "@aspeno/platform/server";

export function escapeLikeTerm(value: string): string {
	return value
		.replaceAll("\\", String.raw`\\`)
		.replaceAll("%", String.raw`\%`)
		.replaceAll("_", String.raw`\_`);
}

export function toLikeTerm(search?: string | null): string | undefined {
	const trimmed = search?.trim();
	return trimmed ? `%${escapeLikeTerm(trimmed)}%` : undefined;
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

export function toDateOnly(value: Date): string {
	return value.toISOString().slice(0, 10);
}
