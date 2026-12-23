/**
 * What happens to a person's own words (SPEC §9, `witness_told`). The detector looks for
 * kindness from someone else, so it cannot judge "I got the job". These rules do not either:
 * they only decide what is safe to bring back on another day, and when unsure they leave it in
 * maybe, which is never emailed or offered.
 *
 * Kept: a first-person sentence with nothing that hurts in it. Maybe: anything else (mixed
 * feelings, a third-person sentence an assistant may have written, a language these rules
 * cannot read). Never kept: talk of suicide or self-harm, as the detector's `harm:` rules do
 * for other people's words.
 */
import { detect } from '@witness/detector';

export type OwnWordsDecision = 'saved' | 'maybe' | 'excluded';

const fold = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[\u2018\u2019\u02bc]/g, "'").replace(/\s+/g, ' ');

const SELF_HARM: readonly RegExp[] = [
  /\bsuicid/,
  /\bself[- ]?harm/,
  /\boverdos/,
  /\b(?:kill|hurt|harm|cut|starv|hang|hung|shoot|shot|drown)\w* myself\b/,
  /\b(?:end|ended|ending|take|took|taking) my (?:own )?life\b/,
  /\bend(?:ed|ing)? it all\b/,
  /\b(?:want|wanted|wanna|going|ready|better off|rather) (?:to )?(?:die|be dead|dead)\b/,
  /\b(?:not|don't|didn't|never|no longer|dont|didnt) (?:want|wanted|wanna) (?:to )?(?:be here|be alive|live|wake up|exist)\b/,
  /\bnot (?:be here|be alive|wake up|exist)\b/,
];

/** Words that make a sentence more than a good thing. Broad on purpose: maybe costs nothing. */
const MIXED =
  /\b(?:but|though|although|however|except|unless|even if|despite|still (?:feel|hate|can't|not)|hate|hated|hates|worthless|useless|stupid|idiot|failure|failed|fail|loser|ugly|disgusting|nobody|no one|alone|lonely|empty|numb|hopeless|pointless|burden|ashamed|shame|guilt|guilty|sad|cry|cried|crying|depress\w*|anxi\w*|panic\w*|scared|afraid|terrified|angry|furious|hurt\w*|pain\w*|die|died|dies|dying|dead|death|kill\w*|goodbye|good bye|farewell|last (?:thing|time|day)|give up|gave up|giving up|quit on|sorry|regret\w*|lost|lose|losing|relaps\w*|drunk|pills?|meds|medication|drugs?|weight|calorie\w*|pounds|ate|eat|eating|fasted|fasting|starv\w*|purg\w*|binge\w*|cannot|can't|can not|couldn't|could not|don't|dont|didn't|didnt|won't|wasn't|not|never|anymore|any more|barely|at least|supposed to|should have|wish)\b/;

const FIRST_PERSON = /\b(?:i|i'm|i've|i'd|i'll|im|ive|me|my|mine|myself|we|we're|we've|our|ours)\b/;

export function ownWordsDecision(text: string): OwnWordsDecision {
  const words = fold(text);
  if (SELF_HARM.some((re) => re.test(words)) || detect({ text, channel: 'agent' }).excludedBy?.startsWith('harm:')) return 'excluded';
  return FIRST_PERSON.test(words) && !MIXED.test(words) ? 'saved' : 'maybe';
}
