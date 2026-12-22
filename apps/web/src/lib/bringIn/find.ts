/** Runs the detector's rules over a conversation, in the browser. No AI, and nothing is sent. */
import { detect } from '@witness/detector/rules';
import type { NewImport } from '../../api/types';
import type { Conversation, Said } from './read';

export interface Found {
  id: string;
  /** The whole message or turn the rules read. */
  said: Said;
  /** The part that would be kept: exact words from `said.text`. */
  quote: string;
  /** The rules are sure. Only these start out ticked. */
  sure: boolean;
}

/** The detector's MAX_TEXT_CHARS, without loading all of it here (checked in bringIn.test.ts). */
export const MAX_TEXT = 20_000;
/** The most shown at once. The newest are kept when there are more. */
export const MAX_FOUND = 300;
const BATCH = 400;

const check = (text: string, from: string | null, threadKind: 'direct' | 'group') => detect({ text, channel: 'text', threadKind, ...(from ? { from: { name: from } } : {}) });

/**
 * Kind words to the person from everyone who is not them. `me` is every name that is theirs;
 * their own words are never evidence.
 */
export async function findKind(c: Conversation, me: ReadonlySet<string>, signal?: AbortSignal): Promise<Found[]> {
  const threadKind = c.people.length > 2 ? 'group' : 'direct';
  const found: Found[] = [];
  for (const [i, said] of c.said.entries()) {
    // Let the page breathe: a long chat is tens of thousands of messages.
    if (i % BATCH === BATCH - 1) await new Promise((r) => setTimeout(r, 0));
    if (signal?.aborted) return [];
    if ((said.from && me.has(said.from)) || said.text.length > MAX_TEXT) continue;
    const v = check(said.text, said.from, threadKind);
    if (v.decision !== 'exclude') found.push({ id: String(i), said, quote: v.quote, sure: v.decision === 'save' });
  }
  found.sort((a, b) => (b.said.at ?? 0) - (a.said.at ?? 0) || Number(a.id) - Number(b.id));
  return found.slice(0, MAX_FOUND);
}

async function sha256(value: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface Details {
  label: string;
  /** For words with no names: who was speaking, if the person said. */
  speaker: string;
  /** For words with no dates: when it was, if the person said. */
  at: number | undefined;
}

/** What one chosen thing sends. The id is made from the words, so bringing a chat in again adds nothing twice. */
export async function toImport(c: Conversation, f: Found, details: Details): Promise<NewImport> {
  const from = f.said.from ?? details.speaker.trim();
  const at = f.said.at ?? details.at;
  const threadKind = c.people.length > 2 ? 'group' : 'direct';
  // Only the kind part is sent. The server runs the same rules, so on the rare message where
  // they need the rest to reach the same words, that message goes whole.
  const alone = check(f.quote, from || null, threadKind);
  const text = alone.decision !== 'exclude' && alone.quote === f.quote ? f.quote : f.said.text;
  return {
    sourceType: 'import',
    reviewed: true,
    text,
    ...(from ? { fromName: from.slice(0, 200) } : {}),
    ...(at !== undefined ? { occurredAt: at } : {}),
    sourceLabel: details.label.trim().slice(0, 40) || c.label,
    sourceRef: `import:${await sha256(JSON.stringify([from, at ?? null, f.said.text]))}`,
    threadKind,
    ...(c.transcribed ? { transcribed: true } : {}),
  };
}
