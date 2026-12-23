/**
 * Muse Nexus brand primitives shared by emails and server-rendered pages
 * (docs/dev/SPEC.md §4). Email clients do not support oklch() or custom
 * properties, so emails use the nearest hex values.
 */
import { showableDate } from '../dates.js';

export const FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Fraunces:opsz,ital,wght@9..144,0,400;9..144,0,500;9..144,1,400&family=Inter:wght@400;500;600&display=swap';

export const CRISIS_LINE = 'If you are in crisis, call or text 988 (US) or visit findahelpline.com.';
export const STUDIO_FOOTER = 'Made by Muse Nexus in Hawaiʻi · Open source (MIT)';

/** The §4 light palette for email: words are lagoon, colour is paper. */
export const EMAIL_COLORS = {
  page: '#F6FBF9',
  ink: '#123B40',
  coral: '#FF8379',
  muted: '#406165',
  onNote: '#2B5055', // attribution on a note
  hairline: '#D4DFDF',
} as const;

/** The paper a quote sits on (the web app's --note-* in light). */
export const NOTE_PAPERS = {
  coral: '#FFBFB5',
  aqua: '#BCE4E6',
  orange: '#FFD5AD',
  yellow: '#FAED9D',
  seafoam: '#CFECDB',
  plain: '#FFFFFF',
} as const;
export type NoteColor = keyof typeof NOTE_PAPERS;

const NOTE_COLORS = ['coral', 'aqua', 'orange', 'yellow', 'seafoam'] as const;

/**
 * The note's colour comes from who said it and nothing else, so one person's words always
 * arrive on the same paper. The same rule as apps/web/src/lib/noteColor.ts.
 */
export function noteColor(fromName: string | null | undefined): NoteColor {
  const name = fromName?.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!name) return 'plain';
  let hash = 0x811c9dc5;
  for (const ch of name) hash = Math.imul(hash ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return NOTE_COLORS[hash % NOTE_COLORS.length]!;
}

export const SERIF = "Fraunces, Georgia, 'Times New Roman', serif";
export const SANS = "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif";

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]!);
}

/** Escaped text with line breaks kept. */
export function escapeMultiline(value: string): string {
  return escapeHtml(value.replace(/\r\n?/g, '\n')).replace(/\n/g, '<br>');
}

/** "September 24, 2026" in the given zone. */
export function formatLongDate(instant: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone, month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(instant));
}

/** "Tuesday" in the given zone. */
export function formatWeekday(instant: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long' }).format(new Date(instant));
}

/** Attribution line under a quote: "— Dana · March 3, 2026 · Text message", or "You said · …" for their own words. */
export function attribution(input: { fromName: string | null; own?: boolean; occurredAt: number | null; sourceLabel: string; timeZone: string }): string {
  const who = input.own ? 'You said' : `— ${input.fromName?.trim() || 'Someone'}`;
  const at = showableDate(input.occurredAt);
  const when = at !== null ? formatLongDate(at, input.timeZone) : 'Date unknown';
  return `${who} · ${when} · ${input.sourceLabel}`;
}
