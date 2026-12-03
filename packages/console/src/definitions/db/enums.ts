import { pgEnum } from "drizzle-orm/pg-core";

import { ORGANIZATION_STATUS } from "#/lib/constants";

// Legacy PG name: new enums use the <module>_* prefix (`console_organization_status`).
// Rename at the next schema reset — pushSchema() cannot rename the type in place.
export const organizationStatusEnum = pgEnum("tenant_status", [
	ORGANIZATION_STATUS.ACTIVE,
	ORGANIZATION_STATUS.CHURNED,
	ORGANIZATION_STATUS.ONBOARDING,
	ORGANIZATION_STATUS.SUSPENDED,
]);
