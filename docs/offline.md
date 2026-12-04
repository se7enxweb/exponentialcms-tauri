# Offline and live updates (deep dive)

**What this is.** How a Tauri app keeps working without a network, keeps its content fresh, and hears about changes,
with this package. **When to use it.** Desktop apps that are opened on trains, planes and flaky Wi-Fi.

Quick example, read through a small cache that falls back to the last answer:

```ts
import { ExponentialError } from '@exponentialcms/client';

const memory = new Map<string, unknown>();
async function readCached<T>(key: string, query: string, variables?: Record<string, unknown>): Promise<T> {
  try {
    const data = await client.request<T>(query, variables);
    memory.set(key, data);
    return data;
  } catch (error) {
    if (error instanceof ExponentialError && error.kind === 'network' && memory.has(key)) return memory.get(key) as T;
    throw error;
  }
}
```

## What this package does offline

Nothing special: it caches nothing. When the site cannot be reached, the command answers `Err("exponential: the site
cannot be reached")` (or `the request timed out`), `invoke` rejects, and the client reports an
`ExponentialNetworkError`. For queries the client retries (3 attempts by default) before it gives up.

## A persistent cache

Keep answers where they survive a restart:

| Store | Where | Fits |
|---|---|---|
| `localStorage` / IndexedDB | the web view | small to medium content, per window origin |
| a file through a Rust command | the app's data directory | large content, shared by windows |
| SQLite (a Tauri SQL plugin) | the app's data directory | structured content, search |

Store each answer with its `cacheTags` (from `execute()`), so you can drop exactly what changed later.

```ts
async function remember(key: string, query: string): Promise<void> {
  const result = await client.execute(query);
  localStorage.setItem(key, JSON.stringify({ data: result.data, tags: result.cacheTags, at: Date.now() }));
}
```

## Hearing about changes

The request command answers once and cannot stream, so `subscribe()` does not work through it. Two patterns:

1. **Poll**: re-run the page queries every few minutes when the window has focus. Cheap with persisted queries
   (with `READ_ONLY` off) or small queries.
2. **Events from Rust**: open the subscription in Rust (the key is there anyway), and emit each event to the web view:

```ts
import { listen } from '@tauri-apps/api/event';

const stop = await listen<{ tags: string[] }>('exponential-changed', (event) => {
  for (const key of Object.keys(localStorage)) {
    const entry = JSON.parse(localStorage.getItem(key) ?? '{}') as { tags?: string[] };
    if (entry.tags?.some((tag) => event.payload.tags.includes(tag))) localStorage.removeItem(key);
  }
});
```

The Rust side reads `/api/graphql/subscribe` as Server-Sent Events, turns each event into tags (the rules of
`tagsForEvent` of `@exponentialcms/client`: `c<object>`, `l<node>`, `pl<parent>`), and calls `app.emit`. This Rust
code is not part of the template; it needs a key with `graphql:read` and a signed-in subscription
(`AnonymousSubscriptions` is off by default on the server).

## Going back online

- Retry failed reads when the browser fires `online`, or when the window regains focus.
- Do not queue mutations blindly: a mutation that timed out may have run. Re-read before you write again.
