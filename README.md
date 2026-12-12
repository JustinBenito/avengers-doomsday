# Avengers: Doomsday — scroll experience (LGS)

Unofficial fan tribute. Vite + Three.js, rendered in real time in WebGL.

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # static site in dist/
```

## Sections
1. **Loader**: the AVENGERS / DOOMSDAY logo as a thick metal slab, relit by the cursor. Moving the cursor charges the loader; scroll, swipe or press a key to enter.
2. **TVA**: a 1970s TVA office with a wall of amber monitors (click one to change its feed), two desk monitors and Miss Minutes as a hologram, who greets you in a recorded voice. After her intro the incursion alarm fires, the lockdown doors close, and a spark from the terminal carries you on.
3. **Branches**: Yggdrasil-style threads with film clips playing through them: The Avengers, Age of Ultron, Infinity War, Endgame and First Steps (`FILMS` in `src/scenes/branches.js`). Each clip is downloaded only as the camera nears it.
4. **Bifrost**: all threads converge into a rainbow glass tunnel, ending in a white blast.
5. **Battlefield**: paper cut-out heroes land in Bifrost strikes, Sentinels attack, the sand blows off a chessboard, and Doom lifts the king.
6. **Finale**: when Doom finishes his line the music cuts and the screen sinks to black; out of the silence the title slams down and burns in as the same metal slab as the opening card (`src/scenes/titleslam.js`, `src/finale-fx.js`), then a first-day-first-show cheer with paper confetti. Then "DOOMSDAY IS IN" with a countdown to 18 Dec 2026. From release day it reads "DOOMSDAY IS HERE · NOW SHOWING". Then the credit and the Credits panel. A **Road to Doomsday** watch-list carousel (15 titles, `src/road.js`) is built but its button is hidden; restore `#rtd-btn` in the footer of `index.html` to show it.

After the first scroll the journey plays itself as a guided ride; scroll back to take over. The **AUTO** button (next to SOUND) turns the ride off.

Phones in portrait get the "only available in Infinity Vision, tilt to landscape" card; landscape plays as normal (add `?force` to skip the check).

## Accessibility
- `prefers-reduced-motion`: no screen shake, full-screen flashes capped and eased, HUD animations stopped, auto-ride starts off.
- In the TVA, Tab reaches buttons for the monitors and Miss Minutes (Enter or Space acts on them); dialogue and captions are live regions.
- The Credits (and Road to Doomsday) panels are dialogs that take focus and give it back on close.

## Assets
- Branch film clips: `public/films/<id>.mp4`, ids in `src/scenes/branches.js`.
- Miss Minutes' lines: `public/audio/mm/l1…l8.mp3` (ElevenLabs), mapped in `MM_CLIPS` in `src/scenes/tva.js`; any other line falls back to the browser's voice.
- Heroes: picture cut-outs rigged as paper puppets (`src/core/paper.js`, rigs in `src/scenes/paper-rigs.json`, art in `public/art/heroes/`).
- Road to Doomsday logos: drop `public/art/road/<id>.webp` and add the id to `LOGOS` in `src/road.js`; until then the card is typeset.
- Art plates: `scripts/gen.mjs` generates them (Gemini, key in `.env.local`), `scripts/process.mjs` keys them and adds depth maps into `public/art/web/`.

## Hidden extras
Type a name anywhere (try `loki`, `groot`, `3000`), or the Konami code. Shift+R is reel mode: no cursor or chrome, and the whole thing plays by itself for screen capture.

## Debug jumps
`?s=tva`, `?s=alarm`, `?s=journey&p=0.0…1.0`, `?released` (finale in its release-day state).
