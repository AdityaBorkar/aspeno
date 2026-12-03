import { createAddress } from "#/workflows/address/create";
import { deleteAddress } from "#/workflows/address/delete";
import { getAddress } from "#/workflows/address/get";
import { listAddresses } from "#/workflows/address/list";
import { updateAddress } from "#/workflows/address/update";
import { countAuditTrail } from "#/workflows/audit/count";
import { queryAuditTrail } from "#/workflows/audit/query";
import { reconstructAuditState } from "#/workflows/audit/reconstruct";
import { writeAuditTrail } from "#/workflows/audit/write";
import { checkConnection } from "#/workflows/connection/check";
import { createConnection } from "#/workflows/connection/create";
import { deleteConnection } from "#/workflows/connection/delete";
import { getConnection } from "#/workflows/connection/get";
import { listConnections } from "#/workflows/connection/list";
import { rotateConnectionCredential } from "#/workflows/connection/rotate-credential";
import { updateConnection } from "#/workflows/connection/update";
import { createContact } from "#/workflows/contact/create";
import { deleteContact } from "#/workflows/contact/delete";
import { getContact } from "#/workflows/contact/get";
import { listContacts } from "#/workflows/contact/list";
import { removeContact } from "#/workflows/contact/remove";
import { updateContact } from "#/workflows/contact/update";
import { createEntity } from "#/workflows/entity/create";
import { deleteEntity } from "#/workflows/entity/delete";
import { getEntity } from "#/workflows/entity/get";
import { listEntities } from "#/workflows/entity/list";
import { updateEntity } from "#/workflows/entity/update";
import { applyLabel } from "#/workflows/label/apply";
import { listEntitiesByLabel } from "#/workflows/label/by-label/list";
import { createLabel } from "#/workflows/label/create";
import { deleteLabel } from "#/workflows/label/delete";
import { getLabel } from "#/workflows/label/get";
import { listLabels } from "#/workflows/label/list";
import { removeLabel } from "#/workflows/label/remove";
import { updateLabel } from "#/workflows/label/update";
import { createOrgBranch } from "#/workflows/org-branch/create";
import { getOrgBranch } from "#/workflows/org-branch/get";
import { listOrgBranches } from "#/workflows/org-branch/list";
import { getOrgBranchTree } from "#/workflows/org-branch/tree";
import { updateOrgBranch } from "#/workflows/org-branch/update";
import { activatePaymentMethod } from "#/workflows/payment-method/activate";
import { createPaymentMethod } from "#/workflows/payment-method/create";
import { deactivatePaymentMethod } from "#/workflows/payment-method/deactivate";
import { deletePaymentMethod } from "#/workflows/payment-method/delete";
import { getPaymentMethod } from "#/workflows/payment-method/get";
import { listPaymentMethods } from "#/workflows/payment-method/list";
import { setPrimaryPaymentMethod } from "#/workflows/payment-method/primary/set";
import { updatePaymentMethod } from "#/workflows/payment-method/update";
import { getSetting } from "#/workflows/settings/get";
import { setSetting } from "#/workflows/settings/set";
import { convertQuantity } from "#/workflows/unit-of-measure/convert";
import { createUnitOfMeasure } from "#/workflows/unit-of-measure/create";
import { deleteUnitOfMeasure } from "#/workflows/unit-of-measure/delete";
import { getUnitOfMeasure } from "#/workflows/unit-of-measure/get";
import { listUnitsOfMeasure } from "#/workflows/unit-of-measure/list";
import { publishUnitOfMeasure } from "#/workflows/unit-of-measure/publish";
import { retireUnitOfMeasure } from "#/workflows/unit-of-measure/retire";
import { seedUnitsOfMeasure } from "#/workflows/unit-of-measure/seed";
import { setDefaultUnitOfMeasure } from "#/workflows/unit-of-measure/set-default";
import { updateUnitOfMeasure } from "#/workflows/unit-of-measure/update";
import { listUnitOfMeasureVersions } from "#/workflows/unit-of-measure/versions";

export const audit = {
	count: countAuditTrail,
	query: queryAuditTrail,
	reconstruct: reconstructAuditState,
	write: writeAuditTrail,
} as const;

export const addresses = {
	create: createAddress,
	delete: deleteAddress,
	get: getAddress,
	list: listAddresses,
	update: updateAddress,
} as const;

export const connections = {
	check: checkConnection,
	create: createConnection,
	delete: deleteConnection,
	get: getConnection,
	list: listConnections,
	rotateCredential: rotateConnectionCredential,
	update: updateConnection,
} as const;

export const contacts = {
	create: createContact,
	delete: deleteContact,
	get: getContact,
	list: listContacts,
	remove: removeContact,
	update: updateContact,
} as const;

export const entities = {
	create: createEntity,
	delete: deleteEntity,
	get: getEntity,
	list: listEntities,
	update: updateEntity,
} as const;

export const labels = {
	apply: applyLabel,
	create: createLabel,
	delete: deleteLabel,
	get: getLabel,
	list: listLabels,
	listByLabel: listEntitiesByLabel,
	remove: removeLabel,
	update: updateLabel,
} as const;

export const orgBranches = {
	create: createOrgBranch,
	get: getOrgBranch,
	list: listOrgBranches,
	tree: getOrgBranchTree,
	update: updateOrgBranch,
} as const;

export const paymentMethods = {
	activate: activatePaymentMethod,
	create: createPaymentMethod,
	deactivate: deactivatePaymentMethod,
	delete: deletePaymentMethod,
	get: getPaymentMethod,
	list: listPaymentMethods,
	setPrimary: setPrimaryPaymentMethod,
	update: updatePaymentMethod,
} as const;

export const settings = {
	get: getSetting,
	set: setSetting,
} as const;

export const unitsOfMeasure = {
	convert: convertQuantity,
	create: createUnitOfMeasure,
	delete: deleteUnitOfMeasure,
	get: getUnitOfMeasure,
	list: listUnitsOfMeasure,
	publish: publishUnitOfMeasure,
	retire: retireUnitOfMeasure,
	seed: seedUnitsOfMeasure,
	setDefault: setDefaultUnitOfMeasure,
	update: updateUnitOfMeasure,
	versions: listUnitOfMeasureVersions,
} as const;
