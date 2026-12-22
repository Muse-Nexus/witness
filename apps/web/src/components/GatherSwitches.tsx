import { useId, useState } from 'react';
import { useApi } from '../api/context';
import type { GatherSource, TokenSummary } from '../api/types';
import { GATHER_PLACES, gatherFrom, gatherPrompt } from '../lib/gather';
import { CopyBlock } from './Copy';

/** One switch per place an assistant may look on its own. Each takes effect at once. */
export function GatherSwitches({ token, onChange }: { token: TokenSummary; onChange: (token: TokenSummary) => void }) {
  const api = useApi();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const on = gatherFrom(token.scopes);

  async function flip(place: GatherSource, next: boolean) {
    setBusy(true);
    setError(null);
    try {
      onChange(await api.setGather(token.id, next ? [...on, place] : on.filter((p) => p !== place)));
    } catch {
      setError('That did not change. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gather">
      <p>
        Turn on a place, and this assistant can look there for kind things people said to you. It sends Witness their
        exact words, and what it finds waits in Maybe for you.
      </p>
      <ul className="gather__list" aria-label={`Where ${token.label} can look`}>
        {GATHER_PLACES.map((p) => (
          <li key={p.id}>
            <label className="gather__place" htmlFor={`${id}-${p.id}`}>
              <span className="row__main">
                <span className="row__title">{p.label}</span>
                <span className="row__note">{p.note}</span>
              </span>
              <input
                id={`${id}-${p.id}`}
                type="checkbox"
                role="switch"
                className="switch"
                checked={on.includes(p.id)}
                disabled={busy}
                onChange={(e) => void flip(p.id, e.target.checked)}
              />
            </label>
          </li>
        ))}
      </ul>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {on.length > 0 && (
        <>
          <p>
            It looks with its own connection to each app, so connect the app to your assistant too. Then paste this to
            it, or schedule it:
          </p>
          <CopyBlock label="What to ask your assistant" value={gatherPrompt(on)} />
          <p className="fine-print">
            Witness cannot check these against the original, so read one before you keep it. Its label says which
            assistant found it.
          </p>
        </>
      )}
    </div>
  );
}
