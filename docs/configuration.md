# Configuration reference

**What this is.** Every option of `@exponentialcms/tauri` on the TypeScript side, and every constant of the Rust
command template, with type, default and an example. **When to use it.** Whenever you set one and want to know exactly
what it does.

Quick example, every TypeScript option set:

```ts
import { createTauriClient } from '@exponentialcms/tauri';
import { invoke } from '@tauri-apps/api/core';

const client = createTauriClient({
  invoke,                              // required: Tauri's invoke
  url: 'https://www.example.com',      // required: must match SITE_ORIGIN
  command: 'exponential_request',      // the command's name
  siteaccess: 'site',                  // X-Siteaccess (forwarded by the template)
  acceptLanguage: 'de-DE',             // Accept-Language (forwarded by the template)
  headers: { 'X-Front-End': 'desk' },  // dropped by the template unless you allow it
  timeoutMs: 20_000,                   // per attempt, in the web view
  retry: { attempts: 2, baseDelayMs: 200 },
  middleware: [],
});
```

## `createTauriClient(options)` (`CreateTauriClientOptions`)

Every option of `createClient` of `@exponentialcms/client` except `fetch` and `auth`, plus:

| Option | Type | Default | Description |
|---|---|---|---|
| `invoke` | `InvokeLike` | (required) | Tauri's `invoke` from `@tauri-apps/api/core`, or a stand-in in tests. |
| `url` | `string` | (required) | The site or its end point. Its origin must equal the template's `SITE_ORIGIN` and its path `SITE_PATH`, or every request is refused. |
| `command` | `string` | `exponential_request` | The name the Rust command is registered under. |

The options passed through to `createClient`, and what the template does with them:

| Option | Default | Through the command |
|---|---|---|
| `siteaccess` | the host's | sent as `X-Siteaccess`; the template forwards it |
| `acceptLanguage` | none | `Accept-Language`; forwarded |
| `headers` | `{}` | only `accept`, `accept-language`, `content-type`, `x-siteaccess` are forwarded; others are dropped silently |
| `timeoutMs` | 30 000 | applies in the web view; the command keeps running until its own `TIMEOUT` |
| `retry` | 3 attempts for queries | applies to the command's transport errors (`TRANSIENT_COMMAND_ERRORS`); a refusal (`COMMAND_REFUSED`) is never retried |
| `transientErrors` | `TRANSIENT_COMMAND_ERRORS` | passed to `tauriFetch`: the command errors that are retried |
| `middleware` | `[]` | sees the request before `invoke`, without `Authorization` |
| `fetch`, `auth` | | not accepted: the command is the transport, Rust signs in |

```ts
import { createTauriClient } from '@exponentialcms/tauri';
import { invoke } from '@tauri-apps/api/core';

// a command registered under another name
createTauriClient({ invoke, url: 'https://www.example.com', command: 'cms_request' });
```

## `tauriFetch(invoke, options)` (`TauriFetchOptions`)

| Option | Type | Default | Description |
|---|---|---|---|
| `command` | `string` | `exponential_request` | The command `invoke` calls. |
| `transientErrors` | `readonly string[]` | `TRANSIENT_COMMAND_ERRORS` (`exponential: the request timed out`, `exponential: the site cannot be reached`, `exponential: the answer was cut off`) | Command errors that mean no answer came: thrown, so the client retries them for queries. Every other command error is answered as a 403 with the code `COMMAND_REFUSED` and never retried. |

## The command template (`rust/exponential_request.rs`)

Constants at the top of the file. Change them in your copy; they are compiled into your app.

| Constant | Type | Default | Description |
|---|---|---|---|
| `SITE_ORIGIN` | `&str` | `"https://www.example.com"` | The only origin (scheme, host, port) requests may go to. |
| `SITE_PATH` | `&str` | `"/api/graphql"` | The only path. Leave it. |
| `ALLOWED_WEBVIEWS` | `&[&str]` | `["main"]` | Labels of the webviews that may call the command. |
| `ALLOWED_APP_ORIGINS` | `&[&str]` | `tauri://localhost`, `http://tauri.localhost`, `https://tauri.localhost` | Origins the calling webview's page may come from. Add a dev server in debug builds only. |
| `READ_ONLY` | `bool` | `true` | Refuse everything but query documents before the key is added. |
| `KEYRING_SERVICE` | `&str` | `"com.example.app.exponential"` | Keyring service name; use your app identifier. |
| `KEYRING_USER` | `&str` | `"api-key"` | Keyring entry name. |
| `MAX_REQUEST_BYTES` | `usize` | 262 144 (256 KiB) | Largest body, and largest address. |
| `MAX_HEADER_BYTES` | `usize` | 1024 | Largest header value from the web view. |
| `MAX_RESPONSE_BYTES` | `usize` | 8 388 608 (8 MiB) | Largest answer read from the site. |
| `TIMEOUT` | `Duration` | 30 s | One request, connect to last byte. |
| `REQUEST_HEADERS` | `&[&str]` | `accept`, `accept-language`, `content-type`, `x-siteaccess` | Headers forwarded from the web view. |
| `RESPONSE_HEADERS` | `&[&str]` | `content-type`, `retry-after`, `request-shield-challenge`, `x-exponential-cache-tags`, `x-graphql-cache`, `x-graphql-schema`, `x-ratelimit-*`, `x-request-id` | Headers returned to the web view. |

Debug-only dev server example:

```rust
#[cfg(debug_assertions)]
const ALLOWED_APP_ORIGINS: &[&str] = &["tauri://localhost", "http://tauri.localhost", "https://tauri.localhost", "http://localhost:1420"];
#[cfg(not(debug_assertions))]
const ALLOWED_APP_ORIGINS: &[&str] = &["tauri://localhost", "http://tauri.localhost", "https://tauri.localhost"];
```

## Tauri configuration

| File | Entry | Why |
|---|---|---|
| `src-tauri/build.rs` | `AppManifest::new().commands(&["exponential_request"])` | generates the permission `allow-exponential-request` |
| `src-tauri/capabilities/*.json` | `"permissions": ["core:default", "allow-exponential-request"]` for the windows that need it | Tauri 2 refuses commands no capability allows |
| `src-tauri/src/lib.rs` | `.manage(ExponentialKey::default())`, `generate_handler![exponential_request]` | registers the command and its key state |
| `tauri.conf.json` | `app.security.csp` | a strict CSP keeps remote scripts out of the web view ([security.md](security.md)) |

## Environment variables

None, on either side. The key lives in the OS keyring, never in an environment variable of the app.
