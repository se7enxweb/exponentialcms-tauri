# Documentation of @exponentialcms/tauri

**What this is.** The map of every page about `@exponentialcms/tauri`, the Tauri integration that keeps the API key in
Rust, with reading paths for each kind of reader. **When to use it.** Start here.

Quick example:

```ts
import { createTauriClient } from '@exponentialcms/tauri';
import { invoke } from '@tauri-apps/api/core';

const client = createTauriClient({ invoke, url: 'https://www.example.com', siteaccess: 'site' });
```

## Start here

| You are | Read, in this order |
|---|---|
| **new to Tauri apps with Exponential** | [getting-started.md](getting-started.md), [guide.md](guide.md), [examples 01 to 03](../examples/README.md), [glossary.md](glossary.md) |
| **a framework developer** (React, Vue, Svelte in Tauri) | [rendering-ssr-ssg-edge.md](rendering-ssr-ssg-edge.md), [transport.md](transport.md), [caching.md](caching.md), [offline.md](offline.md), [testing.md](testing.md) |
| **ops / security review** | [security.md](security.md), [the-command.md](the-command.md), [ipc-and-capabilities.md](ipc-and-capabilities.md), [key-storage.md](key-storage.md), [troubleshooting.md](troubleshooting.md) |
| **a maintainer** | [maintainers.md](maintainers.md), [api-reference.md](api-reference.md), [upgrading.md](upgrading.md) |

## All pages

| Page | What it covers |
|---|---|
| [getting-started.md](getting-started.md) | from a Tauri 2 app to a first query, step by step |
| [installation.md](installation.md) | package managers, what is installed, compatibility, Rust crates |
| [configuration.md](configuration.md) | every TypeScript option and every constant of the template |
| [guide.md](guide.md) | the one-page tour |
| [the-command.md](the-command.md) | the Rust template: checks, READ_ONLY, the key, changing it safely |
| [ipc-and-capabilities.md](ipc-and-capabilities.md) | invoke, registration, permissions, windows |
| [key-storage.md](key-storage.md) | the keyring, storing, rotating, removing the key |
| [transport.md](transport.md) | the command versus the web view's fetch and the HTTP plugin |
| [offline.md](offline.md) | caching for offline use, events from Rust |
| [authentication.md](authentication.md) | who requests run as |
| [errors-and-retries.md](errors-and-retries.md) | every failure and message |
| [caching.md](caching.md) | what passes through, cache layers |
| [rendering-ssr-ssg-edge.md](rendering-ssr-ssg-edge.md) | SSR, SSG and edge in a desktop app |
| [i18n.md](i18n.md) | languages |
| [testing.md](testing.md) | fake invoke, the command stand-in |
| [security.md](security.md) | the threat model and defenses |
| [performance.md](performance.md) | costs and tips |
| [troubleshooting.md](troubleshooting.md), [faq.md](faq.md) | help |
| [api-reference.md](api-reference.md) | every export, generated from TSDoc |
| [exponential-background.md](exponential-background.md) | the server: end point, keys, siteaccesses, content model, cache tags, events |
| [glossary.md](glossary.md), [upgrading.md](upgrading.md), [maintainers.md](maintainers.md) | terms, policy, development |
