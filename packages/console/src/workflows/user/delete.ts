import { members } from "@aspen-os/platform/server/db-schemas";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";
import { getUser } from "#/workflows/user/get";

export const deleteUser = Workflow.name("user.delete")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "DELETE", resource: "USER" })
	.handler(async (input, ctx) => {
		const { id } = input;
		const previous = await ctx.runWorkflow(getUser, { id });
		await ctx.step.run("leave-organizations", async () => {
			await ctx.dbUnit.db.delete(members).where(eq(members.userId, id));
		});
		await ctx.step.run("delete-auth-user", async () => {
			await ctx.auth.rest.user.remove({ id });
		});
		await ctx.notify({
			action: "DELETED",
			entityId: id,
			entityType: "USER",
			newData: null,
			prevData: previous,
		});
		return { id };
	});
