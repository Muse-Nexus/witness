import { useId, useState, type ReactNode } from 'react';
import { useApi } from '../api/context';
import type { AssistantSwitches, GatherSource, TokenSummary } from '../api/types';
import { GATHER_PLACES, gatherFrom, gatherPrompt } from '../lib/gather';
import { CopyBlock } from './Copy';

/** Flips switches on one key, and says so when a change did not go through. */
function useSwitches(token: TokenSummary, onChange: (token: TokenSummary) => void) {
  const api = useApi();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function set(switches: AssistantSwitches) {
    setBusy(true);
    setError(null);
    try {
      onChange(await api.setSwitches(token.id, switches));
    } catch {
      setError('That did not change. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }
  return { busy, set, error: error && <p className="form-error" role="alert">{error}</p> };
}

export function SwitchRow({ title, note, on, busy, onFlip }: { title: string; note: ReactNode; on: boolean; busy: boolean; onFlip: (next: boolean) => void }) {
  const id = useId();
  return (
    <label className="gather__place" htmlFor={id}>
      <span className="row__main">
        <span className="row__title">{title}</span>
        <span className="row__note">{note}</span>
      </span>
      <input id={id} type="checkbox" role="switch" className="switch" checked={on} disabled={busy} onChange={(e) => onFlip(e.target.checked)} />
    </label>
  );
}

/** Lets an assistant keep good things the person tells it, without being asked each time. */
export function ToldSwitch({ token, onChange }: { token: TokenSummary; onChange: (token: TokenSummary) => void }) {
  const { busy, set, error } = useSwitches(token, onChange);
  return (
    <div className="gather gather--told">
      <SwitchRow
        title="Keep good things I tell it"
        note="Kind things people said to you, and your own good news. Exact words only; yours are marked “You said”."
        on={token.scopes.includes('told')}
        busy={busy}
        onFlip={(told) => void set({ told })}
      />
      {error}
    </div>
  );
}

/** One switch per place an assistant may look on its own. Each takes effect at once. */
export function GatherSwitches({ token, onChange }: { token: TokenSummary; onChange: (token: TokenSummary) => void }) {
  const { busy, set, error } = useSwitches(token, onChange);
  const on = gatherFrom(token.scopes);
  const flip = (place: GatherSource, next: boolean) => void set({ gather: next ? [...on, place] : on.filter((p) => p !== place) });

  return (
    <div className="gather">
      <p>
        Turn on a place, and this assistant can look there for kind things people said to you. It sends Witness their
        exact words, and what it finds waits in Maybe for you.
      </p>
      <ul className="gather__list" aria-label={`Where ${token.label} can look`}>
        {GATHER_PLACES.map((p) => (
          <li key={p.id}>
            <SwitchRow title={p.label} note={p.note} on={on.includes(p.id)} busy={busy} onFlip={(next) => flip(p.id, next)} />
          </li>
        ))}
      </ul>
      {error}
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
