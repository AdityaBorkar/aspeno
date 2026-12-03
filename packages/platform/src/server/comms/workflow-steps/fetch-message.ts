import { commsMessage } from "#/server/comms/db-schemas";
import { makeFetchStep } from "#/server/comms/workflow-steps/fetch-by-id";

export const fetchMessageStep = makeFetchStep(commsMessage, "comms-fetch-message", "Message");
