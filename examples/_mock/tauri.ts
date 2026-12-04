/**
 * A stand-in for the Rust command of rust/exponential_request.rs, for the examples: an `invoke` that applies the same
 * rules as the template (calling webview and page, origin and path, GET/POST, READ_ONLY, the header allow-list, the
 * size limits, the key from a keyring, the answer headers it returns) and forwards to a fetch, usually the mock site.
 * It is part of the examples, not of the package, and it is not the template: build and test the real command in
 * your app. Errors are thrown as strings, as Tauri rejects invoke() with the command's Err(String).
 */
import type { FetchLike } from '@exponentialcms/client';
import type { InvokeLike, TauriRequest, TauriResponse } from '@exponentialcms/tauri';

export interface CommandSettings {
  siteOrigin: string;
  sitePath?: string;
  allowedWebviews?: string[];
  allowedAppOrigins?: string[];
  readOnly?: boolean;
  maxRequestBytes?: number;
  maxHeaderBytes?: number;
  maxResponseBytes?: number;
}

/** The calling webview, as Tauri hands it to the command. */
export interface CallingWebview {
  label: string;
  url: string;
}

/** A keyring stand-in: one entry, or none. */
export class MemoryKeyring {
  private key: string | undefined;
  reads = 0;
  constructor(key?: string) {
    this.key = key;
  }
  getPassword(): string | undefined {
    this.reads++;
    return this.key;
  }
  setPassword(key: string): void {
    this.key = key;
  }
}

const REQUEST_HEADERS = ['accept', 'accept-language', 'content-type', 'x-siteaccess'];
const RESPONSE_HEADERS = [
  'content-type',
  'retry-after',
  'request-shield-challenge',
  'x-exponential-cache-tags',
  'x-graphql-cache',
  'x-graphql-schema',
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'x-ratelimit-reset',
  'x-request-id',
];

/** The template's only_queries(): no word mutation or subscription outside braces, strings and comments. */
export function onlyQueries(document: string): boolean {
  let top = '';
  let depth = 0;
  for (let i = 0; i < document.length; i++) {
    const c = document[i] as string;
    if (c === '#') {
      while (i + 1 < document.length && document[i + 1] !== '\n' && document[i + 1] !== '\r') i++;
    } else if (c === '"') {
      let escaped = false;
      for (i++; i < document.length; i++) {
        const n = document[i];
        if (escaped) escaped = false;
        else if (n === '\\') escaped = true;
        else if (n === '"') break;
      }
    } else if (c === '{') {
      depth++;
      top += ' ';
    } else if (c === '}') {
      depth = Math.max(0, depth - 1);
      top += ' ';
    } else if (depth === 0) {
      top += c;
    }
  }
  return !top.split(/[^A-Za-z0-9_]+/).some((word) => word === 'mutation' || word === 'subscription');
}

export interface CommandStandIn {
  invoke: InvokeLike;
  /** The requests that reached the site, with the headers the command sent (Authorization included). */
  forwarded: { url: string; method: string; headers: Record<string, string> }[];
}

/** An invoke that behaves like the template's command, called from `webview`, forwarding to `fetch`. */
export function commandStandIn(settings: CommandSettings, keyring: MemoryKeyring, fetch: FetchLike, webview: CallingWebview = { label: 'main', url: 'tauri://localhost/index.html' }): CommandStandIn {
  const sitePath = settings.sitePath ?? '/api/graphql';
  const webviews = settings.allowedWebviews ?? ['main'];
  const appOrigins = settings.allowedAppOrigins ?? ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost'];
  const readOnly = settings.readOnly ?? true;
  const maxRequest = settings.maxRequestBytes ?? 256 * 1024;
  const maxHeader = settings.maxHeaderBytes ?? 1024;
  const maxResponse = settings.maxResponseBytes ?? 8 * 1024 * 1024;
  const forwarded: CommandStandIn['forwarded'] = [];
  let cachedKey: { key: string | undefined } | undefined;

  const invoke: InvokeLike = async (command, args) => {
    if (command !== 'exponential_request') throw `command ${command} not found`;
    if (!webviews.includes(webview.label)) throw 'exponential: this webview may not call the command';
    if (!appOrigins.includes(webview.url.replace(/^(\w+:\/\/[^/]+).*$/, '$1'))) throw 'exponential: this page may not call the command';
    const request = args?.['request'] as TauriRequest;
    if (request.url.length > maxRequest) throw 'exponential: the address is too long';
    let url: URL;
    try {
      url = new URL(request.url);
    } catch {
      throw 'exponential: the address cannot be parsed';
    }
    if (url.origin !== new URL(settings.siteOrigin).origin) throw 'exponential: this origin is not allowed';
    if (url.username || url.password || url.hash) throw 'exponential: the address may not carry user info or a fragment';
    if (url.pathname !== sitePath) throw 'exponential: only the GraphQL end point is allowed';
    if (request.method !== 'GET' && request.method !== 'POST') throw 'exponential: only GET and POST are allowed';
    const body = request.body ?? '';
    if (body.length > maxRequest) throw 'exponential: the request is too large';
    if (readOnly) {
      let document: string | undefined;
      if (request.method === 'GET') document = url.searchParams.get('query') ?? undefined;
      else {
        try {
          const parsed = JSON.parse(body) as { query?: unknown };
          document = typeof parsed.query === 'string' ? parsed.query : undefined;
        } catch {
          document = undefined;
        }
      }
      if (document === undefined) throw 'exponential: this app may only read (READ_ONLY); a request without its query text is refused';
      if (!onlyQueries(document)) throw 'exponential: this app may only read (READ_ONLY); mutations and subscriptions are refused';
    }
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(request.headers)) {
      const lower = name.toLowerCase();
      if (!REQUEST_HEADERS.includes(lower)) continue;
      if (value.length > maxHeader) throw `exponential: the header ${lower} is longer than ${maxHeader} bytes`;
      // eslint-disable-next-line no-control-regex -- a header value may not hold control characters
      if (/[\u0000-\u0008\u000a-\u001f\u007f]/.test(value)) throw `exponential: the header ${lower} has a value with characters a header may not hold`;
      headers[lower] = value;
    }
    cachedKey ??= { key: keyring.getPassword() };
    if (cachedKey.key !== undefined) headers['authorization'] = `Bearer ${cachedKey.key}`;
    forwarded.push({ url: url.toString(), method: request.method, headers });
    let response: Response;
    try {
      response = await fetch(url.toString(), { method: request.method, headers, ...(request.method === 'POST' ? { body } : {}) });
    } catch {
      throw 'exponential: the site cannot be reached';
    }
    const out: Record<string, string> = {};
    for (const name of RESPONSE_HEADERS) {
      const value = response.headers.get(name);
      if (value !== null) out[name] = value;
    }
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > maxResponse) throw 'exponential: the answer is too large';
    const answer: TauriResponse = { status: response.status, headers: out, body: text };
    return answer;
  };
  return { invoke, forwarded };
}
