# 08: Unit tests with a fake invoke

**Shows:** `InvokeLike`, `TauriRequest`, `TauriResponse` as the types of a fake `invoke` for unit tests of web view
code, without Tauri, Rust or a site.

```bash
npm run build && npm run examples -- 08
```

The fake records each `TauriRequest` (assert the method, the address, the headers, the variables in the body) and
answers a `TauriResponse`. To test the command's rules as well, use the stand-in in
[`_mock/tauri.ts`](../_mock/tauri.ts); to test the real command, run your app's Rust tests.
