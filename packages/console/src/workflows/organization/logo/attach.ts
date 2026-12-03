import { organizations } from "@aspen-os/platform/server/db-schemas";
import { eq } from "drizzle-orm";

import { Workflow } from "#/definitions/workflow";
import { removeFileObject } from "#/lib/file-storage";
import { AttachLogoSchema } from "#/schemas/logo";
import { getOrganization } from "#/workflows/organization/get";

/**
 * Attach an already-uploaded Storage key as the organization logo.
 *
 * Pair with `organization.logo.issue-upload-url`: upload bytes directly to
 * Storage, then persist the key reference on `organization.logo`.
 */
export const attachOrganizationLogo = Workflow.name("organization.logo.attach")
	.input(AttachLogoSchema)
	.auth({ action: "UPDATE", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		const current = await ctx.runWorkflow(getOrganization, { id: input.id });
		const previous = current.logo;
		await ctx.step.run("store-reference", async () => {
			const [updated] = await ctx.dbUnit.db
				.update(organizations)
				.set({ logo: input.storageKey })
				.where(eq(organizations.id, input.id))
				.returning();
			if (!updated) {
				throw new Error(`Organization with id "${input.id}" not found.`);
			}
		});
		if (previous && previous !== input.storageKey) {
			await ctx.step.run("remove-previous", async () => {
				await removeFileObject(ctx.storage, previous).catch(() => undefined);
			});
		}
		await ctx.notify({
			action: "UPDATED",
			diffData: { logo: input.storageKey },
			entityId: input.id,
			entityType: "ORGANIZATION",
			newData: { logo: input.storageKey },
			prevData: null,
		});
		return ctx.runWorkflow(getOrganization, { id: input.id }, { stepName: "fetch-updated" });
	});
