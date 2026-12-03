import { os } from "@orpc/server";

import type { RpcContext } from "#/server/rpc/types";

export const base = os.$context<RpcContext>();
