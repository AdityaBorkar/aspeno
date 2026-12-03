import { Workflow } from "#/definitions/workflow";
import { writeAudit } from "#/lib/audit";
import { WriteAuditTrailSchema } from "#/types";

export const writeAuditTrail = Workflow.name("audit.write")
	.input(WriteAuditTrailSchema)
	.auth({ action: "CREATE", resource: "AUDIT" })
	.handler(async (input, ctx) => {
		const id = await writeAudit(ctx, input);
		return { id };
	});
