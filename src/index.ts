/**
 * @exponentialcms/tauri: Exponential in Tauri apps with the API key kept on the Rust side. The web view's client
 * sends every request through a Tauri command (a template ships in rust/exponential_request.rs); the command adds the
 * key from the OS keyring and talks to the site. The web view never sees the key.
 *
 *   import { invoke } from '@tauri-apps/api/core';
 *   import { createTauriClient } from '@exponentialcms/tauri';
 *   const client = createTauriClient({ invoke, url: 'https://www.example.com', siteaccess: 'site' });
 *   const { node } = await client.request('{ node(urlAlias: "about") { name } }');
 *
 * Tauri's own types are not imported: invoke is typed structurally, so this package never installs @tauri-apps/*.
 */

import { anonymous, createClient, type ClientOptions, type ExponentialClient, type FetchLike } from '@exponentialcms/client';

/** The part of Tauri's invoke() this package calls (invoke of @tauri-apps/api/core fits). */
export type InvokeLike = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

/** What the command receives as its `request` argument. */
export interface TauriRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string | null;
}

/** What the command returns. */
export interface TauriResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export interface TauriFetchOptions {
  /** The name of the Tauri command. Default: exponential_request. */
  command?: string;
}

/** Headers the web view may never set: the Rust side owns credentials. */
const STRIPPED = new Set(['authorization', 'proxy-authorization', 'cookie', 'last-event-id']);

function abortError(): Error {
  return typeof DOMException === 'function' ? new DOMException('The request was aborted', 'AbortError') : Object.assign(new Error('The request was aborted'), { name: 'AbortError' });
}

function isTauriResponse(value: unknown): value is TauriResponse {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v['status'] === 'number' &&
    Number.isInteger(v['status']) &&
    v['status'] >= 200 &&
    v['status'] <= 599 &&
    typeof v['body'] === 'string' &&
    typeof v['headers'] === 'object' &&
    v['headers'] !== null &&
    Object.values(v['headers']).every((h) => typeof h === 'string')
  );
}

/**
 * A fetch for the client that sends method, URL, headers and body through invoke(command, { request }) and turns the
 * command's answer into a Response. It never adds an Authorization header, and drops any Authorization, Proxy-
 * Authorization or Cookie header the web view tried to set: the key is added on the Rust side. A body must be a
 * string (file uploads are not supported through the command), and subscriptions (an event stream) are refused: the
 * command answers once, it does not stream.
 *
 *   const client = createClient({ url, fetch: tauriFetch(invoke, { command: 'exponential_request' }) });
 */
export function tauriFetch(invoke: InvokeLike, options: TauriFetchOptions = {}): FetchLike {
  const command = options.command ?? 'exponential_request';
  return async (input, init) => {
    const signal = init.signal ?? undefined;
    if (signal?.aborted) throw abortError();
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, name) => {
      if (!STRIPPED.has(name.toLowerCase())) headers[name] = value;
    });
    if (/text\/event-stream/i.test(headers['accept'] ?? '')) {
      throw new TypeError('exponential: subscriptions (event streams) are not supported through the Tauri command');
    }
    let body: string | null = null;
    if (init.body !== undefined && init.body !== null) {
      if (typeof init.body !== 'string') {
        throw new TypeError('exponential: the Tauri command takes a string body only (file uploads are not supported)');
      }
      body = init.body;
    }
    const request: TauriRequest = { method: (init.method ?? 'GET').toUpperCase(), url: input, headers, body };
    const call = invoke(command, { request });
    const answer: unknown = signal
      ? await new Promise<unknown>((resolve, reject) => {
          const onAbort = () => reject(abortError());
          signal.addEventListener('abort', onAbort, { once: true });
          call.then(
            (value) => (signal.removeEventListener('abort', onAbort), resolve(value)),
            (error: unknown) => (signal.removeEventListener('abort', onAbort), reject(error instanceof Error ? error : new Error(String(error)))),
          );
        })
      : await call.catch((error: unknown) => {
          throw error instanceof Error ? error : new Error(String(error));
        });
    if (!isTauriResponse(answer)) {
      throw new TypeError(`exponential: the command ${command} returned no { status, headers, body }`);
    }
    const nullBody = answer.status === 204 || answer.status === 205 || answer.status === 304;
    return new Response(nullBody ? null : answer.body, { status: answer.status, headers: answer.headers });
  };
}

export interface CreateTauriClientOptions extends Omit<ClientOptions, 'fetch' | 'auth' | 'url'> {
  invoke: InvokeLike;
  /** The site's address; the Rust command must allow the same origin. */
  url: string;
  /** The name of the Tauri command. Default: exponential_request. */
  command?: string;
}

/**
 * A client whose requests go through the Tauri command. It signs in as nobody on the web view's side: the Rust command
 * adds the key, so `auth` cannot be set here.
 *
 *   const client = createTauriClient({ invoke, url: 'https://www.example.com', siteaccess: 'site' });
 */
export function createTauriClient(options: CreateTauriClientOptions): ExponentialClient {
  const { invoke, command, ...rest } = options;
  const fetchOptions: TauriFetchOptions = {};
  if (command !== undefined) fetchOptions.command = command;
  return createClient({ ...rest, auth: anonymous(), fetch: tauriFetch(invoke, fetchOptions) });
}
