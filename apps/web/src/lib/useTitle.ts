import { useEffect } from 'react';
import { PAGE_META, titleFor, type PublicPath } from './pageMeta';

const isPublic = (value: string): value is PublicPath => value in PAGE_META;

/** A public page's path gives the title search engines see. Any other page gives its own name. */
export function useTitle(pathOrName: PublicPath | (string & {})): void {
  useEffect(() => {
    document.title = isPublic(pathOrName) ? PAGE_META[pathOrName].title : titleFor(pathOrName);
  }, [pathOrName]);
}
