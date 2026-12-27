/**
 * Counts of what people do with Witness (SPEC §8, "Counts"). One number per person, day and
 * action from this fixed list: never words, names, senders, item ids or times of day.
 */
import { run } from './db.js';

export const USES = [
  'opened', // a day Witness was opened in the browser
  'look_back', // a month or year looked at
  'held', // something held close
  'maybe_kept',
  'maybe_removed',
  // The same two for what the closer look found, to tell whether it finds the right things.
  'closer_kept',
  'closer_removed',
] as const;
export type Use = (typeof USES)[number];

/** Adds one. Only while the account exists, and never the reason a request fails. */
export async function countUse(db: D1Database, userId: string, what: Use, now: number): Promise<void> {
  try {
    await run(
      db
        .prepare(
          `INSERT INTO usage_days (user_id, day, what, n)
           SELECT ?1, ?2, ?3, 1 WHERE EXISTS (SELECT 1 FROM users WHERE id = ?1)
           ON CONFLICT (user_id, day, what) DO UPDATE SET n = n + 1`,
        )
        .bind(userId, new Date(now).toISOString().slice(0, 10), what),
    );
  } catch (error) {
    console.error(JSON.stringify({ event: 'usage.not_counted', error: error instanceof Error ? error.name : 'unknown' }));
  }
}

/** That someone left, and roughly how long after signing up. It belongs to nobody: there is no account to tie it to. */
export function leftRecord(db: D1Database, createdAt: number, now: number): D1PreparedStatement {
  const days = (now - createdAt) / 86_400_000;
  const what = days < 7 ? 'left_first_week' : days < 30 ? 'left_first_month' : 'left_later';
  return db
    .prepare(`INSERT INTO usage_days (user_id, day, what, n) VALUES ('', ?1, ?2, 1) ON CONFLICT (user_id, day, what) DO UPDATE SET n = n + 1`)
    .bind(new Date(now).toISOString().slice(0, 10), what);
}

/** Which count a decision about something in Maybe is. */
export function maybeDecision(reasons: string | null, kept: boolean): Use {
  const closer = reasons?.includes('"model:closer_look"') === true;
  return `${closer ? 'closer' : 'maybe'}_${kept ? 'kept' : 'removed'}`;
}
