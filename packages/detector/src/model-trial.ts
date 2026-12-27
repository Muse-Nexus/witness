/**
 * The blind test a new model must pass before Witness uses it (SPEC §6, "New models"). The same
 * made-up messages, the same prompts, the old model and the new one: neither is told it is a
 * test. model-cases.json is written by scripts/model-cases.ts; nobody's real message is in it.
 */
import data from '../model-cases.json';
import { detectWithModel, lookCloser } from './model.js';
import { detect } from './rules.js';
import type { Candidate, ModelJudge } from './types.js';

export interface ModelCase {
  id: string;
  /** Which question is asked: about a borderline message, or the closer look's. */
  stage: 'judge' | 'closer';
  candidate: Candidate;
  /** Whether a thoughtful person would want it kept (judge) or offered in Maybe (closer). */
  want: boolean;
}

export const MODEL_CASES = data as unknown as readonly ModelCase[];

export interface Tally {
  /** Kind things found. */
  found: number;
  /** Things taken as kind that are not. */
  wrong: number;
  /** No usable answer: an error, a refusal, a reply cut short. */
  unanswered: number;
}

export const emptyTally = (): Tally => ({ found: 0, wrong: 0, unanswered: 0 });

export const addTallies = (a: Tally, b: Tally): Tally => ({
  found: a.found + b.found,
  wrong: a.wrong + b.wrong,
  unanswered: a.unanswered + b.unanswered,
});

/** One case, judged exactly the way a real message is. */
export async function runCase(test: ModelCase, judge: ModelJudge): Promise<Tally> {
  let answered = false;
  const watched: ModelJudge = {
    async judge(input, closer) {
      const result = await judge.judge(input, closer);
      answered = result !== null;
      return result;
    },
  };
  const yes =
    test.stage === 'judge'
      ? (await detectWithModel(test.candidate, watched)).decision === 'save'
      : (await lookCloser(test.candidate, detect(test.candidate), watched)) !== null;
  if (!answered) return { found: 0, wrong: 0, unanswered: 1 };
  return { found: yes && test.want ? 1 : 0, wrong: yes && !test.want ? 1 : 0, unanswered: 0 };
}

/** Answers vary a little from run to run, so one missed kind thing is not a difference. A wrong one is. */
export const FOUND_TOLERANCE = 1;
/** More than this many cases without an answer says the test did not work, not that a model is worse. */
export const MAX_UNANSWERED = 2;

/**
 * 'pass': the new model takes in nothing more that is not kind, and finds as much.
 * 'untested': the model in use did not answer either, so there is nothing to compare with.
 * 'fail': anything else. A person looks.
 */
export function compareTallies(current: Tally, next: Tally): 'pass' | 'fail' | 'untested' {
  if (current.unanswered > MAX_UNANSWERED) return 'untested';
  if (next.unanswered > MAX_UNANSWERED || next.wrong > current.wrong) return 'fail';
  return next.found >= current.found - FOUND_TOLERANCE ? 'pass' : 'fail';
}
