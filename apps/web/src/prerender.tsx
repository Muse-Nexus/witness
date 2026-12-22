import { StrictMode } from 'react';
import { prerender } from 'react-dom/static';
import { createClient } from './api/client';
import { App, ROUTES } from './app/App';
import { prerenderAt } from './app/router';
import { LINKS } from './lib/links';
import { BRAND, PAGE_META } from './lib/pageMeta';

// Built and run by scripts/prerender.mjs, in Node, after the browser build. Never shipped.

export { BRAND, LINKS, PAGE_META };

/** Every address the app answers, so each one gets a file and anything else is a real 404. */
export const PATHS = ROUTES.map((route) => route.path);

/** The page as HTML, exactly as main.tsx would draw it before any data arrives. */
export async function render(path: string): Promise<string> {
  prerenderAt(path);
  const { prelude } = await prerender(
    <StrictMode>
      <App client={createClient()} />
    </StrictMode>,
    // One piece: a split page needs inline scripts, which the content security policy refuses.
    { progressiveChunkSize: Number.POSITIVE_INFINITY, onError: (error) => { throw error; } },
  );
  return new Response(prelude).text();
}
