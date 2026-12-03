import { commsNotification } from "#/server/comms/db-schemas";
import { makeFetchStep } from "#/server/comms/workflow-steps/fetch-by-id";

export const fetchNotificationStep = makeFetchStep(
	commsNotification,
	"comms-fetch-notification",
	"Notification",
);
