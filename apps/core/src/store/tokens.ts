/** Agent and device tokens (bearer). Only the SHA-256 hash is stored. */
import { all, first, newId, run } from './db.js';

/**
 * Where an assistant may look for kind words on its own (SPEC §9, `witness_gather`). One
 * switch each, all off until the person turns one on; each is its own scope, `gather:<source>`.
 */
export const GATHER_SOURCES = ['social', 'chats', 'meetings', 'recordings', 'notes', 'email'] as const;
export type GatherSource = (typeof GATHER_SOURCES)[number];
export type GatherScope = `gather:${GatherSource}`;
const GATHER_SCOPES = GATHER_SOURCES.map((s) => `gather:${s}` as const);

/** `told`: keep good things the person tells the assistant, without being asked each time (SPEC §9, `witness_told`). */
export const AGENT_SCOPES = ['status', 'offer', 'reveal', 'search', 'add', 'pause', 'told', ...GATHER_SCOPES] as const;
/**
 * What a new assistant key gets unless the person chooses otherwise. `search` hands over
 * evidence without the offer-and-yes step, and `gather:*` lets an assistant send in what it
 * finds without being handed it, and `told` lets it keep what they mention, so all are off
 * unless they turn them on.
 */
export const DEFAULT_AGENT_SCOPES = ['status', 'offer', 'reveal', 'add', 'pause'] as const;
export const DEVICE_SCOPES = ['capture', 'status'] as const;
export type AgentScope = (typeof AGENT_SCOPES)[number];
export type DeviceScope = (typeof DEVICE_SCOPES)[number];
export type Scope = AgentScope | DeviceScope;
export type TokenKind = 'agent' | 'device';

export interface TokenRow {
  id: string;
  user_id: string;
  kind: TokenKind;
  label: string;
  token_hash: string;
  scopes: string;
  created_at: number;
  last_used_at: number | null;
  revoked_at: number | null;
}

export interface TokenInfo {
  id: string;
  kind: TokenKind;
  label: string;
  scopes: Scope[];
  createdAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
}

export function parseScopes(json: string): Scope[] {
  try {
    const value: unknown = JSON.parse(json);
    const known = new Set<string>([...AGENT_SCOPES, ...DEVICE_SCOPES]);
    return Array.isArray(value) ? value.filter((s): s is Scope => typeof s === 'string' && known.has(s)) : [];
  } catch {
    return [];
  }
}

export function tokenInfo(row: TokenRow): TokenInfo {
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    scopes: parseScopes(row.scopes),
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at,
    revokedAt: row.revoked_at,
  };
}

export async function createToken(
  db: D1Database,
  input: { userId: string; kind: TokenKind; label: string; tokenHash: string; scopes: Scope[]; now: number },
): Promise<TokenRow> {
  const row: TokenRow = {
    id: newId(),
    user_id: input.userId,
    kind: input.kind,
    label: input.label,
    token_hash: input.tokenHash,
    scopes: JSON.stringify(input.scopes),
    created_at: input.now,
    last_used_at: null,
    revoked_at: null,
  };
  await run(
    db
      .prepare('INSERT INTO tokens (id, user_id, kind, label, token_hash, scopes, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
      .bind(row.id, row.user_id, row.kind, row.label, row.token_hash, row.scopes, row.created_at),
  );
  return row;
}

export function listTokens(db: D1Database, userId: string): Promise<TokenRow[]> {
  return all<TokenRow>(
    db.prepare('SELECT * FROM tokens WHERE user_id = ?1 AND revoked_at IS NULL ORDER BY created_at DESC').bind(userId),
  );
}

/** The sources a key may gather from. */
export function gatherSourcesOf(scopes: readonly string[]): GatherSource[] {
  return GATHER_SOURCES.filter((s) => scopes.includes(`gather:${s}`));
}

/** The switches the person can flip on an assistant key they already have. One left out stays as it is. */
export interface AgentSwitches {
  /** The whole list of places it may look on its own. */
  gather?: readonly GatherSource[] | undefined;
  told?: boolean | undefined;
}

/** Sets an assistant key's switches; its other permissions stay as they are. */
export async function setAgentSwitches(db: D1Database, userId: string, tokenId: string, set: AgentSwitches): Promise<TokenRow | null> {
  const row = await first<TokenRow>(
    db.prepare("SELECT * FROM tokens WHERE id = ?1 AND user_id = ?2 AND kind = 'agent' AND revoked_at IS NULL").bind(tokenId, userId),
  );
  if (!row) return null;
  const current = parseScopes(row.scopes);
  const sources = set.gather ?? gatherSourcesOf(current);
  const told = set.told ?? current.includes('told');
  const scopes = JSON.stringify([
    ...current.filter((s) => s !== 'told' && !s.startsWith('gather:')),
    ...(told ? ['told'] : []),
    ...GATHER_SOURCES.filter((s) => sources.includes(s)).map((s) => `gather:${s}`),
  ]);
  // Only over the scopes just read, so two changes at once never bring back a switch turned off.
  const changed = await run(
    db.prepare('UPDATE tokens SET scopes = ?3 WHERE id = ?1 AND user_id = ?2 AND scopes = ?4 AND revoked_at IS NULL').bind(tokenId, userId, scopes, row.scopes),
  );
  return changed > 0 ? { ...row, scopes } : null;
}

export async function revokeToken(db: D1Database, userId: string, tokenId: string, now: number): Promise<boolean> {
  const changed = await run(
    db.prepare('UPDATE tokens SET revoked_at = ?3 WHERE id = ?2 AND user_id = ?1 AND revoked_at IS NULL').bind(userId, tokenId, now),
  );
  return changed > 0;
}

/** Looks a bearer token up by hash. This is the one query that starts without a user id: it establishes it. */
export function findActiveToken(db: D1Database, tokenHash: string): Promise<TokenRow | null> {
  return first<TokenRow>(db.prepare('SELECT * FROM tokens WHERE token_hash = ?1 AND revoked_at IS NULL').bind(tokenHash));
}

export async function touchToken(db: D1Database, userId: string, tokenId: string, now: number): Promise<void> {
  // Once a minute is plenty for "last used"; skip the write otherwise.
  await run(
    db
      .prepare('UPDATE tokens SET last_used_at = ?3 WHERE id = ?2 AND user_id = ?1 AND (last_used_at IS NULL OR last_used_at < ?3 - 60000)')
      .bind(userId, tokenId, now),
  );
}
