import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterEntity } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import type { EntityStatus } from "#/lib/constants";
import { stripUndefined, toDateOnly } from "#/lib/utils";
import { IdSchema, UpdateEntitySchema } from "#/types";
import { getEntity } from "#/workflows/entity/get";
import { assertCodeUnique } from "#/workflows/utils";

function canTransition(from: EntityStatus, to: EntityStatus): boolean {
	switch (from) {
		case "active": {
			return to === "archived" || to === "inactive";
		}
		case "archived": {
			return false;
		}
		case "inactive": {
			return to === "active" || to === "archived";
		}
	}
}

export const updateEntity = Workflow.name("entity.update")
	.input(
		z.object({
			id: IdSchema,
			patch: UpdateEntitySchema,
		}),
	)
	.auth({ action: "UPDATE", resource: "ENTITY" })
	.handler(async (input, ctx) => {
		const { id, patch } = input;
		const current = await ctx.runWorkflow(getEntity, { id });
		if (patch.status !== undefined && patch.status !== current.status) {
			if (!canTransition(current.status, patch.status)) {
				throw new Error(
					`Cannot transition entity status from "${current.status}" to "${patch.status}".`,
				);
			}
		}
		if (patch.code && patch.code !== current.code) {
			await ctx.step.run("assert-code-unique", () =>
				assertCodeUnique({
					code: patch.code as string,
					db: ctx.dbUnit.db,
					excludeId: id,
					label: "Entity",
					table: "entity",
				}),
			);
		}
		const data = stripUndefined({
			code: patch.code,
			email: patch.email,
			founded_date: patch.foundedDate === undefined ? undefined : toDateOnly(patch.foundedDate),
			industry: patch.industry,
			locale: patch.locale,
			metadata: patch.metadata,
			name: patch.name,
			organization_id: patch.organizationId,
			phone: patch.phone,
			registration_number: patch.registrationNumber,
			status: patch.status,
			tax_id: patch.taxId,
			timezone: patch.timezone,
			type: patch.type,
			website: patch.website,
		});
		if (Object.keys(data).length === 0) {
			return current;
		}
		await ctx.step.run("update-entity", async () => {
			const [updated] = await ctx.dbUnit.db
				.update(masterEntity)
				.set({ ...data, updated_at: new Date() })
				.where(eq(masterEntity.id, id))
				.returning({ id: masterEntity.id });
			if (!updated) {
				throw new Error(`Entity with id "${id}" not found.`);
			}
		});
		const result = await ctx.runWorkflow(getEntity, { id }, { stepName: "fetch-updated" });
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: data,
			entityId: id,
			entityType: "ENTITY",
			newData: result,
			prevData: current,
		});
		return result;
	});
