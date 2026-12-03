import { eq } from "drizzle-orm";
import { z } from "zod";

import { orgBranch } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { stripUndefined } from "#/lib/utils";
import { IdSchema, UpdateOrgBranchSchema } from "#/types";
import { getOrgBranch } from "#/workflows/org-branch/get";
import {
	assertAddressReference,
	assertContactReference,
	ensureNoHeadquartersExists,
	ensureOrgBranchCodeUnique,
	validateParentOrgBranch,
} from "#/workflows/org-branch/utils";

export const updateOrgBranch = Workflow.name("org-branch.update")
	.input(
		z.object({
			id: IdSchema,
			patch: UpdateOrgBranchSchema,
		}),
	)
	.auth({ action: "UPDATE", resource: "ORG_BRANCH" })
	.handler(async (input, ctx) => {
		const { id, patch } = input;
		const current = await ctx.runWorkflow(getOrgBranch, { id });
		const { db } = ctx.dbUnit;
		if (patch.code !== undefined) {
			await ensureOrgBranchCodeUnique(db, patch.code, id);
		}
		if (patch.type === "headquarters" && current.type !== "headquarters") {
			await ensureNoHeadquartersExists(db, id);
		}
		if (patch.parentOrgBranch !== undefined && patch.parentOrgBranch !== null) {
			await validateParentOrgBranch(db, patch.parentOrgBranch, id);
		}
		await assertAddressReference(db, patch.billingAddressId);
		await assertAddressReference(db, patch.locationAddressId);
		await assertContactReference(db, patch.billingContactId);
		await assertContactReference(db, patch.locationContactId);
		const data = stripUndefined({
			billing_address_id: patch.billingAddressId,
			billing_contact_id: patch.billingContactId,
			code: patch.code?.toUpperCase(),
			gstin: patch.gstin,
			location_address_id: patch.locationAddressId,
			location_contact_id: patch.locationContactId,
			metadata: patch.metadata,
			name: patch.name,
			parent_org_branch: patch.parentOrgBranch,
			type: patch.type,
		});
		if (Object.keys(data).length === 0) {
			return current;
		}
		await ctx.step.run("update-org-branch", async () => {
			const [updated] = await db
				.update(orgBranch)
				.set({ ...data, updated_at: new Date() })
				.where(eq(orgBranch.id, id))
				.returning({ id: orgBranch.id });
			if (!updated) {
				throw new Error(`Org branch with id "${id}" not found.`);
			}
		});
		const result = await ctx.runWorkflow(getOrgBranch, { id }, { stepName: "fetch-updated" });
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: data,
			entityId: id,
			entityType: "ORG_BRANCH",
			newData: result,
			prevData: current,
		});
		return result;
	});
