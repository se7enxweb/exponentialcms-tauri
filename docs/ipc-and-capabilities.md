# IPC and capabilities (deep dive)

**What this is.** How the web view reaches the Rust command in Tauri 2: `invoke`, the command's argument and answer,
the app manifest, capabilities and permissions, and the webview checks inside the command. **When to use it.**
Registering the command, splitting an app into windows, or a security review.

Quick example, the capability that lets the main window call the command:

```json
{
  "identifier": "default",
  "windows": ["main"],
  "permissions": ["core:default", "allow-exponential-request"]
}
```

## The call

`tauriFetch` calls `invoke(command, { request })`. Tauri serializes `request` (a `TauriRequest`) as JSON, deserializes
it into the command's `ExponentialRequest`, runs the command, and serializes its `ExponentialResponse` back. An `Err`
of the command rejects `invoke` with the string.

| TypeScript (`TauriRequest`) | Rust (`ExponentialRequest`) |
|---|---|
| `method: string` (upper case) | `method: String` |
| `url: string` | `url: String` |
| `headers: Record<string, string>` (lower-case names) | `headers: HashMap<String, String>` |
| `body: string \| null` | `body: Option<String>` |

| Rust (`ExponentialResponse`) | TypeScript (`TauriResponse`) |
|---|---|
| `status: u16` | `status: number` (200 to 599 accepted) |
| `headers: HashMap<String, String>` | `headers: Record<string, string>` |
| `body: String` | `body: string` |

## Registering

```rust
// src-tauri/src/lib.rs
mod exponential_request;

tauri::Builder::default()
    .manage(exponential_request::ExponentialKey::default())
    .invoke_handler(tauri::generate_handler![exponential_request::exponential_request])
    .run(tauri::generate_context!())
    .expect("error while running tauri application");
```

If you have other commands, list them in the same `generate_handler!`.

## The app manifest and the permission

Tauri 2 refuses app commands that no capability allows once the app declares its commands:

```rust
// src-tauri/build.rs
fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(&["exponential_request"])),
    )
    .expect("failed to run tauri-build");
}
```

This generates `allow-exponential-request` (and `deny-exponential-request`). Grant it in a capability, to the windows
that need it only. A window without it gets an error from `invoke` that the command is not allowed; the client
reports it as a refusal (`COMMAND_REFUSED`, status 403), once, without retrying.

## Two layers of checks

| Layer | Decides | Configured in |
|---|---|---|
| Tauri's capability | which windows may call the command at all | `capabilities/*.json` |
| the command's own check | which webview label and which page origin it answers | `ALLOWED_WEBVIEWS`, `ALLOWED_APP_ORIGINS` |

Both are on purpose: a capability error (a too-wide window glob) is caught by the command's list, and a window that
navigated to a remote page is refused by its origin even though the window is allowed.

## Several windows

- A settings window that stores the key: grant it its own settings command, not necessarily the request command.
- A window that shows remote content (a help browser): grant it nothing.
- Windows created at run time get labels you choose; add them to `ALLOWED_WEBVIEWS` only if they need content.

## Mobile (Tauri 2 on iOS and Android)

The command is the same. App origins differ per platform; check `webview.url()` of your app on the device and add
its origin to `ALLOWED_APP_ORIGINS`. The keyring crate's mobile support depends on its version and features; check
it before shipping, or store the key through a mobile plugin of your choice.
