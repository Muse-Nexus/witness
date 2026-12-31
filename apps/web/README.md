# Muse Nexus Witness · web app

The landing page, sign-in, setup wizard, gallery and settings for Witness. React 19 +
Vite, plain CSS, a tiny History API router, no UI framework. It talks only to the
same-origin core API (`apps/core`, see `docs/dev/SPEC.md` §8 and §10.1).

## Run it

```sh
bun install                              # at the repo root
cd apps/web
VITE_MOCK_API=1 bunx vite --port 5391    # synthetic data, no core needed
bunx vite                                # against core on :8787 (bun run dev at the root)
```

Against core, the dev server proxies `/api`, `/auth`, `/mcp` and `/d` to it and presents
core's own origin, so core's same-origin check passes and saving, adding and signing in
work with hot reload.

`VITE_MOCK_API=1` swaps the API for an in-memory mock (`src/api/mock.ts`) seeded with
**fictional** people and messages (`src/api/mockData.ts`). The mock is its own chunk and
is left out of production builds.

## Check it

```sh
bun run typecheck && bun run test && bun run build
```

Tests use Vitest, jsdom and Testing Library, and run the whole app against the mock.
`src/voice.test.tsx` reads every page and fails on exclamation marks, cheerleading, or a
missing crisis line.

## Layout

| Path | What |
|---|---|
| `src/api/` | Typed REST client (CSRF header on every mutation), wire types, mock API |
| `src/app/` | Router, routes, session gate |
| `src/components/` | Wordmark, cards, menus, copy fields, tabs, rhythm form, assistant keys |
| `src/pages/` | Landing, sign-in, home, maybe, setup (one file per step), settings, privacy, safety |
| `src/lib/bringIn/` | Reads chat exports and transcripts, works out which person is you, and runs the rules, all in the browser |
| `src/lib/` | Formatting, assistant configs, links (the repo URL lives in `links.ts`). The Gmail filter comes from `@witness/detector/gmail` (the cue terms in `packages/detector/lexicon.json`) |
| `src/styles/tokens.css` | Muse Nexus brand tokens; light default, dark via `prefers-color-scheme` |
| `public/_headers` | Strict CSP and security headers for Workers static assets |
| `brand/` | Sources for `og.png` and the icons |

## Search engines

`bun run build` ends with `scripts/prerender.mjs`, which writes each public page out as real
HTML, so its words, title, description and link preview are there without JavaScript. The
browser build then takes the page over in place (`src/main.tsx`).

- **Add a public page:** give it a title and description in `src/lib/pageMeta.ts` and a route in
  `src/app/App.tsx`. It joins the sitemap by itself.
- **Any other route** gets an empty page marked `noindex`. An address with no route is a real 404.
- The first draw must be the same in Node and in the browser: nothing from `window`, the clock or
  the time zone while rendering. `bun run e2e` fails if a page differs.
- Hosting a public copy of your own: set `WITNESS_SITE_URL` when you build, for the canonical links.

## Brand and voice

Muse Nexus: lagoon ink on coral, aqua, orange pop, illuminating yellow and seafoam paper,
never black; Fraunces for display and for every quoted word (italic, with a large opening
mark), Inter for the interface; one person's words always on the same paper
(`src/lib/noteColor.ts`); hairline rules; lots of space. Copy is calm, plain and
second person, with no exclamation marks and nothing that tells anyone how to feel.
The public pages are always light. In the signed-in app, append `?theme=light` or `?theme=dark` to
a URL to pin a theme.

## Images

```sh
node scripts/brand.mjs      # brand/og.html over brand/og-scene.webp → public/og.png
python brand/notes.py       # Blender renders of the note pile and icon (see the file)
node scripts/screens.mjs    # README screenshots → docs/assets/screens (mock server on :5391)
```

Both drive headless Chrome over the DevTools protocol; set `CHROME` if it is not in the
default macOS location.
