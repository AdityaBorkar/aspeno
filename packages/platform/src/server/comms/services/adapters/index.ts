import { createEmailAdapter } from "#/server/comms/services/adapters/email";
import type { DeliveryAdapter } from "#/server/comms/services/adapters/shared";
import { createSmsAdapter } from "#/server/comms/services/adapters/sms";
import { createWhatsAppAdapter } from "#/server/comms/services/adapters/whatsapp";
import type { ChannelType } from "#/server/comms/utils/constants";
import { CHANNEL_TYPE } from "#/server/comms/utils/constants";

export { createEmailAdapter } from "#/server/comms/services/adapters/email";
export { createSmsAdapter } from "#/server/comms/services/adapters/sms";
export { createWhatsAppAdapter } from "#/server/comms/services/adapters/whatsapp";
export {
	inferEmailKind,
	providerKindForChannel,
	requireCredential,
	stripHtml,
} from "#/server/comms/services/adapters/shared";
export type {
	DeliveryAdapter,
	DeliveryMessage,
	SendInput,
	TestInput,
} from "#/server/comms/services/adapters/shared";

/**
 * Single capability table for channel-type routing. Adding a type means
 * adding one row here — not hunting three parallel switches. PUSH has no
 * channel adapter: it is delivered by `notify()` fan-out to the recipient's
 * browser subscriptions (see services/push.ts). OTHER has no sender at all.
 */
const ADAPTER_FACTORIES = {
	[CHANNEL_TYPE.EMAIL]: createEmailAdapter,
	[CHANNEL_TYPE.SMS]: createSmsAdapter,
	[CHANNEL_TYPE.WHATSAPP]: createWhatsAppAdapter,
} as const;

export function createAdapter(type: ChannelType): DeliveryAdapter {
	if (type === CHANNEL_TYPE.PUSH) {
		throw new Error(
			`Channel type "${type}" has no delivery adapter; push is delivered by notify() fan-out to browser subscriptions.`,
		);
	}
	if (type === CHANNEL_TYPE.OTHER) {
		throw new Error(
			`Channel type "${type}" has no delivery adapter; other delivery is not supported.`,
		);
	}
	if (!Object.hasOwn(ADAPTER_FACTORIES, type)) {
		throw new Error(`No delivery adapter for channel type "${type}".`);
	}
	return ADAPTER_FACTORIES[type]();
}
