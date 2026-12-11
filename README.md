# Avengers: Doomsday — scroll experience (LGS)

Unofficial fan tribute. Vite + Three.js, everything rendered in real time (no video).

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # static site in dist/
```

## Sections
1. **Loader**: extruded 3D "AVENGERS / DOOMSDAY" logo with chrome PBR, bloom and cursor-driven lighting. Moving the cursor charges the loader.
2. **TVA**: an interactive monitor wall, Miss Minutes as a hologram, and two retro phones (Loki and Thor) you can call. About 13 s after the intro (or after a call) the incursion alarm fires, the lockdown doors close, and a sparkle bursts from the terminal.
3. **Branches**: Yggdrasil-style threads with energy pumped through them, plus film "glimpses" along three branches.
4. **Bifrost**: all threads converge into a rainbow glass tunnel, ending in a white blast.
5. **Battlefield**: the Bifrost lands on the heroes, the desert turns out to be a chessboard, and Doom lifts the king.
6. **Finale**: "DOOMSDAY IS IN", a countdown to 18 Dec 2026, and the LGS credit.

Phones and narrow screens get the "see it in Infinity Vision … desktops, i mean" gate (add `?force` to bypass).

## Swapping in real assets
- Film stills: drop `public/films/<id>.jpg` (ids in `src/scenes/films.js`) to replace the procedural art.
- Thor portrait: `public/img/thor.jpg`. Loki uses `public/img/loki.webp`.
- Heroes: built on the free three.js "Xbot" rig (`public/models/Xbot.glb`). The roster lives in `src/scenes/heroes.js`.

## Debug jumps
`?s=tva`, `?s=alarm`, `?s=journey&p=0.0…1.0`
