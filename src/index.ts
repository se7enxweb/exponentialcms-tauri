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

/**
 * The part of Tauri's `invoke()` this package calls: a command name and an argument object in, a promise of the
 * command's answer out. `invoke` of `@tauri-apps/api/core` fits it, and so does any stand-in (tests, the examples), so
 * this package never imports `@tauri-apps/*` itself.
 *
 * @example
 * ```ts
 * import type { InvokeLike } from '@exponentialcms/tauri';
 * import { invoke } from '@tauri-apps/api/core';
 *
 * const real: InvokeLike = invoke;
 * // a stand-in for unit tests, answering like the Rust command
 * const fake: InvokeLike = async () => ({ status: 200, headers: { 'content-type': 'application/json' }, body: '{"data":{}}' });
 * ```
 */
export type InvokeLike = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

/**
 * What the Tauri command receives as its `request` argument: the method in upper case, the full address, the headers
 * the web view may send (lower-case names; never `Authorization`, `Proxy-Authorization`, `Cookie` or `Last-Event-ID`)
 * and the body as a string, or `null` for a `GET`.
 *
 * @example
 * ```ts
 * import type { TauriRequest } from '@exponentialcms/tauri';
 *
 * const request: TauriRequest = {
 *   method: 'POST',
 *   url: 'https://www.example.com/api/graphql',
 *   headers: { 'content-type': 'application/json', 'x-siteaccess': 'site' },
 *   body: '{"query":"{ siteaccess { name } }"}',
 * };
 * ```
 */
export interface TauriRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string | null;
}

/**
 * What the Tauri command returns: an HTTP `status` (an integer from 200 to 599), the answer `headers` (string values
 * only) and the `body` as text. Anything else is refused by {@link tauriFetch} with a `TypeError`.
 *
 * @example
 * ```ts
 * import type { TauriResponse } from '@exponentialcms/tauri';
 *
 * const answer: TauriResponse = {
 *   status: 200,
 *   headers: { 'content-type': 'application/json', 'x-exponential-cache-tags': 'ez-all c58 l60' },
 *   body: '{"data":{"siteaccess":{"name":"site"}}}',
 * };
 * ```
 */
export interface TauriResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

/**
 * The options of {@link tauriFetch}.
 *
 * @example
 * ```ts
 * import { tauriFetch, type TauriFetchOptions } from '@exponentialcms/tauri';
 * import { invoke } from '@tauri-apps/api/core';
 *
 * const options: TauriFetchOptions = { command: 'cms_request' };
 * const fetch = tauriFetch(invoke, options);
 * ```
 */
export interface TauriFetchOptions {
  /** The name of the Tauri command. Default: exponential_request. */
  command?: string;
  /**
   * The command errors that mean "try again later" (no answer from the site); they reach the client as network
   * errors, which it retries for queries. Every other command error is a refusal: it is answered as a 403 with the
   * code COMMAND_REFUSED and is never retried. Default: {@link TRANSIENT_COMMAND_ERRORS}, the template's messages.
   */
  transientErrors?: readonly string[];
}

/**
 * The `extensions.code` of a refusal of the Tauri command (the webview, the page, the address, the method, READ_ONLY,
 * a size limit, a header, the keyring, or Tauri's own capability check). The client reports it as an
 * `ExponentialGraphQLError` with `status` 403 and never retries it.
 *
 * @example
 * ```ts
 * import { ExponentialGraphQLError } from '@exponentialcms/client';
 * import { COMMAND_REFUSED, createTauriClient } from '@exponentialcms/tauri';
 *
 * declare const invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown>;
 * const client = createTauriClient({ invoke, url: 'https://www.example.com' });
 * try {
 *   await client.request('mutation { hideContent(nodeId: 2) { status } }');
 * } catch (error) {
 *   if (error instanceof ExponentialGraphQLError && error.hasCode(COMMAND_REFUSED)) {
 *     console.warn('the app refused it:', error.message);
 *   }
 * }
 * ```
 */
export const COMMAND_REFUSED = 'COMMAND_REFUSED';

/**
 * The messages of the Rust template (rust/exponential_request.rs) that mean the site gave no answer: a timeout, no
 * connection, an answer cut off. Only these are retried by the client; keep them in sync with the template, or pass
 * your own list as `transientErrors` when your command words them differently.
 *
 * @example
 * ```ts
 * import { TRANSIENT_COMMAND_ERRORS, tauriFetch } from '@exponentialcms/tauri';
 *
 * declare const invoke: (command: string, args?: Record<string, unknown>) => Promise<unknown>;
 * const fetch = tauriFetch(invoke, { transientErrors: [...TRANSIENT_COMMAND_ERRORS, 'cms: offline'] });
 * ```
 */
export const TRANSIENT_COMMAND_ERRORS: readonly string[] = [
  'exponential: the request timed out',
  'exponential: the site cannot be reached',
  'exponential: the answer was cut off',
];

/** The answer of a refusal: a GraphQL error answer the client reads as final. */
function refusal(message: string): Response {
  const body = JSON.stringify({ data: null, errors: [{ message, extensions: { code: COMMAND_REFUSED } }] });
  return new Response(body, { status: 403, headers: { 'Content-Type': 'application/json' } });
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
 * A fetch for `@exponentialcms/client` that sends method, address, headers and body through
 * `invoke(command, { request })` and turns the command's `{ status, headers, body }` into a `Response`. It never adds
 * `Authorization` and drops any `Authorization`, `Proxy-Authorization`, `Cookie` or `Last-Event-ID` header the web
 * view tried to set: the key is added on the Rust side. It refuses, with a `TypeError` and before calling the command,
 * a body that is not a string (file uploads) and a request that accepts `text/event-stream` (subscriptions). An abort
 * signal rejects the promise at once with an `AbortError`; the command itself cannot be cancelled and finishes in the
 * background. A 204, 205 or 304 answer gets no body. A command that fails (rejects) rejects the fetch with an `Error`.
 *
 * @param invoke - Tauri's `invoke`, or any {@link InvokeLike}.
 * @param options - The command name (default `exponential_request`).
 * @returns A `FetchLike` for `createClient({ fetch })`.
 *
 * @example
 * ```ts
 * import { createClient } from '@exponentialcms/client';
 * import { tauriFetch } from '@exponentialcms/tauri';
 * import { invoke } from '@tauri-apps/api/core';
 *
 * const client = createClient({
 *   url: 'https://www.example.com',
 *   siteaccess: 'site',
 *   fetch: tauriFetch(invoke, { command: 'exponential_request' }),
 * });
 * ```
 */
export function tauriFetch(invoke: InvokeLike, options: TauriFetchOptions = {}): FetchLike {
  const command = options.command ?? 'exponential_request';
  const transient = new Set(options.transientErrors ?? TRANSIENT_COMMAND_ERRORS);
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
    // the command's own error (a refusal, or no answer from the site) is kept apart from an abort of the caller
    const call = invoke(command, { request }).then(
      (value): { ok: true; value: unknown } => ({ ok: true, value }),
      (error: unknown): { ok: false; error: unknown } => ({ ok: false, error }),
    );
    const outcome = signal
      ? await new Promise<{ ok: true; value: unknown } | { ok: false; error: unknown }>((resolve, reject) => {
          const onAbort = () => reject(abortError());
          signal.addEventListener('abort', onAbort, { once: true });
          void call.then((result) => (signal.removeEventListener('abort', onAbort), resolve(result)));
        })
      : await call;
    if (!outcome.ok) {
      const message = outcome.error instanceof Error ? outcome.error.message : String(outcome.error);
      if (transient.has(message)) {
        throw outcome.error instanceof Error ? outcome.error : new Error(message);
      }
      return refusal(message);
    }
    const answer = outcome.value;
    if (!isTauriResponse(answer)) {
      throw new TypeError(`exponential: the command ${command} returned no { status, headers, body }`);
    }
    const nullBody = answer.status === 204 || answer.status === 205 || answer.status === 304;
    return new Response(nullBody ? null : answer.body, { status: answer.status, headers: answer.headers });
  };
}

/**
 * The options of {@link createTauriClient}: every option of `createClient` but `fetch` and `auth` (the command is the
 * transport and the Rust side signs in), plus `invoke` and the optional `command` name.
 *
 * @example
 * ```ts
 * import type { CreateTauriClientOptions } from '@exponentialcms/tauri';
 * import { invoke } from '@tauri-apps/api/core';
 *
 * const options: CreateTauriClientOptions = {
 *   invoke,
 *   url: 'https://www.example.com',
 *   siteaccess: 'site',
 *   command: 'exponential_request',
 *   acceptLanguage: 'de-DE',
 *   timeoutMs: 15_000,
 *   retry: { attempts: 2 },
 * };
 * ```
 */
export interface CreateTauriClientOptions extends Omit<ClientOptions, 'fetch' | 'auth' | 'url'> {
  invoke: InvokeLike;
  /** The site's address; the Rust command must allow the same origin. */
  url: string;
  /** The name of the Tauri command. Default: exponential_request. */
  command?: string;
  /** The command errors that are retried; every other one is a final refusal. See {@link TauriFetchOptions}. */
  transientErrors?: readonly string[];
}

/**
 * A client whose requests go through the Tauri command. It is anonymous on the web view's side (`auth` cannot be set):
 * the Rust command adds the API key from the OS keyring, so the key never reaches the web view. `url` must match the
 * command's `SITE_ORIGIN`, or the command refuses every request.
 *
 * @param options - See {@link CreateTauriClientOptions}.
 * @returns An `ExponentialClient`. `request()` and `execute()` work; `persisted()` only while the command's
 * `READ_ONLY` is off (a persisted query carries no text the command could check); `subscribe()` does not.
 *
 * @example
 * ```ts
 * import { createTauriClient } from '@exponentialcms/tauri';
 * import { invoke } from '@tauri-apps/api/core';
 *
 * const client = createTauriClient({ invoke, url: 'https://www.example.com', siteaccess: 'site' });
 * const { node } = await client.request<{ node: { name: string } | null }>(
 *   'query ($alias: String) { node(urlAlias: $alias) { name } }',
 *   { alias: 'about' },
 * );
 * ```
 */
export function createTauriClient(options: CreateTauriClientOptions): ExponentialClient {
  const { invoke, command, transientErrors, ...rest } = options;
  const fetchOptions: TauriFetchOptions = {};
  if (command !== undefined) fetchOptions.command = command;
  if (transientErrors !== undefined) fetchOptions.transientErrors = transientErrors;
  return createClient({ ...rest, auth: anonymous(), fetch: tauriFetch(invoke, fetchOptions) });
}
