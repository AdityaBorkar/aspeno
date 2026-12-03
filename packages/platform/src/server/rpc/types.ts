import type { PostgresDatabase } from "drizzle-orm/postgres";

import type { PubSubUnit } from "#/server/pubsub";
import type { RpcRouter } from "#/server/rpc/router";

export interface RpcContext {
	db: PostgresDatabase;
	pubsub: PubSubUnit;
	tenantId?: string;
}

export interface RpcConfig {
	prefix?: string;
}

export interface RpcUnit {
	readonly name: string;
	readonly router: RpcRouter;

	server: {
		handle: (
			request: Request,
			context: RpcContext,
		) => Promise<{ matched: boolean; response: Response | undefined }>;
		router: RpcRouter;
	};
}
