import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterContact } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";

export const getContact = Workflow.name("contact.get")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "READ", resource: "CONTACT" })
	.handler(async (input, ctx) => {
		const [row] = await ctx.dbUnit.db
			.select()
			.from(masterContact)
			.where(eq(masterContact.id, input.id))
			.limit(1);
		if (!row) {
			throw new Error(`Contact with id "${input.id}" not found.`);
		}
		return row;
	});
