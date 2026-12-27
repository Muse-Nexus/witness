/**
 * Writes model-cases.json, the blind test for new models (src/model-trial.ts).
 *   bun run model-cases          (from packages/detector)
 * Run it after changing the lexicon, the corpus or blind/; the tests fail while it is stale.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseCorpus } from '../test/corpus-support.js';
import { buildModelCases, formatModelCases } from '../test/model-cases-support.js';

const dir = new URL('../corpus/', import.meta.url);
const examples = readdirSync(dir)
  .filter((f) => f.endsWith('.jsonl'))
  .sort()
  .flatMap((f) => parseCorpus(readFileSync(new URL(f, dir), 'utf8'), f));
const blind = (name: string) => readFileSync(new URL(`../blind/${name}.jsonl`, import.meta.url), 'utf8');
const cases = buildModelCases(examples, blind('closer-look'), blind('fresh'));
writeFileSync(new URL('../model-cases.json', import.meta.url), formatModelCases(cases));
console.log(`Wrote ${cases.length} cases (${cases.filter((c) => c.want).length} kind) to model-cases.json`);
