# Troubleshooting

**What this is.** Symptoms, causes and fixes for a Tauri app using this package. **When to use it.** Something fails
and the message alone does not say why.

Quick example, the first check: who does the app read as, and from where?

```ts
const who = await client.execute<{ siteaccess: { name: string }; currentUser: { signedInBy: string } }>(
  '{ siteaccess { name } currentUser { signedInBy } }',
);
console.log(who.data, who.requestId);
```

| Symptom | Cause | Fix |
|---|---|---|
| `invoke` fails: command not found | the command is not in `generate_handler!` | register it in `lib.rs` |
| `invoke` fails: the command is not allowed | no capability grants `allow-exponential-request` to this window | add it to the window's capability; declare the command in `build.rs` |
| `this webview may not call the command` | the window's label is not in `ALLOWED_WEBVIEWS` | add the label |
| `this page may not call the command` | the page's origin (often a dev server) is not in `ALLOWED_APP_ORIGINS` | add it for debug builds only |
| `this origin is not allowed` | the client's `url` differs from `SITE_ORIGIN` in scheme, host or port (`www.` included) | make them equal |
| `only the GraphQL end point is allowed` | the client's `url` has another path | use the site address or `/api/graphql` |
| `this app may only read (READ_ONLY)` | a mutation, or `persisted()` | expected for a read-only app; see [the-command.md](the-command.md) |
| `takes a string body only` | a file in the variables | uploads need their own Rust command ([transport.md](transport.md)) |
| `subscriptions ... are not supported` | `client.subscribe()` | events from Rust ([offline.md](offline.md)) |
| `currentUser.signedInBy` is `anonymous` | no key stored under `KEYRING_SERVICE`/`KEYRING_USER` | store one ([key-storage.md](key-storage.md)) |
| a new key is not used | the running command still holds the old one in managed state | update the state in your save command, or restart |
| `the key cannot be read from the keyring` / `the keyring cannot be opened` | the OS keyring did not answer (Linux without a secret service, a locked keychain) | start the secret service; unlock the keychain |
| `the request timed out` | the site took longer than `TIMEOUT` | check the site; raise `TIMEOUT` with care |
| `the answer is too large` | over `MAX_RESPONSE_BYTES` | paginate; raise the limit with care |
| `returned no { status, headers, body }` | `command` names a different command | check the `command` option |
| a refusal is retried | your command words its transport errors differently, or a refusal uses a transport message | keep the template's three messages for transport errors only, or pass `transientErrors` |
| `ExponentialHttpError` 301/302 | the site redirects (`http` to `https`, `www`) and the command does not follow | use the final address in `SITE_ORIGIN` and `url` |
| `cacheTags` empty | the site has `CacheTags=disabled`, or your copy dropped the header | check `RESPONSE_HEADERS` |

When asking for help, include the command's message, the client's `kind`, `status` and `requestId`, your Tauri
version and platform, and the constants of your copy (never the key).
