/** The person's link to Social Fanout (migration 0009). */
import { first, run } from './db.js';

export interface SocialLinkRow {
  id: string;
  user_id: string;
  secret_ct: string;
  created_at: number;
  last_event_at: number | null;
}

export function getSocialLink(db: D1Database, userId: string): Promise<SocialLinkRow | null> {
  return first<SocialLinkRow>(db.prepare('SELECT * FROM social_links WHERE user_id = ?1').bind(userId));
}

/** By the id in the delivery address. Like a token lookup, this query establishes the user. */
export function findSocialLink(db: D1Database, id: string): Promise<SocialLinkRow | null> {
  return first<SocialLinkRow>(db.prepare('SELECT * FROM social_links WHERE id = ?1').bind(id));
}

/** Connecting again replaces the old link, whose address then stops working. Only while the account exists. */
export async function saveSocialLink(db: D1Database, link: { id: string; userId: string; secretCt: string; now: number }): Promise<boolean> {
  const changed = await run(
    db
      .prepare(
        `INSERT INTO social_links (id, user_id, secret_ct, created_at) SELECT ?1, ?2, ?3, ?4
         WHERE EXISTS (SELECT 1 FROM users WHERE id = ?2)
         ON CONFLICT (user_id) DO UPDATE SET id = excluded.id, secret_ct = excluded.secret_ct, created_at = excluded.created_at, last_event_at = NULL`,
      )
      .bind(link.id, link.userId, link.secretCt, link.now),
  );
  return changed > 0;
}

export async function deleteSocialLink(db: D1Database, userId: string): Promise<boolean> {
  return (await run(db.prepare('DELETE FROM social_links WHERE user_id = ?1').bind(userId))) > 0;
}

/** Once a minute is plenty for "last heard from". */
export async function touchSocialLink(db: D1Database, id: string, now: number): Promise<void> {
  await run(db.prepare('UPDATE social_links SET last_event_at = ?2 WHERE id = ?1 AND (last_event_at IS NULL OR last_event_at < ?2 - 60000)').bind(id, now));
}
