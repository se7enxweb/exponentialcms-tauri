# Examples

**What this is.** Runnable programs covering every export of `@exponentialcms/tauri`. They run in Node against a
stand-in of the Rust command ([`_mock/tauri.ts`](_mock/tauri.ts)) and a mock site ([`_mock/site.ts`](_mock/site.ts)),
assert their results, and run in CI. **When to use it.** Copy the one closest to your need.

Quick example, run them all:

```bash
npm ci && npm run build && npm run examples
```

| # | Example | Shows |
|---|---|---|
| 01 | [quickstart](01-quickstart/) | `createTauriClient`, `CreateTauriClientOptions` |
| 02 | [tauri-fetch](02-tauri-fetch/) | `tauriFetch`, `TauriFetchOptions`, `InvokeLike` |
| 03 | [key-stays-in-rust](03-key-stays-in-rust/) | stripped headers, the key added in Rust, anonymous without a key, one keyring read |
| 04 | [read-only](04-read-only/) | `READ_ONLY`: queries pass, mutations and persisted queries are refused |
| 05 | [refusals](05-refusals/) | uploads, subscriptions, origin, path, method, headers, webview, malformed answers |
| 06 | [abort-and-timeouts](06-abort-and-timeouts/) | `signal`, `timeoutMs`, commands that cannot be cancelled |
| 07 | [cache-tags-and-headers](07-cache-tags-and-headers/) | cache tags, schema hash, rate limit through the command; no cookies |
| 08 | [unit-tests-with-a-fake-invoke](08-unit-tests-with-a-fake-invoke/) | `TauriRequest`, `TauriResponse` in unit tests |

The stand-in models the template's rules; it is not the template. Build and test your copy of
`rust/exponential_request.rs` in your app.
