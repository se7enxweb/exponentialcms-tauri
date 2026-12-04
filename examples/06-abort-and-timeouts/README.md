# 06: Aborts and timeouts

**Shows:** `signal` and `timeoutMs` with `createTauriClient`; an already aborted signal never calls `invoke`; the
command keeps running after an abort.

```bash
npm run build && npm run examples -- 06
```

Tauri commands cannot be cancelled. An abort only stops the web view from waiting. The Rust request ends by itself,
at the latest after the template's `TIMEOUT` (30 s). Keep the client's `timeoutMs` at or below `TIMEOUT`.
