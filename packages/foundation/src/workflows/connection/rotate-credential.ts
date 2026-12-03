import { eq } from "drizzle-orm";

import { masterConnection } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { buildCredentialRef, CREDENTIAL_NO_EXPIRY } from "#/lib/connection";
import { RotateConnectionCredentialSchema } from "#/types";
import { getConnection } from "#/workflows/connection/get";

export const rotateConnectionCredential = Workflow.name("connection.rotate-credential")
	.input(RotateConnectionCredentialSchema)
	.auth({ action: "ROTATE_CREDENTIAL", resource: "CONNECTION" })
	.handler(async (input, ctx) => {
		const current = await ctx.runWorkflow(getConnection, { id: input.id });
		const newRef = buildCredentialRef();
		await ctx.step.run("store-credential", () =>
			ctx.kvStore.set(newRef, input.credential, CREDENTIAL_NO_EXPIRY),
		);
		try {
			const [updated] = await ctx.step.run("rotate-credential", async () =>
				ctx.dbUnit.db
					.update(masterConnection)
					.set({ credential_ref: newRef, updated_at: new Date() })
					.where(eq(masterConnection.id, input.id))
					.returning({ id: masterConnection.id }),
			);
			if (!updated) {
				throw new Error(`Connection with id "${input.id}" not found.`);
			}
		} catch (error) {
			await ctx.step.run("delete-orphaned-credential", () => ctx.kvStore.del(newRef));
			throw error;
		}
		if (current.credential_ref) {
			await ctx.step.run("delete-old-credential", () => ctx.kvStore.del(current.credential_ref));
		}
		const result = await ctx.runWorkflow(
			getConnection,
			{ id: input.id },
			{ stepName: "fetch-updated" },
		);
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: { credentialRotated: true },
			entityId: result.id,
			entityType: "CONNECTION",
			newData: { id: result.id },
			prevData: { id: current.id },
		});
		return result;
	});
