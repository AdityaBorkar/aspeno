import { z } from "zod";

import {
	CARD_BRAND,
	CONNECTION_STATUS,
	CONTACT_TYPE,
	ENTITY_STATUS,
	INTEGRATION_TYPE,
	MASTER_ENTITY_KIND,
	MASTER_ENTITY_TYPE,
	ORG_BRANCH_TYPE,
	PAYMENT_METHOD_DIRECTION,
	PAYMENT_METHOD_STATUS,
	PAYMENT_METHOD_TYPE,
	UOM_CATEGORY,
} from "#/lib/constants";

export const MasterEntityTypeSchema = z.enum(Object.values(MASTER_ENTITY_TYPE));
export const EntityTypeSchema = z.enum(Object.values(MASTER_ENTITY_KIND));
export const EntityStatusSchema = z.enum(Object.values(ENTITY_STATUS));
export const UomCategorySchema = z.enum(Object.values(UOM_CATEGORY));
export const PaymentMethodTypeSchema = z.enum(Object.values(PAYMENT_METHOD_TYPE));
export const PaymentMethodStatusSchema = z.enum(Object.values(PAYMENT_METHOD_STATUS));
export const PaymentMethodDirectionSchema = z.enum(Object.values(PAYMENT_METHOD_DIRECTION));
export const CardBrandSchema = z.enum(Object.values(CARD_BRAND));
export const ContactTypeSchema = z.enum(Object.values(CONTACT_TYPE));
export const IntegrationTypeSchema = z.enum(Object.values(INTEGRATION_TYPE));
export const ConnectionStatusSchema = z.enum(Object.values(CONNECTION_STATUS));
export const OrgBranchTypeSchema = z.enum(Object.values(ORG_BRANCH_TYPE));
