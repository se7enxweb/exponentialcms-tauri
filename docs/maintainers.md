# Maintainer guide

**What this is.** How `@exponentialcms/tauri` is built, tested, documented and released, and how to change the
command template safely. **When to use it.** Before a pull request, and before every release.

Quick example, the full local check that CI runs:

```bash
npm ci
npm run lint && npm run typecheck && npm test && npm run build && npm run check:cjs && npm run docs:check && npm run examples && npm pack --dry-run
```

## Architecture

```text
src/index.ts                  tauriFetch, createTauriClient and the types (one file, no runtime dependencies)
rust/exponential_request.rs   the command template (copied by users, not compiled here)
rust/README.md                registering and granting it
test/tauri.test.ts            unit tests with a fake invoke (node:test)
examples/                     runnable examples; _mock/site.ts (mock site), _mock/tauri.ts (stand-in of the command)
scripts/                      build, tests, CommonJS check, docs and examples tooling, live smoke test
docs/                         these pages; api-reference.md is generated
```

Design rules:

- **No credentials in TypeScript.** The web view side never adds `Authorization` and strips what others add.
- **No `@tauri-apps/*` import.** `invoke` is typed structurally (`InvokeLike`).
- **Refuse early.** Uploads and event streams fail before `invoke`, with a clear `TypeError`.
- **The template is conservative.** Allow-lists, exact origin, no redirects, `READ_ONLY` by default.

## Scripts

| Script | Does |
|---|---|
| `npm run build` | ESM and CommonJS builds in `dist/` |
| `npm run typecheck`, `npm run lint`, `npm test` | as usual |
| `npm run check:cjs` | the CommonJS build loads |
| `npm run docs:api` | regenerates `docs/api-reference.md` from TSDoc |
| `npm run docs:check` | fails on a stale API reference or an export without an example; type-checks every TypeScript block of README, docs and example READMEs (Tauri modules come from `scripts/doc-shims.d.ts`); counts Rust, TOML, JSON blocks (JSON is parsed) |
| `npm run examples` | compiles and runs every example |

Run builds niced on shared hosts (`nice -n 15`).

## CI

`ci.yml`: lint, typecheck, test, build, check:cjs, docs:check, examples, pack, on Node 20, 22, 24. `live.yml`: a
daily run against an Exponential 6 site. The Rust template is not compiled in CI.

## Changing the TypeScript side

1. Change `src/index.ts`, keep every export's TSDoc with an `@example`.
2. Test with a fake invoke in `test/tauri.test.ts`.
3. `npm run docs:api`; update the matching page and an example.

## Changing the template

1. Keep the order of checks (webview, address, method, size, READ_ONLY, headers, key, send, answer) and fixed error
   strings without request data.
2. Mirror the change in `examples/_mock/tauri.ts`, so examples and users' tests stay true.
3. Update [the-command.md](the-command.md), [configuration.md](configuration.md), [errors-and-retries.md](errors-and-retries.md).
4. Build it in a real Tauri 2 app (`cargo clippy -- -D warnings`) and run one query, one refused mutation, one refused
   origin against a test site.
5. Say in `CHANGELOG.md` that users must merge the change into their copy.

## New datatypes, fields and schema changes

Nothing here depends on the schema: datatypes and fields pass through as GraphQL. Types come from
`@exponentialcms/codegen`, value formats from `@exponentialcms/datatypes`. When the server adds answer headers the
client reads, add them to `RESPONSE_HEADERS` in the template and the stand-in.

## Release checklist

A published version is permanent: never moved, replaced or re-published. A mistake is fixed by the next version.

1. Choose the version ([upgrading.md](upgrading.md)); check existing tags with `git tag -l 'v*' --sort=version:refname`.
2. Update `package.json` and `CHANGELOG.md` in one commit; mention template changes prominently.
3. Full check above on a clean checkout; CI green on `main`.
4. `npm pack` and inspect: `dist/`, `src/`, `rust/`, `docs/`, README, LICENSE, CHANGELOG.
5. A maintainer tags, publishes and writes the GitHub release.

## Known limits worth fixing

- Command errors reach the client as network errors and are retried for queries; a distinct error type for refusals
  would let the client stop at once.
- `persisted()` cannot pass `READ_ONLY`; the template could accept known persisted ids from an allow-list.
