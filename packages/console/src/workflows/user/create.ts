import { Workflow } from "#/definitions/workflow";
import { CreateUserSchema } from "#/types";
import { getUser } from "#/workflows/user/get";

export const createUser = Workflow.name("user.create")
	.input(CreateUserSchema)
	.auth({ action: "CREATE", resource: "USER" })
	.handler(async (input, ctx) => {
		const createdUser = await ctx.step.run("create-auth-user", async () =>
			ctx.auth.rest.user.create({
				email: input.email,
				name: input.name,
				password: input.password,
			}),
		);
		const user = await ctx.runWorkflow(
			getUser,
			{ id: createdUser.id },
			{ stepName: "fetch-created" },
		);
		await ctx.notify({
			action: "CREATED",
			entityId: user.id,
			entityType: "USER",
			newData: { email: user.email },
		});
		return user;
	});
