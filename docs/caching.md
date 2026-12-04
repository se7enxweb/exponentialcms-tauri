# Caching

**What this is.** How caching works for a desktop app through the command: what the site caches, what you can cache,
and how to drop stale entries. **When to use it.** Making the app fast, or working offline.

Quick example: `execute()` gives you the tags to store with each answer.

```ts
const result = await client.execute<{ node: { name: string } | null }>('{ node(urlAlias: "about") { name } }');
localStorage.setItem('about', JSON.stringify({ data: result.data, tags: result.cacheTags }));
```

## What passes through

The template returns `x-exponential-cache-tags`, `x-graphql-cache`, `x-graphql-schema` and `x-request-id`, so
`ClientResult.cacheTags`, `cacheState`, `schemaHash` and `requestId` work as with a direct client. No CORS is
involved: Rust makes the request.

## Layers

| Layer | Where | Notes |
|---|---|---|
| the site's response cache | the CMS | persisted queries only; refused through the command while `READ_ONLY` is on |
| the HTTP client's connection pool | Rust (`OnceLock`) | not a cache of answers; saves TLS handshakes |
| your cache | web view storage or a Rust store | keyed by your names, tagged with `cacheTags` |

The package caches nothing itself.

## Dropping stale entries

A desktop app has no public URL, so it cannot receive webhooks. Choose:

- a lifetime per entry (minutes for news, hours for structure), refreshed when the window gains focus;
- events from Rust (a subscription opened in Rust, emitted to the web view): [offline.md](offline.md);
- `schemaHash`: when it changes, drop everything (the site's classes changed).

## Persisted queries

Through the command, `persisted()` sends no query text, and `READ_ONLY` refuses what it cannot check. Either send the
query text (`request`), or switch `READ_ONLY` off together with a read-only key, accepting that the command then
cannot stop a mutation by itself (the key's scope still does).
