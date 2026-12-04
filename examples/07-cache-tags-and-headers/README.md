# 07: Cache tags and answer headers

**Shows:** `execute()` through the command: `cacheTags`, `schemaHash`, `requestId`, `rateLimit` arrive as with a
direct client, because the template returns exactly the headers the client reads.

```bash
npm run build && npm run examples -- 07
```

Returned: `content-type`, `retry-after`, `request-shield-challenge`, `x-exponential-cache-tags`, `x-graphql-cache`,
`x-graphql-schema`, `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset`, `x-request-id`. Everything
else, `Set-Cookie` included, is dropped. No CORS is needed: the request leaves from Rust, not from the web view.
