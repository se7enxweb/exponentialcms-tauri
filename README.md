# @exponentialcms/tauri

[![CI](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/ci.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/ci.yml) [![Live integration](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/live.yml/badge.svg)](https://github.com/se7enxweb/exponentialcms-tauri/actions/workflows/live.yml)

[Tauri](https://tauri.app) integration for the [Exponential CMS](https://github.com/se7enxweb/exponential): the web
view's client sends its requests through a Tauri command, and the command, on the Rust side, adds the API key from the
OS keyring. The key never reaches the web view. TypeScript, ESM and CommonJS, no runtime dependencies, and no
dependency on `@tauri-apps/*` (`invoke` is typed structurally).

> Status: 1.0.0, not published yet. Peer: `@exponentialcms/client`.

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

## License

GNU General Public License v2.0 or (at your option) any later version. Copyright (C) Exponential Foundation and 7x.
