# The Rust side: `exponential_request`

`exponential_request.rs` is a **template**, not a compiled part of this package. It is not built or tested in this
package's CI, and npm installs it only as a file to copy. Copy it into your app's `src-tauri/src/`, set its constants,
add its crates to your `Cargo.toml`, and test it in your app.

## What to set

| Constant | Meaning |
|---|---|
| `ALLOWED_ORIGIN` | the site, exactly as the web view's client is configured (`https://www.example.com`) |
| `ALLOWED_PATH` | `/api/graphql`; leave it |
| `KEYRING_SERVICE`, `KEYRING_USER` | where the key is kept in the OS keyring (use your app's identifier) |
| `MAX_REQUEST_BYTES`, `MAX_RESPONSE_BYTES`, `TIMEOUT` | limits |

## What it guarantees

- Only `ALLOWED_ORIGIN` + `ALLOWED_PATH` is reached: another host, another port, `http://`, user info, a fragment or
  another path is refused. Redirects are not followed, so the site cannot send the key elsewhere.
- Only GET and POST.
- Only an allow-list of request headers is forwarded. The web view cannot set `Authorization` or `Cookie`; the
  TypeScript side strips them as well.
- The key comes from the OS keyring (`keyring` crate: macOS keychain, Windows credential manager, the Linux secret
  service). Without a stored key the request runs anonymously.
- Request and answer sizes are limited; errors are short fixed messages without headers or the key.
- Only the answer headers the client reads are returned (no `Set-Cookie`).

## Registering

```rust
mod exponential_request;

tauri::Builder::default()
    .invoke_handler(tauri::generate_handler![exponential_request::exponential_request])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
```

With Tauri 2 capabilities, allow the command only for the windows that need it.

## Storing the key

Write a command of your own for a settings dialog, or store it from an installer:

```rust
keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER)
    .map_err(|e| e.to_string())?
    .set_password(&key)
    .map_err(|e| e.to_string())?;
```

Never return the key to the web view.
