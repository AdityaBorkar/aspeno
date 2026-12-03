import { masterAddress } from "#/definitions/db/address";
import { auditTrail } from "#/definitions/db/audit";
import { masterConnection } from "#/definitions/db/connection";
import { masterContact } from "#/definitions/db/contact";
import { masterEntity } from "#/definitions/db/entity";
import { masterEntityLabel } from "#/definitions/db/entity-label";
import {
	masterCardBrandEnum,
	masterConnectionStatusEnum,
	masterContactTypeEnum,
	masterEntityKindEnum,
	masterEntityStatusEnum,
	masterEntityTypeEnum,
	masterIntegrationTypeEnum,
	masterPaymentMethodDirectionEnum,
	masterPaymentMethodStatusEnum,
	masterPaymentMethodTypeEnum,
	masterUomCategoryEnum,
} from "#/definitions/db/enums";
import { masterLabel } from "#/definitions/db/label";
import { orgBranch, orgBranchTypeEnum } from "#/definitions/db/org-branch";
import { masterPaymentMethod } from "#/definitions/db/payment-method";
import { masterSetting } from "#/definitions/db/setting";
import {
	masterUnitOfMeasure,
	masterUomAlias,
	masterUomVersion,
} from "#/definitions/db/unit-of-measure";

export { auditTrail } from "#/definitions/db/audit";
export { masterAddress } from "#/definitions/db/address";
export { masterConnection } from "#/definitions/db/connection";
export { masterContact } from "#/definitions/db/contact";
export { masterEntity } from "#/definitions/db/entity";
export { masterEntityLabel } from "#/definitions/db/entity-label";
export { orgBranch } from "#/definitions/db/org-branch";
export { masterLabel } from "#/definitions/db/label";
export { masterPaymentMethod } from "#/definitions/db/payment-method";
export { masterSetting } from "#/definitions/db/setting";
export {
	masterUnitOfMeasure,
	masterUomAlias,
	masterUomVersion,
} from "#/definitions/db/unit-of-measure";

export const control_plane_schemas = {} as const;

export const tenant_schemas = {
	auditTrail,
	masterAddress,
	masterCardBrandEnum,
	masterConnection,
	masterConnectionStatusEnum,
	masterContact,
	masterContactTypeEnum,
	masterEntity,
	masterEntityKindEnum,
	masterEntityLabel,
	masterEntityStatusEnum,
	masterEntityTypeEnum,
	masterIntegrationTypeEnum,
	masterLabel,
	masterPaymentMethod,
	masterPaymentMethodDirectionEnum,
	masterPaymentMethodStatusEnum,
	masterPaymentMethodTypeEnum,
	masterSetting,
	masterUnitOfMeasure,
	masterUomAlias,
	masterUomCategoryEnum,
	masterUomVersion,
	orgBranch,
	orgBranchTypeEnum,
} as const;
