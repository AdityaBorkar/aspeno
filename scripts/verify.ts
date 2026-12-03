#!/usr/bin/env bun

const tasks = [
	{ cmd: ["bun", "run", "check:format"], name: "check:format" },
	{ cmd: ["bun", "run", "check:lint"], name: "check:lint" },
	{ cmd: ["bun", "run", "check:types"], name: "check:types" },
	{ cmd: ["bun", "run", "build:dev"], name: "build:dev" },
] as const;

console.log(`Running ${tasks.length} tasks in parallel...`);
const started = performance.now();
const results = await Promise.all(
	tasks.map(async ({ cmd, name }) => {
		const taskStarted = performance.now();
		try {
			const proc = Bun.spawn([...cmd], { stderr: "pipe", stdin: "ignore", stdout: "pipe" });
			const [stdout, stderr, code] = await Promise.all([
				new Response(proc.stdout).text(),
				new Response(proc.stderr).text(),
				proc.exited,
			]);
			return {
				code,
				duration: (performance.now() - taskStarted) / 1000,
				name,
				stderr: stderr.trimEnd(),
				stdout: stdout.trimEnd(),
			};
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			return {
				code: 1,
				duration: (performance.now() - taskStarted) / 1000,
				name,
				stderr: message,
				stdout: "",
			};
		}
	}),
);
const elapsed = ((performance.now() - started) / 1000).toFixed(1);

for (const [index, result] of results.entries()) {
	const status = result.code === 0 ? "PASS" : "FAIL";
	console.log(
		`\n${"─".repeat(60)}\n[${index + 1}/${results.length}] ${result.name}: ${status} (exit ${result.code}, ${result.duration.toFixed(1)}s)`,
	);
	if (result.stdout) {
		console.log(`--- stdout ---\n${result.stdout}`);
	}
	if (result.stderr) {
		console.log(`--- stderr ---\n${result.stderr}`);
	}
	if (!result.stdout && !result.stderr) {
		console.log("(no output)");
	}
}

const failed = results.filter((result) => result.code !== 0);
if (failed.length > 0) {
	console.log(`\n${"─".repeat(60)}`);
	console.error(
		`✖ verify failed in ${elapsed}s: ${failed.map((result) => result.name).join(", ")}`,
	);
	process.exit(1);
}
console.log(`\n${"─".repeat(60)}\n✔ verify passed in ${elapsed}s`);
