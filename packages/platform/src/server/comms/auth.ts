import { defineAcl } from "#/server/auth";

export const acl = defineAcl({
	CHANNEL: [
		"ACTIVATE",
		"CREATE",
		"DEACTIVATE",
		"DELETE",
		"READ",
		"ROTATE_CREDENTIAL",
		"SET_DEFAULT",
		"TEST",
		"UPDATE",
	],
	MESSAGE: ["READ", "UPDATE"],
	NOTIFICATION: ["CREATE", "READ", "UPDATE", "DELETE"],
	PREFERENCE: ["READ", "UPDATE"],
	PROVIDER: ["ACTIVATE", "CREATE", "DEACTIVATE", "READ", "UPDATE"],
	SETTING: ["READ", "UPDATE"],
	TEMPLATE: ["ACTIVATE", "CREATE", "DEACTIVATE", "READ", "UPDATE"],
});
