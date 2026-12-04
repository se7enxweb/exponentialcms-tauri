import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@exponentialcms/client';
import { createTauriClient, tauriFetch, type InvokeLike, type TauriRequest } from '../src/index.js';

function fakeInvoke(answer: (request: TauriRequest) => unknown) {
  const calls: { command: string; request: TauriRequest }[] = [];
  const invoke: InvokeLike = async (command, args) => {
    const request = args?.['request'] as TauriRequest;
    calls.push({ command, request });
    return answer(request);
  };
  return { invoke, calls };
}

const ok = (body: unknown, headers: Record<string, string> = {}) => ({ status: 200, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('the fetch sends method, url, headers and body through the command and builds a Response', async () => {
  const { invoke, calls } = fakeInvoke(() => ok({ data: { a: 1 } }, { 'X-Exponential-Cache-Tags': 'ez-all,l2' }));
  const fetch = tauriFetch(invoke, { command: 'cms_request' });
  const response = await fetch('https://www.example.com/api/graphql', { method: 'post', headers: { 'Content-Type': 'application/json', 'X-Siteaccess': 'site' }, body: '{"query":"{a}"}' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { data: { a: 1 } });
  assert.equal(response.headers.get('x-exponential-cache-tags'), 'ez-all,l2');
  assert.equal(calls[0]?.command, 'cms_request');
  assert.deepEqual(calls[0]?.request, { method: 'POST', url: 'https://www.example.com/api/graphql', headers: { 'content-type': 'application/json', 'x-siteaccess': 'site' }, body: '{"query":"{a}"}' });
});

test('Authorization, Proxy-Authorization and Cookie set by the web view are stripped, none is added', async () => {
  const { invoke, calls } = fakeInvoke(() => ok({ data: {} }));
  const fetch = tauriFetch(invoke);
  await fetch('https://www.example.com/api/graphql', { method: 'GET', headers: [['Authorization', 'Bearer expk_1_x'], ['proxy-authorization', 'Basic x'], ['Cookie', 'a=b'], ['Accept', 'application/json']] });
  assert.equal(calls[0]?.command, 'exponential_request');
  assert.deepEqual(calls[0]?.request.headers, { accept: 'application/json' });
  assert.equal(calls[0]?.request.body, null);
  // a client with an API key on the web view side would still not leak it
  const keyed = createClient({ url: 'https://www.example.com', auth: { headers: () => ({ Authorization: 'Bearer expk_1_secret' }) }, fetch, retry: false });
  await keyed.request('{ a }');
  assert.doesNotMatch(JSON.stringify(calls[1]), /secret/);
});

test('bodies other than strings and broken answers are refused', async () => {
  const { invoke } = fakeInvoke(() => ({ status: 200, headers: {}, body: 1 }));
  const fetch = tauriFetch(invoke);
  await assert.rejects(fetch('https://x/api/graphql', { method: 'POST', body: new FormData() }), /string body/);
  await assert.rejects(fetch('https://x/api/graphql', { method: 'POST', body: '{}' }), /returned no/);
  for (const answer of [null, 'x', { status: 99, headers: {}, body: '' }, { status: 200, headers: { a: 1 }, body: '' }, { status: 200.5, headers: {}, body: '' }]) {
    await assert.rejects(tauriFetch(async () => answer)('https://x', {}), TypeError);
  }
  await assert.rejects(tauriFetch(async () => Promise.reject('denied'))('https://x', {}), /denied/);
});

test('204 answers have no body, and an abort rejects at once', async () => {
  const fetch = tauriFetch(async () => ({ status: 204, headers: {}, body: '' }));
  assert.equal((await fetch('https://x', {})).status, 204);
  const pending = tauriFetch(() => new Promise(() => undefined));
  const controller = new AbortController();
  const request = pending('https://x', { signal: controller.signal });
  controller.abort();
  await assert.rejects(request, { name: 'AbortError' });
  await assert.rejects(pending('https://x', { signal: controller.signal }), { name: 'AbortError' });
  const late = tauriFetch(async () => ok({}));
  assert.equal((await late('https://x', { signal: new AbortController().signal })).status, 200);
  await assert.rejects(tauriFetch(async () => Promise.reject(new Error('gone')))('https://x', { signal: new AbortController().signal }), /gone/);
});

test('createTauriClient reads through the command, anonymously on the web view side', async () => {
  const { invoke, calls } = fakeInvoke(() => ok({ data: { node: { name: 'About' } } }, { 'X-Exponential-Cache-Tags': 'ez-all' }));
  const client = createTauriClient({ invoke, url: 'https://www.example.com', siteaccess: 'site', command: 'cms' });
  const result = await client.execute<{ node: { name: string } }>('query ($a: String) { node(urlAlias: $a) { name } }', { a: 'about' });
  assert.equal(result.data.node.name, 'About');
  assert.deepEqual(result.cacheTags, ['ez-all']);
  assert.equal(calls[0]?.command, 'cms');
  assert.equal(calls[0]?.request.url, 'https://www.example.com/api/graphql');
  assert.equal(calls[0]?.request.headers['x-siteaccess'], 'site');
  assert.equal(calls[0]?.request.headers['authorization'], undefined);
  assert.deepEqual(JSON.parse(calls[0]?.request.body ?? '{}').variables, { a: 'about' });
  const plain = createTauriClient({ invoke, url: 'https://www.example.com' });
  await plain.request('{ a }');
  assert.equal(calls[1]?.command, 'exponential_request');
});

test('subscriptions are refused and Last-Event-ID is never forwarded', async () => {
  const { invoke, calls } = fakeInvoke(() => ok({ data: {} }));
  const fetch = tauriFetch(invoke);
  await assert.rejects(fetch('https://x/api/graphql', { method: 'POST', headers: { Accept: 'text/event-stream', 'Last-Event-ID': '7' }, body: '{}' }), /subscriptions .* are not supported/);
  assert.equal(calls.length, 0);
  await fetch('https://x/api/graphql', { method: 'POST', headers: { Accept: 'application/json', 'Last-Event-ID': '7' }, body: '{}' });
  assert.deepEqual(calls[0]?.request.headers, { accept: 'application/json' });
  const client = createTauriClient({ invoke, url: 'https://x', retry: false });
  const events = client.subscribe('subscription { contentEvent { id } }');
  await assert.rejects(
    (async () => {
      for await (const event of events) return event;
      return undefined;
    })(),
    (error: unknown) => /not supported/.test(String((error as { cause?: unknown }).cause)),
  );
  assert.equal(calls.length, 1, 'the subscription never reached the command');
});
