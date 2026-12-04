# Guide: Exponential in a Tauri app

## How the pieces fit

```
web view                                   Rust (src-tauri)                       site
createTauriClient ── invoke('exponential_request', { request }) ──> checks URL, headers, size
                                                                    adds Authorization from the keyring ──> /api/graphql
                  <── { status, headers, body } ───────────────────  limits the answer, keeps a few headers
```

Everything in the web view can be read by a script that runs there (an XSS, a bad dependency). The key therefore stays
in Rust: the web view only names the method, the address, a few headers and the body.

## Setup

1. Copy `rust/exponential_request.rs` from this package into `src-tauri/src/`.
2. Set `ALLOWED_ORIGIN` to your site (`https://www.example.com`), and `KEYRING_SERVICE` to your app identifier.
3. Add the crates to `src-tauri/Cargo.toml`:

   ```toml
   serde = { version = "1", features = ["derive"] }
   reqwest = { version = "0.12", default-features = false, features = ["rustls-tls"] }
   keyring = { version = "3", features = ["apple-native", "windows-native", "sync-secret-service"] }
   ```

4. Register the command (`tauri::generate_handler![exponential_request::exponential_request]`) and, with Tauri 2,
   allow it in the capabilities of the windows that need it.
5. In the web view, make the client with `createTauriClient({ invoke, url, siteaccess })`. The `url` must match
   `ALLOWED_ORIGIN`, or the command refuses every request.

The Rust file is a template that this package's CI does not compile. Build and test it in your app; `cargo clippy`
and a request against your site are the minimum.

## The key

Without a stored key the command sends requests anonymously (fine for public content). Store a key from a settings
command of yours:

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
createTauriClient({ invoke, url, command: 'cms_request' });
// or, with a client of your own
createClient({ url, fetch: tauriFetch(invoke, { command: 'cms_request' }) });
```

## Caching and revalidation

`client.execute()` returns `cacheTags` as usual (the command forwards `X-Exponential-Cache-Tags`). Keep them next to
anything you cache locally, and drop entries when a webhook relay of yours reports changed tags (`tagsForEvent()`).

## Troubleshooting

- "this origin is not allowed": the client's `url` and `ALLOWED_ORIGIN` differ (scheme, host or port).
- "only the GraphQL end point is allowed": the client was given a URL with another path.
- "takes a string body only": a mutation with a file upload; uploads are not supported through the command.
- Every request is anonymous: no key is stored under `KEYRING_SERVICE` / `KEYRING_USER`, or the Linux session has no
  secret service.
- An aborted request rejects at once in the web view; the Rust request finishes in the background (Tauri commands
  cannot be cancelled), within `TIMEOUT`.
