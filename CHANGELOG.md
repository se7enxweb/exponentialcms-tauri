# Changelog

## 1.0.0 (not released yet)

- Added: `tauriFetch()`: the client's requests through a Tauri command; Authorization, Proxy-Authorization and
  Cookie from the web view are stripped.
- Added: `createTauriClient()`.
- Added: `rust/exponential_request.rs`, a documented template of the Tauri command (key from the OS keyring, one
  allowed origin and path, size limits, no redirects).
- Updated: the Rust template checks the calling webview (label and page origin), refuses mutations with `READ_ONLY`,
  reads the keyring once off the async runtime, sends the key as a sensitive header, shares one HTTP client, checks
  header values, and no longer forwards Last-Event-ID; the docs show the Tauri 2 permission and capability.
- Updated: `tauriFetch()` refuses subscriptions (event streams); `@tauri-apps/api` is an optional peer.
