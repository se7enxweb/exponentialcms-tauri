# Authentication

**What this is.** Who requests run as in a Tauri app with this package, and why `auth` cannot be set in the web view.
**When to use it.** Choosing a key, or explaining why a request ran anonymously.

Quick example: the web view's client is always anonymous on its side; the Rust command signs in.

```ts
import { createTauriClient } from '@exponentialcms/tauri';
import { invoke } from '@tauri-apps/api/core';

const client = createTauriClient({ invoke, url: 'https://www.example.com' });
const { currentUser } = await client.request<{ currentUser: { name: string; signedInBy: string } }>(
  '{ currentUser { name signedInBy } }',
);
// signedInBy: 'apikey' when a key is stored, 'anonymous' when not
```

## Who a request runs as

| Keyring | The site sees | `currentUser.signedInBy` |
|---|---|---|
| a personal API key is stored | `Authorization: Bearer expk_...`, added by Rust | `apikey` |
| no entry | no credentials | `anonymous` |
| the keyring fails | no request (the command refuses) | |

## Why `auth` is not an option

`createTauriClient` sets `auth: anonymous()` and does not accept `auth`. A web view strategy would put credentials in
the web view, which is what this package avoids. `tauriFetch` also strips `Authorization`, `Proxy-Authorization`,
`Cookie` and `Last-Event-ID` from whatever the web view sends, so even `createClient({ auth: apiKey(...), fetch:
tauriFetch(invoke) })` never sends the web view's key (example 03).

## Scopes and policies

- `graphql:read` is enough for every query; the key's owner must hold `content/read` for what the app shows.
- `graphql:write` (with `READ_ONLY = false`) for mutations; each mutation still checks the owner's policies.
- Introspection (reading the schema) is allowed for signed-in requests by default, so code generation from the app's
  key works; prefer running codegen in your build, not in the app.

## OAuth tokens of visitors

The template knows one key per app. For an app where each person signs in with their own account, adapt the command:
keep each person's OAuth token in the keyring (one entry per account) and add it instead of the API key. The web view
still never sees it. This is not part of the template.

## What the key can still be used for

The web view never reads the key, but anything that runs in an allowed webview can call the command and so act with
the key's rights. That is why the template defaults to `READ_ONLY` and why the key should only read: see
[security.md](security.md).
