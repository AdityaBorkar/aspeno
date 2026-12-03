import { and, eq } from "drizzle-orm";

import { masterEntityLabel } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { RemoveLabelSchema } from "#/types";

export const removeLabel = Workflow.name("label.remove")
	.input(RemoveLabelSchema)
	.auth({ action: "REMOVE", resource: "LABEL" })
	.handler(async (input, ctx) => {
		await ctx.step.run("remove-label", async () => {
			await ctx.dbUnit.db
				.delete(masterEntityLabel)
				.where(
					and(
						eq(masterEntityLabel.entity_id, input.entityId),
						eq(masterEntityLabel.entity_type, input.entityType),
						eq(masterEntityLabel.label_id, input.labelId),
					),
				);
		});
		await writeAuditAndNotify(ctx, {
			action: "DELETED",
			entityId: input.labelId,
			entityType: "LABEL",
			newData: { entityId: input.entityId, entityType: input.entityType },
		});
		return { removed: true };
	});
