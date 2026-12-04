# Errors and retries

**What this is.** Every way a request through the command can fail, how each failure reaches your code, and what the
client retries. **When to use it.** Writing error handling, or reading an error in a log.

Quick example:

```ts
import { ExponentialError, ExponentialGraphQLError } from '@exponentialcms/client';

try {
  await client.request('{ node(urlAlias: "about") { name } }');
} catch (error) {
  if (error instanceof ExponentialGraphQLError) console.error('the site refused the query', error.codes);
  else if (error instanceof ExponentialError && error.kind === 'network') console.error('the command or the network:', error.message);
  else throw error;
}
```

## Where a failure comes from

| Source | What your code gets | Retried for queries |
|---|---|---|
| the site answered with GraphQL `errors` | `ExponentialGraphQLError` with the server's `codes` | no |
| the site answered 429 | `ExponentialRateLimitError` (`Retry-After` is forwarded) | when short enough |
| the request shield's check | `ExponentialShieldChallengeError` (`request-shield-challenge` is forwarded) | no |
| the site answered 5xx without GraphQL | `ExponentialHttpError` | 502, 503, 504 |
| the command refused (`Err(String)`, any message but the three below) | `ExponentialGraphQLError`, `status` 403, `codes` `['COMMAND_REFUSED']`, the command's message in `message` | no |
| Tauri refused the call (no capability, unknown command) | the same: `COMMAND_REFUSED`, status 403 | no |
| the command reached no answer (`the request timed out`, `the site cannot be reached`, `the answer was cut off`) | `ExponentialNetworkError` | yes |
| `tauriFetch` refused before `invoke` (upload, event stream) | `ExponentialNetworkError` wrapping a `TypeError` | yes, but it fails the same way |
| the command's answer has the wrong shape | `ExponentialNetworkError` wrapping a `TypeError` | yes |
| your signal aborted | `ExponentialAbortError` | no |
| `timeoutMs` passed in the web view | `ExponentialTimeoutError` | yes |

`tauriFetch` sorts the command's errors. The three transport messages of the template
(`TRANSIENT_COMMAND_ERRORS`) mean the site gave no answer: they reach the client as a failed fetch, which it retries
for queries. Every other command error is a refusal, which can only repeat: `tauriFetch` answers it as a 403 with a
GraphQL error whose code is `COMMAND_REFUSED`, so the client reports it once, as an `ExponentialGraphQLError`, and
never retries it, whatever `retry` says. Decide by the code:

```ts
import { ExponentialGraphQLError } from '@exponentialcms/client';
import { COMMAND_REFUSED, createTauriClient } from '@exponentialcms/tauri';

declare const invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown>;
const client = createTauriClient({ invoke, url: 'https://www.example.com' });
try {
  await client.request('mutation { hideContent(nodeId: 2) { status } }');
} catch (error) {
  if (error instanceof ExponentialGraphQLError && error.hasCode(COMMAND_REFUSED)) {
    console.warn('refused by the app:', error.message); // the command's message
  }
}
```

If your command words its transport errors differently, pass them as `transientErrors` (see
[configuration.md](configuration.md)); any message not on that list is a refusal.

## The command's messages

| Message (prefix `exponential:`) | Cause |
|---|---|
| `this webview may not call the command` | label not in `ALLOWED_WEBVIEWS` |
| `this page may not call the command` | page origin not in `ALLOWED_APP_ORIGINS` (a dev server) |
| `the address is too long`, `cannot be parsed` | the client's `url` |
| `this origin is not allowed` | `url` and `SITE_ORIGIN` differ in scheme, host or port |
| `the address may not carry user info or a fragment` | `url` has `user@` or `#` |
| `only the GraphQL end point is allowed` | another path |
| `only GET and POST are allowed` | another method |
| `the request is too large` | body over `MAX_REQUEST_BYTES` |
| `this app may only read (READ_ONLY); mutations and subscriptions are refused` | a mutation with `READ_ONLY` |
| `this app may only read (READ_ONLY); a request without its query text is refused` | `persisted()` with `READ_ONLY` |
| `the header <name> is longer than <n> bytes`, `has a value with characters a header may not hold` | a header from the web view |
| `the keyring cannot be opened`, `the key cannot be read from the keyring` | the OS keyring failed |
| `the stored key is not a valid header value` | a key with a line break |
| `the request timed out`, `the site cannot be reached` | network (retried) |
| `the answer is too large`, `is not UTF-8` | the site's answer (a refusal) |
| `the answer was cut off` | the connection dropped (retried) |

## The TypeScript side's messages

| Message | Cause |
|---|---|
| `the Tauri command takes a string body only (file uploads are not supported)` | a `File`/`Blob` in the variables |
| `subscriptions (event streams) are not supported through the Tauri command` | `subscribe()` |
| `the command <name> returned no { status, headers, body }` | a command that answers something else |
| `The request was aborted` (`AbortError`) | your signal |

## Logging

Log `kind`, `status`, `requestId`, `codes` and, for network errors and refusals (`COMMAND_REFUSED`), `message`. The command's messages never contain
the key or the request, so they are safe to log.
