import { members, organizations } from "@aspen-os/platform/server/db-schemas";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { organizationCompanion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";
import { getOrganization } from "#/workflows/organization/get";

/**
 * Delete an organization: organization memberships, the companion row, and the
 * better-auth organization row. The isolated tenant database and its Storage
 * bucket are intentionally kept — remove them manually once retention allows.
 */
export const deleteOrganization = Workflow.name("organization.delete")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "DELETE", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		const { id } = input;
		const previous = await ctx.runWorkflow(getOrganization, { id });
		await ctx.step.run("delete-members", async () => {
			await ctx.dbUnit.db.delete(members).where(eq(members.organizationId, id));
		});
		await ctx.step.run("delete-companion", async () => {
			await ctx.dbUnit.db.delete(organizationCompanion).where(eq(organizationCompanion.id, id));
		});
		await ctx.step.run("delete-organization", async () => {
			await ctx.dbUnit.db.delete(organizations).where(eq(organizations.id, id));
		});
		await ctx.notify({
			action: "DELETED",
			entityId: id,
			entityType: "ORGANIZATION",
			newData: null,
			prevData: previous,
		});
		return { id };
	});
