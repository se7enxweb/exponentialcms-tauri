# 01: Quick start

The web view creates a client with `createTauriClient({ invoke, url, siteaccess })`. Every request goes through the
Tauri command, which adds the API key from the OS keyring on the Rust side.

**Shows:** `createTauriClient`, `CreateTauriClientOptions`.

```bash
npm run build && npm run examples -- 01
```

In an app, `invoke` comes from `@tauri-apps/api/core` and the command is your copy of
[`rust/exponential_request.rs`](../../rust/exponential_request.rs). Here a stand-in of that command
([`_mock/tauri.ts`](../_mock/tauri.ts)) applies the same rules and forwards to the mock site.
