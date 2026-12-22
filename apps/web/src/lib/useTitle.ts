import { useEffect } from 'react';
import { PAGE_META, titleFor, type PublicPath } from './pageMeta';

const isPublic = (value: string): value is PublicPath => value in PAGE_META;

/**
 * The head a page arrives with (scripts/prerender.mjs, data-head) is about that page only. Moving
 * to another one drops its description, address and preview, so sharing or bookmarking never
 * names the wrong page, and keeps personal pages out of search and public ones in.
 */
function syncHead(path: PublicPath | null): void {
  for (const el of document.head.querySelectorAll<HTMLElement>('[data-head]')) {
    if (el.dataset.head !== path) el.remove();
  }
  const noindex = document.head.querySelector('meta[name="robots"][content="noindex"]');
  if (path) noindex?.remove();
  else if (!noindex) {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.append(meta);
  }
}

/** A public page's path gives the title search engines see. Any other page gives its own name. */
export function useTitle(pathOrName: PublicPath | (string & {})): void {
  useEffect(() => {
    const path = isPublic(pathOrName) ? pathOrName : null;
    document.title = path ? PAGE_META[path].title : titleFor(pathOrName);
    syncHead(path);
  }, [pathOrName]);
}
