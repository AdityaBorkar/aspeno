import type { JsonValue } from "@aspen-os/platform/server";
import { z } from "zod";

import { Workflow } from "#/definitions/workflow";
import { IdSchema, UpdateUserSchema } from "#/types";
import { getUser } from "#/workflows/user/get";

export const updateUser = Workflow.name("user.update")
	.input(
		z.object({
			id: IdSchema,
			patch: UpdateUserSchema,
		}),
	)
	.auth({ action: "UPDATE", resource: "USER" })
	.handler(async (input, ctx) => {
		const { id, patch } = input;
		const changes: Record<string, JsonValue> = {};
		await ctx.step.run("update-auth-user", async () => {
			if (patch.name === undefined) {
				return;
			}
			changes.name = patch.name;
			await ctx.auth.rest.user.update({ data: { name: patch.name }, id });
		});
		const user = await ctx.runWorkflow(getUser, { id }, { stepName: "fetch-updated" });
		if (Object.keys(changes).length > 0) {
			await ctx.notify({
				action: "UPDATED",
				diffData: changes,
				entityId: id,
				entityType: "USER",
				newData: user,
				prevData: null,
			});
		}
		return user;
	});
