import { commsChannel } from "#/server/comms/db-schemas";
import { makeFetchStep } from "#/server/comms/workflow-steps/fetch-by-id";

export const fetchChannelStep = makeFetchStep(commsChannel, "comms-fetch-channel", "Channel");
