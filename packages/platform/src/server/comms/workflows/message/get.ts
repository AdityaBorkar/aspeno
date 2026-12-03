import { z } from "zod";

import { IdSchema } from "#/server/comms/types";
import { fetchMessageStep } from "#/server/comms/workflow-steps/fetch-message";
import { Workflow } from "#/server/workflows";

const GetInputSchema = z.object({ input: z.object({ id: IdSchema }) });
export const getMessage = Workflow.name("comms.message.get")
	.input(GetInputSchema)
	.handler(async ({ input }, ctx) => ctx.step.run(fetchMessageStep, { id: input.id }));
