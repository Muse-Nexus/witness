import { formatDate } from './format';
import { noteColor, type NoteColor } from './noteColor';

/** The papers, as in tokens.css: a picture is always the light ones, wherever it is made. */
const PAPERS: Record<NoteColor, string> = { coral: '#ffbfb5', aqua: '#bce4e6', orange: '#ffd5ad', yellow: '#faed9d', seafoam: '#cfecdb', plain: '#FFFFFF' };
const INK = '#123B40';
export const CARD_SIZE = 1080;
const EDGE = 96;

/** Breaks words into lines no wider than `width`, as `measure` counts it. Never drops or changes a word. */
export function wrapWords(text: string, width: number, measure: (line: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.trim().split(/\n+/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > width) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
  }
  return lines;
}

export interface ShareableCard {
  quote: string | null;
  fromName: string | null;
  own?: boolean;
  occurredAt: number | null;
}

/** What goes under the words. With the name left off it says nothing about who it was. */
export function shareLine(item: ShareableCard, hideName: boolean): string {
  const who = item.own ? 'Something I said' : hideName ? 'Someone who knows me' : item.fromName?.trim() || 'Someone';
  return item.occurredAt == null || hideName ? who : `${who} · ${formatDate(item.occurredAt)}`;
}

/** The words on their paper, as a square picture. Drawn here, in the browser: nothing is uploaded. */
export async function drawCard(item: ShareableCard, hideName: boolean): Promise<Blob> {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = CARD_SIZE;
  canvas.height = CARD_SIZE;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('no canvas');
  g.fillStyle = PAPERS[noteColor(item.fromName)];
  g.fillRect(0, 0, CARD_SIZE, CARD_SIZE);
  g.fillStyle = INK;
  g.textBaseline = 'alphabetic';
  const room = { width: CARD_SIZE - 2 * EDGE, height: CARD_SIZE - 2 * EDGE - 130 };
  const words = `“${item.quote ?? ''}”`;
  // As large as fits, whole: words are never cut to make a picture.
  let size = 92;
  let lines: string[] = [];
  for (; size >= 18; size -= 2) {
    g.font = `italic 400 ${size}px Fraunces, Georgia, serif`;
    lines = wrapWords(words, room.width, (line) => g.measureText(line).width);
    if (lines.length * size * 1.32 <= room.height && lines.every((line) => g.measureText(line).width <= room.width)) break;
  }
  if (size < 18) throw new Error('too long');
  const lead = size * 1.32;
  let y = EDGE + (room.height - lines.length * lead) / 2 + size;
  for (const line of lines) {
    g.fillText(line, EDGE, y);
    y += lead;
  }
  g.font = '500 30px Inter, system-ui, sans-serif';
  g.fillText(shareLine(item, hideName), EDGE, CARD_SIZE - EDGE);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no picture'))), 'image/png'));
}

export function savePicture(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  // Never the words or a name: file names travel.
  link.download = 'kind-words.png';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
