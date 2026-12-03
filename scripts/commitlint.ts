// Fast replacement for `commitlint --edit <file>`, matching this repo's
// conventional-changelog rules. Allowed types mirror .commitlintrc.json —
// keep them in sync when the config changes.
// Zero dependencies, runs on Bun.
// Usage: bun scripts/commitlint.ts --edit <commit-msg-file>
// shortcut: footer detection and subject-case are approximations of the
// conventional-changelog parser; upgrade to real commitlint if rules grow
// beyond header checks (scopes, references, signed-off-by, ...).

const ALLOWED_TYPES = ["chore", "docs", "feat", "fix", "refactor", "release", "revert", "test"];
const MAX_LENGTH = 100;

// Mirrors the @commitlint/is-ignored defaults worth skipping in a hook.
const ignoredPatterns = [
	/^Merge\s/u,
	/^Revert[\s"]/u,
	/^(?:amend|fixup|squash)! /u,
	/^v?\d+\.\d+\.\d+/u,
];
const footerPattern = /^(?:BREAKING[ -]CHANGE|[\w-]+)(?:: | #)/u;

interface Finding {
	message: string;
	rule: string;
}

function parseEditFile(args: string[]): string | null {
	for (let index = 0; index < args.length; index++) {
		const arg = args[index] ?? "";
		if (arg === "--edit") {
			return args[index + 1] ?? null;
		}
		if (arg.startsWith("--edit=")) {
			return arg.slice("--edit=".length) || null;
		}
	}
	return null;
}

function lintHeader(header: string, errors: Finding[]): void {
	if (header !== header.trim()) {
		errors.push({
			message: "header must not have leading or trailing whitespace",
			rule: "header-trim",
		});
	}
	const text = header.trim();
	if (text.length > MAX_LENGTH) {
		errors.push({
			message: `header is ${text.length} characters, max is ${MAX_LENGTH}`,
			rule: "header-max-length",
		});
	}
	const match = /^(?<type>[^():! \t]+)(?:\((?<scope>[^()]*)\))?(?<breaking>!)?:(?<rest>.*)$/u.exec(
		text,
	);
	if (!match) {
		errors.push({ message: "header must be `<type>[(scope)][!]: <subject>`", rule: "type-empty" });
		return;
	}
	const type = match.groups?.type ?? "";
	const rest = match.groups?.rest ?? "";
	if (type === "") {
		errors.push({ message: "header must start with a type", rule: "type-empty" });
	} else {
		if (type !== type.toLowerCase()) {
			errors.push({ message: `type "${type}" must be lower-case`, rule: "type-case" });
		}
		if (!ALLOWED_TYPES.includes(type)) {
			errors.push({
				message: `type "${type}" must be one of ${ALLOWED_TYPES.join(", ")}`,
				rule: "type-enum",
			});
		}
	}
	if (!rest.startsWith(" ")) {
		errors.push({
			message: "header must be `<type>[(scope)][!]: <subject>`",
			rule: "subject-empty",
		});
		return;
	}
	const subject = rest.slice(1);
	if (subject === "") {
		errors.push({ message: "subject must not be empty", rule: "subject-empty" });
		return;
	}
	if (subject.endsWith(".")) {
		errors.push({ message: "subject must not end with a full stop", rule: "subject-full-stop" });
	}
	if (/^[A-Z]/u.test(subject)) {
		errors.push({ message: "subject must start lower-case", rule: "subject-case" });
	}
}

function lintBody(body: string[], errors: Finding[], warnings: Finding[]): void {
	if (body.length === 0) {
		return;
	}
	if (body[0] !== "") {
		warnings.push({ message: "body must have a leading blank line", rule: "body-leading-blank" });
	}
	for (let index = 0; index < body.length; index++) {
		const line = body[index] ?? "";
		const previous = index === 0 ? "" : (body[index - 1] ?? "");
		const isFooter = footerPattern.test(line);
		if (isFooter && previous !== "" && !footerPattern.test(previous)) {
			warnings.push({
				message: "footer must have a leading blank line",
				rule: "footer-leading-blank",
			});
		}
		if (line.length > MAX_LENGTH) {
			errors.push({
				message: `line is ${line.length} characters, max is ${MAX_LENGTH}`,
				rule: isFooter ? "footer-max-line-length" : "body-max-line-length",
			});
		}
	}
}

const args = Bun.argv.slice(2);
if (args.includes("--help") || args.includes("-h")) {
	console.log("Usage: bun scripts/commitlint.ts --edit <commit-msg-file>");
	process.exit(0);
}
const editFile = parseEditFile(args);
if (!editFile) {
	console.error("Usage: bun scripts/commitlint.ts --edit <commit-msg-file>");
	process.exit(2);
}

let raw = "";
try {
	raw = await Bun.file(editFile).text();
} catch {
	console.error(`✖ commitlint: cannot read ${editFile}`);
	process.exit(1);
}
const lines = raw.split("\n").filter((line) => !line.startsWith("#"));
while (lines.length > 1 && lines.at(-1)?.trim() === "") {
	lines.pop();
}
const header = lines[0] ?? "";
if (header === "") {
	console.error("✖ subject-empty: commit message must not be empty");
	process.exit(1);
}
if (ignoredPatterns.some((pattern) => pattern.test(header))) {
	process.exit(0);
}

const errors: Finding[] = [];
const warnings: Finding[] = [];
lintHeader(header, errors);
lintBody(lines.slice(1), errors, warnings);

for (const warning of warnings) {
	console.error(`⚠ ${warning.rule}: ${warning.message}`);
}
for (const error of errors) {
	console.error(`✖ ${error.rule}: ${error.message}`);
}
process.exit(errors.length > 0 ? 1 : 0);
