import { isBorderline } from '../src/model.js';
import type { ModelCase } from '../src/model-trial.js';
import { detect } from '../src/rules.js';
import { toCandidate, type CorpusExample } from './corpus-support.js';

/**
 * Every corpus message that would really reach the model, plus the closer look's own set.
 * Screenshot text never reaches the model, so it is left out.
 */
export function buildModelCases(examples: readonly CorpusExample[], closer: string): ModelCase[] {
  const judged = examples
    .filter((e) => e.channel !== 'ocr')
    .map((e) => ({ id: e.id, stage: 'judge' as const, candidate: toCandidate(e), want: e.expect === 'save' }))
    .filter((c) => isBorderline(detect(c.candidate)));
  const looked = closer
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line) as { id: string; want: boolean; text: string })
    .map(({ id, want, text }) => ({
      id,
      stage: 'closer' as const,
      candidate: { text, channel: 'text' as const, threadKind: 'direct' as const, from: { name: 'Robin', handle: '+15555550141' } },
      want,
    }));
  return [...judged, ...looked];
}

export const formatModelCases = (cases: readonly ModelCase[]): string => `[\n${cases.map((c) => JSON.stringify(c)).join(',\n')}\n]\n`;
