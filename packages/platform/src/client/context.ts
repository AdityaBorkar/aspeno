import type { AuthClient } from "#/client/auth";
import type { LogsUnit } from "#/client/logs";

declare global {
	var aspen: ClientContext | undefined;
}

export interface ClientContext {
	auth: AuthClient;
	logs: LogsUnit;
}

export function setContext(ctx: ClientContext): void {
	globalThis.aspen = ctx;
}
