/**
 * Reads chat exports and transcripts, in the browser (docs/guides/chats-and-meetings.md).
 * Nothing here sends anything. Words are kept exactly as the file has them; a date or a name
 * the file does not settle stays unknown rather than being guessed (SAFETY §1).
 */

export type FileKind = 'whatsapp' | 'meta' | 'linkedin' | 'zoom-chat' | 'transcript' | 'text';

export interface Said {
  from: string | null;
  text: string;
  /** Milliseconds, or null when the file does not say, or could mean two dates. */
  at: number | null;
}

export interface Conversation {
  kind: FileKind;
  /** A first guess at where it is from. The person can change it. */
  label: string;
  /** The words were written down from speech by software. */
  transcribed: boolean;
  said: Said[];
  /** Everyone named, in the order they first speak. */
  people: string[];
  /** Whose copy this is, when the file itself settles it. */
  owner: string | null;
}

function conversation(kind: FileKind, label: string, transcribed: boolean, said: Said[], owner: string | null = null): Conversation {
  const kept = said.filter((s) => s.text.trim() !== '');
  return { kind, label, transcribed, said: kept, people: [...new Set(kept.flatMap((s) => (s.from ? [s.from] : [])))], owner };
}

// ---------------------------------------------------------------------------
// WhatsApp
// ---------------------------------------------------------------------------

/** Direction marks and narrow spaces that WhatsApp puts around dates and names. */
const MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const DATE = String.raw`(\d{1,4})[./-](\d{1,2})[./-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*([ap])\.?\s?m\.?)?`;
const IOS = new RegExp(String.raw`^\[${DATE}\]\s(.*)$`, 'is');
const ANDROID = new RegExp(String.raw`^${DATE}\s-\s(.*)$`, 'is');
const NOT_WORDS =
  /^(?:<media omitted>|<attached: .*>|(?:image|video|audio|sticker|gif|document|contact card|video note) omitted|.*\.(?:jpe?g|png|webp|mp4|opus|m4a|pdf|vcf) \(file attached\)|this message was deleted\.?|you deleted this message\.?|missed (?:voice|video) call.*|null)$/i;
const EDITED = /[\s\u200e]*<this message was edited>\s*$/i;

interface Stamp {
  a: number;
  b: number;
  c: number;
  hour: number;
  minute: number;
  second: number;
}
type DateOrder = 'ymd' | 'dmy' | 'mdy';

function stampOf(m: RegExpExecArray): Stamp {
  let hour = Number(m[4]);
  const half = m[7]?.toLowerCase();
  if (half === 'p' && hour < 12) hour += 12;
  if (half === 'a' && hour === 12) hour = 0;
  return { a: Number(m[1]), b: Number(m[2]), c: Number(m[3]), hour, minute: Number(m[5]), second: Number(m[6] ?? 0) };
}

function timeOf(s: Stamp, order: DateOrder): number | null {
  const [year, month, day] = order === 'ymd' ? [s.a, s.b, s.c] : order === 'dmy' ? [s.c, s.b, s.a] : [s.c, s.a, s.b];
  const full = year < 100 ? 2000 + year : year;
  const d = new Date(full, month - 1, day, s.hour, s.minute, s.second);
  return d.getMonth() === month - 1 && d.getDate() === day && full >= 1970 ? d.getTime() : null;
}

/**
 * Whether the file writes the day or the month first. A number over 12 settles it; so does
 * order, since an export runs from oldest to newest. When neither does, nothing is guessed.
 */
function orderOf(stamps: Stamp[]): DateOrder | null {
  if (stamps.some((s) => s.a > 31)) return 'ymd';
  const dmy = stamps.some((s) => s.a > 12);
  const mdy = stamps.some((s) => s.b > 12);
  if (dmy !== mdy) return dmy ? 'dmy' : 'mdy';
  if (dmy && mdy) return null;
  const backwards = (order: DateOrder) => {
    let n = 0;
    let last = -Infinity;
    for (const s of stamps) {
      const t = timeOf(s, order);
      if (t === null) return Infinity;
      if (t < last - 60_000) n += 1;
      last = t;
    }
    return n;
  };
  const [d, m] = [backwards('dmy'), backwards('mdy')];
  return d === m ? null : d < m ? 'dmy' : 'mdy';
}

function readWhatsApp(text: string): Conversation | null {
  const found: { stamp: Stamp; from: string | null; lines: string[]; system: boolean }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const bare = line.replace(/^[\u200e\u200f\ufeff]+/, '');
    const m = IOS.exec(bare) ?? ANDROID.exec(bare);
    if (m) {
      const rest = m[8]!;
      const colon = rest.indexOf(': ');
      const from = colon > 0 ? rest.slice(0, colon).replace(MARKS, '').trim() : '';
      const words = colon > 0 ? rest.slice(colon + 2) : '';
      // An iPhone export marks its own notes (calls, attachments) with a leading direction mark.
      found.push({ stamp: stampOf(m), from: from || null, lines: [words], system: colon <= 0 || words.startsWith('\u200e') });
    } else {
      found.at(-1)?.lines.push(line);
    }
  }
  if (found.length < 2 && !(found.length === 1 && found[0]!.from)) return null;
  const order = orderOf(found.map((f) => f.stamp));
  return conversation(
    'whatsapp',
    'WhatsApp',
    false,
    found.flatMap((f) => {
      const words = f.lines.join('\n').replace(EDITED, '').trimEnd();
      if (f.system || !f.from || NOT_WORDS.test(words.replace(MARKS, '').trim())) return [];
      return [{ from: f.from, text: words, at: order ? timeOf(f.stamp, order) : null }];
    }),
  );
}

// ---------------------------------------------------------------------------
// Instagram and Messenger ("Download your information", JSON)
// ---------------------------------------------------------------------------

/** Meta's export writes each UTF-8 byte as its own character. Undone only when that is what it is. */
function unscramble(value: string): string {
  if (!/[\u0080-\u00ff]/.test(value) || /[^\u0000-\u00ff]/.test(value)) return value;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(value, (c) => c.charCodeAt(0)));
  } catch {
    return value;
  }
}

function readMeta(text: string): Conversation | null {
  if (!text.trimStart().startsWith('{')) return null;
  let data: { messages?: unknown; participants?: unknown; title?: unknown };
  try {
    data = JSON.parse(text) as typeof data;
  } catch {
    return null;
  }
  if (!Array.isArray(data.messages)) return null;
  const said = (data.messages as Record<string, unknown>[]).flatMap((m): Said[] => {
    if (typeof m?.content !== 'string' || typeof m.sender_name !== 'string' || m.is_unsent === true) return [];
    return [{ from: unscramble(m.sender_name), text: unscramble(m.content), at: typeof m.timestamp_ms === 'number' && m.timestamp_ms >= 0 ? m.timestamp_ms : null }];
  });
  // A chat between two is titled with the other person's name.
  const names = Array.isArray(data.participants) ? (data.participants as { name?: unknown }[]).flatMap((p) => (typeof p?.name === 'string' ? [unscramble(p.name)] : [])) : [];
  const title = typeof data.title === 'string' ? unscramble(data.title) : null;
  const owner = names.length === 2 && title && names.includes(title) ? (names.find((n) => n !== title) ?? null) : null;
  return said.length > 0 ? conversation('meta', 'Instagram or Messenger', false, said, owner) : null;
}

// ---------------------------------------------------------------------------
// LinkedIn (messages.csv)
// ---------------------------------------------------------------------------

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) rows.push([...row, cell]);
  return rows;
}

function readLinkedIn(text: string): Conversation | null {
  const head = text.slice(0, 500).toUpperCase();
  if (!head.includes('FROM') || !head.includes('CONTENT') || !head.includes('DATE')) return null;
  const [names, ...rows] = parseCsv(text.replace(/^\ufeff/, ''));
  const col = (name: string) => names!.findIndex((n) => n.trim().toUpperCase() === name);
  const [from, content, date] = [col('FROM'), col('CONTENT'), col('DATE')];
  if (from < 0 || content < 0 || date < 0) return null;
  // The one person who is in every conversation is the one whose messages these are.
  const [id, to] = [col('CONVERSATION ID'), col('TO')];
  const chats = new Map<string, Set<string>>();
  for (const r of id >= 0 && to >= 0 ? rows : []) {
    if (!r[id]) continue;
    const there = chats.get(r[id]!) ?? new Set<string>();
    for (const n of [r[from] ?? '', ...(r[to] ?? '').split(',')]) if (n.trim()) there.add(n.trim());
    chats.set(r[id]!, there);
  }
  const everywhere = chats.size > 1 ? [...[...chats.values()][0]!].filter((n) => [...chats.values()].every((c) => c.has(n))) : [];
  return conversation(
    'linkedin',
    'LinkedIn',
    false,
    rows.flatMap((r) => {
      if (!r[content]) return [];
      const at = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) UTC$/.exec(r[date]?.trim() ?? '');
      return [{ from: r[from]?.trim() || null, text: r[content]!, at: at ? Date.parse(`${at[1]}T${at[2]}Z`) : null }];
    }),
    everywhere.length === 1 ? everywhere[0]! : null,
  );
}

// ---------------------------------------------------------------------------
// Meetings and recordings
// ---------------------------------------------------------------------------

const CLOCK = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?`;
const CUE = new RegExp(String.raw`^${CLOCK}\s+-->\s+${CLOCK}`);
/** A speaker's name before a colon: short, and not a time or a web address. */
const NAME = String.raw`[\p{Lu}\p{Lo}][^:\n<>\[\]{}?!]{0,48}?`;
const NAMED = new RegExp(String.raw`^(?:[\[(]?${CLOCK}[\])]?\s*[-–]?\s*)?(${NAME})(?:\s*[\[(]${CLOCK}[\])])?:\s+(\S.*)$`, 'su');
const NAME_THEN_TIME = new RegExp(String.raw`^(${NAME})\s+[\[(]?${CLOCK}[\])]?$`, 'u');
/** Longest run of one person's speech read as one thing. Under the limit for a single message. */
const TURN_CHARS = 1500;

/** Joins a speaker's consecutive lines, which captions break mid-sentence. */
function turns(parts: { from: string | null; text: string }[]): Said[] {
  const out: Said[] = [];
  for (const p of parts) {
    const last = out.at(-1);
    if (last && last.from === p.from && p.from !== null && last.text.length + p.text.length < TURN_CHARS) last.text += ` ${p.text}`;
    else out.push({ ...p, at: null });
  }
  return out;
}

const named = (line: string): { from: string | null; text: string } => {
  const m = NAMED.exec(line);
  return m && m[1]!.trim().split(/\s+/).length <= 5 ? { from: m[1]!.trim(), text: m[2]! } : { from: null, text: line };
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', nbsp: ' ', lrm: '', rlm: '' };

/** A caption's words, without its styling tags, and with its escapes undone once (WebVTT §3.1). */
function captionWords(raw: string): string {
  let words = raw;
  let before: string;
  do {
    before = words;
    words = words.replace(/<\/?[a-z\d][^<>]*>/gi, '');
  } while (words !== before);
  return words.replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, name: string) => ENTITIES[name]!).trim();
}

function readCaptions(text: string): Conversation | null {
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/);
  if (!lines.some((l) => CUE.test(l.trim()))) return null;
  const parts: { from: string | null; text: string }[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!CUE.test(lines[i]!.trim())) continue;
    const cue: string[] = [];
    while (i + 1 < lines.length && lines[i + 1]!.trim() !== '') cue.push(lines[(i += 1)]!.trim());
    const raw = cue.join(' ');
    const voice = /^<v(?:\.[^\s>]+)?\s+([^>]+)>/.exec(raw)?.[1]?.trim();
    const words = captionWords(raw);
    if (!words) continue;
    // A caption with no name stays without one: it may be anyone.
    parts.push(voice ? { from: voice, text: words } : named(words));
  }
  const speech = parts.some((p) => p.from) ? turns(parts) : inPieces(parts.map((p) => p.text).join(' '));
  return conversation('transcript', 'Transcript', true, speech);
}

function readZoomChat(text: string): Conversation | null {
  const said: Said[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\d{2}:\d{2}:\d{2}\s+From\s+(.+?)(?:\s+to\s+[^:]+?)?\s*:\s*(.*)$/i.exec(line);
    if (m) said.push({ from: m[1]!.trim(), text: m[2]!, at: null });
    else if (said.length > 0 && line.trim() !== '') said.at(-1)!.text = `${said.at(-1)!.text}\n${line.trim()}`.trim();
  }
  return said.length > 0 ? conversation('zoom-chat', 'Zoom chat', false, said) : null;
}

function readTranscript(text: string): Conversation | null {
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // "Robin Example  0:42", then what they said on the lines below.
  if (lines.filter((l) => NAME_THEN_TIME.test(l)).length >= 2) {
    const parts: { from: string | null; text: string }[] = [];
    let from: string | null = null;
    for (const line of lines) {
      const m = NAME_THEN_TIME.exec(line);
      if (m) from = m[1]!.trim();
      else if (from) parts.push({ from, text: line });
    }
    return conversation('transcript', 'Transcript', true, turns(parts));
  }
  // "Robin: what they said", on most lines.
  const read = lines.map(named);
  const withNames = read.filter((r) => r.from).length;
  if (withNames >= 2 && withNames >= lines.length * 0.4) {
    let from: string | null = null;
    const parts = read.map((r) => (r.from ? ((from = r.from), r) : { from, text: r.text }));
    return conversation('transcript', 'Transcript', true, turns(parts));
  }
  return null;
}

/** Words with no names: cut only between sentences, so any piece is still an exact run of it. */
export function inPieces(text: string, size = 400): Said[] {
  const out: Said[] = [];
  for (const paragraph of text.split(/\n\s*\n/)) {
    let piece = '';
    for (const sentence of paragraph.match(/[^.!?]+(?:[.!?]+["'”’)]*|$)\s*/g) ?? [paragraph]) {
      if (piece && piece.length + sentence.length > size) {
        out.push({ from: null, text: piece.trim(), at: null });
        piece = '';
      }
      piece += sentence;
    }
    if (piece.trim()) out.push({ from: null, text: piece.trim(), at: null });
  }
  return out;
}

/** Works out what a file or pasted text is, and reads it. */
export function readConversation(text: string): Conversation {
  return (
    readWhatsApp(text) ??
    readMeta(text) ??
    readLinkedIn(text) ??
    readCaptions(text) ??
    readZoomChat(text) ??
    readTranscript(text) ??
    conversation('text', 'Transcript', true, inPieces(text))
  );
}
