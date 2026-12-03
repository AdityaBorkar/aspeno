import { commsProvider } from "#/server/comms/db-schemas";
import { makeFetchStep } from "#/server/comms/workflow-steps/fetch-by-id";

export const fetchProviderStep = makeFetchStep(commsProvider, "comms-fetch-provider", "Provider");
