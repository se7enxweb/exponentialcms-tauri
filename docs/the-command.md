# The Rust command (deep dive)

**What this is.** A line-by-line account of `rust/exponential_request.rs`, the command template: what it checks, in
which order, what it returns, and how to change it safely. **When to use it.** Before you copy it, when you adapt
it, and in a security review of your app.

Quick example, the call the web view makes (`tauriFetch` does this for you):

```ts
import { invoke } from '@tauri-apps/api/core';
import type { TauriRequest, TauriResponse } from '@exponentialcms/tauri';

const request: TauriRequest = {
  method: 'POST',
  url: 'https://www.example.com/api/graphql',
  headers: { 'content-type': 'application/json' },
  body: '{"query":"{ siteaccess { name } }"}',
};
const answer = await invoke<TauriResponse>('exponential_request', { request });
```

## It is a template

The file ships with the package so you can copy it. It is **not** compiled or tested by this package's CI, and npm
does not build it. Copy it into `src-tauri/src/`, review it, set its constants, and build and test it in your app.
When a new version of this package changes the template, the change shows in the package's `CHANGELOG.md`; merge it
into your copy by hand.

## The order of checks

| # | Check | Refusal |
|---|---|---|
| 1 | the calling webview's label is in `ALLOWED_WEBVIEWS` | `this webview may not call the command` |
| 2 | its page's origin is in `ALLOWED_APP_ORIGINS` | `this page may not call the command` |
| 3 | the address is at most `MAX_REQUEST_BYTES` and parses | `the address is too long`, `cannot be parsed` |
| 4 | its origin equals `SITE_ORIGIN` (scheme, host and port) | `this origin is not allowed` |
| 5 | no user info, no fragment | `may not carry user info or a fragment` |
| 6 | the path equals `SITE_PATH` | `only the GraphQL end point is allowed` |
| 7 | the method is `GET` or `POST` | `only GET and POST are allowed` |
| 8 | the body is at most `MAX_REQUEST_BYTES` | `the request is too large` |
| 9 | with `READ_ONLY`: the document can be read and holds queries only | `this app may only read (READ_ONLY) ...` |
| 10 | each allowed header is at most `MAX_HEADER_BYTES` and a valid header value | names the header |
| 11 | the key is read (once per run) from the keyring | `the keyring cannot be opened`, `the key cannot be read` |
| 12 | the request is sent (no redirects, `TIMEOUT`) | `the request timed out`, `the site cannot be reached` |
| 13 | the answer is at most `MAX_RESPONSE_BYTES` and UTF-8 | `the answer is too large`, `was cut off`, `is not UTF-8` |

Every refusal is an `Err(String)` with a short fixed message, never the request or a header, so no key can end up in
an error.

## READ_ONLY in detail

The document is the `query` parameter of a `GET` or the `query` field of a JSON `POST` body. `only_queries()` strips
comments, strings and everything inside braces, and refuses the document when the word `mutation` or `subscription`
remains at the top level: an operation of that kind, or a variable or fragment named so (conservative on purpose).
No document (a persisted query by id or hash, a body that is not JSON) is refused too, because it cannot be checked.

Consequences for the client:

| Client call | `READ_ONLY = true` |
|---|---|
| `request()`, `execute()` of a query | passes |
| any mutation | refused |
| `persisted()` | refused (no text) |
| `subscribe()` | refused already in TypeScript |

## The key

`ExponentialKey` is managed state: `Mutex<Option<Option<String>>>`. `None` means not read yet; `Some(None)` means read,
no key stored (requests run anonymously); `Some(Some(key))` is the key. The first request reads the keyring on a
blocking thread (`spawn_blocking`), so the async runtime is never blocked by the OS keyring. After that the key comes
from memory. A settings command that stores a new key must also update the state ([key-storage.md](key-storage.md)),
or the old key stays in use until the app restarts.

The key is sent as `Authorization: Bearer <key>` with `set_sensitive(true)`: left out of debug output and of HTTP/2
header compression tables.

## The HTTP client

One `reqwest::Client` for the whole app (`OnceLock`): connection pooling and TLS session reuse across requests. It has
`TIMEOUT` and **no redirects**: a redirect could send the key to another host, so a `3xx` answer is returned to the web
view as it is (and the client reports it as an HTTP error).

## The answer

`{ status, headers, body }` with only `RESPONSE_HEADERS`, names in lower case, values that are valid text. The body is
the site's answer as UTF-8 text. `tauriFetch` checks the shape (an integer status from 200 to 599, string headers, a
string body) and builds a `Response`; 204, 205 and 304 get no body.

## Changing it safely

| Change | Safe? |
|---|---|
| another `KEYRING_SERVICE`, `ALLOWED_WEBVIEWS`, limits | yes |
| adding a dev server to `ALLOWED_APP_ORIGINS` | in debug builds only (`#[cfg(debug_assertions)]`) |
| `READ_ONLY = false` | only with a key that may write and a web view without remote content |
| adding a header to `REQUEST_HEADERS` | yes for harmless ones; never `authorization`, `cookie`, `proxy-authorization` |
| adding `etag` to `RESPONSE_HEADERS` | yes, if you use conditional requests |
| following redirects | no: the key would follow them |
| more than one site | make one command per site, each with its own constants and key |
| returning the key, or logging the request | never |

## Testing your copy

- `cargo clippy` and `cargo test` in `src-tauri`.
- One query from the app against your site, one refused mutation (with `READ_ONLY`), one refused foreign origin.
- The TypeScript stand-in of the examples (`examples/_mock/tauri.ts`) models the same rules for front-end tests; it is
  not a test of your Rust copy.
