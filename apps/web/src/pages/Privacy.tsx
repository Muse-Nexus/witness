import { useApi } from '../api/context';
import { LINKS } from '../lib/links';
import { useResource } from '../lib/useResource';
import { useTitle } from '../lib/useTitle';
import { Article } from './Article';

export function Privacy() {
  useTitle('/privacy');
  const api = useApi();
  const config = useResource(() => api.config());
  const aiCheck = config.data?.aiCheck;
  return (
    <Article eyebrow="Privacy" title="Privacy." lede="What Witness keeps, how it is protected, and what it never does.">
      <h2>What it keeps</h2>
      <p>
        Only the kind part: the exact words, who said them, when, and where they came from, plus any image you send.
        For an email, its subject line is kept too, for context.
        Witness never collects whole threads; a screenshot you send is kept as the whole image, so crop it to the kind
        part. A chat or transcript you bring in is read in your browser, and only what you choose is sent.
        When a message is not kept, only a note that something arrived remains, with no content.
      </p>
      <h2>What it never takes in on its own</h2>
      <p>
        Rules recognize these and drop them. What they said is not stored, and they never go to the AI check:
      </p>
      <ul>
        <li>Messages with a password, a card or bank account number, or an ID number in them, even beside kind words</li>
        <li>Bank alerts, receipts, invoices, orders and bills</li>
        <li>Sign-in codes and security alerts</li>
        <li>Test results and other mail from a medical office or patient portal</li>
        <li>Newsletters, offers and other mail sent to a list</li>
      </ul>
      <p>
        Rules can miss one that is worded in a new way, so if you see something here that should not be, remove it. To drop
        a forwarded email, Witness's server does have to receive it first; a filter in your own mail stops it sooner. If you
        choose to add something yourself, Witness does not stop you.
      </p>
      <h2>How it is protected</h2>
      <p>
        What you keep is encrypted when it is stored, with a separate key for each person. Witness's server holds
        those keys, so it can show you your things and send your emails. This is not end-to-end encryption. Senders are
        stored only as scrambled codes, so “never save from this sender” works without keeping their address.
      </p>
      <h2>Where it lives</h2>
      <p>
        On Cloudflare's servers, run by whoever runs this Witness. In Witness, only you can see it. It leaves Witness
        only in the ways this page describes: emails to you, an AI assistant you connect, and the optional AI check.
        It never messages the people whose words you keep.
      </p>
      <h2>Places you connect</h2>
      <p>
        If you connect Social Fanout, it sends Witness new comments and messages from your accounts, and Witness keeps
        only the kind ones. Your key is used once and never stored. If you let an AI assistant look on its own, it reads
        only the places you turned on, under its own provider's terms. If you let one keep good things
        you tell it, it sends Witness those words and nothing else you talked about. You can turn any of these off in Settings.
      </p>
      <h2>What it never does</h2>
      <p>No ads. No selling data. No analytics on what you keep. No training models on your things.</p>
      <h2>What it counts</h2>
      <p>
        Witness counts a few things you do, so the people making it can learn whether it helps and lasts: the days you
        opened it, and how often you held something close, looked back, or decided about something in Maybe. Only numbers,
        never anything anyone said, who said it, or how you feel. They are deleted with your account.
      </p>
      <h2>An optional AI check</h2>
      <p>
        Whoever runs a Witness can turn on an AI check for messages it is not sure about. If it is on, those messages go
        to Anthropic, an AI company, to be sorted. The AI can only sort and point to exact words; it never writes
        anything. It never sees images, or the words your iPhone reads in a screenshot you share. It never sees transcripts
        or chats you bring in either. If you turn on <strong>Look closer for everyday kindness</strong> in Settings, messages
        from people with no kind phrase in them go to Anthropic too, one at a time. It is off unless you turn it on.
        {aiCheck === true && ' On this Witness, the AI check is on.'}
        {aiCheck === false && ' On this Witness, the AI check is off.'}
      </p>
      <h2>You stay in control</h2>
      <p>
        Remove any single thing in one tap. Download everything, or delete everything, from Settings at any time. If
        someone asks for their words to be removed, you can remove them and never save from them again.
      </p>
      <p className="prose__more">
        <a className="link-arrow" href={LINKS.privacyDoc} rel="noopener noreferrer">
          The full privacy notes <span aria-hidden="true">→</span>
        </a>
      </p>
    </Article>
  );
}
