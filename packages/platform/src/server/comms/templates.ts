import { and, eq } from "drizzle-orm";
import { z } from "zod";

import type { Context } from "#/server/utils";
import { getContext } from "#/server/utils";
import { commsTemplate } from "./db-schemas";
import { TEMPLATE_EVENTS } from "./pubsub";
import { CreateTemplateSchema } from "./schemas/template";
import { AUDIT_ACTION, AUDIT_ENTITY_TYPE } from "./utils/constants";
/**
 * A seed template: `{ name, channelType, subject?, body, providerTemplateId?, metadata? }`.
 * Shape is exactly `CreateTemplateSchema`, so definitions are validated by it.
 */
export type CommsTemplateDefinition = z.infer<typeof CreateTemplateSchema>;
export interface CommsTemplateSyncResult {
	created: number;
	updated: number;
}
const registeredTemplates: CommsTemplateDefinition[] = [];
/** Validate seed templates (via `CreateTemplateSchema`) and freeze the result. */
export function defineCommsTemplates(
	defs: readonly CommsTemplateDefinition[],
): readonly CommsTemplateDefinition[] {
	return Object.freeze(z.parse(z.array(CreateTemplateSchema), [...defs]));
}
/** Idempotent register: same `(channelType, name)` overwrites, otherwise appends. */
export function registerTemplates(
	defs: readonly CommsTemplateDefinition[],
): readonly CommsTemplateDefinition[] {
	const validated = defineCommsTemplates(defs);
	for (const def of validated) {
		const at = registeredTemplates.findIndex(
			(entry) => entry.channelType === def.channelType && entry.name === def.name,
		);
		if (at !== -1) {
			registeredTemplates[at] = def;
		} else {
			registeredTemplates.push(def);
		}
	}
	return validated;
}
export function getRegisteredTemplates(): readonly CommsTemplateDefinition[] {
	return Object.freeze([...registeredTemplates]);
}
/**
 * Idempotent sync of seed templates into the ambient tenant DB (call inside
 * `TenantPlatform.run(tenantId)` so `ctx.dbUnit.db` is tenant-scoped). Lookup is by
 * `(channel_type, name)`; missing rows are inserted with an audit write plus
 * `TEMPLATE_EVENTS.CREATED`. Existing rows are never updated so tenant
 * customizations and deliberate deactivations survive restarts.
 * shortcut: no version column, so changed seed bodies never propagate; add one when seeds must evolve.
 */
export async function syncTemplates(
	defs: readonly CommsTemplateDefinition[] = registeredTemplates,
	ctx: Context = getContext(),
): Promise<CommsTemplateSyncResult> {
	const seen = new Map<string, CommsTemplateDefinition>();
	for (const def of defs) {
		seen.set(`${def.channelType}:${def.name}`, def);
	}
	const outcomes = await Promise.all(
		[...seen.values()].map(async (def) => syncOneTemplate(def, ctx)),
	);
	return {
		created: outcomes.filter((outcome) => outcome === "created").length,
		updated: 0,
	};
}
async function syncOneTemplate(
	def: CommsTemplateDefinition,
	ctx: Context,
): Promise<"created" | "unchanged"> {
	const [existing] = await ctx.db
		.select()
		.from(commsTemplate)
		.where(and(eq(commsTemplate.channel_type, def.channelType), eq(commsTemplate.name, def.name)))
		.limit(1);
	if (!existing) {
		const [row] = await ctx.db
			.insert(commsTemplate)
			.values({
				body: def.body,
				channel_type: def.channelType,
				metadata: def.metadata ?? null,
				name: def.name,
				provider_template_id: def.providerTemplateId ?? null,
				subject: def.subject ?? null,
			})
			.returning();
		if (!row) {
			throw new Error(`Failed to seed template "${def.channelType}:${def.name}".`);
		}
		await ctx.audit.write({
			action: AUDIT_ACTION.CREATED,
			crudAction: "create",
			entityId: row.id,
			entityType: AUDIT_ENTITY_TYPE.TEMPLATE,
			newState: { channelType: row.channel_type, name: row.name },
		});
		await ctx.pubsub.publish(TEMPLATE_EVENTS.CREATED, { name: row.name, templateId: row.id });
		return "created";
	}
	return "unchanged";
}
