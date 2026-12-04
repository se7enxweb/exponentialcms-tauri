// tauriFetch on its own: give a client of your own the command as its transport, with another command name.
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { tauriFetch, type InvokeLike, type TauriFetchOptions } from '@exponentialcms/tauri';
import { mockSite, show } from '../_mock/site.js';
import { commandStandIn, MemoryKeyring } from '../_mock/tauri.js';

const site = mockSite({ operations: { Where: () => ({ data: { siteaccess: { name: 'site' } } }) } });
const command = commandStandIn({ siteOrigin: 'https://www.example.com' }, new MemoryKeyring(), site.fetch);

// the app registered the command under another name: route that name to the stand-in
const invoke: InvokeLike = (name, args) => command.invoke(name === 'cms_request' ? 'exponential_request' : name, args);
const options: TauriFetchOptions = { command: 'cms_request' };

const client = createClient({ url: 'https://www.example.com', fetch: tauriFetch(invoke, options), timeoutMs: 10_000 });
const result = await client.execute<{ siteaccess: { name: string } }>('query Where { siteaccess { name } }');
show(result.data, result.status);
assert.equal(result.data.siteaccess.name, 'site');

// the fetch turns the command's answer into a real Response
const fetch = tauriFetch(async () => ({ status: 200, headers: { 'content-type': 'application/json' }, body: '{"data":{"a":1}}' }));
const response = await fetch('https://www.example.com/api/graphql', { method: 'POST', body: '{"query":"{a}"}' });
assert.ok(response instanceof Response);
assert.deepEqual(await response.json(), { data: { a: 1 } });
