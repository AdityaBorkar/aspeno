import { organizations } from "@aspen-os/platform/server/db-schemas";
import { eq } from "drizzle-orm";

import { organizationCompanion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { requireContractor } from "#/lib/require-contractor";
import { CreateOrganizationSchema } from "#/types";
import { getOrganization } from "#/workflows/organization/get";

export const createOrganization = Workflow.name("organization.create")
	.input(CreateOrganizationSchema)
	.auth({ action: "CREATE", resource: "ORGANIZATION" })
	.handler(async (input, ctx) => {
		if (input.contractorId) {
			await requireContractor(ctx, input.contractorId);
		}
		const organization = await ctx.step.run("create-organization", async () =>
			ctx.auth.service.api.createOrganization({
				body: {
					logo: input.logo ?? undefined,
					name: input.name,
					slug: input.slug,
					userId: input.userId,
				},
			}),
		);
		const organizationId = organization.id;
		const provisioning = await ctx.step
			.run("provision-tenant", async () => {
				const result = await ctx.dbUnit.provisionTenant(organizationId);
				// Isolated S3 bucket per organization, mirroring the isolated database.
				await ctx.storage.provisionTenantBucket(organizationId);
				return result;
			})
			.catch(async (error) => {
				ctx.log.error(
					`Provisioning failed for organization "${organizationId}", cleaning up organization`,
					error instanceof Error ? error : new Error(String(error)),
					{ organizationId, phase: "provision-tenant" },
				);
				try {
					await ctx.dbUnit.controlPlaneDb
						.delete(organizations)
						.where(eq(organizations.id, organizationId));
				} catch (cleanupError) {
					ctx.log.error(
						`Failed to cleanup organization "${organizationId}"`,
						cleanupError instanceof Error ? cleanupError : new Error(String(cleanupError)),
						{ organizationId, phase: "cleanup-organization" },
					);
				}
				throw error;
			});
		await ctx.step.run("seed-profile", async () => {
			await ctx.dbUnit.seedTenantDb(provisioning, async (tenantDb) => {
				await tenantDb.insert(organizations).values({
					createdAt: new Date(),
					id: organizationId,
					logo: input.logo ?? null,
					name: input.name,
					slug: input.slug,
				});
			});
		});
		await ctx.step.run("record-organization", async () => {
			await ctx.dbUnit.db.insert(organizationCompanion).values({
				contractor_id: input.contractorId ?? null,
				id: organizationId,
				plan: input.plan ?? null,
				signup_at: new Date(),
				status: "onboarding",
			});
		});
		await ctx.notify({
			action: "CREATED",
			entityId: organizationId,
			entityType: "ORGANIZATION",
			newData: {
				contractorId: input.contractorId ?? null,
				name: input.name,
				plan: input.plan ?? null,
				slug: input.slug,
				status: "onboarding",
			},
			prevData: null,
		});
		return ctx.runWorkflow(getOrganization, { id: organizationId });
	});
