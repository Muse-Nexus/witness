/**
 * Works out which person in a conversation is the one bringing it in, so Witness can leave
 * their own words out without asking. Only a single clear match counts: a wrong guess would
 * hide someone's kind words, or show the person their own.
 */
import type { Conversation } from './read';

export interface Known {
  /** The chosen file's name. A WhatsApp export is named after the other person. */
  fileName?: string | undefined;
  displayName?: string | null | undefined;
  email?: string | undefined;
}

const words = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);

const same = (a: string, b: string) => {
  const [x, y] = [words(a), words(b)];
  if (x.length === 0 || y.length === 0) return a.trim() === b.trim();
  if (x.join(' ') === y.join(' ')) return true;
  if (x[0] !== y[0]) return false;
  // "Kai" for "Kai Example", or "Kai E."; never "Kai Example" for "Kai Other".
  if (x.length === 1 || y.length === 1) return true;
  const [last, other] = [x.at(-1)!, y.at(-1)!];
  return (last.length === 1 || other.length === 1) && last[0] === other[0];
};

function only(names: string[]): string | null {
  return names.length === 1 ? names[0]! : null;
}

/** Whose words to leave out: a name, or null when they are not in it. */
export interface Me {
  name: string | null;
}

/** Who the person is in this conversation, or null when it is not clear. */
export function whoIsMe(c: Conversation, known: Known): Me | null {
  const name = nameOfMe(c, known);
  if (name) return { name };
  // Only the other person spoke: the file is theirs by name, or it says whose copy it is.
  const [first] = c.people;
  const alone = c.people.length === 1 && (c.owner !== null || (c.kind === 'whatsapp' && known.fileName?.includes(first!)));
  return alone ? { name: null } : null;
}

function nameOfMe(c: Conversation, known: Known): string | null {
  const { people } = c;
  if (c.owner && people.includes(c.owner)) return c.owner;
  const labelled = only(people.filter((p) => /^(?:me|you|myself)$/i.test(p)));
  if (labelled) return labelled;
  if (known.fileName && c.kind === 'whatsapp' && people.length === 2) {
    const other = only(people.filter((p) => known.fileName!.includes(p)));
    if (other) return people.find((p) => p !== other)!;
  }
  const used = only(people.filter((p) => rememberedNames().includes(p)));
  if (used) return used;
  if (known.displayName) {
    const exact = only(people.filter((p) => words(p).join(' ') === words(known.displayName!).join(' ')));
    const match = exact ?? only(people.filter((p) => same(p, known.displayName!)));
    if (match) return match;
  }
  const local = known.email?.split('@')[0]?.split('+')[0] ?? '';
  const parts = words(local);
  if (parts.length === 0) return null;
  // kai@ is Kai; kai.example@ and kaiexample@ are Kai Example.
  return only(people.filter((p) => words(p).join('') === parts.join('') || (words(p).length === 1 && words(p)[0] === parts[0])));
}

const KEY = 'witness.my-names';

/** Names the person has said are theirs, in this browser. */
export function rememberedNames(): string[] {
  try {
    const names: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(names) ? names.filter((n): n is string => typeof n === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberName(name: string, mine: boolean): void {
  try {
    const others = rememberedNames().filter((n) => n !== name);
    localStorage.setItem(KEY, JSON.stringify(mine ? [...others, name].slice(-20) : others));
  } catch {
    // Private browsing: it asks again next time.
  }
}
