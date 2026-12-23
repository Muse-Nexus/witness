import { useState } from 'react';
import { useApi } from '../../api/context';
import type { CreatedToken } from '../../api/types';
import { CopyBlock, CopyField } from '../../components/Copy';
import { LINKS } from '../../lib/links';
import { readyShortcutsFor, readyShortcutsHost } from '../../lib/shortcuts';
import { HeardFrom } from './HeardFrom';
import { StepFrame, stepHref } from './StepFrame';

/** What each ready-made shortcut is for, by its id in lib/shortcuts.json. */
const SHORTCUT_NOTES: Record<string, string> = {
  text: 'For a kind text or email. Share it to the shortcut, or copy it and run the shortcut.',
  image: 'For a screenshot or photo, sent as the original file.',
};

// "shared": you chose this one, so Witness keeps it (in Maybe at worst) even when it is not sure.
const SHORTCUT_BODY = `{
  "sourceType": "text",
  "sourceLabel": "iPhone",
  "text": "<Shortcut Input>",
  "shared": true
}`;

// The sender lets "Never save from this sender" work for texts an automation sends in.
const AUTOMATION_BODY = `{
  "sourceType": "text",
  "sourceLabel": "iPhone",
  "text": "<Message Content>",
  "fromHandle": "<Sender>"
}`;

/**
 * A capture-only key for one device. Each device gets its own, named for it, so the list of
 * connected devices in Settings says which is which and revoking one leaves the others.
 */
function DeviceKey({ device, noun, address }: { device: 'iPhone' | 'Mac'; noun: string; address?: string }) {
  const api = useApi();
  const [created, setCreated] = useState<CreatedToken | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      setCreated(await api.createToken({ label: device, kind: 'device', scopes: ['capture'] }));
    } catch {
      setError('The key was not created. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  }

  if (!created) {
    return (
      <div className="button-row">
        <button type="button" className="btn btn--ghost" onClick={() => void create()} disabled={busy}>
          Create a {noun} key
        </button>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="stack-sm">
      <p className="token-configs__once">This key is shown once. It can only add things, never read them.</p>
      {address && <CopyField label="Web address to send to" value={address} />}
      <CopyField label="Key" value={created.token} />
    </div>
  );
}

/** One tap per shortcut, where they were built for this Witness. */
function ReadyShortcuts() {
  const shortcuts = readyShortcutsFor(window.location.origin);
  if (!shortcuts) {
    return (
      <p className="fine-print">
        The ready-made shortcuts send to {readyShortcutsHost()}, not to this Witness. Build them yourself below, or{' '}
        <a href={LINKS.iphoneGuide} rel="noopener noreferrer">
          make ready-made ones for this Witness
        </a>
        .
      </p>
    );
  }
  return (
    <>
      <ol className="plain-steps">
        <li>Create a device key and copy it.</li>
        <li>On your iPhone, tap Add to iPhone. If Safari asks, download the file, then open it.</li>
        <li>Tap Add Shortcut, then paste your key when it asks.</li>
      </ol>
      <ul className="shortcut-list">
        {shortcuts.map((s) => (
          <li key={s.id} className="shortcut-row">
            <span className="shortcut-row__text">
              <span id={`shortcut-${s.id}`} className="shortcut-row__name">
                {s.name}
              </span>
              <span className="row__note">{SHORTCUT_NOTES[s.id]}</span>
            </span>
            <a className="btn btn--primary" href={s.href} download={`${s.name}.shortcut`} aria-describedby={`shortcut-${s.id}`}>
              Add to iPhone
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

export function TextsStep() {
  return (
    <StepFrame
      id="texts"
      title="Texts and photos."
      lede={<p>Send a kind text, a screenshot, or a photo to Witness from your iPhone, in a couple of taps.</p>}
      next={{ label: 'Next: when Witness emails you', to: stepHref('rhythm') }}
    >
      <div className="source-cards">
        <article className="source-card">
          <h2 className="source-card__title">iPhone</h2>
          <p>
            Two shortcuts put Witness in your Share menu: one for text, one for screenshots and photos. Start with a
            device key; the shortcuts use it to add things.
          </p>
          <DeviceKey device="iPhone" noun="device" address={`${window.location.origin}/api/v1/capture`} />
          <ReadyShortcuts />
          <HeardFrom
            types={['text', 'screenshot', 'photo']}
            what="your device"
            check="To check it, share one kind text to Send to Witness."
          />
          <p className="fine-print">
            A screenshot is kept as the whole image you send, so crop it to the kind part first. Other people's messages
            in the picture are kept too.
          </p>
          <details className="disclosure">
            <summary>Build it yourself</summary>
            <ol className="plain-steps">
              <li>Open Shortcuts and make a new shortcut called Send to Witness.</li>
              <li>In its details, turn on Show in Share Sheet for Text.</li>
              <li>Add Get Contents of URL. Paste the address above and set Method to POST.</li>
              <li>Add a header named Authorization with the value Bearer, a space, then your key.</li>
              <li>Set Request Body to JSON with these fields:</li>
            </ol>
            <CopyBlock label="Shortcut request body" value={SHORTCUT_BODY} />
            <p className="fine-print">
              For screenshots and photos, the{' '}
              <a href={LINKS.iphoneGuide} rel="noopener noreferrer">
                iPhone guide
              </a>{' '}
              has the steps.
            </p>
          </details>
          <details className="disclosure">
            <summary>Send texts from one person on their own</summary>
            <ol className="plain-steps">
              <li>In Shortcuts, open Automation and choose New Automation, then Message.</li>
              <li>Pick the person whose kind words you want kept.</li>
              <li>
                Choose Message Contains, and enter one kind phrase, such as proud of you. Only messages with that phrase
                are sent. Add one automation for each phrase you want.
              </li>
              <li>Choose Run Immediately.</li>
              <li>Use the same Get Contents of URL action, with Message Content as the text and Sender as fromHandle:</li>
            </ol>
            <CopyBlock label="Automation request body" value={AUTOMATION_BODY} />
            <p className="fine-print">
              Only messages with your phrase leave your phone, and Witness keeps only the kind ones. The rest are not
              stored. With the sender included, “Never save from this sender” works for these texts too.
            </p>
          </details>
        </article>

        <article className="source-card" aria-labelledby="source-mac">
          <h2 id="source-mac" className="source-card__title">
            Mac
          </h2>
          <p>
            Witness for Mac reads your texts on your Mac and sends only the ones that might be kind, one at a time.
            Witness keeps just the kind ones. Everything else stays on your Mac, unless you turn on
            Look closer for everyday kindness in Settings.
          </p>
          <div className="button-row">
            <a className="btn btn--primary" href={LINKS.macDownload} rel="noopener noreferrer">
              Download Witness for Mac
            </a>
            <span className="fine-print">For macOS 14 or later. Signed and checked by Apple.</span>
          </div>
          <p className="fine-print">
            <a href={LINKS.macGuide} rel="noopener noreferrer">
              The guide
            </a>{' '}
            says what it reads and what it sends.
          </p>
          <ol className="plain-steps">
            <li>Open the download, drag Witness to Applications, then open it.</li>
            <li>In its first step, paste this address and a Mac key from here.</li>
            <li>Allow Full Disk Access when it asks.</li>
            <li>Choose how far back to look.</li>
          </ol>
          {/* The app starts with the hosted address filled in: this Witness may be another one. */}
          <CopyField label="Address" value={window.location.origin} />
          <DeviceKey device="Mac" noun="Mac" />
        </article>
      </div>
    </StepFrame>
  );
}
