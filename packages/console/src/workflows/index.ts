import { createContractor } from "#/workflows/contractor/create";
import { deleteContractor } from "#/workflows/contractor/delete";
import { getContractor } from "#/workflows/contractor/get";
import { listContractors } from "#/workflows/contractor/list";
import { updateContractor } from "#/workflows/contractor/update";
import { addContractor } from "#/workflows/organization/add-contractor";
import { createOrganization } from "#/workflows/organization/create";
import { deleteOrganization } from "#/workflows/organization/delete";
import { getOrganization } from "#/workflows/organization/get";
import { getOrganizationBySlug } from "#/workflows/organization/get-by-slug";
import { listOrganizations } from "#/workflows/organization/list";
import { listOrganizationBranding } from "#/workflows/organization/list-branding";
import { listOrganizationsByContractor } from "#/workflows/organization/list-by-contractor";
import { attachOrganizationLogo } from "#/workflows/organization/logo/attach";
import { getOrganizationLogoUrl } from "#/workflows/organization/logo/get-url";
import { issueOrganizationLogoUploadUrl } from "#/workflows/organization/logo/issue-upload-url";
import { removeOrganizationLogo } from "#/workflows/organization/logo/remove";
import { uploadOrganizationLogo } from "#/workflows/organization/logo/upload";
import { addOrganizationMember } from "#/workflows/organization/member/add";
import { getOrganizationMember } from "#/workflows/organization/member/get";
import { listOrganizationMembers } from "#/workflows/organization/member/list";
import { removeOrganizationMember } from "#/workflows/organization/member/remove";
import { updateOrganizationMember } from "#/workflows/organization/member/update";
import { removeContractor } from "#/workflows/organization/remove-contractor";
import { resolveOrganizationDatabase } from "#/workflows/organization/resolve-database";
import { updateOrganization } from "#/workflows/organization/update";
import { listStorageBuckets } from "#/workflows/storage/list";
import { provisionStorageBucket } from "#/workflows/storage/provision";
import { createUser } from "#/workflows/user/create";
import { deleteUser } from "#/workflows/user/delete";
import { getUser } from "#/workflows/user/get";
import { listUsers } from "#/workflows/user/list";
import { listUserOrganizations } from "#/workflows/user/list-organizations";
import { updateUser } from "#/workflows/user/update";

export const organizations = {
	addContractor,
	create: createOrganization,
	delete: deleteOrganization,
	get: getOrganization,
	getBySlug: getOrganizationBySlug,
	list: listOrganizations,
	listBranding: listOrganizationBranding,
	listByContractor: listOrganizationsByContractor,
	logos: {
		attach: attachOrganizationLogo,
		getUrl: getOrganizationLogoUrl,
		issueUploadUrl: issueOrganizationLogoUploadUrl,
		remove: removeOrganizationLogo,
		upload: uploadOrganizationLogo,
	},
	members: {
		add: addOrganizationMember,
		get: getOrganizationMember,
		list: listOrganizationMembers,
		remove: removeOrganizationMember,
		update: updateOrganizationMember,
	},
	removeContractor,
	resolveDatabase: resolveOrganizationDatabase,
	update: updateOrganization,
} as const;

export const storage = {
	list: listStorageBuckets,
	provision: provisionStorageBucket,
} as const;

export const contractors = {
	create: createContractor,
	delete: deleteContractor,
	get: getContractor,
	list: listContractors,
	update: updateContractor,
} as const;

export const users = {
	create: createUser,
	delete: deleteUser,
	get: getUser,
	list: listUsers,
	listOrganizations: listUserOrganizations,
	update: updateUser,
} as const;
