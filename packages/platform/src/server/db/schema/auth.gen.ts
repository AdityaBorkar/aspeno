import { defineRelationsPart } from "drizzle-orm";
import {
	pgSchema,
	text,
	timestamp,
	boolean,
	integer,
	index,
	uniqueIndex,
} from "drizzle-orm/pg-core";

export const authSchema = pgSchema("auth");

export const users = authSchema.table("users", {
	banExpires: timestamp("ban_expires"),
	banReason: text("ban_reason"),
	banned: boolean("banned").default(false),
	createdAt: timestamp("created_at").defaultNow().notNull(),
	displayUsername: text("display_username"),
	email: text("email").notNull().unique(),
	emailVerified: boolean("email_verified").default(false).notNull(),
	id: text("id").primaryKey(),
	image: text("image"),
	name: text("name").notNull(),
	phoneNumber: text("phone_number").unique(),
	phoneNumberVerified: boolean("phone_number_verified"),
	role: text("role"),
	twoFactorEnabled: boolean("two_factor_enabled").default(false),
	updatedAt: timestamp("updated_at")
		.defaultNow()
		.$onUpdate(() => /* @__PURE__ */ new Date())
		.notNull(),
	username: text("username").unique(),
});

export const sessions = authSchema.table(
	"sessions",
	{
		activeOrganizationId: text("active_organization_id"),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		expiresAt: timestamp("expires_at").notNull(),
		id: text("id").primaryKey(),
		impersonatedBy: text("impersonated_by"),
		ipAddress: text("ip_address"),
		token: text("token").notNull().unique(),
		updatedAt: timestamp("updated_at")
			.$onUpdate(() => /* @__PURE__ */ new Date())
			.notNull(),
		userAgent: text("user_agent"),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
	},
	(table) => [index("sessions_userId_idx").on(table.userId)],
);

export const accounts = authSchema.table(
	"accounts",
	{
		accessToken: text("access_token"),
		accessTokenExpiresAt: timestamp("access_token_expires_at"),
		accountId: text("account_id").notNull(),
		createdAt: timestamp("created_at").defaultNow().notNull(),
		id: text("id").primaryKey(),
		idToken: text("id_token"),
		password: text("password"),
		providerId: text("provider_id").notNull(),
		refreshToken: text("refresh_token"),
		refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
		scope: text("scope"),
		updatedAt: timestamp("updated_at")
			.$onUpdate(() => /* @__PURE__ */ new Date())
			.notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
	},
	(table) => [index("accounts_userId_idx").on(table.userId)],
);

export const verifications = authSchema.table(
	"verifications",
	{
		createdAt: timestamp("created_at").defaultNow().notNull(),
		expiresAt: timestamp("expires_at").notNull(),
		id: text("id").primaryKey(),
		identifier: text("identifier").notNull(),
		updatedAt: timestamp("updated_at")
			.defaultNow()
			.$onUpdate(() => /* @__PURE__ */ new Date())
			.notNull(),
		value: text("value").notNull(),
	},
	(table) => [index("verifications_identifier_idx").on(table.identifier)],
);

export const organizations = authSchema.table(
	"organizations",
	{
		createdAt: timestamp("created_at").notNull(),
		id: text("id").primaryKey(),
		logo: text("logo"),
		metadata: text("metadata"),
		name: text("name").notNull(),
		slug: text("slug").notNull().unique(),
	},
	(table) => [uniqueIndex("organizations_slug_uidx").on(table.slug)],
);

export const members = authSchema.table(
	"members",
	{
		createdAt: timestamp("created_at").notNull(),
		id: text("id").primaryKey(),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organizations.id, { onDelete: "cascade" }),
		role: text("role").default("member").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
	},
	(table) => [
		index("members_organizationId_idx").on(table.organizationId),
		index("members_userId_idx").on(table.userId),
	],
);

export const invitations = authSchema.table(
	"invitations",
	{
		createdAt: timestamp("created_at").defaultNow().notNull(),
		email: text("email").notNull(),
		expiresAt: timestamp("expires_at").notNull(),
		id: text("id").primaryKey(),
		inviterId: text("inviter_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		organizationId: text("organization_id")
			.notNull()
			.references(() => organizations.id, { onDelete: "cascade" }),
		role: text("role"),
		status: text("status").default("pending").notNull(),
	},
	(table) => [
		index("invitations_organizationId_idx").on(table.organizationId),
		index("invitations_email_idx").on(table.email),
	],
);

export const apikeys = authSchema.table(
	"apikeys",
	{
		configId: text("config_id").default("default").notNull(),
		createdAt: timestamp("created_at").notNull(),
		enabled: boolean("enabled").default(true),
		expiresAt: timestamp("expires_at"),
		id: text("id").primaryKey(),
		key: text("key").notNull(),
		lastRefillAt: timestamp("last_refill_at"),
		lastRequest: timestamp("last_request"),
		metadata: text("metadata"),
		name: text("name"),
		permissions: text("permissions"),
		prefix: text("prefix"),
		rateLimitEnabled: boolean("rate_limit_enabled").default(true),
		rateLimitMax: integer("rate_limit_max").default(10),
		rateLimitTimeWindow: integer("rate_limit_time_window").default(86_400_000),
		referenceId: text("reference_id").notNull(),
		refillAmount: integer("refill_amount"),
		refillInterval: integer("refill_interval"),
		remaining: integer("remaining"),
		requestCount: integer("request_count").default(0),
		start: text("start"),
		updatedAt: timestamp("updated_at").notNull(),
	},
	(table) => [
		index("apikeys_configId_idx").on(table.configId),
		index("apikeys_referenceId_idx").on(table.referenceId),
		index("apikeys_key_idx").on(table.key),
	],
);

export const twoFactors = authSchema.table(
	"two_factors",
	{
		backupCodes: text("backup_codes").notNull(),
		failedVerificationCount: integer("failed_verification_count").default(0),
		id: text("id").primaryKey(),
		lockedUntil: timestamp("locked_until"),
		secret: text("secret").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
		verified: boolean("verified").default(true),
	},
	(table) => [
		index("twoFactors_secret_idx").on(table.secret),
		index("twoFactors_userId_idx").on(table.userId),
	],
);

export const passkeys = authSchema.table(
	"passkeys",
	{
		aaguid: text("aaguid"),
		backedUp: boolean("backed_up").notNull(),
		counter: integer("counter").notNull(),
		createdAt: timestamp("created_at"),
		credentialID: text("credential_id").notNull(),
		deviceType: text("device_type").notNull(),
		id: text("id").primaryKey(),
		name: text("name"),
		publicKey: text("public_key").notNull(),
		transports: text("transports"),
		userId: text("user_id")
			.notNull()
			.references(() => users.id, { onDelete: "cascade" }),
	},
	(table) => [
		index("passkeys_userId_idx").on(table.userId),
		index("passkeys_credentialID_idx").on(table.credentialID),
	],
);

export const authRelations = defineRelationsPart(
	{
		accounts,
		apikeys,
		invitations,
		members,
		organizations,
		passkeys,
		sessions,
		twoFactors,
		users,
		verifications,
	},
	(r) => ({
		accounts: {
			user: r.one.users({
				from: r.accounts.userId,
				to: r.users.id,
			}),
		},
		invitations: {
			organization: r.one.organizations({
				from: r.invitations.organizationId,
				to: r.organizations.id,
			}),
			user: r.one.users({
				from: r.invitations.inviterId,
				to: r.users.id,
			}),
		},
		members: {
			organization: r.one.organizations({
				from: r.members.organizationId,
				to: r.organizations.id,
			}),
			user: r.one.users({
				from: r.members.userId,
				to: r.users.id,
			}),
		},
		organizations: {
			invitations: r.many.invitations({
				from: r.organizations.id,
				to: r.invitations.organizationId,
			}),
			members: r.many.members({
				from: r.organizations.id,
				to: r.members.organizationId,
			}),
		},
		passkeys: {
			user: r.one.users({
				from: r.passkeys.userId,
				to: r.users.id,
			}),
		},
		sessions: {
			user: r.one.users({
				from: r.sessions.userId,
				to: r.users.id,
			}),
		},
		twoFactors: {
			user: r.one.users({
				from: r.twoFactors.userId,
				to: r.users.id,
			}),
		},
		users: {
			accounts: r.many.accounts({
				from: r.users.id,
				to: r.accounts.userId,
			}),
			invitations: r.many.invitations({
				from: r.users.id,
				to: r.invitations.inviterId,
			}),
			members: r.many.members({
				from: r.users.id,
				to: r.members.userId,
			}),
			passkeys: r.many.passkeys({
				from: r.users.id,
				to: r.passkeys.userId,
			}),
			sessions: r.many.sessions({
				from: r.users.id,
				to: r.sessions.userId,
			}),
			twoFactors: r.many.twoFactors({
				from: r.users.id,
				to: r.twoFactors.userId,
			}),
		},
	}),
);
