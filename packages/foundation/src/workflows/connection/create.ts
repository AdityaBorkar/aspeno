import { masterConnection } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { buildCredentialRef, CREDENTIAL_NO_EXPIRY } from "#/lib/connection";
import { CreateConnectionSchema } from "#/types";
import { getConnection } from "#/workflows/connection/get";

export const createConnection = Workflow.name("connection.create")
	.input(CreateConnectionSchema)
	.auth({ action: "CREATE", resource: "CONNECTION" })
	.handler(async (input, ctx) => {
		const credentialRef = buildCredentialRef();
		await ctx.step.run("store-credential", () =>
			ctx.kvStore.set(credentialRef, input.credential, CREDENTIAL_NO_EXPIRY),
		);
		let connectionId: string | undefined = undefined;
		try {
			const [row] = await ctx.step.run("create-connection", async () =>
				ctx.dbUnit.db
					.insert(masterConnection)
					.values({
						base_url: input.baseUrl ?? null,
						credential_ref: credentialRef,
						description: input.description ?? null,
						entity_id: input.entityId,
						entity_type: input.entityType,
						metadata: input.metadata ?? null,
						name: input.name,
						status: input.status,
						type: input.type,
					})
					.returning({ id: masterConnection.id }),
			);
			connectionId = row?.id;
		} catch (error) {
			await ctx.step.run("delete-orphaned-credential", () => ctx.kvStore.del(credentialRef));
			throw error;
		}
		if (!connectionId) {
			await ctx.step.run("delete-orphaned-credential", () => ctx.kvStore.del(credentialRef));
			throw new Error("Failed to create connection.");
		}
		const result = await ctx.runWorkflow(
			getConnection,
			{ id: connectionId },
			{ stepName: "fetch-created" },
		);
		await writeAuditAndNotify(ctx, {
			action: "CREATED",
			entityId: result.id,
			entityType: "CONNECTION",
			newData: { name: result.name, status: result.status, type: result.type },
		});
		return result;
	});
