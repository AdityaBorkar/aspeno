import type { JsonValue } from "#/server/types";
import { context } from "#/server/utils";
import { LEVEL_PRIORITY as levelPriority } from "./types";
import type { ChildLogger, LogEntry, LogLevel } from "./types";

export interface RunLoggerOptions {
	defaultLevel?: LogLevel;
	serviceName?: string;
}

/** Serialize collected entries as JSONL (one JSON object per line). */
export function toJSONL(entries: readonly LogEntry[]): string {
	return entries.map((entry) => JSON.stringify(entry)).join("\n");
}

/**
 * Internal per-run log collector. Backs `ctx.log`: entries buffer in memory
 * for the run and are exported via `toJSONL()` into the run's `workflow_logs`
 * row. Never persists on its own — the workflow engine owns the flush.
 */
export class RunLogger {
	private readonly serviceName: string;
	private readonly defaultLevel: LogLevel;
	private readonly entries: LogEntry[] = [];

	constructor(options?: RunLoggerOptions) {
		this.serviceName = options?.serviceName ?? "app";
		this.defaultLevel = options?.defaultLevel ?? "info";
	}

	private shouldLog(level: LogLevel): boolean {
		return levelPriority[level] >= levelPriority[this.defaultLevel];
	}

	private push(
		level: LogLevel,
		message: string,
		metadata: Record<string, JsonValue> | undefined,
		error?: Error,
	): void {
		const ctx = context.getStore();
		this.entries.push({
			duration: toOptionalNumber(metadata?.duration),
			error: error ? { message: error.message, name: error.name, stack: error.stack } : undefined,
			id: crypto.randomUUID(),
			level,
			message,
			metadata,
			requestId: toOptionalString(metadata?.requestId),
			service: this.serviceName,
			spanId: toOptionalString(metadata?.spanId),
			tenantId: ctx?.tenantId,
			timestamp: new Date(),
			traceId: toOptionalString(metadata?.traceId),
			userId: toOptionalString(metadata?.userId),
		});
	}

	child(contextData: Record<string, JsonValue>): ChildLogger {
		const mergeMeta = (meta?: Record<string, JsonValue>) => ({
			...contextData,
			...meta,
		});
		return {
			debug: (message, metadata) => {
				if (this.shouldLog("debug")) {
					this.push("debug", message, mergeMeta(metadata));
				}
			},
			error: (message, err, metadata) => {
				if (this.shouldLog("error")) {
					this.push("error", message, mergeMeta(metadata), err);
				}
			},
			fatal: (message, err, metadata) => {
				this.push("fatal", message, mergeMeta(metadata), err);
			},
			info: (message, metadata) => {
				if (this.shouldLog("info")) {
					this.push("info", message, mergeMeta(metadata));
				}
			},
			log: (level, message, metadata) => {
				if (this.shouldLog(level)) {
					this.push(level, message, mergeMeta(metadata));
				}
			},
			warn: (message, metadata) => {
				if (this.shouldLog("warn")) {
					this.push("warn", message, mergeMeta(metadata));
				}
			},
		};
	}

	/** Entries collected so far, in write order. */
	getEntries(): readonly LogEntry[] {
		return this.entries;
	}

	/** Collected entries serialized as JSONL for the run's `workflow_logs` row. */
	toJSONL(): string {
		return toJSONL(this.entries);
	}
}

function toOptionalNumber(value: JsonValue | undefined): number | undefined {
	return typeof value === "number" ? value : undefined;
}

function toOptionalString(value: JsonValue | undefined): string | undefined {
	return typeof value === "string" ? value : undefined;
}
