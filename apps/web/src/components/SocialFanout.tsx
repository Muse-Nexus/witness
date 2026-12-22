import { useId, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { useApi } from '../api/context';
import { formatDate } from '../lib/format';
import { LINKS } from '../lib/links';
import { useResource } from '../lib/useResource';

/** Connect Social Fanout, so new comments and messages reach Witness on their own. */
export function SocialFanout() {
  const api = useApi();
  const id = useId();
  const link = useResource(() => api.social());
  const [apiKey, setApiKey] = useState('');
  const [lookBack, setLookBack] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function connect(event: FormEvent) {
    event.preventDefault();
    if (!apiKey.trim()) {
      setError('Paste your Social Fanout key first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const connection = await api.connectSocial({ apiKey: apiKey.trim(), lookBack });
      setApiKey('');
      link.set(() => connection);
      setMessage('Connected. Kind comments and messages will wait in Maybe.');
    } catch (err) {
      setError(err instanceof ApiError && err.status < 500 ? err.message : 'Social Fanout could not be reached. Nothing was connected. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError(null);
    try {
      await api.disconnectSocial();
      link.set(() => null);
      setMessage('Disconnected. Witness takes nothing more from it. What is here stays.');
    } catch {
      setError('That was not disconnected. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-sm">
      {link.data ? (
        <div className="row">
          <span className="row__main">
            <span className="row__title">Social Fanout</span>
            <span className="row__note">
              Connected {formatDate(link.data.connectedAt)}
              {link.data.lastEventAt != null && ` · last heard from ${formatDate(link.data.lastEventAt)}`}
            </span>
          </span>
          <button type="button" className="btn btn--quiet btn--small" disabled={busy} onClick={() => void disconnect()}>
            Disconnect
          </button>
        </div>
      ) : (
        <form className="inline-form" onSubmit={(e) => void connect(e)}>
          <div className="field">
            <label htmlFor={`${id}-key`}>Social Fanout key</label>
            <input id={`${id}-key`} type="password" value={apiKey} autoComplete="off" spellCheck={false} onChange={(e) => setApiKey(e.target.value)} />
          </div>
          <label className="tick">
            <input type="checkbox" checked={lookBack} onChange={(e) => setLookBack(e.target.checked)} />
            <span>Also look back over the ones already there</span>
          </label>
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {busy ? 'Connecting…' : 'Connect'}
          </button>
          <p className="fine-print">
            Your key is used once, to set this up, and never stored. Witness cannot post or reply. Needs Social Fanout's
            Pro plan.{' '}
            <a href={LINKS.placesGuide} rel="noopener noreferrer">
              What it covers
            </a>
          </p>
        </form>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <p className="form-status" role="status">
        {message}
      </p>
    </div>
  );
}
