# Performance

**What this is.** What a request through the command costs, and how to keep an app fast. **When to use it.** The app
feels slow, or you plan a content-heavy screen.

Quick example, run independent queries in parallel (the command handles them concurrently):

```ts
const [page, menu] = await Promise.all([
  client.request('{ node(urlAlias: "about") { name } }'),
  client.request('{ children(parentId: 2) { nodes { name url } } }'),
]);
```

## Where the time goes

| Step | Cost |
|---|---|
| `invoke` (JSON serialization web view to Rust and back) | small; grows with the body and the answer |
| the template's checks | negligible |
| the first keyring read of a run | one OS call on a blocking thread; later requests read memory |
| the HTTP request | the network and the site; connections and TLS sessions are reused (`OnceLock` client) |
| answer size limit | `MAX_RESPONSE_BYTES` (8 MiB); an answer is read fully before it is returned |

## Tips

- **One query per screen**, with aliases and fragments, rather than many small ones.
- **Ask only for what you show**; leave out `totalCount` unless you show it.
- **Small pages** (`limit`, `first`): large answers cost serialization twice (Rust to JSON, JSON to the web view).
- **Image variations** by alias, the sizes you display.
- **Cache** with `cacheTags` and refresh on focus ([caching.md](caching.md)).
- **Rate limits** are counted per key: the whole app shares the key's budget (600 per minute by default for a key).

## Streaming

The command reads the whole answer before returning it; very large answers wait for the last byte. Prefer pagination.
