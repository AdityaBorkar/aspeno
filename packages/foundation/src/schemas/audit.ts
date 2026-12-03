import { JsonValueSchema } from "@aspeno/platform/server";
import { z } from "zod";

import { LimitSchema, OffsetSchema } from "#/schemas/primitives";

export const CrudActionSchema = z.enum(["create", "update", "delete"]);
export type CrudAction = z.infer<typeof CrudActionSchema>;

export const WriteAuditTrailSchema = z.object({
	action: z.string().min(1, "action is required"),
	actorId: z.optional(z.string()),
	changes: z.optional(z.nullable(z.record(z.string(), JsonValueSchema))),
	crudAction: z.optional(CrudActionSchema),
	entityId: z.string().min(1, "entityId is required"),
	entityType: z.string().min(1, "entityType is required"),
	idempotencyKey: z.optional(z.string()),
	metadata: z.optional(z.nullable(z.record(z.string(), JsonValueSchema))),
	newState: z.optional(z.nullable(z.record(z.string(), JsonValueSchema))),
	previousState: z.optional(z.nullable(z.record(z.string(), JsonValueSchema))),
	requestId: z.optional(z.string()),
	traceId: z.optional(z.string()),
	workflowRunId: z.optional(z.string()),
});
export type WriteAuditTrailInput = z.infer<typeof WriteAuditTrailSchema>;

export const QueryAuditTrailSchema = z.object({
	action: z.optional(z.string()),
	actorId: z.optional(z.string()),
	crudAction: z.optional(CrudActionSchema),
	endTime: z.optional(z.coerce.date()),
	entityId: z.optional(z.string()),
	entityType: z.optional(z.string()),
	limit: LimitSchema,
	offset: OffsetSchema,
	startTime: z.optional(z.coerce.date()),
	tenantId: z.optional(z.string()),
	workflowRunId: z.optional(z.string()),
});
export type QueryAuditTrailInput = z.infer<typeof QueryAuditTrailSchema>;

export const CountAuditTrailSchema = QueryAuditTrailSchema.omit({ limit: true, offset: true });
export type CountAuditTrailInput = z.infer<typeof CountAuditTrailSchema>;

export const ReconstructAuditStateSchema = z.object({
	entityId: z.string().min(1, "entityId is required"),
	entityType: z.string().min(1, "entityType is required"),
});
export type ReconstructAuditStateInput = z.infer<typeof ReconstructAuditStateSchema>;
