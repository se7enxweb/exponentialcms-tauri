# Guide: Exponential in a Tauri app

**What this is.** A one-page tour of `@exponentialcms/tauri`: how the web view, the Rust command and the site fit
together, the set-up steps, the key, and the common failures. **When to use it.** For the whole picture before the
detailed pages: [getting-started.md](getting-started.md), [the-command.md](the-command.md),
[ipc-and-capabilities.md](ipc-and-capabilities.md), [key-storage.md](key-storage.md),
[transport.md](transport.md), [offline.md](offline.md).

Quick example, the web view's side:

```ts
import { createTauriClient } from '@exponentialcms/tauri';
import { invoke } from '@tauri-apps/api/core';

const client = createTauriClient({ invoke, url: 'https://www.example.com', siteaccess: 'site' });
const { siteaccess } = await client.request<{ siteaccess: { name: string } }>('{ siteaccess { name } }');
```

## How the pieces fit

```text
web view                                   Rust (src-tauri)                       site
createTauriClient ── invoke('exponential_request', { request }) ──> checks URL, headers, size
                                                                    adds Authorization from the keyring ──> /api/graphql
                  <── { status, headers, body } ───────────────────  limits the answer, keeps a few headers
```

Everything in the web view can be read by a script that runs there (an XSS, a bad dependency). The key therefore stays
in Rust: the web view only names the method, the address, a few headers and the body.

## Setup

1. Copy `rust/exponential_request.rs` from this package into `src-tauri/src/`.
2. Set `SITE_ORIGIN` to your site (`https://www.example.com`), `ALLOWED_WEBVIEWS` and `ALLOWED_APP_ORIGINS` to your
   windows and pages, and `KEYRING_SERVICE` to your app identifier.
3. Add the crates to `src-tauri/Cargo.toml`:

   ```toml
   serde = { version = "1", features = ["derive"] }
   serde_json = "1"
   reqwest = { version = "0.12", default-features = false, features = ["rustls-tls"] }
   keyring = { version = "3", features = ["apple-native", "windows-native", "sync-secret-service"] }
   ```

4. Register the command (`tauri::generate_handler![exponential_request::exponential_request]`) with
   `.manage(ExponentialKey::default())`, declare it in `build.rs` (`AppManifest::new().commands(&["exponential_request"])`)
   and grant the generated permission `allow-exponential-request` to the windows that need it in a capability file
   (rust/README.md shows both).
5. In the web view, make the client with `createTauriClient({ invoke, url, siteaccess })`. The `url` must match
   `SITE_ORIGIN`, or the command refuses every request.

The Rust file is a template that this package's CI does not compile. Build and test it in your app; `cargo clippy`
and a request against your site are the minimum.

## The key

Without a stored key the command sends requests anonymously (fine for public content).

Anything that runs in an allowed webview can call the command and so use the key's rights, even though it never sees
the key: an XSS in your UI is enough. Use a key with the scope `graphql:read` only, and keep `READ_ONLY` on (the
template's default), which refuses mutations, subscriptions and requests without their query text before the key is
added. If the app must write, turn `READ_ONLY` off together with a key that may write, and keep remote content out of
the web view (a strict CSP).

Store a key from a settings command of yours (rust/README.md has one that also updates the managed state):

```rust
#[tauri::command]
fn save_exponential_key(key: String) -> Result<(), String> {
    if !key.starts_with("expk_") { return Err("not an Exponential key".into()); }
    keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER).map_err(|e| e.to_string())?
        .set_password(&key).map_err(|e| e.to_string())
}
```

Never write a command that returns the key.

## Another command name

```ts
import { createClient } from '@exponentialcms/client';
import { createTauriClient, tauriFetch } from '@exponentialcms/tauri';
import { invoke } from '@tauri-apps/api/core';

const url = 'https://www.example.com';
createTauriClient({ invoke, url, command: 'cms_request' });
// or, with a client of your own
createClient({ url, fetch: tauriFetch(invoke, { command: 'cms_request' }) });
```

## Caching and revalidation

`client.execute()` returns `cacheTags` as usual (the command forwards `X-Exponential-Cache-Tags`). Keep them next to
anything you cache locally, and drop entries when a webhook relay of yours reports changed tags (`tagsForEvent()`).

## Troubleshooting

- "this origin is not allowed": the client's `url` and `SITE_ORIGIN` differ (scheme, host or port).
- "only the GraphQL end point is allowed": the client was given a URL with another path.
- "takes a string body only": a mutation with a file upload; uploads are not supported through the command.
- Every request is anonymous: no key is stored under `KEYRING_SERVICE` / `KEYRING_USER`.
- "the key cannot be read from the keyring" or "the keyring cannot be opened": the OS keyring did not answer (on
  Linux: no running secret service). The command then refuses the request rather than sending it anonymously.
- An aborted request rejects at once in the web view; the Rust request finishes in the background (Tauri commands
  cannot be cancelled), within `TIMEOUT`.
- "subscriptions (event streams) are not supported": `client.subscribe()` needs a stream; the command answers once.
  Poll with a query, or receive events in Rust and emit them to the web view.
- "this webview may not call the command" / "this page may not call the command": add the window's label to
  `ALLOWED_WEBVIEWS`, or the page's origin (a dev server) to `ALLOWED_APP_ORIGINS` in debug builds.
- "this app may only read (READ_ONLY)": a mutation reached a read-only command; see "The key" above.
- A command error saying the command is not allowed: grant `allow-exponential-request` in a capability.
