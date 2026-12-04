// The answer headers the command returns: cache tags, schema hash, request id, rate limit. Nothing else (no cookies).
import assert from 'node:assert/strict';
import { createTauriClient } from '@exponentialcms/tauri';
import { mockSite, show } from '../_mock/site.js';
import { commandStandIn, MemoryKeyring } from '../_mock/tauri.js';

const site = mockSite({
  schemaHash: '19deb36636de',
  operations: {
    Page: () => ({
      data: { node: { name: 'News' } },
      cacheTags: ['ez-all', 'c312', 'l868', 'pl556'],
      headers: { 'X-RateLimit-Limit': '600', 'X-RateLimit-Remaining': '599', 'X-RateLimit-Reset': '60', 'Set-Cookie': 'session=1', 'X-Debug': 'secret' },
    }),
  },
});
const command = commandStandIn({ siteOrigin: 'https://www.example.com' }, new MemoryKeyring('expk_1_x'), site.fetch);
const client = createTauriClient({ invoke: command.invoke, url: 'https://www.example.com' });

const result = await client.execute<{ node: { name: string } }>('query Page { node(id: 868) { name } }');
show(result.cacheTags, result.schemaHash, result.rateLimit);
assert.deepEqual(result.cacheTags, ['ez-all', 'c312', 'l868', 'pl556']);
assert.equal(result.schemaHash, '19deb36636de');
assert.match(result.requestId ?? '', /^[0-9a-f]{16}$/);
assert.deepEqual(result.rateLimit, { limit: 600, remaining: 599, resetSeconds: 60 });

// the command returned only the headers the client reads
const answer = (await command.invoke('exponential_request', {
  request: { method: 'POST', url: 'https://www.example.com/api/graphql', headers: { 'content-type': 'application/json' }, body: '{"query":"query Page { a }"}' },
})) as { headers: Record<string, string> };
assert.equal(answer.headers['set-cookie'], undefined);
assert.equal(answer.headers['x-debug'], undefined);
