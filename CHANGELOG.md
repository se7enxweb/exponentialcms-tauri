# Changelog

## 1.0.0 (not released yet)

- Updated: A refusal of the command is final: `tauriFetch` answers it as a 403 with the code `COMMAND_REFUSED`, so the
  client reports it once and never retries it; only the command's transport errors (`TRANSIENT_COMMAND_ERRORS`, or your
  own `transientErrors`) are retried.
- Updated: documentation: a guide per topic (getting started, installation, configuration, the command, IPC and
  capabilities, key storage, transport, offline, authentication, errors, caching, rendering, languages, testing,
  security, performance, troubleshooting, FAQ, upgrading, maintainers, glossary), an API reference generated from
  TSDoc, and 8 runnable examples against a stand-in of the command; CI type-checks the docs and runs the examples.
- Added: `tauriFetch()`: the client's requests through a Tauri command; Authorization, Proxy-Authorization and
  Cookie from the web view are stripped.
- Added: `createTauriClient()`.
- Added: `rust/exponential_request.rs`, a documented template of the Tauri command (key from the OS keyring, one
  allowed origin and path, size limits, no redirects).
- Updated: the Rust template checks the calling webview (label and page origin), refuses mutations with `READ_ONLY`,
  reads the keyring once off the async runtime, sends the key as a sensitive header, shares one HTTP client, checks
  header values, and no longer forwards Last-Event-ID; the docs show the Tauri 2 permission and capability.
- Updated: `tauriFetch()` refuses subscriptions (event streams); `@tauri-apps/api` is an optional peer.
