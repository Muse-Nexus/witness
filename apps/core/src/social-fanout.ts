/**
 * Comments and messages from the person's own social accounts, through Social Fanout
 * (SPEC §8, "Social media"). Social Fanout holds the networks' permissions; Witness holds
 * none, and nothing here can post.
 *
 * Setting up: the person pastes their Social Fanout key once. Witness uses it in that one
 * request, to ask for new comments and messages to be sent here (and, if they want, to look
 * back over the ones already there), then forgets it. What is kept is only the signing secret
 * for those deliveries, encrypted, which can check a delivery and nothing else.
 *
 * Each delivery is signed. The rules run first, and anything they exclude is dropped with
 * nothing written, so a busy post costs nothing and leaves nothing. What is left always waits
 * in maybe: comments are public, and kind words from strangers are often sales.
 */
import { detect, normalizeForDedupe, MAX_TEXT_CHARS } from '@witness/detector';
import { capture, createJudge, type CaptureDeps, type CaptureInput } from './capture.js';
import { appLink } from './env.js';
import { newId } from './store/db.js';
import { ApiError, badRequest } from './http/errors.js';
import { saveSocialLink, touchSocialLink, type SocialLinkRow } from './store/social.js';
import { AccountGone } from './store/users.js';

export const SOCIAL_EVENTS = ['comment.received', 'message.received'] as const;
export const SIGNATURE_HEADER = 'socialfanout-signature';
/** How far a delivery's time may be from now. */
export const SIGNATURE_TOLERANCE_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15_000;
/** Social Fanout returns at most this many, newest first. */
const LOOK_BACK_LIMIT = 200;
/** The most a look back puts in maybe. */
export const LOOK_BACK_KEEP = 40;

const PLATFORMS: Record<string, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  threads: 'Threads',
  bluesky: 'Bluesky',
  linkedin: 'LinkedIn',
  youtube: 'YouTube',
  reddit: 'Reddit',
  x: 'X',
};

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

function str(value: unknown, max: number): string | undefined {
  return typeof value === 'string' && value.trim() !== '' && value.length <= max ? value.trim() : undefined;
}

/**
 * A Social Fanout event as a capture, or null when there is nothing in it to keep. The words
 * are passed on exactly as they came.
 */
export function socialCapture(data: unknown): CaptureInput | null {
  if (typeof data !== 'object' || data === null) return null;
  const e = data as Record<string, unknown>;
  if (typeof e.text !== 'string' || e.text.trim() === '' || e.text.length > MAX_TEXT_CHARS) return null;
  const kind = e.eventType === 'message' ? 'message' : e.eventType === 'comment' || e.eventType === 'mention' ? 'comment' : null;
  const externalId = str(e.externalId, 300);
  if (!kind || !externalId) return null;
  const platformId = (str(e.platform, 40) ?? '').toLowerCase();
  const platform = Object.hasOwn(PLATFORMS, platformId) ? PLATFORMS[platformId]! : 'Social media';
  const fromName = str(e.authorName, 200);
  const at = Date.parse(str(e.providerOccurredAt, 40) ?? str(e.receivedAt, 40) ?? '');
  // Deliveries name the author but give no account id, so "never save from" goes by the name
  // on that network, written name@network (a bare word would read as a business text's
  // sender to the detector). It is hashed like any other handle.
  const name = fromName ? normalizeForDedupe(fromName) : '';
  return {
    sourceType: 'import',
    text: e.text,
    fromName: fromName ?? null,
    fromHandle: name ? `${name}@${platformId || 'social'}`.slice(0, 320) : null,
    occurredAt: Number.isNaN(at) ? null : at,
    sourceRef: `social:${platformId}:${externalId}`,
    sourceLabel: `${platform} ${kind}`,
    threadKind: kind === 'message' ? 'direct' : 'group',
    reviewOnly: true,
  };
}

/** Takes in one event. Returns whether it got as far as being kept (or was there already). */
async function takeIn(deps: CaptureDeps, userId: string, data: unknown): Promise<boolean> {
  const input = socialCapture(data);
  if (!input) return false;
  const verdict = detect({ text: input.text!, channel: 'text', ...(input.threadKind ? { threadKind: input.threadKind } : {}) });
  if (verdict.decision === 'exclude') return false;
  const result = await capture(deps, userId, input);
  return result.status === 'maybe';
}

/** Checks "t=<unix seconds>,v1=<hex>": HMAC-SHA256 of "<t>.<body>", and that it is recent. */
export async function verifySignature(secret: string, header: string | undefined, body: string, now: number): Promise<boolean> {
  const match = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(header?.trim() ?? '');
  if (!match) return false;
  if (Math.abs(now - Number(match[1]) * 1000) > SIGNATURE_TOLERANCE_MS) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const mac = Uint8Array.from(match[2]!.match(/../g)!, (h) => parseInt(h, 16));
  return crypto.subtle.verify('HMAC', key, mac, encoder.encode(`${match[1]}.${body}`));
}

/** One signed delivery. False when it cannot be trusted. */
export async function receiveSocialEvent(deps: Omit<CaptureDeps, 'judge'>, link: SocialLinkRow, header: string | undefined, body: string): Promise<boolean> {
  const secret = await deps.keyring.decryptText(link.user_id, link.secret_ct);
  if (!(await verifySignature(secret, header, body, deps.now))) return false;
  let event: { type?: unknown; data?: unknown } | null;
  try {
    event = JSON.parse(body) as typeof event;
  } catch {
    return true;
  }
  await touchSocialLink(deps.env.DB, link.id, deps.now);
  if ((SOCIAL_EVENTS as readonly unknown[]).includes(event?.type)) {
    await takeIn({ ...deps, judge: createJudge(deps.env, deps.cfg) }, link.user_id, event?.data);
  }
  return true;
}

const REFUSED = 'Social Fanout did not accept that key. Copy it again from your Social Fanout dashboard.';
const UNREACHABLE = () => new ApiError(502, 'social_fanout_unreachable', 'Social Fanout could not be reached. Nothing was connected. Try again in a moment.');

async function ask(fetcher: Fetch, url: string, apiKey: string, init: { method?: string; body?: unknown } = {}): Promise<{ status: number; body: Record<string, unknown> }> {
  let res: Response;
  try {
    res = await fetcher(url, {
      method: init.method ?? 'GET',
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      // Never follow a redirect with someone's key.
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw UNREACHABLE();
  }
  const body = (await res.json().catch(() => null)) as unknown;
  return { status: res.status, body: typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {} };
}

/**
 * Connects the person's Social Fanout. `apiKey` is used here and nowhere else: never stored,
 * logged or returned.
 */
export async function connectSocialFanout(
  deps: Omit<CaptureDeps, 'judge'>,
  userId: string,
  input: { apiKey: string; lookBack: boolean },
  fetcher: Fetch = (url, init) => fetch(url, init),
): Promise<void> {
  const base = deps.cfg.socialFanoutUrl;
  // Reading the inbox first also says whether the key is good and its plan has an inbox at all.
  const inbox = await ask(fetcher, `${base}/v1/inbox?limit=${LOOK_BACK_LIMIT}`, input.apiKey);
  if (inbox.status === 401 || inbox.status === 403) throw badRequest(REFUSED, 'social_fanout_key');
  if (inbox.status === 402) {
    throw badRequest('Comments and messages are on Social Fanout\'s Pro plan, and this key is not on it. Nothing was connected.', 'social_fanout_plan');
  }
  if (inbox.status !== 200) throw UNREACHABLE();

  const id = newId();
  const made = await ask(fetcher, `${base}/v1/webhooks`, input.apiKey, {
    method: 'POST',
    body: { url: appLink(deps.cfg, `/api/v1/hooks/social-fanout/${id}`), events: SOCIAL_EVENTS },
  });
  const secret = str(made.body.secret, 200);
  if (made.status !== 201 || !secret) throw UNREACHABLE();
  if (!(await saveSocialLink(deps.env.DB, { id, userId, secretCt: await deps.keyring.encryptText(userId, secret), now: deps.now }))) throw new AccountGone();

  if (!input.lookBack || !Array.isArray(inbox.body.events)) return;
  let kept = 0;
  for (const event of inbox.body.events as unknown[]) {
    if (kept >= LOOK_BACK_KEEP) break;
    // Rules only: this can be months of messages at once, and the person is waiting.
    if (await takeIn({ ...deps, judge: null }, userId, event)) kept += 1;
  }
}
