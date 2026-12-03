import { createWorkflow } from "@aspeno/platform/server";

import type { defs } from "./index.ts";

export const Workflow = createWorkflow<typeof defs>();
