import { and, eq } from "drizzle-orm";

import { masterSetting } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { GetSettingSchema } from "#/types";
import { resolveSettingScope, settingScopeCondition } from "#/workflows/settings/utils";

export const getSetting = Workflow.name("settings.get")
	.input(GetSettingSchema)
	.auth({ action: "READ", resource: "SETTING" })
	.handler(async (input, ctx) => {
		const { userId } = resolveSettingScope(input.key, ctx.actorId);
		const [row] = await ctx.dbUnit.db
			.select({ value: masterSetting.value })
			.from(masterSetting)
			.where(and(eq(masterSetting.key, input.key), settingScopeCondition(userId)))
			.limit(1);
		return row?.value ?? null;
	});
