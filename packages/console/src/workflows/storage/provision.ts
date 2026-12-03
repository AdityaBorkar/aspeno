import { Workflow } from "#/definitions/workflow";
import { ProvisionStorageBucketSchema } from "#/schemas/storage";
import { getOrganization } from "#/workflows/organization/get";

/**
 * Ensure an organization's isolated S3 bucket exists. Idempotent: safe to retry
 * for organizations onboarded before per-tenant buckets existed.
 */
export const provisionStorageBucket = Workflow.name("storage.provision")
	.input(ProvisionStorageBucketSchema)
	.auth({ action: "CREATE", resource: "STORAGE" })
	.handler(async (input, ctx) => {
		await ctx.runWorkflow(getOrganization, { id: input.id });
		const bucket = await ctx.step.run("ensure-bucket", async () =>
			ctx.storage.provisionTenantBucket(input.id),
		);
		return { bucket, tenantId: input.id };
	});
