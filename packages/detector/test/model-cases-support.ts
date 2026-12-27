import { isBorderline } from '../src/model.js';
import type { ModelCase } from '../src/model-trial.js';
import { detect, sentInBulk } from '../src/rules.js';
import { toCandidate, type CorpusExample } from './corpus-support.js';

const lines = (raw: string) =>
  raw
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as { id: string; want: boolean; text: string });

/** A text from one person to another: how every message in blind/ arrives. */
const fromRobin = (text: string) => ({ text, channel: 'text' as const, threadKind: 'direct' as const, from: { name: 'Robin', handle: '+15555550141' } });

/**
 * Every corpus message that would really reach the model, the closer look's own set, and last
 * blind/fresh.jsonl: messages no prompt or confidence bar was ever chosen on. Choose on the
 * others, confirm on these. Screenshot text never reaches the model, so it is left out.
 */
export function buildModelCases(examples: readonly CorpusExample[], closer: string, fresh: string): ModelCase[] {
  const judged = examples
    .filter((e) => e.channel !== 'ocr')
    .map((e) => ({ id: e.id, stage: 'judge' as const, candidate: toCandidate(e), want: e.expect === 'save' }))
    .filter((c) => isBorderline(detect(c.candidate)) && !sentInBulk(c.candidate));
  const looked = lines(closer).map(({ id, want, text }) => ({ id, stage: 'closer' as const, candidate: fromRobin(text), want }));
  const unseen = lines(fresh).map(({ id, want, text }) => {
    const candidate = fromRobin(text);
    return { id, stage: isBorderline(detect(candidate)) ? ('judge' as const) : ('closer' as const), candidate, want };
  });
  return [...judged, ...looked, ...unseen];
}

export const formatModelCases = (cases: readonly ModelCase[]): string => `[\n${cases.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`;
