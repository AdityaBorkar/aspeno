import type { JsonValue } from "#/server/types";

export type LogLevel = "debug" | "info" | "warn" | "error" | "fatal";

export interface LogEntry {
	duration?: number;
	error?: { name: string; message: string; stack?: string };
	id: string;
	level: LogLevel;
	message: string;
	metadata?: Record<string, JsonValue>;
	requestId?: string;
	service: string;
	spanId?: string;
	tenantId?: string;
	timestamp: Date;
	traceId?: string;
	userId?: string;
}

export interface ChildLogger {
	debug: (message: string, metadata?: Record<string, JsonValue>) => void;
	error: (message: string, error?: Error, metadata?: Record<string, JsonValue>) => void;
	fatal: (message: string, error?: Error, metadata?: Record<string, JsonValue>) => void;
	info: (message: string, metadata?: Record<string, JsonValue>) => void;
	log: (level: LogLevel, message: string, metadata?: Record<string, JsonValue>) => void;
	warn: (message: string, metadata?: Record<string, JsonValue>) => void;
}

export const LEVEL_PRIORITY = {
	debug: 0,
	error: 3,
	fatal: 4,
	info: 1,
	warn: 2,
};
