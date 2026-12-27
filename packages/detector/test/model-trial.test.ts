import { describe, expect, it } from 'vitest';
import { MODEL_CASES, compareTallies, emptyTally, runCase } from '../src/model-trial.js';
import { detect, mayLookCloser } from '../src/rules.js';
import type { JudgeResult } from '../src/types.js';
import { parseCorpus } from './corpus-support.js';
import { buildModelCases, formatModelCases } from './model-cases-support.js';

const files = import.meta.glob<string>('../corpus/*.jsonl', { query: '?raw', import: 'default', eager: true });
const closer = Object.values(import.meta.glob<string>('../blind/closer-look.jsonl', { query: '?raw', import: 'default', eager: true }))[0]!;
const fresh = Object.values(import.meta.glob<string>('../blind/fresh.jsonl', { query: '?raw', import: 'default', eager: true }))[0]!;
const written = Object.values(import.meta.glob<string>('../model-cases.json', { query: '?raw', import: 'default', eager: true }))[0];

const says = (isEvidence: boolean) => ({
  judge: async (input: { text: string }): Promise<JudgeResult> => ({ isEvidence, directedAtRecipient: true, category: 'care', confidence: 0.99, quote: input.text.trim() }),
});

describe('the blind test for new models', () => {
  it('is up to date with the corpus and blind/ (bun run model-cases)', () => {
    const examples = Object.entries(files)
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([path, raw]) => parseCorpus(raw, path.split('/').pop()!));
    expect(written).toBe(formatModelCases(buildModelCases(examples, closer, fresh)));
  });

  it('asks only what the model is really asked, and has both answers for each question', () => {
    for (const c of MODEL_CASES.filter((x) => x.stage === 'closer')) expect(mayLookCloser(c.candidate, detect(c.candidate)), c.id).toBe(true);
    expect(new Set(MODEL_CASES.map((c) => c.id)).size).toBe(MODEL_CASES.length);
    for (const stage of ['judge', 'closer'] as const) {
      const cases = MODEL_CASES.filter((c) => c.stage === stage);
      expect(cases.filter((c) => c.want).length).toBeGreaterThanOrEqual(20);
      expect(cases.filter((c) => !c.want).length).toBeGreaterThanOrEqual(10);
    }
  });

  it('counts found, wrong and unanswered', async () => {
    for (const stage of ['judge', 'closer'] as const) {
      const kind = MODEL_CASES.find((c) => c.stage === stage && c.want)!;
      const not = MODEL_CASES.find((c) => c.stage === stage && !c.want)!;
      expect(await runCase(kind, says(true))).toEqual({ tally: { found: 1, wrong: 0, unanswered: 0 }, answer: [kind.id, true, 0.99] });
      expect(await runCase(not, says(true))).toEqual({ tally: { found: 0, wrong: 1, unanswered: 0 }, answer: [not.id, true, 0.99] });
      expect(await runCase(kind, says(false))).toEqual({ tally: emptyTally(), answer: [kind.id, false, 0.99] });
      expect(await runCase(kind, { judge: async () => null })).toEqual({ tally: { found: 0, wrong: 0, unanswered: 1 }, answer: [kind.id, null, null] });
      // Not sure enough to count, and the answer still says what it thought.
      const unsure = async (input: { text: string }): Promise<JudgeResult> => ({ ...(await says(true).judge(input)), confidence: 0.6 });
      expect(await runCase(kind, { judge: unsure })).toEqual({ tally: emptyTally(), answer: [kind.id, true, 0.6] });
      // A model with its own bar is held to that one.
      expect((await runCase(kind, { judge: async (input) => ({ ...(await unsure(input)), minConfidence: 0.55 }) })).tally.found).toBe(1);
    }
  });

  it('passes a model only when it is no more wrong and finds as much', () => {
    const now = { found: 40, wrong: 2, unanswered: 0 };
    expect(compareTallies(now, now)).toBe('pass');
    expect(compareTallies(now, { found: 39, wrong: 1, unanswered: 0 })).toBe('pass');
    expect(compareTallies(now, { found: 38, wrong: 0, unanswered: 0 })).toBe('fail');
    expect(compareTallies(now, { found: 50, wrong: 3, unanswered: 0 })).toBe('fail');
    expect(compareTallies(now, { found: 40, wrong: 0, unanswered: 3 })).toBe('fail');
    expect(compareTallies({ ...now, unanswered: 3 }, now)).toBe('untested');
  });
});
