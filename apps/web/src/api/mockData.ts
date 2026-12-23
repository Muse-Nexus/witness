// SYNTHETIC sample data for the mock API (local dev, tests, README screenshots).
// Every person, message, and address here is fictional.
import beachUrl from './samples/beach.webp';
import tableUrl from './samples/table.webp';
import type { Item } from './types';

/** Made-up pictures (NOTICE.md, Images): nobody's real photo, and nobody in them. */
export const SAMPLE_PHOTO = beachUrl;
export const SAMPLE_PHOTO_2 = tableUrl;

const DAY = 86_400_000;
const at = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d, 20);

type Seed = Omit<Item, 'createdAt' | 'updatedAt' | 'edited' | 'context' | 'kind' | 'mediaType' | 'mediaUrl'> &
  Partial<Pick<Item, 'kind' | 'mediaType' | 'mediaUrl'>>;

function item(seed: Seed, index: number, now: number): Item {
  const created = now - (index + 1) * 3 * DAY;
  return {
    kind: 'text',
    mediaType: null,
    mediaUrl: null,
    context: null,
    edited: false,
    createdAt: created,
    updatedAt: created,
    ...seed,
  };
}

export function sampleItems(now: number): Item[] {
  const saved: Seed[] = [
    {
      id: 'itm_priya',
      status: 'saved',
      quote: 'You were the calmest person in the room today. The whole team noticed, and so did I.',
      fromName: 'Priya Shah',
      occurredAt: at(2026, 9, 22),
      sourceType: 'email',
      sourceLabel: 'Email',
      category: 'pride',
    },
    {
      id: 'itm_kai_photo',
      status: 'saved',
      kind: 'image',
      quote: null,
      fromName: 'Kai',
      occurredAt: at(2026, 8, 30),
      sourceType: 'photo',
      sourceLabel: 'Photos',
      category: 'love',
      mediaType: 'image/webp',
      mediaUrl: SAMPLE_PHOTO,
    },
    {
      id: 'itm_dad',
      status: 'saved',
      quote: 'Proud of you, kid. Always have been.',
      fromName: 'Dad',
      occurredAt: at(2026, 8, 14),
      sourceType: 'text',
      sourceLabel: 'iMessage',
      category: 'pride',
    },
    {
      id: 'itm_lena',
      status: 'saved',
      quote: 'We picked your proposal because you listened better than anyone else we talked to.',
      fromName: 'Lena Okafor',
      occurredAt: at(2026, 7, 2),
      sourceType: 'email',
      sourceLabel: 'Email',
      category: 'trust',
    },
    {
      id: 'itm_rosa',
      status: 'saved',
      quote: 'Thank you for teaching Mateo to swim. He talks about you every night at dinner.',
      fromName: 'Rosa Alvarez',
      occurredAt: at(2026, 6, 18),
      sourceType: 'email',
      sourceLabel: 'Email',
      category: 'gratitude',
    },
    {
      id: 'itm_jonah',
      status: 'saved',
      quote: "Six months ago you couldn't walk to the mailbox. Today you walked me home.",
      fromName: 'Jonah',
      occurredAt: at(2026, 5, 9),
      sourceType: 'text',
      sourceLabel: 'iMessage',
      category: 'recovery',
    },
    {
      id: 'itm_sam',
      status: 'saved',
      quote: 'Honestly the best mentor I have had. Thank you for believing in me before I did.',
      fromName: 'Sam',
      occurredAt: at(2026, 4, 3),
      sourceType: 'agent',
      sourceLabel: 'Added by Claude Code',
      category: 'gratitude',
    },
    {
      id: 'itm_garden',
      status: 'saved',
      kind: 'mixed',
      quote: 'Same table next summer. You are always welcome here.',
      fromName: 'June',
      occurredAt: at(2026, 3, 21),
      sourceType: 'photo',
      sourceLabel: 'Photos',
      category: 'belonging',
      mediaType: 'image/webp',
      mediaUrl: SAMPLE_PHOTO_2,
    },
    {
      id: 'itm_tess',
      status: 'saved',
      quote: 'You make every room feel like somewhere I belong.',
      fromName: 'Tess',
      occurredAt: at(2025, 12, 24),
      sourceType: 'text',
      sourceLabel: 'iMessage',
      category: 'belonging',
    },
    {
      id: 'itm_own',
      status: 'saved',
      quote: 'I finally finished the shed, after three summers.',
      fromName: null,
      own: true,
      occurredAt: at(2025, 11, 2),
      sourceType: 'agent',
      sourceLabel: 'Told to My assistant',
      category: 'other',
      categoryKnown: false,
    },
    {
      id: 'itm_unknown',
      status: 'saved',
      quote: "I don't say it enough. I love you, and I'm so glad you're my sister.",
      fromName: null,
      occurredAt: null,
      sourceType: 'screenshot',
      sourceLabel: 'Screenshot',
      category: 'love',
    },
  ];

  const maybe: Seed[] = [
    {
      id: 'itm_maybe_chris',
      status: 'maybe',
      quote: 'Thanks for your help today, appreciate it.',
      fromName: 'Chris',
      occurredAt: at(2026, 9, 19),
      sourceType: 'email',
      sourceLabel: 'Email',
      category: 'gratitude',
    },
    {
      id: 'itm_maybe_ari',
      status: 'maybe',
      quote: "lol you're unbelievable",
      fromName: 'Ari',
      occurredAt: at(2026, 9, 12),
      sourceType: 'text',
      sourceLabel: 'iMessage',
      category: 'other',
    },
    {
      id: 'itm_maybe_morgan',
      status: 'maybe',
      quote: "Congrats on the launch. Let's catch up soon.",
      fromName: 'Morgan',
      occurredAt: at(2026, 9, 5),
      sourceType: 'email',
      sourceLabel: 'Email',
      category: 'accomplishment',
    },
  ];

  return [...saved, ...maybe].map((seed, i) => item(seed, i, now));
}
