# AGENTS.md

Bun-only monorepo (`bun install`, `bun run`, `bunx`). `bunfig.toml` sets `install.exact = true`, `ignore-scripts = true`. Never use npm/yarn/pnpm. Node >= 22 assumed by scripts.

## Commands

- Full check: `bun run verify` (runs `check:format` + `check:lint` + `check:types` + `build` in parallel, see `scripts/verify.ts`).
- Per package, from `packages/<name>/`: `bun run build`, `bun run check:types` (`tsrs --build`), `bun run check:lint` (`oxlint --fix`), `bun run check:format` (`bun fmt`).
- Root equivalents: `bun run build` (platform first, then the rest), `bun run check:types` (`tsrs -b`), `bun run check:lint`, `bun run check:format`.
- No test files exist in-repo yet; when present use `bun test`.
- Commits must pass `bun scripts/commitlint.ts --edit <file>` (lefthook `commit-msg`): type in `chore docs feat fix refactor release revert test`, header ≤100 chars, lower-case subject, no trailing `.`.

## Layout / architecture

- Only two workspace packages today: `packages/platform` (framework), `packages/console` (domain module). Root `tsconfig.json` `references` lists many not-yet-created `apps/*` / `packages/*` — ignore missing entries.
- Platform entrypoints (no root `.` export): `@aspeno/platform/server`, `@aspeno/platform/client`, CLI bin `aspen`. Server class is `TenantPlatform` in `packages/platform/src/server/platform.ts`.
- Server units (9): `audit auth comms db kvStore logs pubsub rpc storage` (see `PlatformUnits` in `src/server/types.ts`). Client units (3): `auth logs rpc`.
- Domain modules use the new `ModuleDefinition` pattern — see `packages/console/src/module.ts`, not the README: `static create(config)` returns `{ initialize, prepare, cleanup }`; `prepare()` returns `ModuleDefs` (`auth.acl` + `db.control_plane_schemas`/`tenant_schemas`, optional `auth.roles`/`comms.templates`); instance carries `$name`, `$dependencies`, workflow groups, no lifecycle methods. Tenancy is database-per-tenant (control-plane + per-tenant DBs).
- `packages/platform/README.md` is stale and repeats itself (~1400 lines, describes old 7-unit `Platform.create`/`$initialize` API). Trust `src/server/types.ts`, `src/server/platform.ts`, and `packages/console/src/module.ts` instead.

## Build / imports / generated files

- Custom build `scripts/build.ts`: the `build` field in each `package.json` maps export/bin keys to `src/*.ts`; output (bundled JS + `.d.ts`) goes to `.output/`, which published `exports`/`bin` point at. Never edit or import from `.output/`; in-workspace dev resolves `src/` via the `build` field (Bun feature).
- Keep `@aspeno/*` and `drizzle-kit` external (already handled in `build.ts`): bundling them duplicates the platform `AsyncLocalStorage` context and breaks `run()`.
- Intra-package imports use `#/*` → `./src/*` (`imports` + `tsconfig` `paths`). Build rewrites these to relative paths in `.d.ts`.
- Generated / do-not-edit: `packages/platform/src/server/db/schema/auth.gen.ts` (via `bun run gen:auth-schema` in `packages/platform`), `.output/`, `.local/` (declaration output), `tsconfig.tsbuildinfo`.
- `scripts/build.ts` also supports `bun run ../../scripts/build.ts --dev` (rewrite pkg to source) and `--types-only`.

## Lint / format gotchas

- `oxlint` is type-aware; `import/no-cycle` and `eslint/no-warning-comments` are errors — no import cycles, no TODO/FIXME comments. `unicorn/filename-case` is error except `**/$*.ts(x)` route files.
- `oxfmt`: tabs, `printWidth 100`, sorted imports with `bun`/`bun:*` first. Just run `bun fmt` / `bun fmt --staged`; don't hand-sort.
