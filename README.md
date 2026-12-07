# @exponentialcms/tauri

[![CI](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/live.yml) [![License: MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later](https://img.shields.io/badge/license-MIT%20OR%20LGPL--2.1--or--later%20OR%20GPL--2.0--or--later-blue)](LICENSING.md) ![npm: not published yet](https://img.shields.io/badge/npm-not%20published%20yet-lightgrey)

[Tauri](https://tauri.app) integration for the [Exponential CMS](https://github.com/se7enxweb/exponential): the web
view's client sends its requests through a Tauri command, and the command, on the Rust side, adds the API key from the
OS keyring. The key never reaches the web view. TypeScript, ESM and CommonJS, no runtime dependencies, and no
dependency on `@tauri-apps/*` (`invoke` is typed structurally).

> Status: 1.0.0, not published yet. Peer: `@exponentialcms/client`.

> New here? The [5-minute Hello World](https://github.com/se7enxweb/create-exponentialcms/blob/main/docs/getting-started.md) runs Exponential 6 in a container and puts a typed query on a page.

```sh
npm install @exponentialcms/client @exponentialcms/tauri
```

## Quick start

1. Copy [`rust/exponential_request.rs`](rust/exponential_request.rs) into `src-tauri/src/`, set `SITE_ORIGIN`, the allowed webviews and
   the keyring names, add its crates and register the command (see [rust/README.md](rust/README.md)). The Rust file
   is a template: it is not compiled in this package's CI.
2. In the web view:

```ts
import { invoke } from '@tauri-apps/api/core';
import { createTauriClient } from '@exponentialcms/tauri';

const client = createTauriClient({ invoke, url: 'https://www.example.com', siteaccess: 'site' });
const { node } = await client.request<{ node: { name: string } | null }>(
  'query ($alias: String) { node(urlAlias: $alias) { name } }',
  { alias: 'about' },
);
```

## API

| Export | What it does |
|---|---|
| `createTauriClient({ invoke, url, siteaccess?, command?, ...clientOptions })` | an `ExponentialClient` whose requests go through the command; anonymous on the web view side |
| `tauriFetch(invoke, { command? })` | the `fetch` of that client: sends `{ request: { method, url, headers, body } }` to the command and builds a `Response` from `{ status, headers, body }` |
| `InvokeLike`, `TauriRequest`, `TauriResponse` | the structural types of `invoke` and of the command's argument and answer |

## Security

- The key lives in the OS keyring and is added by the Rust command; the TypeScript side never adds `Authorization`
  and strips any `Authorization`, `Proxy-Authorization`, `Cookie` or `Last-Event-ID` header the web view tried to set.
- **The web view never sees the key, but it can use the key's rights.** Anything that runs in an allowed webview (your
  code, a dependency, an XSS) can call the command. Give the app a read-only key (`graphql:read`) and keep the
  template's `READ_ONLY` switch on: it refuses mutation and subscription documents before the key is added.
- The command template answers only the webviews and app origins you list, is granted through a Tauri 2 capability
  (`allow-exponential-request`), allows only the configured origin and `/api/graphql`, GET and POST, an allow-list of
  headers with checked values, limited sizes, no redirects, and returns only the headers the client reads.
- File uploads (multipart bodies) and subscriptions (event streams) are refused: the command takes a string body and
  answers once.
- Values travel as GraphQL variables, never pasted into documents.

More in [docs/guide.md](docs/guide.md).

## Features

- **The key stays in Rust**: the web view's client sends every request through a Tauri command that adds the key from
  the OS keyring; `Authorization`, `Proxy-Authorization`, `Cookie` and `Last-Event-ID` from the web view are stripped.
- **A normal client** in the web view: `request()`, `execute()` with cache tags, schema hash, request id and rate limit,
  retries, timeouts, `AbortSignal`, middleware.
- **A command template** with exact origin and path, GET/POST only, `READ_ONLY` by default, header allow-lists, size
  limits, no redirects, webview and page checks, and a Tauri 2 capability.
- **No dependency on `@tauri-apps/*`**: `invoke` is typed structurally; ESM and CommonJS, no runtime dependencies.

## Compatibility

| | Supported | Tested in CI |
|---|---|---|
| Node.js (build, tests) | 20, 22, 24 | yes |
| Tauri | 2.x (desktop; mobile with checks) | no: TypeScript tested with a stand-in of `invoke`; the Rust template is not compiled here |
| `@exponentialcms/client` | 1.x | yes |
| TypeScript | 5.x | yes |

## Documentation

Start at **[docs/README.md](docs/README.md)**: reading paths for beginners, framework developers, security reviewers
and maintainers.

| | |
|---|---|
| [Getting started](docs/getting-started.md), [Installation](docs/installation.md), [Configuration](docs/configuration.md) | set-up and every option and constant |
| [The command](docs/the-command.md), [IPC and capabilities](docs/ipc-and-capabilities.md), [Key storage](docs/key-storage.md) | the Rust side |
| [Transport](docs/transport.md), [Offline](docs/offline.md), [Caching](docs/caching.md) | what goes through the command, and what does not |
| [Errors](docs/errors-and-retries.md), [Security](docs/security.md), [Testing](docs/testing.md) | failures, threat model, tests |
| [API reference](docs/api-reference.md) | every export, generated from TSDoc |
| [Examples](examples/README.md) | 8 runnable programs |

## Development

```bash
npm ci
npm run lint && npm run typecheck && npm test && npm run build && npm run docs:check && npm run examples
```

See [docs/maintainers.md](docs/maintainers.md).

## License

Available under the MIT License, the GNU Lesser General Public License v2.1 or later, or the GNU General Public
License v2.0 or later, at your choice: `MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later`.

Copyright (c) 2026 7x (se7enx.com); Copyright (C) Exponential Foundation and 7x. See [LICENSING.md](LICENSING.md)
and the license texts [LICENSE-MIT](LICENSE-MIT), [LICENSE-LGPL-2.1-or-later](LICENSE-LGPL-2.1-or-later) and
[LICENSE-GPL-2.0-or-later](LICENSE-GPL-2.0-or-later).
