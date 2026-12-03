import { eq } from "drizzle-orm";
import type { PostgresDatabase } from "drizzle-orm/postgres";
import { z } from "zod";

import { masterUnitOfMeasure, masterUomAlias } from "#/definitions/db";
import type { MasterUnitOfMeasure } from "#/definitions/db/unit-of-measure";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { stripUndefined } from "#/lib/utils";
import { IdSchema, UpdateUnitOfMeasureSchema } from '#/types';
import type { UpdateUnitOfMeasureInput } from '#/types';
import { getUnitOfMeasure } from "#/workflows/unit-of-measure/get";
import {
	assertBaseUnitInvariant,
	assertUomSymbolUnique,
	assignCategoryDefault,
	recordUomVersion,
	todayDateString,
} from "#/workflows/unit-of-measure/shared";
import { assertCodeUnique } from "#/workflows/utils";

type UpdateDb = PostgresDatabase;

interface UpdateStepCtx {
	dbUnit: { db: UpdateDb };
	step: { run: <T>(name: string, fn: () => T | Promise<T>) => Promise<T> };
}

type UpdateCurrent = Pick<
	MasterUnitOfMeasure,
	| "base_unit_id"
	| "category"
	| "code"
	| "conversion_factor"
	| "decimal_places"
	| "id"
	| "is_active"
	| "is_base_unit"
	| "is_default"
	| "is_system"
	| "name"
	| "status"
	| "symbol"
>;

const SYSTEM_GUARDED_KEYS = [
	"category",
	"isBaseUnit",
	"baseUnitId",
	"conversionFactor",
	"code",
	"symbol",
	"isDefault",
] as const;

function assertSystemUnitMutable(current: UpdateCurrent, patch: UpdateUnitOfMeasureInput): void {
	if (!current.is_system) {
		return;
	}
	const structural = SYSTEM_GUARDED_KEYS.filter((key) => patch[key] !== undefined);
	if (structural.length > 0) {
		throw new Error(
			`System unit "${current.code}" is governed: only precision, active flag, name, and metadata are editable (blocked: ${structural.join(", ")}). Raise a versioned change with a reason for anything else.`,
		);
	}
}

function isRename(patch: UpdateUnitOfMeasureInput, current: UpdateCurrent): boolean {
	return (
		(patch.code !== undefined && patch.code !== current.code) ||
		(patch.symbol !== undefined && (patch.symbol ?? null) !== current.symbol)
	);
}

function touchesStructure(patch: UpdateUnitOfMeasureInput): boolean {
	return (
		patch.category !== undefined ||
		patch.isBaseUnit !== undefined ||
		patch.baseUnitId !== undefined ||
		patch.conversionFactor !== undefined
	);
}

function resolveBaseUnitId(
	patch: UpdateUnitOfMeasureInput,
	current: UpdateCurrent,
): string | null | undefined {
	return patch.baseUnitId !== undefined ? patch.baseUnitId : current.base_unit_id;
}

function resolveConversionFactor(
	patch: UpdateUnitOfMeasureInput,
	current: UpdateCurrent,
): number | null | undefined {
	return patch.conversionFactor !== undefined ? patch.conversionFactor : current.conversion_factor;
}

function hasFactorChanged(patch: UpdateUnitOfMeasureInput, current: UpdateCurrent): boolean {
	return (
		(patch.conversionFactor !== undefined &&
			patch.conversionFactor !== current.conversion_factor) ||
		(patch.decimalPlaces !== undefined && patch.decimalPlaces !== current.decimal_places)
	);
}

function assertFactorReason(patch: UpdateUnitOfMeasureInput, factorChanged: boolean): void {
	if (factorChanged && !patch.factorChangeReason) {
		throw new Error(
			"Factor or precision changes need a reason; historical postings keep the factor-at-time and never restate.",
		);
	}
}

function assertDeactivateAllowed(current: UpdateCurrent, nextIsActive: boolean): void {
	if (current.is_default && !nextIsActive) {
		throw new Error(
			`Unit "${current.code}" is the default for category "${current.category}"; set another default before deactivating it.`,
		);
	}
}

function buildUpdateData(
	patch: UpdateUnitOfMeasureInput,
	baseUnitId: string | null | undefined,
	conversionFactor: number | null | undefined,
) {
	return stripUndefined({
		base_unit_id: baseUnitId ?? null,
		category: patch.category,
		code: patch.code,
		conversion_factor: conversionFactor,
		decimal_places: patch.decimalPlaces,
		is_active: patch.isActive,
		is_base_unit: patch.isBaseUnit,
		is_indivisible: patch.isIndivisible,
		metadata: patch.metadata ?? undefined,
		name: patch.name,
		symbol: patch.symbol ?? undefined,
	});
}

async function preserveAlias(
	ctx: UpdateStepCtx,
	current: UpdateCurrent,
	wantsRename: boolean,
): Promise<void> {
	if (!(wantsRename && current.status === "published")) {
		return;
	}
	await ctx.step.run("preserve-alias", async () => {
		await ctx.dbUnit.db
			.insert(masterUomAlias)
			.values({ alias: current.code, uom_id: current.id })
			.onConflictDoNothing();
	});
}

async function ensureCodeUniqueStep(
	ctx: UpdateStepCtx,
	id: string,
	patchCode: string | undefined,
	currentCode: string,
): Promise<void> {
	if (!(patchCode && patchCode !== currentCode)) {
		return;
	}
	await ctx.step.run("assert-code-unique", () =>
		assertCodeUnique({
			code: patchCode,
			db: ctx.dbUnit.db,
			excludeId: id,
			label: "Unit of measure",
			table: "unitOfMeasure",
		}),
	);
}

async function ensureSymbolUniqueStep(
	ctx: UpdateStepCtx,
	id: string,
	patch: UpdateUnitOfMeasureInput,
	current: UpdateCurrent,
): Promise<void> {
	if (
		!(
			patch.symbol !== undefined ||
			patch.name !== undefined ||
			(patch.code !== undefined && patch.code !== current.code)
		)
	) {
		return;
	}
	await ctx.step.run("assert-symbol-unique", () =>
		assertUomSymbolUnique({
			code: patch.code !== current.code ? patch.code : undefined,
			db: ctx.dbUnit.db,
			excludeId: id,
			name: patch.name !== current.name ? patch.name : undefined,
			symbol: patch.symbol ?? undefined,
		}),
	);
}

async function ensureBaseInvariantStep(
	ctx: UpdateStepCtx,
	id: string,
	patch: UpdateUnitOfMeasureInput,
	current: UpdateCurrent,
	structural: boolean,
	baseUnitId: string | null | undefined,
	conversionFactor: number | null | undefined,
): Promise<void> {
	if (!structural) {
		return;
	}
	await ctx.step.run("assert-base-unit-invariant", () =>
		assertBaseUnitInvariant({
			baseUnitId,
			category: patch.category ?? current.category,
			conversionFactor,
			db: ctx.dbUnit.db,
			excludeId: id,
			isBaseUnit: patch.isBaseUnit ?? current.is_base_unit,
		}),
	);
}

async function applyUnitUpdate(
	ctx: UpdateStepCtx,
	id: string,
	data: ReturnType<typeof buildUpdateData>,
): Promise<void> {
	await ctx.step.run("update-unit", async () => {
		const [updated] = await ctx.dbUnit.db
			.update(masterUnitOfMeasure)
			.set({ ...data, updated_at: new Date() })
			.where(eq(masterUnitOfMeasure.id, id))
			.returning({ id: masterUnitOfMeasure.id });
		if (!updated) {
			throw new Error(`Unit of measure with id "${id}" not found.`);
		}
	});
}

async function recordVersionIfChanged(
	ctx: UpdateStepCtx,
	id: string,
	patch: UpdateUnitOfMeasureInput,
	current: UpdateCurrent,
	factorChanged: boolean,
	conversionFactor: number | null | undefined,
): Promise<void> {
	if (!factorChanged) {
		return;
	}
	await ctx.step.run("record-version", () =>
		recordUomVersion({
			conversionFactor: conversionFactor ?? null,
			db: ctx.dbUnit.db,
			decimalPlaces: patch.decimalPlaces ?? current.decimal_places,
			effectiveFrom: todayDateString(),
			reason: patch.factorChangeReason ?? null,
			uomId: id,
		}),
	);
}

export const updateUnitOfMeasure = Workflow.name("unit-of-measure.update")
	.input(
		z.object({
			id: IdSchema,
			patch: UpdateUnitOfMeasureSchema,
		}),
	)
	.auth({ action: "UPDATE", resource: "UNIT_OF_MEASURE" })
	.handler(async (input, ctx) => {
		const { id, patch } = input;
		const { unit: current } = await ctx.runWorkflow(getUnitOfMeasure, { id });
		const { db } = ctx.dbUnit;
		assertSystemUnitMutable(current, patch);
		const rename = isRename(patch, current);
		const structural = touchesStructure(patch);
		const baseUnitId = resolveBaseUnitId(patch, current);
		const conversionFactor = resolveConversionFactor(patch, current);
		const factorChanged = hasFactorChanged(patch, current);
		await preserveAlias(ctx, current, rename);
		await ensureCodeUniqueStep(ctx, id, patch.code, current.code);
		await ensureSymbolUniqueStep(ctx, id, patch, current);
		await ensureBaseInvariantStep(
			ctx,
			id,
			patch,
			current,
			structural,
			baseUnitId,
			conversionFactor,
		);
		assertFactorReason(patch, factorChanged);
		assertDeactivateAllowed(current, patch.isActive ?? current.is_active);
		const data = buildUpdateData(patch, baseUnitId, conversionFactor);
		if (Object.keys(data).length === 0 && patch.isDefault !== true) {
			return ctx.runWorkflow(getUnitOfMeasure, { id });
		}
		await applyUnitUpdate(ctx, id, data);
		await recordVersionIfChanged(ctx, id, patch, current, factorChanged, conversionFactor);
		if (patch.isDefault === true) {
			const latest = await ctx.runWorkflow(getUnitOfMeasure, { id });
			if (!latest.unit.is_active) {
				throw new Error("Only an active unit can become the category default.");
			}
			await ctx.step.run("assign-category-default", () =>
				assignCategoryDefault({ category: latest.unit.category, db, id }),
			);
		}
		const result = await ctx.runWorkflow(getUnitOfMeasure, { id }, { stepName: "fetch-updated" });
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: patch,
			entityId: id,
			entityType: "UNIT_OF_MEASURE",
			newData: result,
			prevData: { unit: current },
		});
		return result;
	});
