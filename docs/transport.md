# The command versus fetch in the web view (deep dive)

**What this is.** The three ways a Tauri web view can reach Exponential, what each can and cannot do, and why this
package uses a command. **When to use it.** Deciding whether you need this package at all, or need a second path for
uploads or live events.

Quick example, the web view's own fetch, for public content without any key:

```ts
import { createClient } from '@exponentialcms/client';

const publicClient = createClient({ url: 'https://www.example.com', siteaccess: 'site' }); // the web view's fetch
```

## The options

| | The command (this package) | The web view's `fetch` | Tauri's HTTP plugin from the web view |
|---|---|---|---|
| where the request leaves | Rust | the web view | Rust, but driven from the web view |
| where the key is | OS keyring, read by Rust | in the web view (never do this) | passed from the web view (never do this) |
| CORS on the site | not needed | needed (`AllowedOrigins[]` with the app's origin, `ExposedHeaders[]`) | not needed |
| uploads | no | yes | yes |
| subscriptions (SSE) | no | yes | depends on the plugin's streaming |
| allowed destinations | `SITE_ORIGIN` + `SITE_PATH` only | anything the CSP allows | the plugin's scope |
| READ_ONLY guard before the key | yes | no | no |

## When to use which

- **Content that needs rights** (drafts, restricted sections), or any key: the command.
- **Public content only**: the web view's own client is fine and needs no Rust. You still need CORS on the site.
- **Uploads with a key**: write a separate Rust command that takes a file path the user picked, reads it in Rust and
  sends the multipart request with the key. The request command refuses bodies that are not strings on purpose.
- **Live events with a key**: open the subscription in Rust and emit each event to the web view with
  `app.emit(...)`; listen with `listen()` of `@tauri-apps/api/event` ([offline.md](offline.md) has the pattern).

## What the command cannot do

| Feature | Why | Instead |
|---|---|---|
| file uploads | the argument carries a string body; `tauriFetch` refuses `FormData` and `Blob` | a dedicated Rust upload command |
| `subscribe()` | the command answers once, it does not stream | events from Rust (`app.emit`) |
| `persisted()` with `READ_ONLY` | no text to check | turn `READ_ONLY` off, or send the query text |
| conditional requests (`ETag`) | `etag` is not in `RESPONSE_HEADERS` | add it to your copy |
| cancelling the Rust request | Tauri commands cannot be cancelled | keep `TIMEOUT` short |
