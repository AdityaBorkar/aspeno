import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";

import { masterUnitOfMeasure } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { IdSchema } from "#/types";
import { getUnitOfMeasure } from "#/workflows/unit-of-measure/get";

export const publishUnitOfMeasure = Workflow.name("unit-of-measure.publish")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "UPDATE", resource: "UNIT_OF_MEASURE" })
	.handler(async (input, ctx) => {
		const { unit: current } = await ctx.runWorkflow(getUnitOfMeasure, { id: input.id });
		if (current.status === "published") {
			throw new Error(`Unit "${current.code}" is already published.`);
		}
		if (current.status === "inactive") {
			throw new Error(
				`Unit "${current.code}" is retired; create a new code instead of republishing.`,
			);
		}
		const blockers: string[] = [];
		if (!current.symbol) {
			blockers.push("symbol is missing");
		}
		if (!current.is_active) {
			blockers.push("unit is deactivated");
		}
		if (!current.is_base_unit) {
			const [base] = await ctx.step.run("check-category-base", async () =>
				ctx.dbUnit.db
					.select({ id: masterUnitOfMeasure.id })
					.from(masterUnitOfMeasure)
					.where(
						and(
							eq(masterUnitOfMeasure.category, current.category),
							eq(masterUnitOfMeasure.is_base_unit, true),
							ne(masterUnitOfMeasure.id, current.id),
						),
					)
					.limit(1),
			);
			if (!base) {
				blockers.push(`category "${current.category}" has no base unit`);
			}
			if (!current.base_unit_id) {
				blockers.push("derived unit has no base-unit reference");
			}
			if (current.conversion_factor === null || current.conversion_factor === undefined) {
				blockers.push("derived unit has no conversion factor");
			}
		}
		if (blockers.length > 0) {
			throw new Error(`Cannot publish "${current.code}": ${blockers.join("; ")}.`);
		}
		await ctx.step.run("publish-unit", async () => {
			await ctx.dbUnit.db
				.update(masterUnitOfMeasure)
				.set({ is_active: true, status: "published", updated_at: new Date() })
				.where(eq(masterUnitOfMeasure.id, current.id));
		});
		const result = await ctx.runWorkflow(
			getUnitOfMeasure,
			{ id: current.id },
			{ stepName: "fetch-updated" },
		);
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: { status: "published" },
			entityId: current.id,
			entityType: "UNIT_OF_MEASURE",
			newData: result,
			prevData: { unit: current },
		});
		return result;
	});
