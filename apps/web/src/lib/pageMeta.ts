/** What search engines and link previews are told about each public page (scripts/prerender.mjs). */
export const BRAND = 'Muse Nexus Witness';

export interface PageMeta {
  title: string;
  description: string;
}

export const PAGE_META = {
  '/': {
    title: `${BRAND}: save the kind messages people send you`,
    description:
      'Witness saves the kind texts, emails and chats people send you, word for word, and emails you one on the days you choose. Free and open source.',
  },
  '/how': {
    title: `How it works: keep kind texts and emails · ${BRAND}`,
    description:
      'Set Witness up once. It keeps kind texts, emails, chats and photos in the exact words people used, and emails you one on the days you choose. Common questions, answered.',
  },
  '/safety': {
    title: `Safety: the rules Witness keeps · ${BRAND}`,
    description:
      'Witness is not therapy or crisis care. It reaches out only when you asked it to, shows only the exact words people said, and never argues with how you feel.',
  },
  '/privacy': {
    title: `Privacy: what Witness keeps · ${BRAND}`,
    description:
      'What Witness keeps, how it is encrypted, where it lives, and what it never does. No ads, no selling data, and no analytics on what you keep.',
  },
} as const satisfies Record<string, PageMeta>;

export type PublicPath = keyof typeof PAGE_META;

/** The title a page has in the tab: its own for a public page, "Name · Muse Nexus Witness" for the rest. */
export const titleFor = (name: string) => `${name} · ${BRAND}`;
