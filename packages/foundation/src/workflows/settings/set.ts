import { and, eq } from "drizzle-orm";

import { masterSetting } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { SetSettingSchema } from "#/types";
import {
	resolveSettingScope,
	settingScopeCondition,
	validateSettingValue,
} from "#/workflows/settings/utils";

export const setSetting = Workflow.name("settings.set")
	.input(SetSettingSchema)
	.auth({ action: "UPDATE", resource: "SETTING" })
	.handler(async (input, ctx) => {
		const { userId } = resolveSettingScope(input.key, ctx.actorId);
		const validated = validateSettingValue(input.key, input.value);
		const existing = await ctx.dbUnit.db
			.select({ id: masterSetting.id })
			.from(masterSetting)
			.where(and(eq(masterSetting.key, input.key), settingScopeCondition(userId)))
			.limit(1);
		const [row] = existing[0]
			? await ctx.step.run("update-setting", async () =>
					ctx.dbUnit.db
						.update(masterSetting)
						.set({ updated_at: new Date(), value: validated })
						.where(eq(masterSetting.id, existing[0]?.id as string))
						.returning({ id: masterSetting.id }),
				)
			: await ctx.step.run("create-setting", async () =>
					ctx.dbUnit.db
						.insert(masterSetting)
						.values({ key: input.key, user_id: userId, value: validated })
						.returning({ id: masterSetting.id }),
				);
		if (!row) {
			throw new Error(`Failed to set setting "${input.key}".`);
		}
		await writeAuditAndNotify(ctx, {
			action: "UPDATED",
			diffData: { key: input.key, value: validated },
			entityId: input.key,
			entityType: "SETTING",
			newData: { key: input.key, value: validated },
		});
		return { key: input.key };
	});
