// Cancelling: an aborted request rejects at once in the web view; the command finishes in the background.
import assert from 'node:assert/strict';
import { ExponentialAbortError, ExponentialTimeoutError } from '@exponentialcms/client';
import { createTauriClient, tauriFetch, type InvokeLike } from '@exponentialcms/tauri';
import { show } from '../_mock/site.js';

let finished = 0;
// a command that takes 300 ms
const slow: InvokeLike = () =>
  new Promise((resolve) =>
    setTimeout(() => {
      finished++;
      resolve({ status: 200, headers: { 'content-type': 'application/json' }, body: '{"data":{"ok":true}}' });
    }, 300),
  );

// a signal of your own
const client = createTauriClient({ invoke: slow, url: 'https://www.example.com', retry: false });
const controller = new AbortController();
setTimeout(() => controller.abort(), 20);
await assert.rejects(client.request('{ ok }', undefined, { signal: controller.signal }), (e) => e instanceof ExponentialAbortError);

// the client's timeout works the same way
const impatient = createTauriClient({ invoke: slow, url: 'https://www.example.com', retry: false, timeoutMs: 50 });
await assert.rejects(impatient.request('{ ok }'), (e) => e instanceof ExponentialTimeoutError);

// an already aborted signal never calls the command
let calls = 0;
const counted: InvokeLike = async () => {
  calls++;
  return { status: 200, headers: {}, body: '{}' };
};
const aborted = AbortSignal.abort();
await assert.rejects(tauriFetch(counted)('https://x', { signal: aborted }), { name: 'AbortError' });
assert.equal(calls, 0);

await new Promise((resolve) => setTimeout(resolve, 400));
show('commands that finished in the background:', finished);
assert.equal(finished, 2, 'Tauri commands cannot be cancelled');
