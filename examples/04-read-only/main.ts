// READ_ONLY (the template's default): only query documents pass; mutations and persisted queries are refused before
// the key is added. A refusal reaches the client as a failed fetch (kind "network").
import assert from 'node:assert/strict';
import { ExponentialNetworkError } from '@exponentialcms/client';
import { createTauriClient } from '@exponentialcms/tauri';
import { mockSite, show } from '../_mock/site.js';
import { commandStandIn, MemoryKeyring, onlyQueries } from '../_mock/tauri.js';

const site = mockSite({
  operations: {
    Read: () => ({ data: { ok: true } }),
    Publish: () => ({ data: { publishDraft: { status: 'PUBLISHED' } } }),
    articles: () => ({ data: { children: { nodes: [] } } }),
  },
});
const command = commandStandIn({ siteOrigin: 'https://www.example.com' }, new MemoryKeyring('expk_1_read'), site.fetch);
const client = createTauriClient({ invoke: command.invoke, url: 'https://www.example.com', retry: false });

assert.deepEqual(await client.request('query Read { ok }'), { ok: true });

const refused = await client.request('mutation Publish { publishDraft(id: 1, version: 2) { status } }').catch((e: unknown) => e);
assert.ok(refused instanceof ExponentialNetworkError);
assert.match(refused.message, /may only read/);
show(refused.message);

// a persisted query sends no text the command could check: refused while READ_ONLY is on
await assert.rejects(client.persisted('articles'), /without its query text/);
assert.equal(site.requests.length, 1, 'only the query reached the site');

// with READ_ONLY off (and a key that may write) mutations pass
const writer = commandStandIn({ siteOrigin: 'https://www.example.com', readOnly: false }, new MemoryKeyring('expk_2_write'), site.fetch);
const editor = createTauriClient({ invoke: writer.invoke, url: 'https://www.example.com' });
assert.deepEqual(await editor.request('mutation Publish { publishDraft(id: 1, version: 2) { status } }'), { publishDraft: { status: 'PUBLISHED' } });

// the check is conservative: the word anywhere outside braces, strings and comments refuses the document
assert.equal(onlyQueries('query Q { a(text: "mutation") } # mutation'), true);
assert.equal(onlyQueries('query mutation { a }'), false);
