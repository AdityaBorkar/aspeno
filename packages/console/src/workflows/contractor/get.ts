import { eq } from "drizzle-orm";
import { z } from "zod";

import { contractor } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";

export const getContractor = Workflow.name("contractor.get")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "READ", resource: "CONTRACTOR" })
	.handler(async (input, ctx) => {
		const [result] = await ctx.dbUnit.db
			.select({
				company: contractor.company,
				createdAt: contractor.created_at,
				email: contractor.email,
				id: contractor.id,
				name: contractor.name,
				notes: contractor.notes,
				phone: contractor.phone,
				updatedAt: contractor.updated_at,
			})
			.from(contractor)
			.where(eq(contractor.id, input.id))
			.limit(1);
		if (!result) {
			throw new Error(`Contractor with id "${input.id}" not found.`);
		}
		return result;
	});
