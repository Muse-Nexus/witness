#!/usr/bin/env node
/**
 * How a Witness is being used, in numbers (docs/SELF_HOSTING.md, "Numbers"). Totals only:
 * no person, address or word is read out. Run from apps/core:
 *   node scripts/numbers.mjs [-c wrangler.production.jsonc] [--local]
 */
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const at = args.indexOf('-c');
const cfg = at >= 0 ? ['-c', args[at + 1]] : [];
const where = args.includes('--local') ? '--local' : '--remote';
const DAY = 86_400_000;
const now = Date.now();
const day = (back) => new Date(now - back * DAY).toISOString().slice(0, 10);

function rows(sql) {
  const run = spawnSync('../../node_modules/.bin/wrangler', ['d1', 'execute', 'witness', where, ...cfg, '--json', '--command', sql.replace(/\s+/g, ' ')], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (run.status !== 0) throw new Error((run.stderr || run.stdout || String(run.error)).slice(-500));
  return JSON.parse(run.stdout.slice(run.stdout.indexOf('[')))[0].results;
}

// "In use" is a day it was opened or a day an email went out: Witness mostly works without being opened.
const LAST_USED = `MAX(COALESCE((SELECT MAX(unixepoch(day) * 1000) FROM usage_days d WHERE d.user_id = u.id AND d.what = 'opened'), 0),
  COALESCE((SELECT MAX(sent_at) FROM deliveries x WHERE x.user_id = u.id AND x.status = 'sent'), 0))`;

const [people] = rows(`SELECT COUNT(*) AS accounts,
  COALESCE(SUM(created_at > ${now - 7 * DAY}), 0) AS joined_7d, COALESCE(SUM(created_at > ${now - 30 * DAY}), 0) AS joined_30d,
  COALESCE(SUM(last > ${now - 7 * DAY}), 0) AS in_use_7d, COALESCE(SUM(last > ${now - 30 * DAY}), 0) AS in_use_30d,
  COALESCE(SUM(EXISTS (SELECT 1 FROM rhythms r WHERE r.user_id = p.id AND r.enabled = 1)), 0) AS emails_on,
  COALESCE(SUM(EXISTS (SELECT 1 FROM items i WHERE i.user_id = p.id AND i.status = 'saved')), 0) AS kept_something
  FROM (SELECT u.id, u.created_at, ${LAST_USED} AS last FROM users u) p`);
console.log('\nPeople');
console.table(people);

console.log('Still in use, by weeks since signing up (of those who joined at least that long ago)');
console.table(
  [1, 2, 4, 8, 12].map((weeks) => {
    const [r] = rows(`SELECT COUNT(*) AS joined, COALESCE(SUM(last >= created_at + ${weeks * 7 * DAY}), 0) AS still
      FROM (SELECT u.created_at, ${LAST_USED} AS last FROM users u WHERE u.created_at <= ${now - weeks * 7 * DAY})`);
    return { weeks, ...r };
  }),
);

console.log('Where things came from, last 30 days');
console.table(rows(`SELECT source_type AS source, COUNT(DISTINCT user_id) AS people, SUM(outcome = 'saved') AS saved, SUM(outcome = 'maybe') AS maybe, SUM(outcome = 'excluded') AS let_go
  FROM inbound_events WHERE received_at > ${now - 30 * DAY} GROUP BY 1 ORDER BY people DESC`));

console.log('What people did, last 30 days');
console.table(rows(`SELECT what, COUNT(DISTINCT user_id) AS people, SUM(n) AS times FROM usage_days WHERE day >= '${day(30)}' GROUP BY 1 ORDER BY 1`));

console.log('Emails, last 30 days');
console.table(rows(`SELECT COALESCE(feedback, 'no button used') AS answer, COUNT(*) AS emails FROM deliveries WHERE sent_at > ${now - 30 * DAY} AND status = 'sent' GROUP BY 1`));
