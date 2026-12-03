import { eq } from "drizzle-orm";

import { masterUnitOfMeasure, masterUomVersion } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { RetireUnitOfMeasureSchema } from "#/types";
import { getUnitOfMeasure } from "#/workflows/unit-of-measure/get";
import { assertNoReferencingUnits } from "#/workflows/unit-of-measure/shared";

export const retireUnitOfMeasure = Workflow.name("unit-of-measure.retire")
	.input(RetireUnitOfMeasureSchema)
	.auth({ action: "UPDATE", resource: "UNIT_OF_MEASURE" })
	.handler(async (input, ctx) => {
		const { unit: current } = await ctx.runWorkflow(getUnitOfMeasure, { id: input.id });
		if (current.status === "inactive") {
			throw new Error(`Unit "${current.code}" is already retired.`);
		}
		if (current.is_system) {
			throw new Error(
				`System unit "${current.code}" cannot be retired; deactivate it instead if it must hide from new entries.`,
			);
		}
		if (current.is_default) {
			throw new Error(
				`Unit "${current.code}" is the default for category "${current.category}"; set another default before retiring it.`,
			);
		}
		await ctx.step.run("assert-no-references", () =>
			assertNoReferencingUnits(ctx.dbUnit.db, input.id),
		);
		await ctx.step.run("retire-unit", async () => {
			await ctx.dbUnit.db
				.update(masterUnitOfMeasure)
				.set({ is_active: false, status: "inactive", updated_at: new Date() })
				.where(eq(masterUnitOfMeasure.id, input.id));
		});
		await ctx.step.run("close-versions", async () =>
			ctx.dbUnit.db
				.update(masterUomVersion)
				.set({ superseded_at: new Date() })
				.where(eq(masterUomVersion.uom_id, input.id)),
		);
		const result = await ctx.runWorkflow(
			getUnitOfMeasure,
			{ id: input.id },
			{ stepName: "fetch-updated" },
		);
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: { reason: input.reason ?? null, status: "inactive" },
			entityId: input.id,
			entityType: "UNIT_OF_MEASURE",
			newData: result,
			prevData: { unit: current },
		});
		return result;
	});
