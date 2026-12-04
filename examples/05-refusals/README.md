# 05: What is refused, and where

**Shows:** the refusals of `tauriFetch` (uploads, subscriptions, malformed command answers, no body for 204/205/304)
and of the command template (origin, path, method, header size, calling webview).

```bash
npm run build && npm run examples -- 05
```

| Refused | Where | Message contains |
|---|---|---|
| a `FormData`/`Blob` body (file upload) | `tauriFetch`, before `invoke` | `string body only` |
| `Accept: text/event-stream` (a subscription) | `tauriFetch`, before `invoke` | `event streams` |
| an answer that is not `{ status, headers, body }` | `tauriFetch`, after `invoke` | `returned no { status, headers, body }` |
| another scheme, host or port | the command (every refusal of the command: a 403 with the code `COMMAND_REFUSED`, never retried) | `origin is not allowed` |
| another path | the command | `only the GraphQL end point` |
| a method other than GET and POST | the command | `only GET and POST` |
| a header value over 1024 bytes or with control characters | the command | the header name |
| a webview or page not on the lists | the command | `may not call the command` |
