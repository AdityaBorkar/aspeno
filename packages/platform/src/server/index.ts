import type { AuthConfig, AuthUnit } from "#/server/auth";
import type {
	DatabaseConfig,
	DatabaseUnit,
	TenantDbConfig,
	TenantProvisioningResult,
} from "#/server/db";
import type { KvStoreConfig, KvStoreUnit } from "#/server/kv-store";
import type { LogConfig, LogUnit } from "#/server/log";
import type { TenantPlatformInstance } from "#/server/platform";
import type { PubSubConfig, PubSubUnit } from "#/server/pubsub";
import type { RpcConfig, RpcUnit } from "#/server/rpc";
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
export type { Module, ModuleDefs as ModuleInfra, TenantResolver, Unit } from "#/server/types";
export type { AuditUnit } from "#/server/audit";
export type { AclDeclaration, RoleGrants } from "#/server/auth";
export { defineAcl, defineRoles } from "#/server/auth";
export * from "#/server/db/schema";
export { CommsUnit } from "#/server/comms/unit";
export type { CommsUnitConfig, CommsUnitDeps } from "#/server/comms/unit";
export {
	defineCommsTemplates,
	getRegisteredTemplates,
	registerTemplates as registerCommsTemplates,
	syncTemplates as syncCommsTemplates,
} from "#/server/comms/templates";
export type { CommsTemplateDefinition, CommsTemplateSyncResult } from "#/server/comms/templates";
export { getContext, isGlobalTenantId } from "#/server/utils";
export type { Context, ContextOverrides } from "#/server/utils";
export { generateUuidv7, uuidv7 } from "#/server/db/schema/data-types";
export type {
	AuthConfig,
	AuthUnit,
	DatabaseConfig,
	DatabaseUnit,
	TenantDbConfig,
	TenantProvisioningResult,
	KvStoreConfig,
	KvStoreUnit,
	LogConfig,
	LogUnit,
	PubSubConfig,
	PubSubUnit,
	RpcConfig,
	RpcUnit,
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
