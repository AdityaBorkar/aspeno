import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterEntityLabel } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { IdSchema } from "#/types";

export const listEntitiesByLabel = Workflow.name("label.list-by-label")
	.input(z.object({ labelId: IdSchema }))
	.auth({ action: "READ", resource: "LABEL" })
	.handler(async (input, ctx) =>
		ctx.step.run("query", async () =>
			ctx.dbUnit.db
				.select({
					entityId: masterEntityLabel.entity_id,
					entityType: masterEntityLabel.entity_type,
				})
				.from(masterEntityLabel)
				.where(eq(masterEntityLabel.label_id, input.labelId))
				.limit(50),
		),
	);
