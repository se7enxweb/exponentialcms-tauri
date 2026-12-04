# Testing

**What this is.** How to test web view code that uses this package without Tauri, Rust or a site: a fake `invoke`,
the command stand-in of the examples, and what only a test in your app can cover. **When to use it.** Unit tests and
CI of a Tauri front end.

Quick example, a typed fake `invoke`:

```ts
import { createTauriClient, type InvokeLike, type TauriRequest, type TauriResponse } from '@exponentialcms/tauri';

const calls: TauriRequest[] = [];
const invoke: InvokeLike = async (_command, args) => {
  calls.push(args?.['request'] as TauriRequest);
  const answer: TauriResponse = { status: 200, headers: { 'content-type': 'application/json' }, body: '{"data":{"ok":true}}' };
  return answer;
};
const client = createTauriClient({ invoke, url: 'https://www.example.com' });
await client.request('{ ok }');
// calls[0].method === 'POST', calls[0].headers has no 'authorization'
```

## Three levels

| Level | What it tests | Tool |
|---|---|---|
| your components | rendering, states, errors | a fake `invoke` (above) |
| your use of the command's rules | that your queries pass `READ_ONLY`, that your `url` matches `SITE_ORIGIN` | the stand-in `examples/_mock/tauri.ts` with the mock site `examples/_mock/site.ts` |
| your copy of the Rust command | the real checks, the keyring, TLS | `cargo test`, and one run of the app against a test site |

## The stand-in of the command

`examples/_mock/tauri.ts` (part of the examples, not of the package; copy it) models the template: calling webview
and page, origin, path, method, `READ_ONLY`, the header allow-list, the limits, a keyring (`MemoryKeyring`) read once,
and the answer headers it returns. It forwards to any fetch, usually `examples/_mock/site.ts`. It records the
forwarded requests with their headers, `Authorization` included, so a test can check what the site would see.

```ts
import { createTauriClient } from '@exponentialcms/tauri';
import { mockSite } from '../examples/_mock/site.js';
import { commandStandIn, MemoryKeyring } from '../examples/_mock/tauri.js';

const site = mockSite({ operations: { Q: () => ({ data: { ok: true } }) } });
const command = commandStandIn({ siteOrigin: 'https://www.example.com' }, new MemoryKeyring('expk_1_test'), site.fetch);
const client = createTauriClient({ invoke: command.invoke, url: 'https://www.example.com', retry: false });
await client.request('query Q { ok }');
// command.forwarded[0].headers.authorization === 'Bearer expk_1_test'
```

Keep the stand-in in step with your copy of the template when you change its constants.

## Things to test

- a mutation is refused when the app is read-only, and your UI says so;
- an origin mismatch fails loudly in development (wrong `url`);
- network errors show the last good content ([offline.md](offline.md));
- aborting on navigation does not leave spinners behind;
- the key never appears in any `TauriRequest` (assert `headers.authorization === undefined`).

## Limits of the stand-in

It does not check Tauri capabilities, does not run Rust, and its keyring never fails unless you make it. A test of the
real command belongs in your app's Rust tests.
