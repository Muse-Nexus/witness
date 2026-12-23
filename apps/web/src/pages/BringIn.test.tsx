/** Bringing in chats and transcripts, and the places Witness can look. Made-up people only. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { callsTo, renderApp } from '../test/render';

const PROUD = 'I am so proud of you for finishing that course. You worked so hard for it.';
const UNSURE = 'Not sure I ever said it, but thanks for being there.';
const CHAT = [`13/03/2026, 10:00 - Robin: ${PROUD}`, `13/03/2026, 10:01 - Kai: ${PROUD}`, '13/03/2026, 10:02 - Robin: See you at noon', `14/03/2026, 10:02 - Robin: ${UNSURE}`].join('\n');

async function paste(text: string) {
  fireEvent.change(await screen.findByLabelText(/Paste a chat or transcript/), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Read it' }));
}

describe('Bring in', () => {
  beforeEach(() => localStorage.clear());

  it('knows which one is you from the file, shows only what others said, and sends only what is ticked', async () => {
    const { mock } = renderApp('/app/bring-in');
    fireEvent.change(await screen.findByLabelText('Choose a file'), { target: { files: [new File([CHAT], 'WhatsApp Chat with Robin.txt')] } });
    expect(await screen.findByText(/You are Kai here/)).toBeInTheDocument();
    expect(screen.queryByText('Which one are you?')).not.toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Kind things people said' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).queryByText(/— Kai/)).not.toBeInTheDocument();
    // Sure ones start ticked, unsure ones do not.
    expect(within(list).getByRole('checkbox', { name: /I am so proud of/ })).toBeChecked();
    expect(within(list).getByRole('checkbox', { name: /Not sure I ever said/ })).not.toBeChecked();
    // Nothing has been sent by reading.
    expect(callsTo(mock, 'POST', '/api/v1/capture')).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Keep what is ticked' }));
    expect(await screen.findByText('Kept.', { exact: false })).toBeInTheDocument();
    const sent = callsTo(mock, 'POST', '/api/v1/capture');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toMatchObject({ sourceType: 'import', reviewed: true, text: PROUD, fromName: 'Robin', sourceLabel: 'WhatsApp', threadKind: 'direct' });
    expect(JSON.stringify(mock.calls)).not.toContain('See you at noon');
    // The one not ticked is still there to choose.
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Kind things people said' })).getAllByRole('listitem')).toHaveLength(1));
  });

  it('asks once when it cannot tell, shows nothing until then, and remembers', async () => {
    const { mock } = renderApp('/app/bring-in');
    await paste(CHAT);
    expect(await screen.findByRole('heading', { name: 'Which one are you?' })).toHaveFocus();
    expect(screen.queryByText(PROUD)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Kai' }));
    expect(await screen.findByRole('list', { name: 'Kind things people said' })).toBeInTheDocument();
    expect(callsTo(mock, 'PATCH', '/api/v1/me')[0]!.body).toEqual({ displayName: 'Kai' });

    fireEvent.click(screen.getByRole('button', { name: 'Choose a different one' }));
    await paste(CHAT);
    expect(await screen.findByText(/You are Kai here/)).toBeInTheDocument();
    // And it can be put right.
    fireEvent.click(screen.getByRole('button', { name: 'Not you?' }));
    expect(await screen.findByRole('heading', { name: 'Which one are you?' })).toBeInTheDocument();
  });

  it('takes a transcript with no names, and says the words came from speech', async () => {
    const { mock } = renderApp('/app/bring-in');
    await paste(PROUD);
    fireEvent.change(await screen.findByLabelText(/Who is speaking/), { target: { value: 'Aunty Leilani' } });
    fireEvent.change(screen.getByLabelText('Where it is from'), { target: { value: 'Voice memo' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Keep what is ticked' }));
    await screen.findByText('Kept.', { exact: false });
    expect(callsTo(mock, 'POST', '/api/v1/capture')[0]!.body).toMatchObject({ fromName: 'Aunty Leilani', sourceLabel: 'Voice memo', transcribed: true });
  });

  it('never says Kept for something Witness did not keep', async () => {
    renderApp('/app/bring-in');
    await paste(PROUD);
    // The rules leave out mail sent "via" a service, and here that is what the typed name looks like.
    fireEvent.change(await screen.findByLabelText(/Who is speaking/), { target: { value: 'Robin via Zoom' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Keep what is ticked' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Witness did not keep what is still ticked');
    expect(screen.queryByText('Kept.', { exact: false })).not.toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Kind things people said' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('never reads finding nothing as meaning anything', async () => {
    renderApp('/app/bring-in');
    await paste('13/03/2026, 10:00 - Robin: See you at noon\n13/03/2026, 10:01 - Kai: ok');
    fireEvent.click(await screen.findByRole('button', { name: 'Kai' }));
    expect(await screen.findByText(/says nothing about the chat/)).toBeInTheDocument();
  });

  it('is linked from Home', async () => {
    renderApp('/app');
    expect(await screen.findByRole('link', { name: 'Bring in a whole chat or a transcript' })).toHaveAttribute('href', '/app/bring-in');
  });
});

describe('Places an assistant can look', () => {
  it('has a switch for each, all off, and a prompt that names only the ones on', async () => {
    const { mock } = renderApp('/app/settings');
    fireEvent.click(await screen.findByText('Let it look for kind things on its own'));
    const switches = within(screen.getByRole('list', { name: 'Where Claude Code can look' })).getAllByRole('switch');
    expect(switches).toHaveLength(6);
    for (const s of switches) expect(s).not.toBeChecked();

    fireEvent.click(screen.getByRole('switch', { name: /Meetings/ }));
    const prompt = await screen.findByLabelText('What to ask your assistant');
    expect(prompt.textContent).toContain('my meeting transcripts');
    expect(prompt.textContent).not.toContain('social media');
    expect(callsTo(mock, 'PATCH', '/api/v1/tokens/tok_claude')[0]!.body).toEqual({ gather: ['meetings'] });

    fireEvent.click(screen.getByRole('switch', { name: /Meetings/ }));
    await waitFor(() => expect(screen.queryByLabelText('What to ask your assistant')).not.toBeInTheDocument());
  });
});

describe('Good things you tell an assistant', () => {
  it('is one switch, off to start, that leaves the places alone', async () => {
    const { mock } = renderApp('/app/settings');
    const told = await screen.findByRole('switch', { name: /Keep good things I tell it/ });
    expect(told).not.toBeChecked();
    fireEvent.click(told);
    await waitFor(() => expect(told).toBeChecked());
    expect(callsTo(mock, 'PATCH', '/api/v1/tokens/tok_claude')[0]!.body).toEqual({ told: true });
  });

  it('marks your own words as yours, with nobody else to credit', async () => {
    renderApp('/app');
    const card = (await screen.findByText(/I finally finished the shed/)).closest('article')!;
    expect(within(card).getByText('You said')).toBeInTheDocument();
    expect(card).not.toHaveTextContent('Someone');
    fireEvent.click(within(card).getByRole('button', { name: /Options for .* from you/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Edit details' }));
    expect(within(card).queryByLabelText('Who said it')).not.toBeInTheDocument();
  });
});

describe('Social Fanout', () => {
  it('connects with a key it does not keep on the page, and disconnects', async () => {
    renderApp('/app/setup?step=places');
    const key = await screen.findByLabelText('Social Fanout key');
    fireEvent.change(key, { target: { value: 'wrong' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('did not accept that key');

    fireEvent.change(key, { target: { value: 'sf_synthetic' } });
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByText(/will wait in Maybe/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(await screen.findByLabelText('Social Fanout key')).toHaveValue('');
  });
});
