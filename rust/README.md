# The Rust side: `exponential_request`

`exponential_request.rs` is a **template**, not a compiled part of this package. It is not built or tested in this
package's CI, and npm installs it only as a file to copy. Copy it into your app's `src-tauri/src/`, set its constants,
add its crates to your `Cargo.toml`, grant the command, and build and test it in your app.

## What to set

| Constant | Meaning |
|---|---|
| `SITE_ORIGIN` | the site, exactly as the web view's client is configured (`https://www.example.com`) |
| `SITE_PATH` | `/api/graphql`; leave it |
| `ALLOWED_WEBVIEWS` | the labels of the webviews that may call the command (`main`) |
| `ALLOWED_APP_ORIGINS` | where their pages come from: `tauri://localhost` (macOS, Linux), `http://tauri.localhost` (Windows); add your dev server only in debug builds |
| `READ_ONLY` | `true` (the default): only query documents pass |
| `KEYRING_SERVICE`, `KEYRING_USER` | where the key is kept in the OS keyring (use your app's identifier) |
| `MAX_REQUEST_BYTES`, `MAX_HEADER_BYTES`, `MAX_RESPONSE_BYTES`, `TIMEOUT` | limits |

## What the key can be used for

The web view never sees the key, but **anything that runs in an allowed webview can call the command** and so use the
key's rights: your own code, a dependency with a bad update, or an XSS in your UI. Plan for that:

- Give the app a key with the scope `graphql:read` only, unless it must write.
- Keep `READ_ONLY` on. It refuses mutation and subscription documents, and requests without their query text
  (persisted queries by hash), before the key is added. Turn it off only together with a key that may write.
- Keep the web view free of remote content: a strict CSP, no remote scripts.

## What else it guarantees

- Only `ALLOWED_WEBVIEWS` showing a page of `ALLOWED_APP_ORIGINS` are answered (the command takes the calling
  `tauri::Webview` and checks its label and URL).
- Only `SITE_ORIGIN` + `SITE_PATH` is reached: another host, another port, `http://`, user info, a fragment or another
  path is refused. Redirects are not followed, so the site cannot send the key elsewhere.
- Only GET and POST. Subscriptions (event streams) are not supported through the command.
- Only an allow-list of request headers is forwarded (`accept`, `accept-language`, `content-type`, `x-siteaccess`),
  each value checked; an invalid value is refused with a message naming the header. The web view cannot set
  `Authorization` or `Cookie`; the TypeScript side strips them as well.
- The key comes from the OS keyring (`keyring` crate: macOS keychain, Windows credential manager, the Linux secret
  service), read once off the async runtime (`spawn_blocking`) and kept in managed state. It is sent as a sensitive
  header value. Without a stored key the request runs anonymously.
- One shared HTTP client (`OnceLock`) with a timeout. Request and answer sizes are limited; errors are short fixed
  messages without headers or the key. Only the answer headers the client reads are returned (no `Set-Cookie`).

## Registering and granting (Tauri 2)

```rust
// lib.rs
mod exponential_request;

tauri::Builder::default()
    .manage(exponential_request::ExponentialKey::default())
    .invoke_handler(tauri::generate_handler![exponential_request::exponential_request])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
```

Tauri 2 refuses app commands that no capability allows once the app declares its commands. Declare it in `build.rs`:

```rust
fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&["exponential_request"])),
    )
    .expect("failed to run tauri-build");
}
```

This generates the permission `allow-exponential-request`. Grant it only to the window that needs it, in
`src-tauri/capabilities/default.json`:

```json
{
  "identifier": "default",
  "windows": ["main"],
  "permissions": ["core:default", "allow-exponential-request"]
}
```

## Storing the key

Write a command of your own for a settings dialog, or store it from an installer. Update the managed state as well,
so the running app uses the new key:

```rust
#[tauri::command]
fn save_exponential_key(state: tauri::State<'_, exponential_request::ExponentialKey>, key: String) -> Result<(), String> {
    if !key.starts_with("expk_") { return Err("not an Exponential key".into()); }
    keyring::Entry::new("com.example.app.exponential", "api-key").map_err(|e| e.to_string())?
        .set_password(&key).map_err(|e| e.to_string())?;
    *state.0.lock().map_err(|_| "poisoned".to_string())? = Some(Some(key));
    Ok(())
}
```

Never return the key to the web view, and grant such a command only to the window of the settings dialog.
