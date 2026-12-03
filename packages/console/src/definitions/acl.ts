import { defineAcl } from "@aspeno/platform/server";

export const acl = defineAcl({
	CONTRACTOR: ["CREATE", "DELETE", "READ", "UPDATE"],
	ORGANIZATION: ["CREATE", "DELETE", "READ", "UPDATE"],
	STORAGE: ["CREATE", "READ"],
	USER: ["CREATE", "DELETE", "READ", "UPDATE"],
});
