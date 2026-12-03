import { and, eq, ne } from "drizzle-orm";

import { masterUnitOfMeasure } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { SetDefaultUnitOfMeasureSchema } from "#/types";
import { getUnitOfMeasure } from "#/workflows/unit-of-measure/get";
import { assignCategoryDefault } from "#/workflows/unit-of-measure/shared";

export const setDefaultUnitOfMeasure = Workflow.name("unit-of-measure.set-default")
	.input(SetDefaultUnitOfMeasureSchema)
	.auth({ action: "UPDATE", resource: "UNIT_OF_MEASURE" })
	.handler(async (input, ctx) => {
		const { unit: current } = await ctx.runWorkflow(getUnitOfMeasure, { id: input.id });
		if (!current.is_active || current.status === "inactive") {
			throw new Error(
				`Only an active, published unit can become the default for category "${current.category}".`,
			);
		}
		if (current.status !== "published" && !current.is_base_unit) {
			throw new Error(
				`Unit "${current.code}" must be published before it becomes the category default.`,
			);
		}
		const [previous] = await ctx.step.run("fetch-previous-default", async () =>
			ctx.dbUnit.db
				.select({ id: masterUnitOfMeasure.id })
				.from(masterUnitOfMeasure)
				.where(
					and(
						eq(masterUnitOfMeasure.category, current.category),
						eq(masterUnitOfMeasure.is_default, true),
						ne(masterUnitOfMeasure.id, current.id),
					),
				)
				.limit(1),
		);
		await ctx.step.run("assign-category-default", () =>
			assignCategoryDefault({ category: current.category, db: ctx.dbUnit.db, id: current.id }),
		);
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: { is_default: true, previousDefaultId: previous?.id ?? null },
			entityId: current.id,
			entityType: "UNIT_OF_MEASURE",
			newData: { id: current.id },
		});
		return { id: current.id, previousDefaultId: previous?.id ?? null };
	});
