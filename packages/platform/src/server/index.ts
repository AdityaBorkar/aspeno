import type { AuthConfig, AuthUnit } from "#/server/auth";
import type {
	DatabaseConfig,
	DatabaseUnit,
	TenantDbConfig,
	TenantProvisioningResult,
} from "#/server/db";
import type { KvStoreConfig, KvStoreUnit } from "#/server/kv-store";
import type { TenantPlatformInstance } from "#/server/platform";
import type { PubSubConfig, PubSubUnit } from "#/server/pubsub";
import type {
	FileObject,
	FileUploadInput,
	ListOptions,
	SignedPutUrlOptions,
	SignedUrlOptions,
	StorageConfig,
	StorageProvider,
	StorageUnit,
} from "#/server/storage";
import type { Module } from "#/server/types";

export type { JsonValue, SchemaMap } from "#/server/types";
export type {
	ArrayModuleAccessors,
	ModuleAccessors,
	ModuleDefinition,
	ModuleDefs,
	PlatformUnits,
	UnitAccessors,
} from "#/server/types";
export type { Module, ModuleInfra, TenantResolver, Unit } from "#/server/types";
export type { AclDeclaration, RoleGrants } from "#/server/auth";
export { defineAcl, defineRoles } from "#/server/auth";
export * from "#/server/db/schema";
export { getContext, isGlobalTenantId } from "#/server/utils";
export type { Context, ContextOverrides } from "#/server/utils";
export { RunLogger, toJSONL } from "#/server/log";
export type { ChildLogger, LogEntry, LogLevel, RunLoggerOptions } from "#/server/log";
export { uuidv7 } from "#/server/db/schema/utils";
export type {
	AuthConfig,
	AuthUnit,
	DatabaseConfig,
	DatabaseUnit,
	TenantDbConfig,
	TenantProvisioningResult,
	KvStoreConfig,
	KvStoreUnit,
	PubSubConfig,
	PubSubUnit,
	SignedPutUrlOptions,
	SignedUrlOptions,
	FileObject,
	FileUploadInput,
	ListOptions,
	StorageConfig,
	StorageProvider,
	StorageUnit,
};
export type PlatformInstance<TModules extends Module[]> = TenantPlatformInstance<TModules>;

export {
	type CommonConfig,
	type TenantConfig,
	TenantPlatform,
	type TenantPlatformInstance,
} from "#/server/platform";
export {
	type InferSchemaOutput,
	createWorkflow,
	ForbiddenError,
	type NotifyAction,
	type NotifyInput,
	type ResolveWorkflowSchemas,
	type RunOptions,
	type RunWorkflowOptions,
	type StandardSchema,
	type StepOptions,
	type StepRunner,
	type TypedWorkflowAuthThen,
	type TypedWorkflowFactory,
	type TypedWorkflowHandler,
	type TypedWorkflowInput,
	type TypedWorkflowName,
	Workflow,
	type WorkflowActions,
	type WorkflowAuthRequirement,
	type WorkflowAuthRequirements,
	type WorkflowConfig,
	type WorkflowContext,
	type WorkflowDefsConstraint,
	type WorkflowInstance,
	type WorkflowResources,
	type WorkflowRunStatus,
	WorkflowStep,
	type WorkflowStepInstance,
	type WorkflowStepStatus,
} from "#/server/workflows";
export { context } from "#/server/utils";
export {
	EmailSchema,
	HexColorSchema,
	IdSchema,
	JsonValueSchema,
	MetadataSchema,
	NameSchema,
	ScopeTypeSchema,
	SlugSchema,
	WithIdSchema,
	type Metadata,
} from "#/server/schemas";
