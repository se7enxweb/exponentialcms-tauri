// What is refused, and where: uploads and subscriptions in TypeScript, origin, path and headers in the command,
// broken answers in tauriFetch.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { createTauriClient, tauriFetch } from '@exponentialcms/tauri';
import { mockSite, show } from '../_mock/site.js';
import { commandStandIn, MemoryKeyring } from '../_mock/tauri.js';

const site = mockSite({ operations: { Read: () => ({ data: { ok: true } }) } });
const command = commandStandIn({ siteOrigin: 'https://www.example.com' }, new MemoryKeyring(), site.fetch);
const fetch = tauriFetch(command.invoke);

// in TypeScript, before invoke(): a body that is not a string (an upload) and an event stream (a subscription)
await assert.rejects(fetch('https://www.example.com/api/graphql', { method: 'POST', body: new FormData() }), /string body only/);
await assert.rejects(fetch('https://www.example.com/api/graphql', { method: 'POST', headers: { Accept: 'text/event-stream' }, body: '{}' }), /event streams/);
const client = createTauriClient({ invoke: command.invoke, url: 'https://www.example.com', retry: false });
await assert.rejects(async () => {
  for await (const event of client.subscribe('subscription { contentEvents { id } }')) return event;
  return undefined;
});

// in the command: another origin, another path, a header value it may not hold
const wrongHost = createTauriClient({ invoke: command.invoke, url: 'https://cms.example.com', retry: false });
await assert.rejects(wrongHost.request('query Read { ok }'), /origin is not allowed/);
await assert.rejects(fetch('https://www.example.com/api/v2/content', { method: 'GET' }), /only the GraphQL end point/);
await assert.rejects(fetch('https://www.example.com/api/graphql?query=%7Bok%7D', { method: 'GET', headers: { 'X-Siteaccess': 'x'.repeat(2000) } }), /longer than 1024/);
await assert.rejects(fetch('https://www.example.com/api/graphql?query=%7Bok%7D', { method: 'DELETE' }), /only GET and POST/);

// a webview or page the command does not answer
const popup = commandStandIn({ siteOrigin: 'https://www.example.com' }, new MemoryKeyring(), site.fetch, { label: 'popup', url: 'tauri://localhost/' });
await assert.rejects(tauriFetch(popup.invoke)('https://www.example.com/api/graphql?query=%7Bok%7D', {}), /this webview may not call/);

// in tauriFetch: an answer that is not { status, headers, body }
await assert.rejects(tauriFetch(async () => ({ ok: true }))('https://www.example.com/api/graphql', {}), /returned no \{ status, headers, body \}/);
await assert.rejects(tauriFetch(async () => ({ status: 102, headers: {}, body: '' }))('https://x', {}), TypeError);
// 204, 205 and 304 get no body
assert.equal(await (await tauriFetch(async () => ({ status: 204, headers: {}, body: 'ignored' }))('https://x', {})).text(), '');

// the same client with createClient: refused uploads surface as network errors of the client
const own = createClient({ url: 'https://www.example.com', fetch, retry: false });
const upload = await own.request('mutation ($f: Upload!) { uploadImage(parentId: 2, file: $f) { status } }', { f: new Blob(['x']) }).catch((e: unknown) => e);
show(String(upload));
assert.match(String(upload), /string body only/);
