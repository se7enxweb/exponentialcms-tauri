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

A refusal rejects `invoke()`. `tauriFetch` answers it as a 403 with a GraphQL error whose code is `COMMAND_REFUSED`,
so the client reports an `ExponentialGraphQLError` with the command's message, once: the example checks that the
command is called a single time with the default retries.
