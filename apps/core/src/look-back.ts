/**
 * Look back: a month or a year of what was kept, on one page (SPEC §8, "Look back").
 *
 * Nothing is ranked. What the person holds close comes first; then one thing from each person,
 * and round again, so nobody crowds the others out. Shown in the order it happened.
 */
import { normalizeForDedupe } from '@witness/detector';
import type { Keyring } from './crypto.js';
import { showableDate } from './dates.js';
import { isValidTimeZone, zonedParts } from './rhythm.js';
import { all } from './store/db.js';

export const LOOK_BACK_LIMIT = { month: 12, year: 24 } as const;

export interface LookBackRow {
  id: string;
  sender_key: string | null;
  occurred_at: number | null;
  held_at: number | null;
  from_name_ct?: string | null;
  /** Who it is from when there is no sender key: their name, normalized (nameUnkeyed). */
  who?: string;
}

/** What other people said or sent, that has a date. The person's own words are not part of it. */
export function lookBackRows(db: D1Database, userId: string): Promise<LookBackRow[]> {
  return all<LookBackRow>(
    db
      .prepare(
        `SELECT id, sender_key, occurred_at, held_at, from_name_ct FROM items
         WHERE user_id = ?1 AND status = 'saved' AND own = 0 AND occurred_at IS NOT NULL ORDER BY occurred_at ASC, id ASC`,
      )
      .bind(userId),
  );
}

/** "2026-12" for a moment, in the person's time zone; null for a date nothing can show. */
export function monthOf(at: number | null, timeZone: string): string | null {
  const shown = showableDate(at);
  if (shown === null) return null;
  const p = zonedParts(shown, isValidTimeZone(timeZone) ? timeZone : 'UTC');
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}`;
}

/** The months and years there is something from, newest first. */
export function periodsOf(rows: readonly LookBackRow[], timeZone: string): { months: string[]; years: string[] } {
  const months = [...new Set(rows.map((r) => monthOf(r.occurred_at, timeZone)).filter((m) => m !== null))].sort().reverse();
  return { months, years: [...new Set(months.map((m) => m.slice(0, 4)))] };
}

/** Names read for one page: enough for any month or year typed in by hand. */
const MAX_NAMES = 500;

/** Things added by hand carry a name and no sender key. This reads those names, so one person counts once. */
export async function nameUnkeyed(rows: readonly LookBackRow[], period: string, timeZone: string, keyring: Keyring, userId: string): Promise<void> {
  const unkeyed = rows.filter((r) => r.sender_key === null && r.from_name_ct && (monthOf(r.occurred_at, timeZone) ?? '').startsWith(period)).slice(0, MAX_NAMES);
  await Promise.all(
    unkeyed.map(async (r) => {
      const name = normalizeForDedupe((await keyring.decryptOptional(userId, r.from_name_ct!)) ?? '');
      if (name) r.who = `name:${name}`;
    }),
  );
}

/** The ids to show for "2026" or "2026-12", oldest first. */
export function chooseLookBack(rows: readonly LookBackRow[], period: string, timeZone: string): string[] {
  const limit = period.length === 4 ? LOOK_BACK_LIMIT.year : LOOK_BACK_LIMIT.month;
  const inPeriod = rows.filter((r) => (monthOf(r.occurred_at, timeZone) ?? '').startsWith(period));
  const chosen = new Set(
    inPeriod
      .filter((r) => r.held_at !== null)
      .sort((a, b) => b.held_at! - a.held_at!)
      .slice(0, limit)
      .map((r) => r.id),
  );
  const people = new Map<string, LookBackRow[]>();
  for (const row of inPeriod) {
    if (chosen.has(row.id)) continue;
    // Something from nobody known stands alone, rather than all of them counting as one person.
    const who = row.sender_key ?? row.who ?? row.id;
    const theirs = people.get(who);
    if (!theirs) people.set(who, [row]);
    else if (theirs.length < limit) theirs.push(row);
  }
  for (let round = 0; chosen.size < limit; round += 1) {
    const before = chosen.size;
    for (const theirs of people.values()) {
      const next = theirs[round];
      if (next && chosen.size < limit) chosen.add(next.id);
    }
    if (chosen.size === before) break;
  }
  return inPeriod.filter((r) => chosen.has(r.id)).map((r) => r.id);
}
