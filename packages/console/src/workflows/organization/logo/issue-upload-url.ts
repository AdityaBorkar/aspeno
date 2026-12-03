import { Workflow } from "#/definitions/workflow";
import { LOGO_ALLOWED_CONTENT_TYPES, LOGO_KEY_PREFIX } from "#/lib/constants";
import { computeFileKey, getFileUploadUrl } from "#/lib/file-storage";
import { IssueLogoUploadUrlSchema } from "#/schemas/logo";
import { getOrganization } from "#/workflows/organization/get";

/**
 * Issue a direct-to-Storage upload URL for an organization logo.
 *
 * The client PUTs bytes to `uploadUrl`, then calls
 * `organization.logo.attach` with the returned `key`. The database stores
 * only the Storage key.
 */
export const issueOrganizationLogoUploadUrl = Workflow.name("organization.logo.issue-upload-url")
	.input(IssueLogoUploadUrlSchema)
	.auth({ action: "UPDATE", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		await ctx.runWorkflow(getOrganization, { id: input.id });
		const key = computeFileKey({
			fileName: input.fileName,
			ownerId: input.id,
			ownerType: "organization",
			prefix: LOGO_KEY_PREFIX,
		});
		const uploadUrl = await ctx.step.run("issue-url", async () =>
			getFileUploadUrl(ctx.storage, key, input.contentType, {
				allowedContentTypes: LOGO_ALLOWED_CONTENT_TYPES,
				expiresIn: input.expiresIn ?? 1800,
				label: "logos",
			}),
		);
		return { key, uploadUrl };
	});
