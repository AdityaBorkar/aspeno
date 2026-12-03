import { z } from "zod";

import { IdSchema } from "#/server/comms/types";
import { fetchNotificationStep } from "#/server/comms/workflow-steps/fetch-notification";
import { Workflow } from "#/server/workflows";

const GetInputSchema = z.object({ input: z.object({ id: IdSchema }) });
export const getNotification = Workflow.name("comms.notification.get")
	.input(GetInputSchema)
	.handler(async ({ input }, ctx) => ctx.step.run(fetchNotificationStep, { id: input.id }));
