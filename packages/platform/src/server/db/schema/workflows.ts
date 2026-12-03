import { index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { uuidv7 } from "#/server/db/schema/utils";

/**
 * Unified workflow execution rows. Top-level runs have `parent_id IS NULL`
 * and `step_name IS NULL`; steps are child rows with `parent_id` pointing at
 * the owning run and `step_name` set (their `workflow_name` mirrors the step
 * name). `tenant_id` is NULL for control-plane (`$global`) actions, otherwise
 * the tenant id.
 */
export const workflowExecutions = pgTable(
	"workflow_executions",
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
		index("idx_workflow_executions_name").on(table.workflow_name),
		index("idx_workflow_executions_status").on(table.status),
		index("idx_workflow_executions_tenant").on(table.tenant_id),
		index("idx_workflow_executions_parent").on(table.parent_id),
		index("idx_workflow_executions_parent_step").on(table.parent_id, table.step_name),
	],
);

/**
 * Append-only event log for workflow executions. One row per lifecycle event
 * (run/step started, completed, retried, failed); `execution_id` points at the
 * owning `workflow_executions` run id, `step_name` is NULL for run-level
 * events. Never updated or deleted — readers replay by `created_at` order.
 */
export const workflowLogs = pgTable(
	"workflow_logs",
	{
		created_at: timestamp({ withTimezone: true }).notNull().defaultNow(),
		execution_id: text().notNull(),
		id: uuidv7().primaryKey(),
		level: text().notNull().default("info"),
		/** The run's collected `ctx.log` entries exported as JSONL (one JSON object per line). Set on the run's terminal row; NULL when the run logged nothing. */
		logs_jsonl: text(),
		message: text().notNull(),
		metadata: jsonb().default({}),
		step_name: text(),
		tenant_id: text(),
	},
	(table) => [
		index("idx_workflow_logs_execution").on(table.execution_id),
		index("idx_workflow_logs_execution_step").on(table.execution_id, table.step_name),
		index("idx_workflow_logs_tenant").on(table.tenant_id),
	],
);

export type WorkflowExecution = typeof workflowExecutions.$inferSelect;
export type NewWorkflowExecution = typeof workflowExecutions.$inferInsert;
export type WorkflowLog = typeof workflowLogs.$inferSelect;
export type NewWorkflowLog = typeof workflowLogs.$inferInsert;
