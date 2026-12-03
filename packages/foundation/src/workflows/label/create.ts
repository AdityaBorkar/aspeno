import { masterLabel } from "#/definitions/db";
import { Workflow } from "#/definitions/workflow";
import { writeAuditAndNotify } from "#/lib/audit";
import { CreateLabelSchema } from "#/types";
import { getLabel } from "#/workflows/label/get";

export const createLabel = Workflow.name("label.create")
	.input(CreateLabelSchema)
	.auth({ action: "CREATE", resource: "LABEL" })
	.handler(async (input, ctx) => {
		const created = await ctx.step.run("create-label", async () => {
			const [row] = await ctx.dbUnit.db
				.insert(masterLabel)
				.values({
					color: input.color ?? null,
					name: input.name,
					scope_id: input.scopeId ?? null,
					scope_type: input.scopeType ?? null,
				})
				.returning({ id: masterLabel.id });
			if (!row) {
				throw new Error("Failed to create label.");
			}
			return row;
		});
		const result = await ctx.runWorkflow(
			getLabel,
			{ id: created.id },
			{ stepName: "fetch-created" },
		);
		await writeAuditAndNotify(ctx, {
			action: "CREATED",
			entityId: result.id,
			entityType: "LABEL",
			newData: { name: result.name, scopeId: result.scope_id, scopeType: result.scope_type },
		});
		return result;
	});
