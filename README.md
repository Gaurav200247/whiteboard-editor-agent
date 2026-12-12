# Whiteboard Editor Agent

An AI agent for a whiteboard. Ask about the board ("which services talk to Payments DB?"), ask it to draw ("draw a login flowchart"), or ask it to change what is there ("rename Auth Service to Identity and make it green", "delete the cache box"). While it works you see it: outlines and a flag on the elements it is on, a live step timeline, and an answer bubble. Anything that changes or removes existing elements asks for your OK first, and the whole run can be undone.

- **Frontend:** Vite, React 19, [Excalidraw](https://github.com/excalidraw/excalidraw), Redux Toolkit, HeroUI, Tailwind, [ELK](https://github.com/kieler/elkjs) for diagram layout.
- **Backend:** NestJS + Socket.IO. A decision model (Jev) routes each question to an analyst (reads), an editor (reads and writes) or both; the agents call tools that run in your browser, against the live board.

See [backend/CLAUDE.md](backend/CLAUDE.md) and [frontend/CLAUDE.md](frontend/CLAUDE.md) for how it fits together, and [docs/](docs/) for the design spec and implementation plan.

## Run it

You need Node 20+ and an Inception API key (and optionally an OpenRouter key for the decision model).

```bash
# backend (http://localhost:4100)
cd backend
cp .env.example .env        # then set INCEPTION_API_KEY (and OPENROUTER_API_KEY)
npm install
npm run start:dev

# frontend (http://localhost:5174), in a second terminal
cd frontend
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:5174. The board starts with a small demo (a checkout architecture and a sticky-note retro). Press Ctrl/Cmd+K to ask the agent, or use the sidebar (Ctrl/Cmd+J toggles it).

## Check it

```bash
cd backend  && npx tsc --noEmit -p tsconfig.json && npm test && npm run build
cd frontend && npx tsc -b --force && npx eslint . && npm test && npm run build
```

## Pictures in designs

Ask the agent for an emotion or reaction ("add a happy picture next to the confirmation step") and it can place an image on the board. A **Pictures** button in the header turns this on or off (remembered per browser); when off, the agent is told it cannot add pictures.

Images come from a provider the server calls, so the key never reaches the browser. Set in `backend/.env`:

| `GIF_PROVIDER` | Meaning |
|---|---|
| `none` (default) | Pictures unavailable; the header button is disabled. |
| `stub` | Small locally drawn faces, no key or network. For development. |
| `klipy` / `giphy` | Real search; also set `GIF_API_KEY`. |

Tenor is not supported: Google stopped issuing new Tenor API keys in January 2026. Excalidraw shows a GIF as a still frame (it does not animate), so Giphy results use the still image. The Klipy response mapping follows third-party documentation and is unverified against a live key.

## UI wireframes

Ask for an app screen or a website ("a mobile finance home screen", "a landing page for a SaaS called Orbit") and the agent draws it in a current product-design style:

- **Phone or tablet:** a bezel with a dynamic island, status bar and home indicator, a large title header, rounded cards on a soft screen, pill buttons, and a floating tab bar with icons.
- **Browser:** a window with traffic-light dots and an address bar, a site navbar (logo, links, call to action), a hero with a main and a second button next to a picture block, stats and feature cards, and a footer.
- **Components:** text, inputs, search, buttons (primary, secondary, outline), images, lists with icon rows and detail lines, segmented tabs, chips, cards, stats, progress, toggles, checkboxes, avatars, a floating action button, and rows of up to four side by side.
- **Accent:** indigo by default, or blue, green, orange or pink to suit the product.

The agent only describes the screen, with real content; the app does all layout, on an 8px grid. Excalidraw has no shadows, gradients or blur, so depth is a soft screen under white cards with a hairline border. Each screen is its own request; use a diagram for the flow between screens.
