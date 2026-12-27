/**
 * Environment and configuration. `Env` is generated from wrangler.jsonc by
 * `bun run types` (worker-configuration.d.ts); this file adds the optional
 * secrets and turns the string vars into a typed config.
 */

export type AppEnv = Omit<Env, 'EMAIL' | 'SOCIAL_FANOUT_URL'> & {
  /** Optional: self-hosters using Resend or the log mailer may remove the binding. */
  EMAIL?: SendEmail;
  RESEND_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  /** Explicit operator retention opt-in; absent/off preserves existing discards. */
  WITNESS_PERSONAL_LIST_REVIEW?: string;
  /** Where Social Fanout runs, for people who host their own. Defaults to https://socialfanout.com. */
  SOCIAL_FANOUT_URL?: string;
  /** Public OAuth client id for "Continue with Google". Absent: email links only. */
  GOOGLE_CLIENT_ID?: string;
  /** `auto`: test newer models and switch to one that does as well. Default `off`. */
  WITNESS_MODEL_UPDATES?: string;
  /** Most AI checks a day, for one person and for everyone together. Each is a paid model call. */
  WITNESS_AI_CHECKS_PER_PERSON?: string;
  WITNESS_AI_CHECKS_PER_DAY?: string;
  /** Where to tell whoever runs this Witness how a model test went, or that the day's limit was reached. */
  OPERATOR_EMAIL?: string;
};

export type MailerKind = 'log' | 'cloudflare' | 'resend';
export type InboundAddressStyle = 'plus' | 'local';

export interface Config {
  appUrl: URL;
  /** Origin of APP_URL, e.g. "https://witness.example.com". */
  appOrigin: string;
  inboundDomain: string;
  /** `plus`: INBOUND_PLUS_USER+<slug>@domain (one routing rule). `local`: <slug>@domain (catch-all). */
  inboundAddressStyle: InboundAddressStyle;
  /** The mailbox that carries plus addresses, e.g. "witness". */
  inboundPlusUser: string;
  mailFrom: { email: string; name: string };
  mailer: MailerKind;
  signups: 'open' | 'invite';
  allowedEmails: ReadonlySet<string>;
  judge: 'none' | 'anthropic';
  personalListReview: boolean;
  model: string;
  modelUpdates: 'off' | 'auto';
  /** Most AI checks a day. Past them the rules decide alone. */
  aiChecksPerDay: { person: number; all: number };
  operatorEmail: string | null;
  /** Origin of Social Fanout. Only the operator sets it: a person's key is sent here. */
  socialFanoutUrl: string;
  /** OAuth client id for signing in with Google, or null when that is not offered. */
  googleClientId: string | null;
  /** Cookies get `Secure` everywhere except plain-http localhost development. */
  secureCookies: boolean;
  /** GET /api/v1/dev/outbox exists only for the log mailer on localhost. */
  devOutbox: boolean;
}

export class ConfigError extends Error {
  override name = 'ConfigError';
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function isLocalhost(url: URL): boolean {
  return LOCAL_HOSTS.has(url.hostname);
}

/** Parses `Name <addr@example.com>` or a bare address. */
export function parseMailbox(value: string): { email: string; name: string } {
  const bare = value.trim();
  // Index lookups rather than a backtracking pattern: linear for any input.
  const open = bare.lastIndexOf('<');
  if (open >= 0 && bare.endsWith('>')) {
    const email = bare.slice(open + 1, -1).trim();
    if (/^[^<>\s@]+@[^<>\s@]+$/.test(email)) {
      let name = bare.slice(0, open).trim();
      if (name.startsWith('"')) name = name.slice(1);
      if (name.endsWith('"')) name = name.slice(0, -1);
      return { name: name.trim(), email };
    }
  }
  if (/^[^\s@]+@[^\s@]+$/.test(bare)) return { name: '', email: bare };
  throw new ConfigError('MAIL_FROM must be an email address, optionally with a display name');
}

function oneOf<T extends string>(value: string | undefined, allowed: readonly T[], fallback: T, name: string): T {
  const v = (value ?? '').trim().toLowerCase();
  if (v === '') return fallback;
  if ((allowed as readonly string[]).includes(v)) return v as T;
  throw new ConfigError(`${name} must be one of: ${allowed.join(', ')}`);
}

/** The mailbox name for plus addresses: lowercase letters, digits, dots, dashes, underscores; no "+". */
function plusUser(value: string | undefined): string {
  const v = (value ?? '').trim().toLowerCase();
  if (v === '') return 'witness';
  if (!/^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/.test(v)) throw new ConfigError('INBOUND_PLUS_USER must be a plain mailbox name such as "witness" (letters, digits, . _ -)');
  return v;
}

/** A person's Witness address, in the configured style (SPEC §8, "Inbound email"). */
export function inboundAddressFor(cfg: Config, slug: string): string {
  return cfg.inboundAddressStyle === 'plus' ? `${cfg.inboundPlusUser}+${slug}@${cfg.inboundDomain}` : `${slug}@${cfg.inboundDomain}`;
}

/**
 * The slug an inbound recipient addresses, in either style, whatever the configured one:
 * `<plusUser>+<slug>[+tag]@domain` or `<slug>[+tag]@domain`. Null for anything else.
 */
export function inboundSlugOf(cfg: Config, recipient: string): string | null {
  const address = recipient.trim().toLowerCase();
  const at = address.lastIndexOf('@');
  if (at <= 0 || address.slice(at + 1) !== cfg.inboundDomain) return null;
  const local = address.slice(0, at);
  const plusPrefix = `${cfg.inboundPlusUser}+`;
  const candidate = local.startsWith(plusPrefix) ? local.slice(plusPrefix.length).split('+')[0]! : local.split('+')[0]!;
  return /^[a-z0-9]{10}$/.test(candidate) ? candidate : null;
}

/** An https origin (plain http only on this machine, for development). */
function socialFanoutOrigin(value: string | undefined): string {
  const v = (value ?? '').trim();
  if (v === '') return 'https://socialfanout.com';
  let url: URL;
  try {
    url = new URL(v);
  } catch {
    throw new ConfigError('SOCIAL_FANOUT_URL must be an absolute URL');
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalhost(url))) throw new ConfigError('SOCIAL_FANOUT_URL must use https');
  return url.origin;
}

function wholeNumber(value: string | undefined, fallback: number, name: string): number {
  const v = (value ?? '').trim();
  if (v === '') return fallback;
  if (!/^\d{1,7}$/.test(v)) throw new ConfigError(`${name} must be a whole number`);
  return Number(v);
}

/** A Google client id is public, but a client secret pasted here by mistake must never be served. */
function googleClientId(value: string | undefined): string | null {
  const v = (value ?? '').trim();
  if (v === '') return null;
  if (!/^[0-9a-z-]+\.apps\.googleusercontent\.com$/.test(v)) throw new ConfigError('GOOGLE_CLIENT_ID must look like 1234-abc.apps.googleusercontent.com');
  return v;
}

export function config(env: AppEnv): Config {
  let appUrl: URL;
  try {
    appUrl = new URL(env.APP_URL);
  } catch {
    throw new ConfigError('APP_URL must be an absolute URL');
  }
  const mailer = oneOf(env.MAILER, ['log', 'cloudflare', 'resend'] as const, 'log', 'MAILER');
  const judgeRequested = oneOf(env.WITNESS_JUDGE, ['none', 'anthropic'] as const, 'none', 'WITNESS_JUDGE');
  const local = isLocalhost(appUrl);
  return {
    appUrl,
    personalListReview: oneOf(env.WITNESS_PERSONAL_LIST_REVIEW, ['off', 'review'] as const, 'off', 'WITNESS_PERSONAL_LIST_REVIEW') === 'review',
    appOrigin: appUrl.origin,
    inboundDomain: (env.INBOUND_DOMAIN ?? '').trim().toLowerCase(),
    inboundAddressStyle: oneOf(env.INBOUND_ADDRESS_STYLE, ['plus', 'local'] as const, 'plus', 'INBOUND_ADDRESS_STYLE'),
    inboundPlusUser: plusUser(env.INBOUND_PLUS_USER),
    mailFrom: parseMailbox(env.MAIL_FROM),
    mailer,
    signups: oneOf(env.SIGNUPS, ['open', 'invite'] as const, 'invite', 'SIGNUPS'),
    allowedEmails: new Set(
      (env.ALLOWED_EMAILS ?? '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
    // The model stage only runs with a key; without one the rules verdict stands.
    judge: judgeRequested === 'anthropic' && env.ANTHROPIC_API_KEY ? 'anthropic' : 'none',
    socialFanoutUrl: socialFanoutOrigin(env.SOCIAL_FANOUT_URL),
    model: (env.WITNESS_MODEL ?? '').trim() || 'claude-haiku-4-5',
    modelUpdates: oneOf(env.WITNESS_MODEL_UPDATES, ['off', 'auto'] as const, 'off', 'WITNESS_MODEL_UPDATES'),
    aiChecksPerDay: {
      person: wholeNumber(env.WITNESS_AI_CHECKS_PER_PERSON, 50, 'WITNESS_AI_CHECKS_PER_PERSON'),
      all: wholeNumber(env.WITNESS_AI_CHECKS_PER_DAY, 500, 'WITNESS_AI_CHECKS_PER_DAY'),
    },
    operatorEmail: (env.OPERATOR_EMAIL ?? '').trim() || null,
    googleClientId: googleClientId(env.GOOGLE_CLIENT_ID),
    secureCookies: !(local && appUrl.protocol === 'http:'),
    devOutbox: mailer === 'log' && local,
  };
}

/**
 * Local-development settings must never serve the public: MAILER=log prints sign-in links
 * and keeps mail in a readable outbox, and a localhost APP_URL turns off Secure cookies and
 * points every emailed link at localhost. On any other host this throws, so a deployment
 * that still has them fails closed instead of leaking sign-in links.
 */
export function assertServesHost(cfg: Config, requestUrl: URL): void {
  if (isLocalhost(requestUrl)) return;
  if (cfg.mailer === 'log') {
    throw new ConfigError('MAILER=log is for local development only. Set MAILER to cloudflare or resend before serving this host.');
  }
  if (isLocalhost(cfg.appUrl)) {
    throw new ConfigError('APP_URL still points at localhost. Set it to this deployment\'s https address.');
  }
}

/** Absolute URL on this deployment. */
export function appLink(cfg: Config, path: string): string {
  return new URL(path, cfg.appUrl).toString();
}
