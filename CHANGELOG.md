# Changelog

## 1.0.0 (not released yet)

- Added: `tauriFetch()`: the client's requests through a Tauri command; Authorization, Proxy-Authorization and
  Cookie from the web view are stripped.
- Added: `createTauriClient()`.
- Added: `rust/exponential_request.rs`, a documented template of the Tauri command (key from the OS keyring, one
  allowed origin and path, size limits, no redirects).
