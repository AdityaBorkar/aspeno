import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterAddress } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { stripUndefined } from "#/lib/utils";
import { IdSchema, UpdateAddressSchema } from "#/types";
import { getAddress } from "#/workflows/address/get";

export const updateAddress = Workflow.name("address.update")
	.input(
		z.object({
			id: IdSchema,
			patch: UpdateAddressSchema,
		}),
	)
	.auth({ action: "UPDATE", resource: "ADDRESS" })
	.handler(async (input, ctx) => {
		const { id, patch } = input;
		const current = await ctx.runWorkflow(getAddress, { id });
		const data = stripUndefined({
			city: patch.city,
			country: patch.country?.toUpperCase(),
			label: patch.label,
			line1: patch.line1,
			line2: patch.line2,
			metadata: patch.metadata,
			postal_code: patch.postalCode,
			state: patch.state,
		});
		if (Object.keys(data).length === 0) {
			return current;
		}
		await ctx.step.run("update-address", async () => {
			const [updated] = await ctx.dbUnit.db
				.update(masterAddress)
				.set({ ...data, updated_at: new Date() })
				.where(eq(masterAddress.id, id))
				.returning({ id: masterAddress.id });
			if (!updated) {
				throw new Error(`Address with id "${id}" not found.`);
			}
		});
		const result = await ctx.runWorkflow(getAddress, { id }, { stepName: "fetch-updated" });
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: data,
			entityId: id,
			entityType: "ADDRESS",
			newData: result,
			prevData: current,
		});
		return result;
	});
