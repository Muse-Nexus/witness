/** The papers a kept thing can sit on (tokens.css, --note-*). */
export const NOTE_COLORS = ['coral', 'aqua', 'orange', 'yellow', 'seafoam'] as const;
export type NoteColor = (typeof NOTE_COLORS)[number] | 'plain';

/**
 * The colour of a note comes from who said it, and only from that: one person's words always
 * sit on the same paper, here and in the email (apps/core/src/templates/brand.ts has the same
 * rule). It is never the detector's guess at a kind, a score, or anything about the reader
 * (SAFETY §2). With no name there is nothing to go by, so the paper is plain.
 */
export function noteColor(fromName: string | null | undefined): NoteColor {
  const name = fromName?.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!name) return 'plain';
  let hash = 0x811c9dc5;
  for (const ch of name) hash = Math.imul(hash ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return NOTE_COLORS[hash % NOTE_COLORS.length]!;
}
