# 04: READ_ONLY

**Shows:** the template's `READ_ONLY` switch: queries pass; mutations, subscriptions and requests without their query
text (persisted queries) are refused before the key is added. How a refusal reaches the client.

```bash
npm run build && npm run examples -- 04
```

| Request | `READ_ONLY = true` (default) | `READ_ONLY = false` |
|---|---|---|
| a query (`request`, `execute`) | passes | passes |
| a mutation | refused | passes (the key's policies decide) |
| a persisted query (`persisted`) | refused: no text to check | passes |
| a subscription | refused by the TypeScript side already | refused by the TypeScript side |

A command error rejects `invoke()`. `tauriFetch` turns it into an `Error`, which the client reports as
`ExponentialNetworkError` (`kind: 'network'`), with the command's message in `message`. For queries the client
retries network errors, so pass `retry: false` (or a small `attempts`) when a refusal is expected.
