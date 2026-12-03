import { pgEnum } from "drizzle-orm/pg-core";

import { ORGANIZATION_STATUS } from "#/lib/constants";

export const organizationStatusEnum = pgEnum("tenant_status", [
	ORGANIZATION_STATUS.ACTIVE,
	ORGANIZATION_STATUS.CHURNED,
	ORGANIZATION_STATUS.ONBOARDING,
	ORGANIZATION_STATUS.SUSPENDED,
]);
