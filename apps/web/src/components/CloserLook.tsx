import { useState } from 'react';
import { useApi } from '../api/context';
import { useSession } from '../app/session';
import { SwitchRow } from './GatherSwitches';

/** Lets the AI check read messages with no kind phrase in them. Off until the person turns it on. */
export function CloserLook() {
  const api = useApi();
  const { me, refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function flip(closerLook: boolean) {
    setBusy(true);
    setError(null);
    try {
      await api.updateMe({ closerLook });
      await refresh();
    } catch {
      setError('That did not change. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <div className="gather gather--told">
        <SwitchRow
          title="Look closer for everyday kindness"
          note="What it finds waits in Maybe, in their exact words. It is never emailed to you unless you keep it."
          on={me.closerLook}
          busy={busy}
          onFlip={(next) => void flip(next)}
        />
        {error && <p className="form-error" role="alert">{error}</p>}
      </div>
      <p className="fine-print">
        This means more of your messages go to Anthropic, the AI company that does the check: messages from a person with
        no kind phrase in them, one at a time, with the subject and the sender's name. Group texts, screenshots,
        transcripts and chats you bring in are left out.
      </p>
      <p className="fine-print">
        From version 0.2.3, Witness for Mac then sends your ordinary one-to-one texts to Witness too, starting with the ones
        that arrive after you turn this on. Email is only read if your forwarding sends it. It looks at up to 100 messages a
        day, and turning it off stops it right away.
      </p>
    </div>
  );
}
