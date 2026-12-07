# @exponentialcms/tauri

[![CI](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/live.yml) [![License: MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later](https://img.shields.io/badge/license-MIT%20OR%20LGPL--2.1--or--later%20OR%20GPL--2.0--or--later-blue)](LICENSING.md)

[Tauri](https://tauri.app) integration for the [Exponential CMS](https://github.com/se7enxweb/exponential), for
developers of desktop apps that show Exponential content: the web view's client sends its requests through a Tauri command, and the command, on the Rust side, adds the API key from the
OS keyring. The key never reaches the web view. TypeScript, ESM and CommonJS, no runtime dependencies, and no
dependency on `@tauri-apps/*` (`invoke` is typed structurally).

## Install

```bash
npm i @exponentialcms/tauri @exponentialcms/client
```

> Not on npm yet: until the first release, install from GitHub instead:
> `npm i github:se7enxweb/exponentialcms-tauri github:se7enxweb/exponentialcms-client`.

Peer dependencies: `@exponentialcms/client` ^1.0.0 (required) and `@tauri-apps/api` ^2.0.0 (optional: the package
never imports it, `invoke` is typed structurally). The Rust side needs Tauri 2. Exponential 6.0 or later with the
GraphQL API switched on. More: [docs/installation.md](docs/installation.md).

> New here? The [5-minute Hello World](https://github.com/se7enxweb/create-exponentialcms/blob/main/docs/getting-started.md) runs Exponential 6 in a container and puts a typed query on a page.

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

## Features

- **The key stays in Rust**: the web view's client sends every request through a Tauri command that adds the key from
  the OS keyring; `Authorization`, `Proxy-Authorization`, `Cookie` and `Last-Event-ID` from the web view are stripped.
- **A normal client** in the web view: `request()`, `execute()` with cache tags, schema hash, request id and rate limit,
  retries, timeouts, `AbortSignal`, middleware.
- **A command template** with exact origin and path, GET/POST only, `READ_ONLY` by default, header allow-lists, size
  limits, no redirects, webview and page checks, and a Tauri 2 capability.
- **No dependency on `@tauri-apps/*`**: `invoke` is typed structurally; ESM and CommonJS, no runtime dependencies.

## API reference

Every export with its full TSDoc and a type-checked example: [docs/api-reference.md](docs/api-reference.md).

| Export | What it does |
|---|---|
| `createTauriClient({ invoke, url, siteaccess?, command?, ...clientOptions })` | an `ExponentialClient` whose requests go through the command; anonymous on the web view side |
| `tauriFetch(invoke, { command? })` | the `fetch` of that client: sends `{ request: { method, url, headers, body } }` to the command and builds a `Response` from `{ status, headers, body }` |
| `COMMAND_REFUSED`, `TRANSIENT_COMMAND_ERRORS` | the GraphQL code of a refusal of the command, and the command messages that mean "no answer" (retried) |
| `InvokeLike`, `TauriRequest`, `TauriResponse`, `TauriFetchOptions`, `CreateTauriClientOptions` | the structural types of `invoke`, of the command's argument and answer, and of the options |

### Rendering content

This package is a transport, not a renderer: the web view gets the data of the query (rich text as its stored XML,
images as their aliases) and renders it with the package of its UI framework, for example `RichText` and `ExpImage`
of [@exponentialcms/react](https://github.com/se7enxweb/exponentialcms-react), the Vue components of
[@exponentialcms/vitepress](https://github.com/se7enxweb/exponentialcms-vitepress), or `toHtml()` of
[@exponentialcms/richtext](https://github.com/se7enxweb/exponentialcms-richtext) (escaped HTML, unsafe link
addresses dropped) for a page without a framework.

## Configuration

The options in short; every option and constant with its full description: [docs/configuration.md](docs/configuration.md).
The Rust template has its own constants (`SITE_ORIGIN`, `SITE_PATH`, `READ_ONLY`, the allowed webviews, the keyring
names): [rust/README.md](rust/README.md).

| Function | Option | Type | Default |
|---|---|---|---|
| `createTauriClient` | `invoke` | `InvokeLike` | (required) |
| `createTauriClient` | `url` | `string` | (required; its origin and path must match the template's `SITE_ORIGIN` and `SITE_PATH`) |
| `createTauriClient` | `command` | `string` | `'exponential_request'` |
| `createTauriClient` | `transientErrors` | `readonly string[]` | `TRANSIENT_COMMAND_ERRORS` |
| `createTauriClient` | `siteaccess`, `acceptLanguage`, `headers`, `timeoutMs`, `retry`, `middleware` | as in `createClient` of `@exponentialcms/client` | as there (`timeoutMs` 30000, 3 attempts for queries) |
| `createTauriClient` | `fetch`, `auth` | | not accepted: the command is the transport, the Rust side signs in |
| `tauriFetch` | `command`, `transientErrors` | `string`, `readonly string[]` | `'exponential_request'`, `TRANSIENT_COMMAND_ERRORS` |

## Errors

The package defines no error classes: every failure reaches your code as an error of `@exponentialcms/client`.
More: [docs/errors-and-retries.md](docs/errors-and-retries.md).

| Error | When | Retried for queries |
|---|---|---|
| `ExponentialGraphQLError`, `status` 403, `codes` `['COMMAND_REFUSED']` | the command (or Tauri's capability check) refused the request | no |
| `ExponentialNetworkError` | the command reached no answer (`TRANSIENT_COMMAND_ERRORS`), or answered in the wrong shape | yes |
| `ExponentialNetworkError` wrapping a `TypeError` | `tauriFetch` refused before `invoke`: a file upload or a subscription | yes, but it fails the same way |
| `ExponentialGraphQLError`, `ExponentialHttpError`, `ExponentialRateLimitError`, `ExponentialShieldChallengeError` | the site answered with an error | as the client decides |
| `ExponentialAbortError`, `ExponentialTimeoutError` | your signal, or `timeoutMs` in the web view | no / yes |

## Runtime compatibility

| Runtime | Supported | Tested in CI |
|---|---|---|
| Node.js 20, 22, 24 (build, tests) | yes | yes |
| Tauri 2.x web view (desktop; mobile with checks) | yes | not tested in CI: the TypeScript side is tested with a stand-in of `invoke`; it uses only `fetch`-API objects (`Request`, `Response`, `Headers`) that every Tauri web view has |
| The Rust command template (`rust/exponential_request.rs`) | Tauri 2 | not tested in CI: a template you copy, not compiled here |
| ESM and CommonJS | both, typed | yes |
| Exponential | 6.0 or later, GraphQL API on | through the client's contract tests |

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

## Related packages

- [@exponentialcms/client](https://github.com/se7enxweb/exponentialcms-client): the GraphQL client `createTauriClient` builds on.
- [@exponentialcms/react](https://github.com/se7enxweb/exponentialcms-react): `RichText`, `ExpImage` and `useQuery` for a React web view.
- [@exponentialcms/richtext](https://github.com/se7enxweb/exponentialcms-richtext): rich text as escaped HTML, Markdown or text.
- [@exponentialcms/electron](https://github.com/se7enxweb/exponentialcms-electron): the same idea for Electron apps.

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

Exponential itself: [doc.exponential.earth](https://doc.exponential.earth/) and
[github.com/se7enxweb/exponential](https://github.com/se7enxweb/exponential).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). The checks CI runs:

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
