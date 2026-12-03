import { z } from "zod";

import { IdSchema } from "#/server/comms/types";
import { fetchChannelStep } from "#/server/comms/workflow-steps/fetch-channel";
import { Workflow } from "#/server/workflows";

const GetInputSchema = z.object({ input: z.object({ id: IdSchema }) });
export const getChannel = Workflow.name("comms.channel.get")
	.input(GetInputSchema)
	.handler(async ({ input }, ctx) => ctx.step.run(fetchChannelStep, { id: input.id }));
