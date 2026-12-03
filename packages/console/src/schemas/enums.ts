import { z } from "zod";

import { ORGANIZATION_STATUS } from "#/lib/constants";

export const OrganizationStatusSchema = z.enum(Object.values(ORGANIZATION_STATUS));
export { ORGANIZATION_STATUS };
