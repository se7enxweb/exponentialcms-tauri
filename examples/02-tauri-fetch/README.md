# 02: tauriFetch with a client of your own

**Shows:** `tauriFetch`, `TauriFetchOptions` (`command`), `InvokeLike`.

```bash
npm run build && npm run examples -- 02
```

Use `tauriFetch(invoke, { command })` when you build the client yourself (`createClient({ fetch })`), for example to
add middleware. `createTauriClient` is the same thing with `auth` fixed to anonymous.
