import { z } from "zod";
/**
 * A browser Push API subscription (``PushSubscription.toJSON()``). The
 * `endpoint` is the browser push service URL; `p256dh`/`auth` are the
 * RFC 8291 client keys. `userAgent`/`origin` are diagnostics only. The owner
 * is never part of the payload — it always comes from the session actor.
 */
export const SubscribeSchema = z.object({
	auth: z.string().min(1),
	endpoint: z.string().min(1),
	origin: z.optional(z.string()),
	p256dh: z.string().min(1),
	userAgent: z.optional(z.string()),
});
export type SubscribeInput = z.infer<typeof SubscribeSchema>;
export const UnsubscribeSchema = z.object({
	endpoint: z.string().min(1),
});
export type UnsubscribeInput = z.infer<typeof UnsubscribeSchema>;
export const ListPushSubscriptionsSchema = z.record(z.string(), z.never());
export type ListPushSubscriptionsInput = z.infer<typeof ListPushSubscriptionsSchema>;
