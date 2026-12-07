# FAQ

**What this is.** Short answers to common questions about `@exponentialcms/tauri`. **When to use it.** Before opening
an issue.

Quick example: the whole web view side is one call.

```ts
import { createTauriClient } from '@exponentialcms/tauri';
import { invoke } from '@tauri-apps/api/core';

const client = createTauriClient({ invoke, url: 'https://www.example.com' });
```

**Do I need this package for public content?**
No. A client with the web view's own `fetch` reads what the role *Anonymous* may read, with CORS set up on the site.
Use this package when the app needs a key.

**Why not keep the key in the web view, it is my app?**
Everything in a web view can be read by every script there, including dependencies and injected scripts.

**Why is the Rust file not a crate?**
It is security code you should read and own. A template makes you review it; a dependency would update itself.

**Is the Rust file tested?**
Not by this package's CI. Build and test it in your app. The TypeScript side is tested, and the examples run against a
TypeScript stand-in with the same rules.

**Can the app write content?**
Yes, with `READ_ONLY = false` and a key with `graphql:write`. Only do it when the web view shows no remote content.

**Why does `persisted()` fail?**
With `READ_ONLY` the command cannot check a query it is not sent.

**Are refusals retried?**
No. A refusal of the command reaches the client as a 403 with the code `COMMAND_REFUSED` and is reported at once.
Only the command's transport errors (no answer from the site) are retried.

**Uploads? Subscriptions?**
Not through this command. See [transport.md](transport.md) and [offline.md](offline.md).

**Tauri 1?**
No. Tauri 2 only (capabilities, `@tauri-apps/api/core`).

**Mobile?**
The command works the same in Tauri 2 mobile builds; check the app origins and the keyring crate's support on each
platform.

**Which Exponential versions?**
6.0 and later with the GraphQL API on.

**License?**
MIT, GNU LGPL v2.1 or later, or GNU GPL v2.0 or later, at your choice (see [LICENSING.md](../LICENSING.md)).
