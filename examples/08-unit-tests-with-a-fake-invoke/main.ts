// Unit tests of web view code without Tauri: a typed fake invoke that records TauriRequest and answers TauriResponse.
import assert from 'node:assert/strict';
import { createTauriClient, type InvokeLike, type TauriRequest, type TauriResponse } from '@exponentialcms/tauri';
import { show } from '../_mock/site.js';

function fakeInvoke(answer: (request: TauriRequest) => TauriResponse): { invoke: InvokeLike; calls: TauriRequest[] } {
  const calls: TauriRequest[] = [];
  const invoke: InvokeLike = async (_command, args) => {
    const request = args?.['request'] as TauriRequest;
    calls.push(request);
    return answer(request);
  };
  return { invoke, calls };
}

const { invoke, calls } = fakeInvoke((request) => ({
  status: 200,
  headers: { 'content-type': 'application/json', 'x-exponential-cache-tags': 'ez-all c58' },
  body: JSON.stringify({ data: { node: { name: `read ${String(JSON.parse(request.body ?? '{}').variables?.alias)}` } } }),
}));
const client = createTauriClient({ invoke, url: 'https://www.example.com', siteaccess: 'site' });
const data = await client.request<{ node: { name: string } }>('query ($alias: String) { node(urlAlias: $alias) { name } }', { alias: 'about' });
show(data, calls[0]);

assert.equal(data.node.name, 'read about');
assert.equal(calls[0]?.method, 'POST');
assert.equal(calls[0]?.url, 'https://www.example.com/api/graphql');
assert.equal(calls[0]?.headers['x-siteaccess'], 'site');
assert.equal(calls[0]?.headers['authorization'], undefined);
