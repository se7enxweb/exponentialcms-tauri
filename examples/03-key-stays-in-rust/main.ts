// The key never reaches the web view: nothing the web view sets as credentials is forwarded, the command adds the key.
import assert from 'node:assert/strict';
import { apiKey, createClient } from '@exponentialcms/client';
import { createTauriClient, tauriFetch } from '@exponentialcms/tauri';
import { mockSite, show } from '../_mock/site.js';
import { commandStandIn, MemoryKeyring } from '../_mock/tauri.js';

const site = mockSite({ operations: { Me: (r) => ({ data: { auth: r.headers.get('authorization') } }) } });

// 1. the request the web view hands to invoke() carries no credentials, even when someone tries
const seen: unknown[] = [];
const recording = commandStandIn({ siteOrigin: 'https://www.example.com' }, new MemoryKeyring('expk_7_rust'), site.fetch);
const spy = tauriFetch(async (name, args) => {
  seen.push(args?.['request']);
  return recording.invoke(name, args);
});
const careless = createClient({ url: 'https://www.example.com', auth: apiKey('expk_9_webview'), headers: { Cookie: 'a=b' }, fetch: spy });
const answer = await careless.request<{ auth: string | null }>('query Me { auth }');
assert.doesNotMatch(JSON.stringify(seen), /expk_9_webview|Cookie|authorization/i);
// 2. the command added the key from the keyring, and only that one
assert.equal(answer.auth, 'Bearer expk_7_rust');
show('the site saw', answer.auth);

// 3. no key stored: the request runs anonymously
const anonymous = commandStandIn({ siteOrigin: 'https://www.example.com' }, new MemoryKeyring(), site.fetch);
const visitor = createTauriClient({ invoke: anonymous.invoke, url: 'https://www.example.com' });
assert.equal((await visitor.request<{ auth: string | null }>('query Me { auth }')).auth, null);

// 4. the template reads the keyring once per run and keeps the key in managed state
const keyring = new MemoryKeyring('expk_1_once');
const cached = commandStandIn({ siteOrigin: 'https://www.example.com' }, keyring, site.fetch);
const app = createTauriClient({ invoke: cached.invoke, url: 'https://www.example.com' });
await app.request('query Me { auth }');
await app.request('query Me { auth }');
assert.equal(keyring.reads, 1);
