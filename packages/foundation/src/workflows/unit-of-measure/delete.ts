import { eq } from "drizzle-orm";
import { z } from "zod";

import { masterUnitOfMeasure, masterUomVersion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { IdSchema } from "#/types";
import { getUnitOfMeasure } from "#/workflows/unit-of-measure/get";
import { assertNoReferencingUnits } from "#/workflows/unit-of-measure/shared";

export const deleteUnitOfMeasure = Workflow.name("unit-of-measure.delete")
	.input(z.object({ id: IdSchema }))
	.auth({ action: "DELETE", resource: "UNIT_OF_MEASURE" })
	.handler(async (input, ctx) => {
		const { id } = input;
		const { unit: current } = await ctx.runWorkflow(getUnitOfMeasure, { id });
		if (current.is_system) {
			throw new Error(
				`System unit "${current.code}" cannot be deleted; retire or deactivate it instead.`,
			);
		}
		if (current.status !== "draft") {
			throw new Error(
				`Only draft, never-used units can be deleted; "${current.code}" is ${current.status} — retire it instead so history stays intact.`,
			);
		}
		await ctx.step.run("assert-no-references", () => assertNoReferencingUnits(ctx.dbUnit.db, id));
		const versions = await ctx.step.run("check-versions", async () =>
			ctx.dbUnit.db
				.select({ id: masterUomVersion.id })
				.from(masterUomVersion)
				.where(eq(masterUomVersion.uom_id, id))
				.limit(2),
		);
		if (versions.length > 1) {
			throw new Error(
				`Unit "${current.code}" has version history and cannot be deleted; retire it instead.`,
			);
		}
		await ctx.step.run("delete-unit", async () => {
			await ctx.dbUnit.db.delete(masterUnitOfMeasure).where(eq(masterUnitOfMeasure.id, id));
		});
		await writeAuditAndNotify(ctx, {
			action: "DELETED",
			entityId: id,
			entityType: "UNIT_OF_MEASURE",
			newData: null,
			prevData: current,
		});
		return { id };
	});
