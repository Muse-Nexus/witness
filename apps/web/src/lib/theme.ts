import { useLayoutEffect } from 'react';

export type ThemeOverride = 'light' | 'dark';

/** The theme pinned for this visit, if any. */
let pinned: ThemeOverride | null = null;

/** Follows the pin, or with none, the device (see tokens.css). `lightOnly` is light either way. */
function setTheme(lightOnly: boolean, root: HTMLElement = document.documentElement): void {
  const theme = lightOnly ? 'light' : pinned;
  if (theme) root.dataset.theme = theme;
  else delete root.dataset.theme;
  // The colour round the page on a phone: index.html has a second one for dark devices.
  for (const meta of document.head.querySelectorAll('meta[name="theme-color"][media]')) {
    meta.setAttribute('media', lightOnly ? 'not all' : '(prefers-color-scheme: dark)');
  }
}

/**
 * In the signed-in app, light is the default and dark follows prefers-color-scheme.
 * `?theme=light|dark` pins one for the visit, which is how screenshots are taken.
 */
export function applyThemeOverride(search: string, root: HTMLElement = document.documentElement): ThemeOverride | null {
  const value = new URLSearchParams(search).get('theme');
  pinned = value === 'light' || value === 'dark' ? value : null;
  if (pinned) root.dataset.theme = pinned;
  return pinned;
}

/** The public pages are always light, whatever the device or the pin says. scripts/prerender.mjs writes them that way. */
export function useLightOnly(): void {
  useLayoutEffect(() => {
    setTheme(true);
    return () => setTheme(false);
  }, []);
}
