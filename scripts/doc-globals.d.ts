// Ambient names the documentation's code blocks may use without setting them up first (scripts/check-doc-blocks.mjs
// type-checks every block with these files). Each stands for something your own application has.
import type { ExponentialClient } from '@exponentialcms/client';

declare global {
  /** The web view's client, as createTauriClient({ invoke, url, siteaccess }) makes it. */
  const client: ExponentialClient;
}

export {};
