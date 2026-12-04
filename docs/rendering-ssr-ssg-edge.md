# Rendering in a desktop app (SSR, SSG and edge)

**What this is.** How server rendering, static generation and edge runtimes relate to a Tauri app using this
package. **When to use it.** Porting a web front end into Tauri, or sharing code between a site and an app.

Quick example: in a Tauri app every query runs in the web view at run time, through the command.

```ts
import { createTauriClient } from '@exponentialcms/tauri';
import { invoke } from '@tauri-apps/api/core';

const client = createTauriClient({ invoke, url: 'https://www.example.com', siteaccess: 'site' });
```

## The short version

| Technique | In a Tauri app |
|---|---|
| SSR (pages rendered per request on a server) | not available: Tauri serves the bundled front end as static files; there is no server to render on |
| SSG (pages built ahead of time) | possible for content that ships with the app, built with a key in your build, never in the app |
| edge runtimes | not involved: requests go from the user's machine through Rust to the site |
| client-side rendering | the normal case: query in the web view, through the command |

## Frameworks in Tauri

Tauri apps usually use a framework in SPA or static mode (Vite with React, Vue, Svelte, Solid; Next.js with
`output: 'export'`; SvelteKit with `adapter-static`). In each:

- create the client once, with `createTauriClient`, in a module the components import;
- use the framework's client-side data hooks (for React, `@exponentialcms/react` takes any client, this one too);
- remove server-only code paths (server loaders, route handlers): they do not run in Tauri.

## Sharing code with a web site

Write your queries against an `ExponentialClient`. The site builds its client with `createClient` (and, on its
server, an API key); the app builds it with `createTauriClient`. The query code is the same; only the construction
differs.

```ts
import type { ExponentialClient } from '@exponentialcms/client';

export async function loadArticle(api: ExponentialClient, alias: string): Promise<string | null> {
  const { node } = await api.request<{ node: { name: string } | null }>(
    'query ($alias: String) { node(urlAlias: $alias) { name } }',
    { alias },
  );
  return node?.name ?? null;
}
```

## Content bundled at build time

For an app that must show content before the first network request, query the site in your build (with a build key,
`@exponentialcms/client` directly), write the answers into the front end's assets, and refresh them through the
command at run time.
