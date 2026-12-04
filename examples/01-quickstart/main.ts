// The web view's client in a Tauri app: requests go through the Rust command, which adds the key.
import assert from 'node:assert/strict';
import { createTauriClient } from '@exponentialcms/tauri';
import { mockSite, show } from '../_mock/site.js';
import { commandStandIn, MemoryKeyring } from '../_mock/tauri.js';

// In the app: import { invoke } from '@tauri-apps/api/core'. Here a stand-in of the Rust command and a mock site.
const site = mockSite({
  operations: {
    About: (request) => ({
      data: { node: { name: 'About us' }, currentUser: { signedInBy: request.headers.get('authorization') ? 'apikey' : 'anonymous' } },
      cacheTags: ['ez-all', 'c58', 'l60'],
    }),
  },
});
const command = commandStandIn({ siteOrigin: 'https://www.example.com' }, new MemoryKeyring('expk_1_secret'), site.fetch);

const client = createTauriClient({ invoke: command.invoke, url: 'https://www.example.com', siteaccess: 'site' });
const data = await client.request<{ node: { name: string } | null; currentUser: { signedInBy: string } }>(
  'query About($alias: String) { node(urlAlias: $alias) { name } currentUser { signedInBy } }',
  { alias: 'about' },
);
show(data);
assert.equal(data.node?.name, 'About us');
assert.equal(data.currentUser.signedInBy, 'apikey', 'the Rust side signed the request in');
assert.equal(command.forwarded[0]?.headers['x-siteaccess'], 'site');
