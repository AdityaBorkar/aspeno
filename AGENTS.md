# AGENTS.md

Bun-only monorepo (`bun install`, `bun run`, `bunx`). `bunfig.toml` sets `install.exact = true`, `ignore-scripts = true`. Never use npm/yarn/pnpm.

## Commands

- Full check: `bun run verify` (parallel: `check:format` + `check:lint` + `check:types` + `build:dev`, see `scripts/verify.ts`).
- Root-only checks: `bun run check:format` (`bun fmt`), `bun run check:lint` (`oxlint --fix`), `bun run check:types` (`tsrs -b`), `bun run build` (platform first, then the rest). Packages define only `build` / `build:dev` (plus `gen:auth-schema` in platform) — run checks from the root.
- No test files exist in-repo yet; when present use `bun test`.
- Commits must pass `bun scripts/commitlint.ts --edit <file>` (lefthook `commit-msg`): type in `chore docs feat fix refactor release revert test`, header ≤100 chars, lower-case subject, no trailing `.`. Scopes (`feat(x): …`) and `!` breaking markers are allowed.

## Layout / architecture

- Only two workspace packages: `packages/platform` (framework), `packages/console` (domain module).
- Platform entrypoints (no root `.` export): `@aspeno/platform/server`, `@aspeno/platform/client`, `@aspeno/platform/server/db-schemas`, CLI bin `aspen`. Server class is `TenantPlatform` in `packages/platform/src/server/platform.ts`.
- Server units (9): `audit auth comms db kvStore logs pubsub rpc storage` (see `PlatformUnits` in `src/server/types.ts`). Client units (3): `auth logs rpc`.
- Domain modules use the `ModuleDefinition` pattern — see `packages/console/src/module.ts`, not the README: `static create(config)` returns `{ initialize, prepare, cleanup }`; `prepare()` returns `ModuleDefs` (`auth.acl` + `db.control_plane_schemas`/`tenant_schemas`, optional `auth.roles`/`comms.templates`); instance carries `$name`, `$dependencies`, workflow groups, no lifecycle methods. Tenancy is database-per-tenant (control-plane + per-tenant DBs).
- `packages/platform/README.md` is stale (~1900 lines, describes old 7-unit `Platform.create` API). Trust `src/server/types.ts`, `src/server/platform.ts`, and `packages/console/src/module.ts` instead.

## Build / imports / generated files

- Custom build `scripts/build.ts`: the `build` field in each `package.json` maps export/bin keys to `src/*.ts`; output (bundled JS + `.d.ts`) goes to `.output/`, which published `exports`/`bin` point at. Never edit or import from `.output/`; in-workspace dev resolves `src/` via the `build` field (Bun feature).
- `build:dev` rewrites `package.json` exports/bin to `./src/*.ts`; `build` rewrites them to `.output/`. Both mutate `package.json` — don't hand-edit the rewritten fields.
- Keep `@aspeno/*` and `drizzle-kit` external (already handled in `build.ts`): bundling them duplicates the platform `AsyncLocalStorage` context and breaks `run()`.
- Intra-package imports use `#/*` → `./src/*` (`imports` + `tsconfig` `paths`). Build rewrites these to relative paths in `.d.ts`.
- Generated / do-not-edit: `packages/platform/src/server/db/schema/auth.gen.ts` (via `bun run gen:auth-schema` from `packages/platform`), `.output/`, `.local/` (declaration output), `tsconfig.tsbuildinfo`.

## Lint / format gotchas

- `oxlint` is type-aware; `import/no-cycle` and `eslint/no-warning-comments` are errors — no import cycles, no TODO/FIXME comments. `unicorn/filename-case` is error except `**/$*.ts(x)` route files.
- `oxfmt`: tabs, `printWidth 100`, sorted imports with `bun`/`bun:*` first. Just run `bun fmt` / `bun fmt --staged`; don't hand-sort.
