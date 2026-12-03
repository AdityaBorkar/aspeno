import { and, eq, ne, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { PostgresDatabase } from "drizzle-orm/postgres";

import { masterUnitOfMeasure, masterUomAlias, masterUomVersion } from "#/definitions/db";
import type { MasterUnitOfMeasure } from "#/definitions/db/unit-of-measure";
import type { UomCategory } from "#/lib/constants";

type DrizzleDB = PostgresDatabase;

export interface AssertUomSymbolUniqueInput {
	code?: string;
	db: DrizzleDB;
	excludeId?: string;
	name?: string;
	symbol?: string | null;
}

function ciEquals(column: AnyPgColumn, value: string) {
	return sql`lower(${column}) = lower(${value})`;
}

export async function assertUomSymbolUnique(input: AssertUomSymbolUniqueInput): Promise<void> {
	const { code, db, excludeId, name, symbol } = input;
	const scope = excludeId ? ne(masterUnitOfMeasure.id, excludeId) : undefined;

	if (code) {
		const [hit] = await db
			.select({ code: masterUnitOfMeasure.code, id: masterUnitOfMeasure.id })
			.from(masterUnitOfMeasure)
			.where(and(ciEquals(masterUnitOfMeasure.code, code), scope))
			.limit(1);
		if (hit) {
			throw new Error(
				`Unit of measure code "${code}" already exists as "${hit.code}"; rename or request a merge instead of duplicating.`,
			);
		}
	}

	if (symbol) {
		const [hit] = await db
			.select({ id: masterUnitOfMeasure.id, symbol: masterUnitOfMeasure.symbol })
			.from(masterUnitOfMeasure)
			.where(and(ciEquals(masterUnitOfMeasure.symbol, symbol), scope))
			.limit(1);
		if (hit) {
			throw new Error(
				`Unit symbol "${symbol}" is already used; symbols are unique — pick another symbol or add "${symbol}" as an alias.`,
			);
		}
		const [aliasHit] = await db
			.select({ alias: masterUomAlias.alias, uom_id: masterUomAlias.uom_id })
			.from(masterUomAlias)
			.where(sql`lower(${masterUomAlias.alias}) = lower(${symbol})`)
			.limit(1);
		if (aliasHit && aliasHit.uom_id !== excludeId) {
			throw new Error(`"${symbol}" is already an alias of another unit; pick another symbol.`);
		}
	}

	if (name) {
		const [hit] = await db
			.select({ id: masterUnitOfMeasure.id, name: masterUnitOfMeasure.name })
			.from(masterUnitOfMeasure)
			.where(and(ciEquals(masterUnitOfMeasure.name, name), scope))
			.limit(1);
		if (hit) {
			throw new Error(
				`A unit named "${hit.name}" already exists; rename or request a merge instead of duplicating.`,
			);
		}
	}
}

export interface AssignCategoryDefaultInput {
	category: MasterUnitOfMeasure["category"];
	db: DrizzleDB;
	id: string;
}

export async function assignCategoryDefault(input: AssignCategoryDefaultInput): Promise<void> {
	const { category, db, id } = input;
	await db
		.update(masterUnitOfMeasure)
		.set({ is_default: false, updated_at: new Date() })
		.where(
			and(
				eq(masterUnitOfMeasure.category, category),
				eq(masterUnitOfMeasure.is_default, true),
				ne(masterUnitOfMeasure.id, id),
			),
		);
	await db
		.update(masterUnitOfMeasure)
		.set({ is_default: true, updated_at: new Date() })
		.where(eq(masterUnitOfMeasure.id, id));
}

export interface RecordUomVersionInput {
	conversionFactor: number | null;
	db: DrizzleDB;
	decimalPlaces: number | null;
	effectiveFrom: string;
	reason?: string | null;
	uomId: string;
}

export async function recordUomVersion(input: RecordUomVersionInput): Promise<void> {
	const { conversionFactor, db, decimalPlaces, effectiveFrom, reason, uomId } = input;
	await db
		.update(masterUomVersion)
		.set({ superseded_at: new Date() })
		.where(and(eq(masterUomVersion.uom_id, uomId), sql`${masterUomVersion.superseded_at} IS NULL`));
	await db.insert(masterUomVersion).values({
		conversion_factor: conversionFactor,
		decimal_places: decimalPlaces,
		effective_from: effectiveFrom,
		reason: reason ?? null,
		uom_id: uomId,
	});
}

export function todayDateString(): string {
	return new Date().toISOString().slice(0, 10);
}

export interface AssertBaseUnitInvariantInput {
	baseUnitId?: string | null;
	category: UomCategory;
	conversionFactor?: number | null;
	db: DrizzleDB;
	excludeId?: string;
	isBaseUnit: boolean;
}

export async function assertBaseUnitInvariant(input: AssertBaseUnitInvariantInput): Promise<void> {
	const { baseUnitId, category, conversionFactor, db, excludeId, isBaseUnit } = input;
	if (isBaseUnit) {
		if (baseUnitId) {
			throw new Error("A base unit cannot reference another base unit.");
		}
		if (conversionFactor !== undefined && conversionFactor !== null) {
			throw new Error("A base unit cannot define a conversion factor.");
		}
		const conditions = [
			eq(masterUnitOfMeasure.category, category),
			eq(masterUnitOfMeasure.is_base_unit, true),
			excludeId ? ne(masterUnitOfMeasure.id, excludeId) : undefined,
		];
		const [existingBase] = await db
			.select({ id: masterUnitOfMeasure.id })
			.from(masterUnitOfMeasure)
			.where(and(...conditions))
			.limit(1);
		if (existingBase) {
			throw new Error(
				`A base unit already exists for category "${category}". Demote it before adding a new one.`,
			);
		}
		return;
	}
	if (!baseUnitId) {
		throw new Error("A derived unit must reference a base unit.");
	}
	if (conversionFactor === undefined || conversionFactor === null) {
		throw new Error("A derived unit must define a conversion factor.");
	}
	const baseConditions = [
		eq(masterUnitOfMeasure.id, baseUnitId),
		eq(masterUnitOfMeasure.category, category),
		eq(masterUnitOfMeasure.is_base_unit, true),
		excludeId ? ne(masterUnitOfMeasure.id, excludeId) : undefined,
	];
	const [base] = await db
		.select({ id: masterUnitOfMeasure.id })
		.from(masterUnitOfMeasure)
		.where(and(...baseConditions))
		.limit(1);
	if (!base) {
		throw new Error(`baseUnitId must reference a base unit of the same category ("${category}").`);
	}
}

export async function assertNoReferencingUnits(db: DrizzleDB, id: string): Promise<void> {
	const [referencing] = await db
		.select({ id: masterUnitOfMeasure.id, name: masterUnitOfMeasure.name })
		.from(masterUnitOfMeasure)
		.where(eq(masterUnitOfMeasure.base_unit_id, id))
		.limit(1);
	if (referencing) {
		throw new Error(
			`Unit of measure is referenced as the base unit by "${referencing.name}" and cannot be deleted.`,
		);
	}
}
