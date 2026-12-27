import { useState } from 'react';
import { drawCard, savePicture } from '../lib/shareCard';
import type { QuoteCardItem } from './QuoteCard';

/** Makes one card into a picture. The name is off to begin with: these are someone else's words. */
export function SharePicture({ item, onClose }: { item: QuoteCardItem; onClose: () => void }) {
  const [hideName, setHideName] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save() {
    setBusy(true);
    setError(null);
    try {
      savePicture(await drawCard(item, hideName));
      onClose();
    } catch (problem) {
      setError(problem instanceof Error && problem.message === 'too long' ? 'These words are too long to fit on one picture.' : 'The picture was not made. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="quote-card__confirm" role="group" aria-label="Make a picture">
      <p className="quote-card__confirm-title">Make a picture of this</p>
      {!item.own && (
        <label className="check">
          <input type="checkbox" checked={hideName} onChange={(e) => setHideName(e.target.checked)} />
          <span>Leave their name and the date off</span>
        </label>
      )}
      <p className="quote-card__confirm-note">
        It is made on this device and saved here. A name inside the words themselves stays.
        {!item.own && ' If you plan to post it, ask them first.'}
      </p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="button-row">
        <button type="button" className="btn btn--primary btn--small" disabled={busy} onClick={() => void save()}>
          Save the picture
        </button>
        <button type="button" className="btn btn--quiet btn--small" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
