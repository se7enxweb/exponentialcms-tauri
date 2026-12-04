# Getting started

**What this is.** The first hour with `@exponentialcms/tauri`: from a Tauri 2 app to a web view that reads
Exponential content through a Rust command holding the API key. **When to use it.** You have (or are starting) a
Tauri 2 app and an Exponential site. Each step builds on the one before.

Quick example, the web view's side once the command is in place:

```ts
import { createTauriClient } from '@exponentialcms/tauri';
import { invoke } from '@tauri-apps/api/core';

const client = createTauriClient({ invoke, url: 'https://www.example.com', siteaccess: 'site' });
const { node } = await client.request<{ node: { name: string } | null }>('{ node(urlAlias: "about") { name } }');
```

## Why a command at all

A Tauri app is a web view plus a Rust process. Anything in the web view can be read by any script running there: your
code, every dependency, and an injected script if your UI ever shows untrusted HTML. A personal API key in the web
view would be readable by all of them. This package keeps the key in Rust:

```text
web view: createTauriClient ──invoke('exponential_request', { request })──> Rust: checks, adds the key ──> site
          <──────────────── { status, headers, body } ─────────────────────        returns a few headers
```

The web view names the method, the address, a few headers and the body; the Rust command checks them, adds
`Authorization: Bearer <key>` from the OS keyring, sends the request, and hands back the status, the headers the
client reads and the body. You get a normal `ExponentialClient` in the web view.

## Before you start

| You need | Check |
|---|---|
| a Tauri 2 app (`src-tauri/`, `@tauri-apps/api` 2.x in the front end) | `npx tauri info` |
| Rust with `cargo` | `cargo --version` |
| an Exponential 6 site with the GraphQL API on | `curl -s https://<host>/api/graphql -H 'Content-Type: application/json' -d '{"query":"{siteaccess{name}}"}'` |
| (optional) a personal API key with `graphql:read` | My account > API access on the site |

## Step 1: install

```bash
npm install @exponentialcms/client @exponentialcms/tauri
```

`@tauri-apps/api` is an optional peer: the package does not import it; you pass its `invoke`.

## Step 2: copy the command

Copy `node_modules/@exponentialcms/tauri/rust/exponential_request.rs` into `src-tauri/src/`. Set at least:

| Constant | Set it to |
|---|---|
| `SITE_ORIGIN` | your site, exactly as the web view's client uses it: `https://www.example.com` |
| `ALLOWED_WEBVIEWS` | the labels of the windows that may call it: `["main"]` |
| `KEYRING_SERVICE` | your app's identifier, for example `com.example.app.exponential` |

Every constant is in [the-command.md](the-command.md).

## Step 3: crates, registration, capability

```toml
# src-tauri/Cargo.toml
[dependencies]
serde = { version = "1", features = ["derive"] }
serde_json = "1"
reqwest = { version = "0.12", default-features = false, features = ["rustls-tls"] }
keyring = { version = "3", features = ["apple-native", "windows-native", "sync-secret-service"] }
```

```rust
// src-tauri/src/lib.rs
mod exponential_request;

tauri::Builder::default()
    .manage(exponential_request::ExponentialKey::default())
    .invoke_handler(tauri::generate_handler![exponential_request::exponential_request])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
```

Declare the command in `build.rs` and grant `allow-exponential-request` in a capability file: see
[ipc-and-capabilities.md](ipc-and-capabilities.md). Without the grant Tauri refuses the call.

## Step 4: the client in the web view

```ts
import { createTauriClient } from '@exponentialcms/tauri';
import { invoke } from '@tauri-apps/api/core';

export const exponential = createTauriClient({
  invoke,
  url: 'https://www.example.com', // the same origin as SITE_ORIGIN
  siteaccess: 'site',
});
```

## Step 5: first query

```ts
const page = await client.execute<{ node: { name: string; url: string | null } | null }>(
  'query Page($alias: String) { node(urlAlias: $alias) { name url } }',
  { alias: 'about' },
);
console.log(page.data.node?.name, page.cacheTags, page.requestId);
```

Without a stored key, the request runs anonymously: fine for public content.

## Step 6: store a key

Add a settings command that writes the key to the keyring and to the managed state ([key-storage.md](key-storage.md)).
Use a key with the scope `graphql:read` only, and keep the template's `READ_ONLY` on.

## Step 7: run it

```bash
npm run tauri dev
```

In debug builds your dev server's origin (`http://localhost:1420`) must be in `ALLOWED_APP_ORIGINS`, or the command
answers "this page may not call the command". Add it for debug builds only.

## Where next

| You want to | Read |
|---|---|
| every option and constant | [configuration.md](configuration.md), [the-command.md](the-command.md) |
| understand what is refused and why | [security.md](security.md), [errors-and-retries.md](errors-and-retries.md) |
| work offline | [offline.md](offline.md) |
| test without Tauri | [testing.md](testing.md) |
| runnable code | [examples/](../examples/README.md) |
