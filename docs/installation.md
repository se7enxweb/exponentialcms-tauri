# Installation

**What this is.** How to add `@exponentialcms/tauri` to a Tauri app with each package manager, which versions work,
and what the Rust side needs. **When to use it.** Setting up a project.

Quick example:

```bash
npm install @exponentialcms/client @exponentialcms/tauri
```

## Package managers

| Tool | Command |
|---|---|
| npm | `npm install @exponentialcms/client @exponentialcms/tauri` |
| pnpm | `pnpm add @exponentialcms/client @exponentialcms/tauri` |
| Yarn | `yarn add @exponentialcms/client @exponentialcms/tauri` |
| Bun | `bun add @exponentialcms/client @exponentialcms/tauri` |
| Deno | `deno add npm:@exponentialcms/client npm:@exponentialcms/tauri` |

The package has **no runtime dependencies** and does not import `@tauri-apps/*`: `invoke` is typed structurally
(`InvokeLike`), so any Tauri 2 `invoke` fits. Peers: `@exponentialcms/client` 1.x (required), `@tauri-apps/api` 2.x
(optional, for your own imports).

### Before the first npm release

Install both packages from GitHub; each builds itself on install (`prepare`):

```bash
npm install github:se7enxweb/exponentialcms-client github:se7enxweb/exponentialcms-tauri
```

Pin commits for reproducible builds (`github:se7enxweb/exponentialcms-tauri#<commit>`).

## What is installed

| Path | What |
|---|---|
| `dist/esm`, `dist/cjs` | the TypeScript side, ESM and CommonJS with types |
| `rust/exponential_request.rs` | the command **template** you copy into `src-tauri/src/` |
| `rust/README.md` | how to register and grant it |
| `docs/` | these documents |

The Rust file is not compiled by npm or by this package's CI. Copy it; do not reference it in place (an update of the
package would change your app's security code without review).

## Compatibility

| | Supported | Tested in CI |
|---|---|---|
| Node.js (build, tests) | 20, 22, 24 | yes |
| Tauri | 2.x | no: the TypeScript side is tested with a stand-in of `invoke`; the template is not compiled here |
| `@tauri-apps/api` | 2.x | no (structural typing only) |
| Web views | WebView2 (Windows), WKWebView (macOS, iOS), WebKitGTK (Linux) | no |
| Rust crates of the template | `reqwest` 0.12, `keyring` 3, `serde` 1, `serde_json` 1 | no |
| Tauri 1.x | not supported (no capabilities, other `invoke` import) | no |
| TypeScript | 5.x | yes |

"No" means: the package uses only the standard APIs listed, but CI does not run there. Build and test the command in
your app (`cargo clippy`, one request against your site).

## Runtime requirements of the web view side

`fetch`'s `Response` and `Headers`, `AbortController`, `DOMException`: present in every Tauri 2 web view and in
Node 20+.

## Rust side

| Crate | Why |
|---|---|
| `tauri` 2 | the command, the webview check, managed state |
| `reqwest` 0.12 with `rustls-tls` | the HTTP request (no OpenSSL needed) |
| `keyring` 3 with `apple-native`, `windows-native`, `sync-secret-service` | the OS keyring |
| `serde`, `serde_json` | the argument and answer, the READ_ONLY check of POST bodies |

On Linux the keyring needs a running secret service (GNOME Keyring, KWallet). Without one, the template cannot read
the keyring and every request fails with "the key cannot be read from the keyring" (or "the keyring cannot be
opened"); only a keyring that answers "no entry" makes requests run anonymously (see
[troubleshooting.md](troubleshooting.md)).
