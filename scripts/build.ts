#!/usr/bin/env bun

import { $, build, file } from "bun";
import { access, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";

interface Entry {
	bin: boolean;
	name: string;
	outdir: string;
	src: string;
	target: "node" | "browser" | "bun";
}

interface BuildConfig {
	bin?: Record<string, string>;
	exports?: Record<string, { path: string; target: Entry["target"] }>;
	files?: string[];
}

interface RevisedPkg {
	bin?: Record<string, string>;
	exports?: Record<string, { default: string; types: string } | string>;
	files?: string[];
}

type JsonValue = boolean | number | string | null | JsonValue[] | { [key: string]: JsonValue };

interface PackageJson {
	build?: BuildConfig;
	dependencies?: Record<string, string>;
	[key: string]: JsonValue | BuildConfig | Record<string, string> | undefined;
}

const $dev = process.argv.includes("--dev");
const $typesOnly = process.argv.includes("--types-only");
const OUTPUT_DIRNAME = ".output";
const ROOT = resolve(process.cwd());
const TSCONFIG_BUILD = {
	compilerOptions: {
		composite: false,
		declaration: true,
		declarationDir: OUTPUT_DIRNAME,
		declarationMap: false,
		emitDeclarationOnly: true,
		incremental: false,
		outDir: OUTPUT_DIRNAME,
		paths: {
			"#/*": ["./src/*"],
		},
		rootDir: "src",
	},
	exclude: ["node_modules", OUTPUT_DIRNAME],
	extends: "./tsconfig.json",
	include: ["src/**/*.ts", "src/**/*.tsx"],
};
const relToSrc = (srcPath: string) => srcPath.replace(/^\.\/src\//, "");
const subdirFor = (srcPath: string) => dirname(relToSrc(srcPath));

const TSCONFIG_INCLUDE = ["src/**/*.ts", "src/**/*.tsx"];

/**
 * Ensure the package tsconfig includes src files. Package tsconfigs extend the
 * solution-style root (which sets `files: []`), so without an explicit
 * `include` both `tsrs --build` and oxlint's type-aware rules see zero files
 * and every `#/`-aliased type resolves as `any`. Idempotent: only writes when
 * the include is missing. Skips the workspace root (no `extends`).
 */
async function ensureTsconfigInclude(): Promise<void> {
	const tsconfigPath = join(ROOT, "tsconfig.json");
	const raw = await readFile(tsconfigPath, "utf8").catch(() => null);
	if (raw === null) {
		return;
	}
	const parsed: { extends?: unknown; include?: unknown } | null = (() => {
		try {
			return JSON.parse(raw);
		} catch {
			return null;
		}
	})();
	if (!parsed || typeof parsed.extends !== "string") {
		return;
	}
	const include = Array.isArray(parsed.include) ? parsed.include : [];
	if (TSCONFIG_INCLUDE.every((entry) => include.includes(entry))) {
		return;
	}
	const merged = [...include, ...TSCONFIG_INCLUDE.filter((entry) => !include.includes(entry))];
	await writeFile(tsconfigPath, `${JSON.stringify({ ...parsed, include: merged }, null, "\t")}\n`);
}

/**
 * Resolve the emitted declaration entry for a module specifier like
 * `#/server/workflows` (resolvable via `<root>/src/<rest>` in source) inside the
 * build output. Returns the concrete `.d.ts` file when it exists, else null.
 */
async function resolveModuleDeclaration(outputDir: string, rest: string): Promise<string | null> {
	const normalized = rest.replace(/\.(?:d\.ts|ts|tsx|js|jsx|mjs|cjs)$/, "");
	const base = join(outputDir, normalized);
	if (await pathExists(`${base}.d.ts`)) {
		return `${base}.d.ts`;
	}
	if (await pathExists(join(base, "index.d.ts"))) {
		return join(base, "index.d.ts");
	}
	return null;
}

async function pathExists(path: string): Promise<boolean> {
	try {
		await access(path);
		return true;
	} catch {
		return false;
	}
}

/**
 * Rewrite `#/*` package-local import specifiers in emitted declaration files to
 * relative paths. The build output mirrors `src`, so `#/server/x` refers to
 * `<output>/server/x`. Consumers resolve these files directly, so a bare `#/...`
 * specifier (which only the owning package's tsconfig maps) would otherwise be
 * unresolvable and typecheck as `any`.
 */
async function rewriteDeclarationAliases(outputDir: string): Promise<void> {
	const files = await collectFiles(outputDir, ".d.ts");
	await Promise.all(files.map(async (filePath) => rewriteFile(filePath, outputDir)));
}

async function collectFiles(dir: string, suffix: string): Promise<string[]> {
	const entries = await readdir(dir);
	const nested = await Promise.all(
		entries.map(async (entry) => {
			const full = join(dir, entry);
			const entryStat = await stat(full);
			if (entryStat.isDirectory()) {
				return collectFiles(full, suffix);
			}
			return entry.endsWith(suffix) ? [full] : [];
		}),
	);
	return nested.flat();
}

async function rewriteFile(filePath: string, outputDir: string): Promise<void> {
	const source = await readFile(filePath, "utf8");
	const pattern = /(?<prefix>from\s+|import\s*\(\s*)["']#\/(?<rest>[^"']+)["']/g;
	const matches = [...source.matchAll(pattern)];
	if (matches.length === 0) {
		return;
	}
	const rests = [
		...new Set(matches.map((match) => match.groups?.rest).filter((rest) => rest !== undefined)),
	];
	const replacements = await Promise.all(
		rests.map(async (rest) => {
			const target = await resolveModuleDeclaration(outputDir, rest);
			if (!target) {
				return null;
			}
			let specifier = relative(dirname(filePath), target).replace(/\.d\.ts$/, "");
			if (!specifier.startsWith(".")) {
				specifier = `./${specifier}`;
			}
			return { rest, specifier };
		}),
	);
	const specifierByRest = new Map<string, string>();
	for (const entry of replacements) {
		if (entry) {
			specifierByRest.set(entry.rest, entry.specifier);
		}
	}
	if (specifierByRest.size === 0) {
		return;
	}
	const rewritten = source.replace(pattern, (...args: unknown[]) => {
		// SAFETY: String.replace passes captured groups as the last argument; the pattern defines named groups `prefix` and `rest`, so the cast only narrows the runtime shape.
		const groups = args.at(-1) as { prefix?: string; rest?: string } | undefined;
		const specifier = groups?.rest ? specifierByRest.get(groups.rest) : undefined;
		if (!specifier || !groups?.prefix) {
			return args[0] as string;
		}
		const quote = (args[0] as string).includes('"') ? '"' : "'";
		return `${groups.prefix}${quote}${specifier}${quote}`;
	});
	if (rewritten !== source) {
		await writeFile(filePath, rewritten);
	}
}

/**
 * Fix dynamic `import(nodeSqlite)` calls in emitted JS by adding `@vite-ignore`.
 * Walking the whole output directory (rather than a single hard-coded file) means
 * the fix applies to every build entry that pulls in the nodeSqlite module, not
 * just `server/index.js`. `@vite-ignore` tells Vite not to analyse the specifier,
 * keeping node-sqlite external at runtime.
 */
async function fixNodeSqliteDynamicImports(outputDir: string): Promise<void> {
	const files = await collectFiles(outputDir, ".js");
	await Promise.all(
		files.map(async (full) => {
			const source = await readFile(full, "utf8");
			if (!source.includes("import(nodeSqlite)")) {
				return;
			}
			const fixed = source.replace(/import\(nodeSqlite\)/g, "import(/* @vite-ignore */nodeSqlite)");
			if (fixed !== source) {
				await writeFile(full, fixed);
				console.log(`build: added @vite-ignore to nodeSqlite import in ${relative(ROOT, full)}`);
			}
		}),
	);
}

async function parsePackageJson() {
	const outputDirname = $dev ? "src" : OUTPUT_DIRNAME;
	const OUTPUT_DIR = join(ROOT, outputDirname);
	const outputFile = (srcPath: string, ext: ".js" | ".d.ts") =>
		`./${outputDirname}/${relToSrc(srcPath).replace(/(?:\.d\.ts|\.[^.]+)$/, ext)}`;

	const pkg: PackageJson = JSON.parse(await file(join(ROOT, "package.json")).text());

	// SAFETY: the build field is optional in package.json; when absent, {} is a valid
	// BuildConfig because every member of BuildConfig is optional.
	const buildConfig = pkg.build ?? {};
	const binConfig = buildConfig.bin ?? {};
	const exportsConfig = buildConfig.exports ?? {};
	const filesConfig = buildConfig.files ?? [];

	const entries: Entry[] = [];
	const revisedPkg: RevisedPkg = {};

	if (Object.keys(binConfig).length > 0) {
		const binMap = Object.entries(binConfig);
		revisedPkg.bin = Object.fromEntries(
			binMap.map(([key, srcPath]) => [key, $dev ? srcPath : outputFile(srcPath, ".js")]),
		);
		for (const [name, srcPath] of binMap) {
			const outdir = join(OUTPUT_DIR, subdirFor(srcPath));
			const src = join(ROOT, srcPath);
			entries.push({ bin: true, name, outdir, src, target: "bun" });
		}
	}

	if (Object.keys(exportsConfig).length > 0) {
		const exportsMap = Object.entries(exportsConfig);
		revisedPkg.exports = Object.fromEntries(
			exportsMap.map(([key, { path }]) => [
				key,
				$dev
					? path
					: {
							default: outputFile(path, ".js"),
							types: outputFile(path, ".d.ts"),
						},
			]),
		);
		for (const [name, { path: srcPath, target }] of exportsMap) {
			const outdir = join(OUTPUT_DIR, subdirFor(srcPath));
			const src = join(ROOT, srcPath);
			entries.push({ bin: false, name, outdir, src, target });
		}
	}

	revisedPkg.files = [...filesConfig, `./${outputDirname}`];

	return { entries, pkg, revisedPkg };
}

async function main() {
	await ensureTsconfigInclude();
	const { pkg, entries, revisedPkg } = await parsePackageJson();

	// Dev mode points exports/bin at ./src/*.ts so Bun runs TS directly.
	// It only rewrites package.json and never touches .output, preserving
	// any existing production artifacts.
	if ($dev) {
		const packageJson = { ...pkg, ...revisedPkg };
		await file(join(ROOT, "package.json")).write(`${JSON.stringify(packageJson, null, 2)}\n`);
		return;
	}

	await rm(join(ROOT, OUTPUT_DIRNAME), { force: true, recursive: true });
	await mkdir(join(ROOT, OUTPUT_DIRNAME), { recursive: true });

	const packageJson = { ...pkg, ...revisedPkg };
	await file(join(ROOT, "package.json")).write(`${JSON.stringify(packageJson, null, 2)}\n`);

	// Regenerate `.output/*.d.ts` without bundling JS. Used when native
	// dependencies (e.g. duckdb bindings) cannot be bundled in this environment
	// but downstream typechecking needs fresh declarations.
	if (!$typesOnly) {
		console.log("Building...");
		// Workspace packages share runtime singletons (e.g. platform's AsyncLocalStorage
		// execution context). Bundling `@aspeno/*` into a domain package's `.output`
		// creates a second copy of the platform runtime, so `Platform.run()` context set
		// via `@aspeno/platform` is invisible to workflows running from the bundled
		// copy and every call fails with "Context was not initialized". Keep workspace
		// deps external so all packages resolve the same platform instance at runtime.
		const dependencyNames = Object.keys(pkg.dependencies ?? {});
		const workspaceExternals = dependencyNames.flatMap((dep) =>
			dep.startsWith("@aspeno/") ? [dep, `${dep}/*`] : [],
		);
		// drizzle-kit lazily imports optional drivers (Aurora DSQL connectors,
		// per-platform duckdb bindings) behind checkPackage guards. Those are never
		// installed, so bundling it always fails; it is a direct dependency where
		// used, so keep it external and resolve it at runtime.
		const external = [
			...new Set([...workspaceExternals, "@aspeno/*", "drizzle-kit", "drizzle-kit/*"]),
		];
		await Promise.all(
			entries.map(async ({ name, src, outdir, target }) => {
				const result = await build({
					entrypoints: [src],
					external,
					format: "esm",
					// metafile: true,
					minify: false, // True,
					outdir,
					sourcemap: "external", // "none",
					splitting: false, // "true",
					target,
				});
				if (!result.success) {
					for (const log of result.logs) {
						console.error(log);
					}
					throw new Error(`Build failed for ${name}`);
				}
				// await Bun.write(`./meta-${name.replace(/\//g, "-")}.json`, JSON.stringify(result.metafile));
			}),
		);
		console.log("Build Successful");

		await fixNodeSqliteDynamicImports(join(ROOT, OUTPUT_DIRNAME));
	}

	console.log("Generating types...");
	const tsconfigPath = join(ROOT, "tsconfig.build.json");
	try {
		await file(tsconfigPath).write(`${JSON.stringify(TSCONFIG_BUILD, null, 2)}\n`);
		await $`bun tsrs -p ${tsconfigPath}`.cwd(ROOT);
	} finally {
		await rm(tsconfigPath, { force: true });
	}
	await rewriteDeclarationAliases(join(ROOT, OUTPUT_DIRNAME));
	console.log("Type Generation Successful");
}

await main();
