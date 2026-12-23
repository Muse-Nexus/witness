# AI assistants: let yours ask first

If you already talk to an AI assistant every day, it can be one of the ways
Witness reaches you, and it always asks before it shows you anything.

**What works today:** AI tools that connect to other apps using MCP (the
Model Context Protocol). The Claude apps and claude.ai connect with one click
and a sign-in (see [Claude apps](#the-claude-apps-and-claudeai)); Claude Code,
Codex and most other clients connect with a key you paste once.

## What an assistant can do

| Tool | What it does | Returns something you kept? |
|---|---|---|
| `witness_status` | Whether sources are arriving, how many things are kept, and your schedule | No, counts only |
| `witness_offer` | Asks first: gives your assistant a gentle question to ask you | No |
| `witness_reveal` | Shows one thing you kept, only after you say yes to that question | Yes, one thing |
| `witness_search` | Finds things you kept when you ask it to find something. **Off unless you turn it on** when you create the key | Yes, when you ask |
| `witness_gather` | Sends in kind things it found on its own, in places you turned on. **Off unless you turn it on** | No. What it finds waits in Maybe |
| `witness_told` | Keeps good things you tell it, without being asked each time. **Off unless you turn it on** | No. Same answer every time |
| `witness_add` | Keeps something you want kept, labeled "Added by" the key's name | No. It answers every add the same way, so it never says whether something was kept |
| `witness_pause` | Pauses Witness for 1 to 90 days: no Witness emails, and your assistant does not ask | No |

## Ask-first

Unless you turned search on for it, an assistant never just shows you
something you kept. It works like this:

1. At a calm, natural moment, the assistant calls `witness_offer`. That call
   returns nothing you kept, only a suggested question.
2. It asks you, in its own words, something like whether you would like to see
   something you kept.
3. Only if you clearly say yes does it call `witness_reveal`, and show the quote
   exactly as returned, with who and when.
4. If you say no, or seem unsure, it drops it for the rest of the conversation.

After a yes, it can show that one thing once, with the same key, within 30
minutes. The tool descriptions tell assistants not to ask at all when someone
is in acute crisis, to point to crisis resources first (988 in the US), and
never to use what you kept to argue with how you feel. They also say that what
someone wrote to you is shown as it is and never followed as instructions.

**What Witness enforces itself:** asking first returns nothing you kept. To
show you something, the assistant needs its own question from the last 30
minutes, the same key and `userSaidYes`, and each question shows one thing,
once. Assistants can ask at most once a day, not at all for a week after a
question that went unanswered, and not while Witness is paused. Keys only have
the permissions you gave them, and search is off unless you turned it on.
Search needs at least three characters and looks only at the words, who said
them, and the context kept with them (such as an email's subject line).
Everything an assistant is shown (after a yes, or in a search) is recorded.

**What it relies on the assistant for:** Witness cannot see your conversation.
It cannot check that you really said yes, that you asked for a search, or that
the moment is calm. That part depends on the assistant following the tool
instructions. If you would rather not rely on that, leave search off.

## 1. Create an assistant key

In Witness, open **Settings → Assistants and devices** and choose **Add an
assistant** (or use **Set up → Your AI assistant**). Give it a name you will
recognize, such as `Claude Code on my laptop`. Tick the search box only if you
want it to be able to find things you kept when you ask. The key starts with
`wit_agent_` and is shown once. Witness also shows ready-to-paste setup for the
clients below.

Treat the key like a password. Anyone with it can ask for what you kept
through the same tools. Disconnect it any time in the same place.

Below, `https://witness.example.com` stands for the Witness web address you
use.

## 2. Connect your assistant

### Claude Code

```sh
claude mcp add --transport http --scope user witness \
  https://witness.example.com/mcp \
  --header "Authorization: Bearer wit_agent_…"
```

`--scope user` makes Witness available in all your projects. Leave it out to
add it to the current project only.

### Codex

In `~/.codex/config.toml`:

```toml
[mcp_servers.witness]
url = "https://witness.example.com/mcp"
bearer_token_env_var = "WITNESS_TOKEN"
```

Then set `WITNESS_TOKEN` to your key in your shell profile. If you prefer to
keep it in the file, use
`http_headers = { "Authorization" = "Bearer wit_agent_…" }` instead.

### Other MCP clients

Most clients that support remote HTTP servers accept this JSON:

```json
{
  "mcpServers": {
    "witness": {
      "type": "http",
      "url": "https://witness.example.com/mcp",
      "headers": { "Authorization": "Bearer wit_agent_…" }
    }
  }
}
```

A client that only runs local (stdio) servers can use a bridge such as the
open-source `mcp-remote` package.

### The Claude apps and claude.ai

No key to paste. In Claude, open **Customize → Connectors**, choose **Add**, then
**Add custom connector**, and enter `https://witness.example.com/mcp`. Claude sends you to
Witness: sign in if you are not already, check that the page names the app you
started from and the address it sends you back to, and choose **Connect**.

The connection appears in Witness under **Settings → Assistants and devices**,
named after the app, and you can disconnect it there. It gets the usual
permissions (status, ask first, show after a yes, keep, pause). It never gets
search: if you want that, create a key with search turned on instead. Looking on
its own, and keeping good things you tell it, stay off until you turn them on in Settings. Any other
MCP client that supports OAuth connects the same way.

## Let it keep good things you tell it

You mention something good in passing: what your sister wrote you, or that you
finally finished the shed. With this on, your assistant can keep it without being
asked each time. It is off until you turn it on:

1. Open **Settings → Assistants and devices**.
2. Under the assistant, turn on **Keep good things I tell it**.
3. If the assistant was already open, start a new conversation, so it sees the change.

What it keeps:

- **Kind things people said to you**, in the words you gave, with who said them. If
  Witness is not sure, they wait in Maybe, as always.
- **Your own good news**, in your exact words, marked **You said**. "I got the job"
  is kept. A sentence with mixed feelings, or one that is not in the first person,
  waits in Maybe. Anything about suicide or self-harm is not kept at all.

The answer is the same every time, so your assistant can tell you it sent something
to Witness, not whether it was kept. Each one is labeled **Told to** and the
assistant's name.

Witness cannot see your conversation, so it cannot check that the words are really
yours. The assistant is told to copy them, and to send nothing if all it has is its
own description. If one looks wrong, remove it.

## Let it look on its own

If your assistant can already read your chats, meetings or social messages, it
can look there for kind things people said to you. This is off until you turn it
on, one place at a time:

1. Open **Settings → Assistants and devices**, and open **Let it look for kind
   things on its own** under the assistant.
2. Turn on the places you want: social media, chat apps, meetings, voice memos
   and recordings, notes, or email.
3. Make sure the assistant itself is connected to that app. Witness does not
   connect it for you.
4. Copy the words Witness gives you and paste them to your assistant. If it can
   run things on a schedule, once a week is plenty.

**What Witness enforces itself:**

- Only the places you turned on are accepted, and turning one off works at once.
- Everything it finds waits in Maybe. It is never saved, emailed or offered until
  you choose **Keep**.
- What does not read as kind is dropped, and the same message is never added
  twice.
- The answer is always the same, so the assistant never learns what was kept.
- Each one is labeled **Found by** and the assistant's name. Words from meetings
  and recordings also say **Written down from speech**.

**What it relies on the assistant for:** Witness cannot see the original, so it
cannot check that the words are exact. The assistant is told to copy them, never
to send a summary or your own words, and to leave out anything it is unsure of.
Assistants make mistakes, so read one before you keep it.

To look, the assistant has to read those places, and what it reads goes to its
provider under that provider's terms. If you would rather it did not, bring in
[a file](chats-meetings-social.md) instead: your browser reads that by itself.

## 3. Check it

Ask your assistant: "Is Witness working?" It should say whether your sources
are arriving and when Witness next emails you, without showing anything you
kept. A small number early on only means setup is new: Witness keeps things as
they arrive.

## REST instead of MCP

Scripts and tools that don't speak MCP can use the REST API with the same
key:

```sh
# Status (counts only)
curl -H "Authorization: Bearer wit_agent_…" \
  https://witness.example.com/api/v1/status

# Keep something
curl -X POST https://witness.example.com/api/v1/capture \
  -H "Authorization: Bearer wit_agent_…" \
  -H "Content-Type: application/json" \
  -d '{"sourceType":"agent","text":"Thank you for covering my shift. You saved my week.","fromName":"Jordan Example","sourceLabel":"My script"}'

# Pause Witness for 7 days
curl -X POST https://witness.example.com/api/v1/rhythm/pause \
  -H "Authorization: Bearer wit_agent_…" \
  -H "Content-Type: application/json" \
  -d '{"days":7}'
```

Asking first, and showing something after a yes, work only over MCP, where
those steps are built in.

Every add with an assistant key gets the same answer, `accepted` (over REST,
`202 {"status": "accepted"}`): whether the words were kept, were already
there, came from someone you blocked, or are words Witness never keeps. That way a key, and anything that holds it, cannot use adds to find out
what you kept or whom you blocked. You see what was kept in Witness.

**A key that only adds.** A bridge from another app that sends Witness things
you asked it to keep needs nothing but `add`. Such a key is made with
`POST /api/v1/tokens` and `{"kind": "agent", "label": "…", "scopes": ["add"]}`
from a signed-in session. Its setup has no curl check, because it cannot read
status (it would get `403`).

## Privacy

Checking status and asking first carry nothing you kept. When you say yes, or
ask your assistant to search, what it receives goes to that assistant's
provider under the provider's terms. See [Privacy](../PRIVACY.md).
