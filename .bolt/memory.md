# Project memory

## Product intent & audience

- **LOCAL RADAR**: Mumbai suburban local-train timetable app by Shyam Kotnana (shyamkotnana.com/tools/mumbai-local/).
- Audience: Mumbai commuters needing quick "next train near me" countdowns from a static timetable feed.
- Core promise: timetable-based (not live tracking); works offline in tunnels via service worker.

## Brand personality & voice

- Short, warm, plain English with Indian context. Playful game-like feedback (stamps, streaks, counters).
- First-time visitor understands the one primary action within 3 seconds.
- Honest disclaimers: "A guess from your GPS and the timetable, not live tracking."

## Visual design & UX direction

- **SUNSET ARCADE** art direction (strict): cartoon Vice-City-at-sunset, cel-shaded, ink outlines, retro-arcade. Never generic SaaS/blue-grey/purple-gradient/emoji-icons/stock-AI imagery.
- Palette CSS vars: `--ink #170B26`, `--night #2B0F4C`, `--grape #5B2A86`, `--flamingo #FF3D81`, `--sunset #FF7A1A`, `--mango #FFC93C`, `--lagoon #00C9A7`, `--sky #3FA9F5`, `--cream #FFF3DC`. Backgrounds: sunset-sky gradients or cream halftone-dot paper, never plain white.
- Shapes: 3px solid ink outline + hard 6px 6px 0 offset shadow, 18px radius. Buttons squash to scale 0.94 on press, spring back with anime.js. Badges rotated ±4°. Film grain + halftone texture.
- Type: Bungee (display, uppercase, 2-tone offset shadow) + Space Grotesk (UI/body). Headlines `clamp(40px, 8vw, 96px)`.
- Motion: Lenis smooth scroll on GSAP ticker; ScrollTrigger reveals/parallax/pinned section; anime.js micro-interactions; three.js hero train (lazy-loaded). Respect `prefers-reduced-motion`.
- Mobile-first 360px, touch-first. Desktop gets cinematic layout. Cap DPR at 2 for mid-range Android.
- Header sticker logo "SHYAM KOTNANA · TOOLS" → /tools/. Footer © 2026 Shyamkiran Kotnana, MIT.

## Decisions, constraints & rationale

- Stack: Vite + vanilla JS + plain CSS. Allowed npm: `three`, `gsap`, `lenis`, `animejs`. `vite.config.js` base: `'./'` for sub-path deploys.
- Files: `src/engine.js` (pure logic), `src/data.js` (fetch+fallback), `src/board.js`, `src/radar.js`, `src/ontrain.js`, `src/timemachine.js`, `src/hero3d.js`, `src/ui.js`, `src/selftest.js`.
- Data: 123 stations, 3255 trips. Service worker caches page + data file (network-first, cache fallback).
- Test hooks: `window.__localRadar = { engine, data }`; `?at=2026-12-01T09:00` freezes IST clock.
- Self-test: 5/5 passing (stations count, trips count, Andheri Tue departures, Dadar Fri holiday departures, Churchgate Sun departures). Run via `src/selftest.js` in Node and in-browser sticker.
- SEO: 700+ words real content in index.html (not JS-injected), comic-panel styled. Title, meta, canonical, OG, JSON-LD (WebApplication + FAQPage with 7 questions).
- Fuzzy search aliases: VT/CST/Victoria Terminus→CSMT, Bombay Central→Mumbai Central, Kings Circle→King's Circle; forgiving of spaces, apostrophes, "Road".
- Commuter card: favourites + trains-caught counter + line sticker album, localStorage only.
- Trust sticker always visible near board: timetable-based disclaimer, feed version, ODbL/OSM/Wikipedia/CR-WR credits, link to meta.source_url.

## Open questions & assumptions

- "I'm on a train" GPS guesser tested only with mock fixes, not real moving-train GPS.
- Fonts (Bungee, Space Grotesk) unavailable in headless test; visual check on real device pending.
- Timetable feed URL and format assumed reachable and stable from first fetch.