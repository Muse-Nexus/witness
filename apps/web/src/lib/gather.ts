import type { GatherSource } from '../api/types';

/** The places an assistant can look on its own, in the order the switches show. */
export const GATHER_PLACES: { id: GatherSource; label: string; note: string; phrase: string }[] = [
  { id: 'social', label: 'Social media', note: 'Comments and messages', phrase: 'my social media comments and messages' },
  { id: 'chats', label: 'Chat apps', note: 'WhatsApp, Slack and others', phrase: 'my chat apps' },
  { id: 'meetings', label: 'Meetings', note: 'Transcripts from Zoom, Otter, Granola and others', phrase: 'my meeting transcripts' },
  { id: 'recordings', label: 'Voice memos and recordings', note: 'Their transcripts', phrase: 'transcripts of my voice memos and recordings' },
  { id: 'notes', label: 'Notes and memos', note: 'Where you may have written down what someone said', phrase: 'my notes and memos' },
  { id: 'email', label: 'Email', note: 'If you would rather not forward it', phrase: 'my email' },
];

export function gatherFrom(scopes: readonly string[]): GatherSource[] {
  return GATHER_PLACES.map((p) => p.id).filter((id) => scopes.includes(`gather:${id}`));
}

function list(words: string[]): string {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

/** Something to paste to the assistant. It carries the same rules as the tool itself. */
export function gatherPrompt(on: readonly GatherSource[]): string {
  const places = list(GATHER_PLACES.filter((p) => on.includes(p.id)).map((p) => p.phrase));
  return (
    `Once a week, look through ${places} from the last seven days for kind things other people said to me. ` +
    "Send each one to Witness with witness_gather: one person's exact words, with their name, the date and the message's own id. " +
    'Leave out summaries, AI notes, and anything I said myself. If you are not sure who said it, leave it out. ' +
    'When you are done, just tell me you looked.'
  );
}
