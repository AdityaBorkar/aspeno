import { commsTemplate } from "#/server/comms/db-schemas";
import { makeFetchStep } from "#/server/comms/workflow-steps/fetch-by-id";

export const fetchTemplateStep = makeFetchStep(commsTemplate, "comms-fetch-template", "Template");
