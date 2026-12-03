import { masterEntityLabel } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { ApplyLabelSchema } from "#/types";

export const applyLabel = Workflow.name("label.apply")
	.input(ApplyLabelSchema)
	.auth({ action: "APPLY", resource: "LABEL" })
	.handler(async (input, ctx) => {
		await ctx.step.run("apply-label", async () => {
			await ctx.dbUnit.db
				.insert(masterEntityLabel)
				.values({
					applied_by: input.appliedBy,
					entity_id: input.entityId,
					entity_type: input.entityType,
					label_id: input.labelId,
				})
				.onConflictDoNothing();
		});
		await writeAuditAndNotify(ctx, {
			action: "CREATED",
			entityId: input.labelId,
			entityType: "LABEL",
			newData: { entityId: input.entityId, entityType: input.entityType },
		});
		return { applied: true };
	});
