import { useId, useState, type FormEvent } from 'react';
import { detect } from '@witness/detector/rules';
import { Link } from '../app/router';
import { Eyebrow } from '../components/Brand';
import { PublicPage } from '../components/Layout';
import { ExampleCard, type QuoteCardItem } from '../components/QuoteCard';
import { LINKS } from '../lib/links';
import { useTitle } from '../lib/useTitle';

/**
 * Try Witness without an account. The rules-only detector runs in this browser tab:
 * nothing typed here is sent anywhere or kept. Every sample is fictional (synthetic data only).
 */
export const SAMPLES: { label: string; text: string }[] = [
  { label: 'A thank-you text', text: 'Thank you for checking on me every week. Those calls got me through the winter.' },
  { label: 'Proud of you', text: 'I am so proud of you for finishing that course. You worked so hard for it.' },
  { label: 'Not quite sure', text: 'Not sure I ever said it, but thanks for being there.' },
  { label: 'A store newsletter', text: 'Thanks for being a valued customer. Enjoy 20% off your next order this weekend.' },
  { label: 'Plans', text: 'Running ten minutes late, see you at the cafe.' },
];

// One paper for every example here, whatever the answer: a colour never says how kind something is.
const NOTE = 'coral';

type Result =
  | { kind: 'save' | 'maybe'; quote: string }
  | { kind: 'skip'; why: string }
  | { kind: 'harm' };

export function check(text: string): Result {
  const v = detect({ text, channel: 'text' });
  if (v.decision === 'save' || v.decision === 'maybe') return { kind: v.decision, quote: v.quote };
  const by = v.excludedBy ?? '';
  if (by.startsWith('harm:')) return { kind: 'harm' };
  if (/marketing|newsletter|automated|header|bulk|boilerplate/.test(by)) {
    return { kind: 'skip', why: 'This reads like a newsletter or an automated message, so Witness would leave it alone.' };
  }
  return { kind: 'skip', why: 'Witness did not find something clearly kind here, so it would not keep it.' };
}

function cardFor(quote: string): QuoteCardItem {
  return {
    id: 'try',
    quote,
    fromName: null,
    occurredAt: null,
    sourceLabel: 'what you pasted',
    sourceType: 'text',
    category: 'other',
    mediaType: null,
    mediaUrl: null,
    edited: false,
  };
}

export function Try() {
  useTitle('Try it');
  const id = useId();
  const [text, setText] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  function run(value: string) {
    const trimmed = value.trim();
    setResult(trimmed ? check(trimmed) : null);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    run(text);
  }

  return (
    <PublicPage
      className="container try-page"
      block="aqua"
      top={
        <div className="try-page__top">
          <Eyebrow>No account needed</Eyebrow>
          <h1 className="display-sm">See what Witness would keep.</h1>
          <p className="lede">
            Paste a message someone sent you, or pick a sample. The check runs in this browser tab. Nothing you type here
            is sent anywhere or saved.
          </p>
        </div>
      }
    >
      <div className="try-page__desk">
        <form onSubmit={onSubmit} className="try-page__form">
          <ul className="try-page__samples" aria-label="Samples">
            {SAMPLES.map((s) => (
              <li key={s.label}>
                <button
                  type="button"
                  className="btn btn--ghost btn--small"
                  onClick={() => {
                    setText(s.text);
                    run(s.text);
                  }}
                >
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
          <div className="field">
            <label htmlFor={`${id}-text`}>The message, as it was sent</label>
            <textarea id={`${id}-text`} rows={4} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} />
          </div>
          <div>
            <button type="submit" className="btn btn--primary">
              Check it
            </button>
          </div>
        </form>

        <section aria-live="polite" className="try-page__result">
          {!result && <p className="try-page__hint">What Witness would do with it shows here.</p>}
          {result?.kind === 'save' && (
            <>
              <h2>Witness would keep this.</h2>
              <p>It keeps the other person's exact words. On a day you chose, this is what it would bring back:</p>
              <ExampleCard item={cardFor(result.quote)} note={NOTE} />
            </>
          )}
          {result?.kind === 'maybe' && (
            <>
              <h2>Witness would put this in Maybe.</h2>
              <p>
                It is not sure, so it would set these words aside instead of keeping them. You never have to look in Maybe,
                and nothing in Maybe is emailed to you.
              </p>
              <ExampleCard item={cardFor(result.quote)} note={NOTE} />
            </>
          )}
          {result?.kind === 'skip' && (
            <>
              <h2>Witness would not keep this.</h2>
              <p>{result.why}</p>
            </>
          )}
          {result?.kind === 'harm' && (
            <>
              <h2>Witness never keeps messages like this one.</h2>
              <p>
                If you are in crisis, call or text <a href="tel:988">988</a> in the US, or find a line near you at{' '}
                <a href={LINKS.crisisWorld} rel="noopener noreferrer">
                  findahelpline.com
                </a>
                .
              </p>
            </>
          )}
        </section>
      </div>

      <div className="prose try-page__about">
        <h2>What this shows, and what it leaves out</h2>
        <p>
          This is the same public list of kind phrases the real Witness uses. The hosted version can also ask a model about
          borderline messages, and the model may only point at exact words. That check is off on this page.
        </p>
        <p>
          The real Witness takes messages by email forwarding, an iPhone Shortcut, Witness for Mac, a WhatsApp chat or a
          transcript you bring in, or an AI assistant, and emails you one on the days you choose.
        </p>
        <p className="button-row">
          <Link to="/signin" className="btn btn--primary">
            Start <span aria-hidden="true">→</span>
          </Link>
          <a className="btn btn--ghost" href={LINKS.repo} rel="noopener noreferrer">
            Read the code
          </a>
        </p>
        <p className="crisis-callout">
          Witness is not treatment. If you are in crisis, call or text <a href="tel:988">988</a> in the US, or find a line
          near you at{' '}
          <a href={LINKS.crisisWorld} rel="noopener noreferrer">
            findahelpline.com
          </a>
          .
        </p>
      </div>
    </PublicPage>
  );
}
