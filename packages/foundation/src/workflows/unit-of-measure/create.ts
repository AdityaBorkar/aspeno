import { masterUnitOfMeasure } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { CreateUnitOfMeasureSchema } from "#/types";
import { getUnitOfMeasure } from "#/workflows/unit-of-measure/get";
import {
	assertBaseUnitInvariant,
	assertUomSymbolUnique,
	assignCategoryDefault,
	recordUomVersion,
	todayDateString,
} from "#/workflows/unit-of-measure/shared";
import { assertCodeUnique } from "#/workflows/utils";

export const createUnitOfMeasure = Workflow.name("unit-of-measure.create")
	.input(CreateUnitOfMeasureSchema)
	.auth({ action: "CREATE", resource: "UNIT_OF_MEASURE" })
	.handler(async (input, ctx) => {
		if (input.isDefault && !input.isActive) {
			throw new Error("A category default must be active; activate the unit first.");
		}
		const { db } = ctx.dbUnit;
		await ctx.step.run("assert-code-unique", () =>
			assertCodeUnique({
				code: input.code,
				db,
				label: "Unit of measure",
				table: "unitOfMeasure",
			}),
		);
		await ctx.step.run("assert-symbol-unique", () =>
			assertUomSymbolUnique({
				code: input.code,
				db,
				name: input.name,
				symbol: input.symbol ?? undefined,
			}),
		);
		await ctx.step.run("assert-base-unit-invariant", () =>
			assertBaseUnitInvariant({
				baseUnitId: input.baseUnitId ?? null,
				category: input.category,
				conversionFactor: input.conversionFactor ?? null,
				db,
				isBaseUnit: input.isBaseUnit,
			}),
		);
		const created = await ctx.step.run("create-unit", async () => {
			const [row] = await db
				.insert(masterUnitOfMeasure)
				.values({
					base_unit_id: input.isBaseUnit ? null : (input.baseUnitId ?? null),
					category: input.category,
					code: input.code,
					conversion_factor: input.isBaseUnit ? null : (input.conversionFactor ?? null),
					decimal_places: input.decimalPlaces,
					is_active: input.isActive,
					is_base_unit: input.isBaseUnit,
					is_default: false,
					is_indivisible: input.isIndivisible,
					metadata: input.metadata ?? null,
					name: input.name,
					status: "draft",
					symbol: input.symbol ?? null,
				})
				.returning({ id: masterUnitOfMeasure.id });
			if (!row) {
				throw new Error("Failed to create unit of measure.");
			}
			return row;
		});
		const createdRow = await ctx.runWorkflow(
			getUnitOfMeasure,
			{ id: created.id },
			{ stepName: "fetch-created" },
		);
		const { unit } = createdRow;
		await ctx.step.run("record-initial-version", () =>
			recordUomVersion({
				conversionFactor: unit.conversion_factor,
				db,
				decimalPlaces: unit.decimal_places,
				effectiveFrom: todayDateString(),
				reason: "Initial version",
				uomId: unit.id,
			}),
		);
		if (input.isDefault) {
			await ctx.step.run("assign-category-default", () =>
				assignCategoryDefault({ category: unit.category, db, id: unit.id }),
			);
		}
		await writeAuditAndNotify(ctx, {
			action: "CREATED",
			entityId: unit.id,
			entityType: "UNIT_OF_MEASURE",
			newData: { category: unit.category, code: unit.code, name: unit.name },
		});
		return createdRow;
	});
