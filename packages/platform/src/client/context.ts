import type { AuthClient } from "#/client/auth";
import type { LogsUnit } from "#/client/logs";
import type { RpcUnit } from "#/client/rpc";

declare global {
	var aspen: ClientContext | undefined;
}

export interface ClientContext {
	auth: AuthClient;
	logs: LogsUnit;
	rpc: RpcUnit;
}

export function setContext(ctx: ClientContext): void {
	globalThis.aspen = ctx;
}
