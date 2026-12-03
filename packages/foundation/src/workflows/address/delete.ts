import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterAddress, orgBranch } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { IdSchema } from "#/types";
import { getAddress } from "#/workflows/address/get";

export const deleteAddress = Workflow.name("address.delete")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "DELETE", resource: "ADDRESS" })
	.handler(async (input, ctx) => {
		const { id } = input;
		const current = await ctx.runWorkflow(getAddress, { id });
		await ctx.step.run("delete-address", async () => {
			await ctx.dbUnit.db.delete(masterAddress).where(eq(masterAddress.id, id));
		});
		// Branch billing/location pointers are soft references; clear any that
		// targeted the removed address so no dangling ids remain.
		await ctx.step.run("clear-branch-pointers", async () => {
			await ctx.dbUnit.db
				.update(orgBranch)
				.set({ billing_address_id: null, updated_at: new Date() })
				.where(eq(orgBranch.billing_address_id, id));
			await ctx.dbUnit.db
				.update(orgBranch)
				.set({ location_address_id: null, updated_at: new Date() })
				.where(eq(orgBranch.location_address_id, id));
		});
		await writeAuditAndNotify(ctx, {
			action: "DELETED",
			entityId: id,
			entityType: "ADDRESS",
			newData: null,
			prevData: current,
		});
		return { id };
	});
