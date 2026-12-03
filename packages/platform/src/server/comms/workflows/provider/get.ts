import { z } from "zod";

import { IdSchema } from "#/server/comms/types";
import { fetchProviderStep } from "#/server/comms/workflow-steps/fetch-provider";
import { Workflow } from "#/server/workflows";

const GetInputSchema = z.object({ input: z.object({ id: IdSchema }) });
export const getProvider = Workflow.name("comms.provider.get")
	.input(GetInputSchema)
	.handler(async ({ input }, ctx) => ctx.step.run(fetchProviderStep, { id: input.id }));
