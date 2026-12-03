import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { uuidv7 } from "#/server/db/schema/data-types";

/**
 * Unified workflow execution table. Top-level workflow runs have
 * `parent_id IS NULL` and `step_name IS NULL`; steps are child rows with
 * `parent_id` pointing at the owning run and `step_name` set (their
 * `workflow_name` mirrors the step name). `tenant_id` is NULL for
 * control-plane (`$global`) actions, otherwise the tenant id.
 */
export const workflowRuns = pgTable(
	"workflow_runs",
	{
		attempt: integer().notNull().default(1),
		completed_at: timestamp({ withTimezone: true }),
		duration_ms: integer(),
		error: jsonb(),
		id: uuidv7().primaryKey(),
		input: jsonb(),
		metadata: jsonb().default({}),
		output: jsonb(),
		parent_id: text(),
		started_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
		status: text().notNull().default("running"),
		step_name: text(),
		tenant_id: text(),
		workflow_name: text().notNull(),
	},
	(table) => [
		index("idx_workflow_runs_name").on(table.workflow_name),
		index("idx_workflow_runs_status").on(table.status),
		index("idx_workflow_runs_tenant").on(table.tenant_id),
		index("idx_workflow_runs_parent").on(table.parent_id),
		index("idx_workflow_runs_parent_step").on(table.parent_id, table.step_name),
	],
);
