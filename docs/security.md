# Security

**What this is.** The threat model of a Tauri app that reads Exponential content, what this package and its command
template do about each threat, and what you must do. **When to use it.** Before release, and in every review of the
command or the web view's content.

Quick example, the settings that matter most in your copy of the template:

```rust
const SITE_ORIGIN: &str = "https://www.example.com";   // exactly one site
const ALLOWED_WEBVIEWS: &[&str] = &["main"];           // only the windows that need content
const READ_ONLY: bool = true;                           // only queries reach the site with the key
```

## The model

- **The web view is not trusted with secrets.** Any script in it (your code, a dependency, an XSS) can read anything
  in it. The key therefore lives in the OS keyring and is added in Rust.
- **The web view is trusted to ask.** Anything in an allowed webview can call the command and so act with the key's
  rights, without seeing it. The defenses are a read-only key, `READ_ONLY`, a narrow capability, and a web view free
  of remote content.

## Threats and defenses

| Threat | Defense |
|---|---|
| a script reads the key | the key never enters the web view; `tauriFetch` strips `Authorization`, `Proxy-Authorization`, `Cookie`, `Last-Event-ID`; the template forwards an allow-list of headers only |
| a script writes content with the key | `READ_ONLY` refuses mutations before the key is added; use a key with `graphql:read` only |
| a script sends the key to another host | the template allows `SITE_ORIGIN` + `SITE_PATH` only, refuses user info and fragments, follows no redirects |
| another window or a navigated remote page calls the command | the capability grants it to named windows; the template checks the webview label and its page origin |
| a huge request or answer exhausts memory | `MAX_REQUEST_BYTES`, `MAX_HEADER_BYTES`, `MAX_RESPONSE_BYTES`, `TIMEOUT` |
| the key leaks through logs or errors | errors are fixed strings without the request; the header is marked sensitive |
| cookies of the site reach the web view | `Set-Cookie` is not among the returned headers |
| header injection | header values are checked by the HTTP library; invalid ones are refused |

## Your part

- **A strict CSP** in `tauri.conf.json` (`app.security.csp`): no remote scripts, no `unsafe-eval`; images from the
  site's host only. The command makes CORS unnecessary, so `connect-src` can stay narrow.
- **Rich text is HTML** written by editors: render it with `@exponentialcms/richtext` (allow-list) or sanitize it;
  never inject it unfiltered into the web view.
- **Dev origins only in debug builds** (`#[cfg(debug_assertions)]`).
- **Review your copy** of the template on every package update that changes it; it is your app's code.
- **A key per installation**, revocable, limited to the siteaccesses the app reads.
- **Never** write a command that returns the key, and never grant the request command to a window that shows remote
  content.

## Known limits

- The `READ_ONLY` check reads the document's text; a site-side schema extension that changes state in a *query* field
  would pass it. The key's policies are the last line of defense.
- An aborted request keeps running in Rust until it ends (at most `TIMEOUT`).

## Reporting a vulnerability

Privately to the maintainers (the repository's security policy, or info@se7enx.com), not in a public issue.
