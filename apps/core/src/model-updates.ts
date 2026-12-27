/**
 * Keeps the AI check on a current model (SPEC §6, "New models"). Once a week it asks Anthropic
 * which models there are. A newer one in the same family takes the same blind test as the one in
 * use, on made-up messages. If it does as well, Witness switches; if not, nothing changes and
 * the operator is told, so a person can look. Off unless WITNESS_MODEL_UPDATES=auto.
 */
import { anthropicJudge, parseModelSetup } from '@witness/detector';
import { MODEL_CASES, addTallies, compareTallies, emptyTally, runCase, type CaseAnswer, type Tally } from '@witness/detector/model-trial';
import type { AppEnv, Config } from './env.js';
import type { Mailer } from './mail/index.js';
import { first, run } from './store/db.js';

export const CHECK_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
/** Cases per cron tick, each asked of both models (a practice run asks one, so twice as many). */
export const CASES_PER_TICK = 20;
const AT_ONCE = 5;

interface InUse {
  configured: string;
  model: string;
  checked_at: number;
}

interface Trial {
  model: string;
  against: string;
  outcome: 'testing' | 'switched' | 'held' | 'untested';
  next_case: number;
  tallies: string;
  /** 1: only learning how the model answers. Nothing is compared, switched or mailed. */
  practice: number;
  /** What each said, case by case: [the one in use, the new one]. */
  answers: string | null;
}

export interface ListedModel {
  id: string;
  created_at: string;
}

/** The model to ask: one that passed the test, unless the operator has since chosen another. */
export async function modelInUse(db: D1Database, cfg: Pick<Config, 'model' | 'modelUpdates'>): Promise<string> {
  if (cfg.modelUpdates !== 'auto') return cfg.model;
  const row = await first<InUse>(db.prepare('SELECT * FROM model_in_use WHERE id = 1'));
  return row && row.configured === cfg.model ? row.model : cfg.model;
}

/** "claude-haiku-4-5-20251001" is "claude-haiku-4-5". */
const sameModel = (listed: string, name: string) => listed === name || listed.replace(/-\d{8}$/, '') === name;
const familyOf = (model: string) => /^claude-([a-z]+)-\d/.exec(model)?.[1] ?? null;

/** The newest model of the same family (the same price class) that came out after the one in use. */
export function newerModel(listed: readonly ListedModel[], inUse: string): string | null {
  const current = parseModelSetup(inUse).id;
  const family = familyOf(current);
  const at = (m: ListedModel) => Date.parse(m.created_at);
  const mine = listed.find((m) => sameModel(m.id, current));
  // Not listed any more, or not a name this knows how to compare: a person chooses.
  if (!family || !mine) return null;
  const newer = listed.filter((m) => familyOf(m.id) === family && at(m) > at(mine)).sort((a, b) => at(b) - at(a));
  return newer[0]?.id ?? null;
}

/** Anthropic will not take this key: the AI check is not working at all, not only this look. */
class KeyRefused extends Error {
  override name = 'KeyRefused';
}

async function listModels(apiKey: string, fetcher: typeof fetch): Promise<ListedModel[]> {
  const res = await fetcher('https://api.anthropic.com/v1/models?limit=1000', {
    headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 401) throw new KeyRefused('models 401');
  if (!res.ok) throw new Error(`models ${res.status}`);
  const body = (await res.json()) as { data?: unknown };
  return (Array.isArray(body.data) ? body.data : []).filter(
    (m): m is ListedModel => typeof m?.id === 'string' && typeof m?.created_at === 'string',
  );
}

export interface ModelUpdateDeps {
  env: AppEnv;
  cfg: Config;
  mailer: Mailer;
  now: number;
  fetch?: typeof fetch;
}

/** One small step, from the cron: look for a new model, or go on with the test under way. */
export async function stepModelUpdates(deps: ModelUpdateDeps): Promise<string> {
  const { env, cfg, now } = deps;
  if (cfg.modelUpdates !== 'auto' || cfg.judge !== 'anthropic' || !env.ANTHROPIC_API_KEY) return 'off';
  const db = env.DB;
  await run(
    db
      .prepare(
        `INSERT INTO model_in_use (id, configured, model) VALUES (1, ?1, ?1)
         ON CONFLICT (id) DO UPDATE SET configured = ?1, model = ?1, checked_at = 0 WHERE configured <> ?1`,
      )
      .bind(cfg.model),
  );
  const current = (await first<InUse>(db.prepare('SELECT * FROM model_in_use WHERE id = 1')))!;

  await tellOperator(deps);

  const trial = await first<Trial>(db.prepare(`SELECT * FROM model_trials WHERE outcome = 'testing' ORDER BY started_at LIMIT 1`));
  if (trial) {
    // The operator chose another model meanwhile: this comparison answers nothing now.
    if (trial.practice === 0 && trial.against !== current.model) {
      await run(db.prepare('DELETE FROM model_trials WHERE model = ?1').bind(trial.model));
      return 'dropped';
    }
    return testSome(deps, trial);
  }

  if (now - current.checked_at < CHECK_EVERY_MS) return 'waiting';
  // Written first, so a list that will not load is asked for once a week, not every 15 minutes.
  await run(db.prepare('UPDATE model_in_use SET checked_at = ?1 WHERE id = 1').bind(now));
  let listed: ListedModel[];
  try {
    listed = await listModels(env.ANTHROPIC_API_KEY, deps.fetch ?? fetch);
  } catch (error) {
    if (error instanceof KeyRefused) await tellKeyRefused(deps);
    throw error;
  }
  const next = newerModel(listed, current.model);
  if (!next) return 'current';
  // One that was held stays held against this model. One that could not be tested gets another go.
  const started = await run(
    db
      .prepare(
        `INSERT INTO model_trials (model, against, tallies, started_at) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT (model) DO UPDATE SET against = ?2, outcome = 'testing', next_case = 0, tallies = ?3, started_at = ?4, finished_at = NULL, told_at = NULL, practice = 0, answers = NULL
         WHERE model_trials.outcome = 'untested' OR model_trials.against <> ?2`,
      )
      .bind(next, current.model, JSON.stringify([emptyTally(), emptyTally()]), now),
  );
  return started ? 'started' : 'held';
}

async function testSome(deps: ModelUpdateDeps, trial: Trial): Promise<string> {
  const { env, now } = deps;
  const judgeFor = (model: string) =>
    anthropicJudge({ apiKey: env.ANTHROPIC_API_KEY!, model, maxRetries: 2, ...(deps.fetch ? { fetch: deps.fetch } : {}) });
  const practice = trial.practice === 1;
  // Which of the two is asked: both for a test, only the new one for practice.
  const asked = (practice ? [1] : [0, 1]) as (0 | 1)[];
  const judges = [judgeFor(trial.against), judgeFor(trial.model)] as const;
  const batch = MODEL_CASES.slice(trial.next_case, trial.next_case + (practice ? 2 : 1) * CASES_PER_TICK);
  const tallies = JSON.parse(trial.tallies) as [Tally, Tally];
  const answers = JSON.parse(trial.answers ?? '[[],[]]') as [CaseAnswer[], CaseAnswer[]];
  for (let i = 0; i < batch.length; i += AT_ONCE) {
    const results = await Promise.all(batch.slice(i, i + AT_ONCE).flatMap((test) => asked.map(async (which) => ({ which, ...(await runCase(test, judges[which])) }))));
    for (const { which, tally, answer } of results) {
      tallies[which] = addTallies(tallies[which], tally);
      answers[which].push(answer);
    }
  }
  const done = trial.next_case + batch.length;
  const db = env.DB;
  // Only if no other run got here first, so no case is counted twice.
  const moved = await run(
    db
      .prepare(`UPDATE model_trials SET next_case = ?3, tallies = ?4, answers = ?5 WHERE model = ?1 AND next_case = ?2 AND outcome = 'testing'`)
      .bind(trial.model, trial.next_case, done, JSON.stringify(tallies), JSON.stringify(answers)),
  );
  if (!moved || done < MODEL_CASES.length) return 'testing';

  if (practice) {
    // For a person to read. 'held' because nothing was switched.
    await run(db.prepare(`UPDATE model_trials SET outcome = 'held', finished_at = ?2, told_at = ?2 WHERE model = ?1`).bind(trial.model, now));
    return 'practiced';
  }

  const verdict = compareTallies(tallies[0], tallies[1]);
  const outcome = verdict === 'pass' ? 'switched' : verdict === 'fail' ? 'held' : 'untested';
  await db.batch([
    db.prepare('UPDATE model_trials SET outcome = ?2, finished_at = ?3 WHERE model = ?1').bind(trial.model, outcome, now),
    ...(outcome === 'switched' ? [db.prepare('UPDATE model_in_use SET model = ?1 WHERE id = 1 AND model = ?2').bind(trial.model, trial.against)] : []),
  ]);
  await tellOperator(deps);
  return outcome;
}

/** Once a week at most, like the look itself. Without it the AI check stops and nothing says so. */
async function tellKeyRefused({ cfg, mailer }: ModelUpdateDeps): Promise<void> {
  if (!cfg.operatorEmail) return;
  const lines = [
    'Anthropic refused this Witness’s key, so the optional AI check is not working. Witness still keeps what its rules find.',
    'To fix it, put a working key in the ANTHROPIC_API_KEY secret.',
  ];
  await mailer.send({
    kind: 'operator',
    to: cfg.operatorEmail,
    subject: 'Witness: the AI check is not working',
    text: lines.join('\n\n'),
    html: lines.map((l) => `<p>${l}</p>`).join(''),
  });
}

/** One plain email to whoever runs this Witness, about models and numbers only. */
async function tellOperator(deps: ModelUpdateDeps): Promise<void> {
  const { env, cfg, mailer, now } = deps;
  if (!cfg.operatorEmail) return;
  const db = env.DB;
  const trial = await first<Trial>(db.prepare(`SELECT * FROM model_trials WHERE outcome <> 'testing' AND told_at IS NULL LIMIT 1`));
  if (!trial) return;
  // Claimed before sending: at most one email, even if two runs overlap.
  const claimed = await run(db.prepare('UPDATE model_trials SET told_at = ?2 WHERE model = ?1 AND told_at IS NULL').bind(trial.model, now));
  if (!claimed) return;
  const [old, fresh] = JSON.parse(trial.tallies) as [Tally, Tally];
  const what = {
    switched: `Witness now uses ${trial.model}. It did as well as ${trial.against} on the same test.`,
    held: `Witness still uses ${trial.against}. ${trial.model} did not do as well on the same test, so it needs a person to look.`,
    untested: `Witness still uses ${trial.against}. The test of ${trial.model} did not get enough answers to compare, and will be tried again next week.`,
    testing: '',
  }[trial.outcome];
  const wanted = MODEL_CASES.filter((c) => c.want).length;
  const line = (name: string, t: Tally) => `${name}: found ${t.found} of ${wanted} kind messages, took ${t.wrong} that were not, no answer to ${t.unanswered}.`;
  const lines = [what, line(trial.against, old), line(trial.model, fresh), 'The test uses made-up messages. Nobody’s real messages were read.'];
  try {
    await mailer.send({
      kind: 'operator',
      to: cfg.operatorEmail,
      subject: trial.outcome === 'switched' ? `Witness moved to ${trial.model}` : `Witness stayed on ${trial.against}`,
      text: lines.join('\n\n'),
      html: lines.map((l) => `<p>${l}</p>`).join(''),
    });
  } catch (error) {
    await run(db.prepare('UPDATE model_trials SET told_at = NULL WHERE model = ?1').bind(trial.model));
    console.error(JSON.stringify({ event: 'model_updates.mail_error', error: error instanceof Error ? error.name : 'unknown' }));
  }
}
