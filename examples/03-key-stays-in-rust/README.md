# 03: The key stays in Rust

**Shows:** what `tauriFetch` strips (`Authorization`, `Proxy-Authorization`, `Cookie`, `Last-Event-ID`), that the
command adds the key from the keyring, anonymous requests without a stored key, and that the template reads the
keyring once per run.

```bash
npm run build && npm run examples -- 03
```

The web view never sees the key, but anything that runs in an allowed webview can still **use** it by calling the
command. Give the app a read-only key and keep `READ_ONLY` on (example 04).
