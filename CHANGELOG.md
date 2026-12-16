# Changelog

## 1.0.3 (2026-12-10)

- Updated: Published from GitHub Actions with npm provenance: the package page on npmjs.com links the commit
  and the workflow run that built this version. The code is the same as in 1.0.2.

## 1.0.2 (2026-12-09)

The first release on npm. The GitHub tag v1.0.0 marks an earlier state of this work and was never published
to npm; everything since the start of the package is listed here.

- Updated: The license expression is `MIT OR LGPL-2.1-or-later OR GPL-2.0-or-later`, in that order everywhere.
  LICENSING.md explains the choice, the texts are in the root (LICENSE-*) and in LICENSES/ with REUSE.toml, so
  GitHub and npm both detect the licenses.
- Added: CONTRIBUTING.md, and the release workflow: a tag `v<version>` on main publishes the package to npm with
  provenance after the release gates (metadata, license, docs, npm pack contents, publint, Are the types wrong?).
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
- Updated: the README follows the shared standard of the SDK: install with peers, configuration and errors tables, a runtime table that says what CI really runs (the Tauri web view and the Rust template are not tested in CI), security, related packages, and where to render content (the renderer packages; this package is the transport).
- Updated: CI runs the release gates as blocking checks.

