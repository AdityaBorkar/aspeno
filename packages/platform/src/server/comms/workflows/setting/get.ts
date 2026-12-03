import { z } from "zod";

import { GetSettingSchema } from "#/server/comms/schemas/setting";
import { getSetting } from "#/server/comms/workflow-steps/settings-service";
import { Workflow } from "#/server/workflows";

const GetInputSchema = z.object({ input: GetSettingSchema });
export const getSettingWorkflow = Workflow.name("comms.settings.get")
	.input(GetInputSchema)
	.handler(async ({ input }, ctx) => getSetting(ctx.dbUnit.db, input.key));
