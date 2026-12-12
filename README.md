# Avengers: Doomsday — a scroll experience

**Live: [doomsdayis.here](https://www.doomsdayis.here)**

An unofficial, fan-made tribute to *Avengers: Doomsday*, designed and built by **LGS (Limegreen Studio)**. One continuous scroll takes you from the TVA, through Loki's branches and the Bifrost, onto a chessboard battlefield, and up to Doom's throne. Everything renders live in the browser with [three.js](https://threejs.org); the scenes themselves are not pre-recorded video.

> Desktop and landscape only. Phones in portrait see an "Infinity Vision" gate asking you to rotate. Add `?force` to the URL to skip it.

## The journey

1. **Loader**: the Avengers: Doomsday logo with a load line, smoke and dust. Scroll to enter.
2. **TVA**: a wall of monitors, Miss Minutes (voiced, with an anxious set of frames for when things go wrong), and two retro phones. An incursion alarm seals the doors.
3. **Loki's branches**: glowing threads of the Sacred Timeline, with past Avengers films projected onto the branches and a faint Yggdrasil behind them.
4. **Bifrost**: every thread converges into a rainbow tunnel.
5. **Battlefield**: newspaper-cutout heroes, Sentinels, war smoke and dust. The desert turns out to be a chessboard.
6. **Doom**: he rises behind the board ("Hell answers to me"), then a countdown and the credits. (The "Road to Doomsday" watch list in `src/road.js` is built but currently hidden.)

One scroll at the start is enough: the site then rides the whole journey on its own. Scroll back to take over.

### Shortcuts and easter eggs
- **Shift + R**: reel mode. Hides the cursor and UI, enters by itself and plays the entire site start to finish (about 2 min), ready for a screen recording.
- Try typing a few names while you scroll (`doom`, `loki`, `thor`…), the Konami code, or just leaving the tab alone for a while.

## Run it locally

Requires Node 18+.

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # static site in dist/
npm run preview  # serve the build
```

Deploys as a plain static site (it runs on Vercel with the Vite preset, no configuration).

### Debug jumps
- `?s=tva`: start in the TVA
- `?s=alarm`: start at the incursion alarm
- `?s=journey&p=0…1`: jump to any point of the journey (branches end at `0.46`, the Bifrost at `0.58`, the finale is around `0.95`)

In the console, `window.__dbg` exposes the live scenes (`journey`, `tva`).

## Project layout

```
index.html            page shell and overlays (loader UI, dialog, credits, mobile gate)
src/main.js           boot, scene switching, input, reel mode
src/core/             renderer, post-processing, audio
src/scenes/           loader, TVA, Miss Minutes, branches, Bifrost, battlefield, journey (scroll director)
src/road.js           "Road to Doomsday" carousel
src/eggs.js           easter eggs
public/               art, audio, fonts, models, film clips
scripts/              asset pipeline (image generation, atlases, matting, upscaling)
```

### Asset scripts (optional)
These scripts regenerate art; you don't need them to run the site.
- `node scripts/gen.mjs <name> [--force]` generates art plates with Google Gemini. Put your own key in `.env.local` as `GEMINI_API_KEY=…`; the file is gitignored, so never commit it.
- `node scripts/mmatlas.mjs` packs the Miss Minutes frames into a sprite atlas.
- `node scripts/poster.mjs` cuts figures out with a background-removal model (runs locally via transformers.js).

## License

The **source code** is released under the [GNU General Public License v3.0 or later](LICENSE). You are free to use, study, modify and share it, provided that any distributed derivative work is also released under the GPL with its source code.

### What the GPL does not cover

This is a non-commercial fan project. The GPL applies only to the original code written for it. It does **not** grant any rights to third-party material in this repository, including:

- **Marvel IP**: *Avengers*, *Doctor Doom*, *Loki*, *Miss Minutes*, the TVA, the logos, character likenesses and names are trademarks and copyright of Marvel / Disney. The trailer dialogue in `public/audio/doom_hell.mp3` and any film footage or stills belong to Marvel Studios. They are used here for fan, non-commercial purposes only.
- **Generated and voiced assets**: AI-generated images in `public/art` and the Miss Minutes voice lines in `public/audio/mm` were made for this tribute and depict Marvel characters. They carry the same restrictions.
- **Fonts and models**: Anton and Bebas Neue are under the SIL Open Font License. `Xbot.glb` comes from the three.js examples (MIT). Other models keep their original licences.

If you fork this, replace the Marvel material with your own before using it for anything beyond a personal, non-commercial fan project.

*Not affiliated with, endorsed or sponsored by Marvel Studios or The Walt Disney Company.*

---

Made with 💚 by LGS.
