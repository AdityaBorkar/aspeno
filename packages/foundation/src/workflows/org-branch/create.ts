import { orgBranch } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { CreateOrgBranchSchema } from "#/types";
import { getOrgBranch } from "#/workflows/org-branch/get";
import {
	assertAddressReference,
	assertContactReference,
	ensureNoHeadquartersExists,
	ensureOrgBranchCodeUnique,
	validateParentOrgBranch,
} from "#/workflows/org-branch/utils";

export const createOrgBranch = Workflow.name("org-branch.create")
	.input(CreateOrgBranchSchema)
	.auth({ action: "CREATE", resource: "ORG_BRANCH" })
	.handler(async (input, ctx) => {
		const { db } = ctx.dbUnit;
		await ensureOrgBranchCodeUnique(db, input.code);
		if (input.type === "headquarters") {
			await ensureNoHeadquartersExists(db);
		}
		if (input.parentOrgBranch) {
			await validateParentOrgBranch(db, input.parentOrgBranch);
		}
		await assertAddressReference(db, input.billingAddressId);
		await assertAddressReference(db, input.locationAddressId);
		await assertContactReference(db, input.billingContactId);
		await assertContactReference(db, input.locationContactId);
		const created = await ctx.step.run("create-org-branch", async () => {
			const [row] = await db
				.insert(orgBranch)
				.values({
					billing_address_id: input.billingAddressId ?? null,
					billing_contact_id: input.billingContactId ?? null,
					code: input.code.toUpperCase(),
					gstin: input.gstin ?? null,
					location_address_id: input.locationAddressId ?? null,
					location_contact_id: input.locationContactId ?? null,
					metadata: input.metadata ?? null,
					name: input.name,
					parent_org_branch: input.parentOrgBranch ?? null,
					type: input.type,
				})
				.returning({ id: orgBranch.id });
			if (!row) {
				throw new Error("Failed to create org branch.");
			}
			return row;
		});
		const result = await ctx.runWorkflow(
			getOrgBranch,
			{ id: created.id },
			{ stepName: "fetch-created" },
		);
		await writeAuditAndNotify(ctx, {
			action: "CREATED",
			entityId: result.id,
			entityType: "ORG_BRANCH",
			newData: { code: result.code, name: result.name, type: result.type },
		});
		return result;
	});
