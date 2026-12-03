import type { PostgresDatabase } from "drizzle-orm/postgres";

import type { PubSubUnit } from "#/server/pubsub";

export interface RpcContext {
	db: PostgresDatabase;
	pubsub: PubSubUnit;
	tenantId?: string;
}

export interface RpcConfig {
	prefix?: string;
}
