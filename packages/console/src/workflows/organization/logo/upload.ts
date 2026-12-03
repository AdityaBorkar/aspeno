import { organizations } from "@aspen-os/platform/server/db-schemas";
import { eq } from "drizzle-orm";

import { Workflow } from "#/definitions/workflow";
import { LOGO_ALLOWED_CONTENT_TYPES, LOGO_KEY_PREFIX, MAX_LOGO_SIZE } from "#/lib/constants";
import {
	computeFileKey,
	removeFileObject,
	toFileUploadBody,
	uploadFileObject,
} from "#/lib/file-storage";
import { UploadLogoSchema } from "#/schemas/logo";
import { getOrganization } from "#/workflows/organization/get";

/**
 * Upload an organization logo through the Storage unit.
 *
 * Bytes are written to Storage under `logos/organization/<id>/<fileName>` and the
 * returned logical key is stored on the better-auth `organization.logo`
 * column. The database holds only the Storage reference, never bytes or
 * external URLs.
 */
export const uploadOrganizationLogo = Workflow.name("organization.logo.upload")
	.input(UploadLogoSchema)
	.auth({ action: "UPDATE", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		const current = await ctx.runWorkflow(getOrganization, { id: input.id });
		const storageKey = computeFileKey({
			fileName: input.fileName,
			ownerId: input.id,
			ownerType: "organization",
			prefix: LOGO_KEY_PREFIX,
		});
		const fileObject = await ctx.step.run("upload-storage", async () =>
			uploadFileObject(ctx.storage, {
				allowedContentTypes: LOGO_ALLOWED_CONTENT_TYPES,
				body: toFileUploadBody(input.body),
				contentType: input.contentType,
				key: storageKey,
				label: "Logo",
				maxSize: MAX_LOGO_SIZE,
				metadata: { ownerId: input.id },
			}),
		);
		const previous = current.logo;
		await ctx.step.run("store-reference", async () => {
			const [updated] = await ctx.dbUnit.db
				.update(organizations)
				.set({ logo: storageKey })
				.where(eq(organizations.id, input.id))
				.returning();
			if (!updated) {
				throw new Error(`Organization with id "${input.id}" not found.`);
			}
		});
		if (previous && previous !== storageKey) {
			await ctx.step.run("remove-previous", async () => {
				await removeFileObject(ctx.storage, previous).catch(() => undefined);
			});
		}
		await ctx.notify({
			action: "UPDATED",
			diffData: { logo: storageKey },
			entityId: input.id,
			entityType: "ORGANIZATION",
			newData: { logo: storageKey, size: fileObject.size },
			prevData: null,
		});
		return ctx.runWorkflow(getOrganization, { id: input.id }, { stepName: "fetch-updated" });
	});
