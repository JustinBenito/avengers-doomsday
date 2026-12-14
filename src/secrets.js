// Visual secrets. Things you can see and click, no instructions needed:
//  · six temporal anomalies (glitching orange TVA clocks) hide in the scenes; click one to prune it
//  · prune all six and a classified TVA file on Doom unlocks
//  · stay after the credits for a post-credits scene
const css = `
.anom { position: fixed; z-index: 40; width: 54px; height: 54px; margin: -27px 0 0 -27px; cursor: pointer; border: 0; padding: 0; background: none;
  opacity: 0; pointer-events: none; transition: opacity .6s, transform .35s cubic-bezier(.2,1.6,.4,1); }
.anom.on { opacity: 1; pointer-events: auto; animation: anom-glitch 3.2s steps(1) infinite; }
.anom:hover { transform: scale(1.35); }
.anom svg { width: 100%; height: 100%; overflow: visible; filter: drop-shadow(0 0 6px #ff8a2c) drop-shadow(0 0 18px rgba(255,110,30,.7)); }
.anom .hands { transform-origin: 32px 32px; animation: anom-rev 1.6s linear infinite; }
.anom .ring2 { transform-origin: 32px 32px; animation: anom-rev 6s linear infinite reverse; }
.anom::after { content: 'PRUNE'; position: absolute; left: 50%; top: 100%; transform: translateX(-50%); margin-top: 4px; font: 10px/1 'Share Tech Mono', monospace;
  letter-spacing: .3em; color: #ffb36b; opacity: 0; transition: opacity .3s; white-space: nowrap; }
.anom:hover::after { opacity: 1; }
.anom.gone { animation: anom-prune .7s cubic-bezier(.6,0,.9,.4) forwards; pointer-events: none; }
@keyframes anom-rev { to { transform: rotate(-360deg); } }
@keyframes anom-glitch { 0%, 100% { opacity: 1; translate: 0 0; } 61% { opacity: .25; translate: 3px -2px; } 63% { opacity: 1; translate: -2px 1px; } 64% { translate: 0 0; } 88% { opacity: .5; } 89% { opacity: 1; } }
@keyframes anom-prune { 0% { transform: scale(1.4); filter: brightness(3); } 40% { transform: scale(.25, 2.2); opacity: 1; } 100% { transform: scale(0, 3); opacity: 0; } }
.anom-burst { position: fixed; z-index: 41; width: 10px; height: 10px; margin: -5px; border-radius: 50%; pointer-events: none;
  box-shadow: 0 0 0 2px #ffb36b, 0 0 40px 10px rgba(255,120,30,.6); animation: anom-burst .8s ease-out forwards; }
@keyframes anom-burst { to { transform: scale(18); opacity: 0; } }
html.reel .anom, html.reel #anom-hud { display: none !important; }

#anom-hud { position: fixed; left: 28px; top: 26px; z-index: 45; font: 11px/1 'Share Tech Mono', monospace; letter-spacing: .32em; color: #ffb36b;
  opacity: 0; transform: translateY(-8px); transition: opacity .5s, transform .5s; pointer-events: none; text-shadow: 0 0 12px rgba(255,120,30,.5); }
#anom-hud.on { opacity: 1; transform: none; }
#anom-hud .pips { display: flex; gap: 6px; margin-top: 9px; }
#anom-hud .pips i { width: 16px; height: 16px; border-radius: 50%; border: 1.5px solid rgba(255,160,80,.45); }
#anom-hud .pips i.got { background: #ff8a2c; border-color: #ffb36b; box-shadow: 0 0 10px #ff8a2c; }
#anom-hud button { pointer-events: auto; margin-top: 12px; font: inherit; letter-spacing: .3em; color: #140800; background: #ff8a2c; border: 0; padding: 9px 14px; cursor: pointer;
  box-shadow: 0 0 24px rgba(255,120,30,.6); animation: file-pulse 1.4s ease-in-out infinite; }
@keyframes file-pulse { 50% { box-shadow: 0 0 6px rgba(255,120,30,.3); } }

/* ---------- classified file ---------- */
#tvafile { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; background: rgba(6,3,1,.86); backdrop-filter: blur(6px);
  opacity: 0; pointer-events: none; transition: opacity .5s; font-family: 'Share Tech Mono', monospace; }
#tvafile.on { opacity: 1; pointer-events: auto; }
.tf-folder { position: relative; width: min(1040px, 92vw); max-height: 88vh; overflow: auto; padding: 38px 42px 34px; color: #3a2410;
  background: linear-gradient(180deg, #e9c98f, #d9b274); box-shadow: 0 40px 120px rgba(0,0,0,.7), inset 0 0 80px rgba(120,70,20,.35);
  transform: translateY(30px) rotate(-1deg); transition: transform .7s cubic-bezier(.2,.9,.2,1); }
#tvafile.on .tf-folder { transform: rotate(-.6deg); }
.tf-folder::before { content: 'TVA'; position: absolute; right: 40px; bottom: 70px; font: 400 64px/1 Anton, sans-serif; color: rgba(90,50,15,.18); letter-spacing: .05em; }
.tf-tab { position: absolute; left: 34px; top: -26px; padding: 7px 20px; background: #e2bf83; font-size: 11px; letter-spacing: .3em; border-radius: 6px 6px 0 0; }
.tf-head { font-size: 11px; letter-spacing: .4em; opacity: .7; }
.tf-title { font: 400 clamp(34px, 4.4vw, 58px)/1 Anton, sans-serif; color: #2a1606; margin: 8px 0 22px; letter-spacing: .02em; }
.tf-grid { display: grid; grid-template-columns: minmax(220px, 34%) 1fr; gap: 34px; }
.tf-photo { position: relative; background: #111; padding: 10px 10px 34px; box-shadow: 0 10px 30px rgba(0,0,0,.4); transform: rotate(-2.4deg); }
.tf-photo img { display: block; width: 100%; aspect-ratio: 3/4; object-fit: cover; object-position: 50% 20%; filter: sepia(.35) contrast(1.1); }
.tf-photo span { position: absolute; bottom: 10px; left: 12px; color: #ddd; font-size: 11px; letter-spacing: .25em; }
.tf-tape { position: absolute; width: 90px; height: 24px; background: rgba(255,250,220,.55); top: -10px; left: 50%; transform: translateX(-50%) rotate(3deg); }
.tf-stamp { position: absolute; padding: 6px 14px; border: 3px solid #b3261e; color: #b3261e; font: 400 22px/1 Anton, sans-serif; letter-spacing: .12em;
  transform: rotate(-14deg); opacity: .85; mix-blend-mode: multiply; }
.tf-fields { display: grid; grid-template-columns: auto 1fr; gap: 10px 18px; font-size: 13px; letter-spacing: .12em; align-content: start; }
.tf-fields dt { opacity: .6; }
.tf-fields dd { margin: 0; color: #1c0e03; }
.tf-notes { margin-top: 22px; font-size: 13px; line-height: 1.9; letter-spacing: .06em; }
.redact { background: #1a0d03; color: transparent; padding: 0 3px; cursor: help; transition: background .4s, color .4s; border-radius: 1px; }
.redact:hover { background: rgba(26,13,3,.08); color: #8a1a12; }
.tf-evidence { display: flex; gap: 18px; margin-top: 26px; flex-wrap: wrap; }
.tf-evidence figure { margin: 0; width: 168px; background: #f4ecd8; padding: 7px 7px 24px; box-shadow: 0 6px 16px rgba(0,0,0,.3); position: relative; font-size: 10px; letter-spacing: .2em; }
.tf-evidence figure:nth-child(odd) { transform: rotate(2deg); } .tf-evidence figure:nth-child(even) { transform: rotate(-3deg); }
.tf-evidence img { display: block; width: 100%; height: 96px; object-fit: cover; filter: sepia(.4); }
.tf-evidence figcaption { position: absolute; bottom: 6px; left: 8px; color: #5a3a1a; }
.tf-foot { display: flex; justify-content: space-between; align-items: end; margin-top: 26px; font-size: 11px; letter-spacing: .25em; opacity: .8; }
.tf-close { font: 12px 'Share Tech Mono', monospace; letter-spacing: .3em; background: #2a1606; color: #e9c98f; border: 0; padding: 10px 16px; cursor: pointer; }
#file-tab { position: fixed; left: 26px; bottom: 26px; z-index: 44; font: 11px/1 'Share Tech Mono', monospace; letter-spacing: .3em; color: #ffb36b; background: rgba(30,14,4,.7);
  border: 1px solid rgba(255,140,60,.5); padding: 10px 14px; cursor: pointer; display: none; }
#file-tab.on { display: block; }
html.reel #file-tab { display: none !important; }

/* ---------- post-credits ---------- */
#pcs { position: fixed; inset: 0; z-index: 95; background: #000; opacity: 0; pointer-events: none; transition: opacity 1.4s; overflow: hidden; }
#pcs.on { opacity: 1; pointer-events: auto; }
#pcs .bars::before, #pcs .bars::after { content: ''; position: absolute; left: 0; right: 0; height: 11vh; background: #000; z-index: 3; }
#pcs .bars::before { top: 0; } #pcs .bars::after { bottom: 0; }
#pcs .stage { position: absolute; inset: 0; display: grid; place-items: center; opacity: 0; transition: opacity 2s; }
#pcs .stage::before { content: ''; position: absolute; inset: 0; background: radial-gradient(ellipse 40% 55% at 50% 58%, rgba(40,255,140,.13), transparent 70%); }
#pcs.s1 .stage { opacity: 1; }
#pcs .king { position: relative; height: 92vh; margin-top: 8vh; transform: scale(.88); transition: transform 11s cubic-bezier(.3,0,.2,1); filter: drop-shadow(0 0 30px rgba(60,255,150,.25)); }
#pcs.s1 .king { transform: scale(1.08); }
#pcs .king img { height: 100%; display: block; }
#pcs .crack { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; }
#pcs .crack path { fill: none; stroke: #b6ffd6; stroke-width: 2.6; vector-effect: non-scaling-stroke; stroke-linecap: round; filter: drop-shadow(0 0 6px #3dff8a); stroke-dasharray: 1400; stroke-dashoffset: 1400; }
#pcs.s2 .crack { opacity: 1; }
#pcs.s2 .crack path { animation: crack 1.3s cubic-bezier(.7,0,.3,1) forwards; }
#pcs.s2 .king img { animation: pcs-glow 2.2s ease-in forwards; }
@keyframes pcs-glow { to { filter: brightness(1.25) drop-shadow(0 0 22px rgba(80,255,160,.6)); } }
#pcs.s2 .king { animation: pcs-shake .09s 12 linear; }
@keyframes crack { to { stroke-dashoffset: 0; } }
@keyframes pcs-shake { 25% { translate: -3px 1px; } 50% { translate: 2px -2px; } 75% { translate: -1px 2px; } }
#pcs .sand { position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; border-radius: 50%; background: #f0dcae; box-shadow: 0 0 4px rgba(255,230,180,.6); opacity: 0; }
#pcs.s2 .sand { animation: sand 2.6s ease-in forwards; }
@keyframes sand { 0% { opacity: .9; } 100% { opacity: 0; transform: translate(var(--x), 40vh); } }
#pcs.s3 .stage { opacity: 0; transition: none; }
#pcs .card { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; color: #fff; opacity: 0; transition: opacity 1.6s; }
#pcs.s4 .card { opacity: 1; }
#pcs .card h2 { font: 400 clamp(28px, 4vw, 54px)/1.15 Anton, sans-serif; letter-spacing: .18em; margin: 0; }
#pcs .card p { font: 12px 'Share Tech Mono', monospace; letter-spacing: .5em; opacity: .55; margin: 22px 0 0; }
#pcs .ctl { position: absolute; bottom: 5vh; left: 0; right: 0; display: flex; justify-content: center; gap: 14px; z-index: 4; opacity: 0; transition: opacity 1s 1.2s; }
#pcs.s4 .ctl { opacity: 1; }
#pcs .ctl button { font: 11px 'Share Tech Mono', monospace; letter-spacing: .32em; color: #9fffc4; background: none; border: 1px solid rgba(159,255,196,.35); padding: 10px 16px; cursor: pointer; }
#pcs .ctl button:hover { background: rgba(159,255,196,.1); }
#stay { position: fixed; left: 50%; bottom: 74px; transform: translateX(-50%); z-index: 30; font: 10px/1 'Share Tech Mono', monospace; letter-spacing: .45em; color: rgba(159,218,180,.6);
  opacity: 0; transition: opacity 1.5s; pointer-events: none; animation: stay 2.6s ease-in-out infinite; }
#stay.on { opacity: 1; }
@keyframes stay { 50% { color: rgba(159,218,180,.25); } }`;

// where each anomaly hides: phase, journey-progress window, screen spot
const SPOTS = [
  { id: 'loader', where: 'loading', x: 0.83, y: 0.24 },
  { id: 'tva', where: 'tva', x: 0.9, y: 0.19 },
  { id: 'avengers', where: 'journey', from: 0.08, to: 0.17, x: 0.16, y: 0.3 },
  { id: 'firststeps', where: 'journey', from: 0.3, to: 0.4, x: 0.82, y: 0.68 },
  { id: 'battle', where: 'journey', from: 0.62, to: 0.69, x: 0.1, y: 0.24 },
  { id: 'throne', where: 'journey', from: 0.955, to: 1.01, x: 0.62, y: 0.2 },
];
const KEY = 'tva.anomalies';
const CLOCK = `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="22" fill="rgba(40,14,2,.55)" stroke="#ffb36b" stroke-width="3"/>
<g class="ring2"><circle cx="32" cy="32" r="29" fill="none" stroke="#ff8a2c" stroke-width="1.5" stroke-dasharray="4 7"/></g>
<g class="hands" stroke="#ffe2bf" stroke-width="3" stroke-linecap="round"><line x1="32" y1="32" x2="32" y2="17"/><line x1="32" y1="32" x2="42" y2="37"/></g>
<circle cx="32" cy="32" r="2.6" fill="#ffe2bf"/></svg>`;

const $ = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild; };
let ctx, got, nodes = {}, hud, hudT, fileEl, tab, pcs, stay, pcsDone = false, endT = 0;

const save = () => { try { localStorage.setItem(KEY, JSON.stringify([...got])); } catch { /* fine */ } };
function showHud(hold = 3800) {
  hud.innerHTML = `TEMPORAL ANOMALIES · ${got.size} / ${SPOTS.length}<div class="pips">${SPOTS.map((s) => `<i class="${got.has(s.id) ? 'got' : ''}"></i>`).join('')}</div>`;
  if (got.size === SPOTS.length) {
    hud.insertAdjacentHTML('beforeend', '<div style="margin-top:12px">ALL CONTAINED · FILE UNLOCKED</div><button type="button">OPEN CLASSIFIED FILE</button>');
    hud.querySelector('button').onclick = () => openFile(true);
    hold = 9000;
  }
  hud.classList.add('on'); clearTimeout(hudT); hudT = setTimeout(() => hud.classList.remove('on'), hold);
}

function prune(s, el) {
  if (got.has(s.id)) return;
  got.add(s.id); save();
  const r = el.getBoundingClientRect();
  const b = document.createElement('div'); b.className = 'anom-burst'; b.style.left = r.left + r.width / 2 + 'px'; b.style.top = r.top + r.height / 2 + 'px';
  document.body.append(b); setTimeout(() => b.remove(), 900);
  el.classList.add('gone'); el.classList.remove('on');
  ctx.sfx.whoosh?.(0.5, 0.35); ctx.sfx.boom?.(0.25);
  showHud();
  if (got.size === SPOTS.length) tab.classList.add('on');
}

// ---------------------------------------------------------------- classified file
function buildFile() {
  const visits = +localStorage.getItem('tva.visits') || 1;
  fileEl = $(`<section id="tvafile" aria-label="Classified TVA file"><div class="tf-folder">
        <div class="tf-head">CLASSIFIED · EYES ONLY // CASE FILE 7-B-00 // RECOVERED FROM 6 PRUNED ANOMALIES</div>
    <div class="tf-title">VARIANT: VICTOR VON DOOM</div>
    <div class="tf-grid">
      <div class="tf-photo"><div class="tf-tape"></div><img src="/art/web/doom_key.jpg" alt="Doom at the chessboard"/><span>EXHIBIT A · LAST KNOWN SIGHTING</span>
        <div class="tf-stamp" style="right:-18px;top:38%">CONSTANT</div></div>
      <div>
        <dl class="tf-fields">
          <dt>DESIGNATION</dt><dd>Constant. Appears on every branch, every time.</dd>
          <dt>ORIGIN</dt><dd>Latveria, Earth-<span class="redact">828</span></dd>
          <dt>THREAT LEVEL</dt><dd>ABSOLUTE</dd>
          <dt>KNOWN ALIASES</dt><dd><span class="redact">the one who wears a familiar face</span></dd>
          <dt>FIRST INCURSION</dt><dd><span class="redact">it started before the TVA was built</span></dd>
          <dt>STATUS</dt><dd>At large. Board is set.</dd>
        </dl>
        <div class="tf-notes">
          FIELD NOTES — The incursions were never random. Every collapse in the Sacred Timeline traces back to one board, one hand, one king.
          The subject <span class="redact">is not trying to stop the end of the multiverse. He is choosing which world survives it.</span>
          Recommend: <span class="redact">do not engage alone. Assemble everything.</span>
        </div>
        <div class="tf-evidence">
          <figure><img src="/art/web/tva_room.jpg" alt=""/><figcaption>EXH. B · TVA BREACH</figcaption></figure>
          <figure><img src="/art/web/shot_lineup.jpg" alt=""/><figcaption>EXH. C · EARTH-616</figcaption></figure>
          <figure><img src="/art/web/king_lift.jpg" alt=""/><figcaption>EXH. D · THE KING</figcaption></figure>
        </div>
      </div>
    </div>
    <div class="tf-foot"><span>FIELD AGENT: VARIANT #${String(visits * 1031 % 9000 + 1000)} · COMMENDED BY MISS MINUTES · HOVER THE BLACK BARS</span><button class="tf-close" type="button">CLOSE FILE ✕</button></div>
    <div class="tf-stamp" style="right:34px;top:74px;font-size:20px;transform:rotate(8deg)">FOR ALL TIME. ALWAYS.</div>
  </div></section>`);
  document.body.append(fileEl);
  fileEl.querySelector('.tf-close').onclick = () => openFile(false);
  fileEl.addEventListener('click', (e) => { if (e.target === fileEl) openFile(false); });
}
function openFile(on) {
  if (on && !fileEl) buildFile();
  if (!fileEl) return;
  requestAnimationFrame(() => fileEl.classList.toggle('on', on));
  if (on) { ctx.sfx.whoosh?.(0.6, 0.3); hud.classList.remove('on'); }
}

// ---------------------------------------------------------------- post-credits
function buildPcs() {
  // crack paths drawn over the king piece (viewBox matches the art's proportions)
  const sand = Array.from({ length: 80 }, () => `<i class="sand" style="--x:${(Math.random() * 30 - 15).toFixed(1)}vw;margin-left:${(Math.random() * 10 - 5).toFixed(1)}vh;margin-top:${(Math.random() * 18 + 6).toFixed(1)}vh;animation-delay:${(Math.random() * 1.4).toFixed(2)}s"></i>`).join('');
  pcs = $(`<section id="pcs" aria-label="Post-credits scene"><div class="bars"></div>
    <div class="stage"><div class="king"><img src="/art/web/king_piece.webp" alt="The white king"/>
      <svg class="crack" viewBox="0 0 627 1970" preserveAspectRatio="none">
        <path d="M330 300 L300 470 L345 560 L290 760 L330 900 L260 1080 L300 1260 L230 1420 L270 1600"/>
        <path d="M300 470 L230 520 L210 640"/><path d="M290 760 L380 830 L420 980"/><path d="M260 1080 L170 1150"/><path d="M300 1260 L410 1330 L440 1500"/>
      </svg></div>${sand}</div>
    <div class="card"><h2>DOCTOR DOOM<br/>WILL RETURN</h2><p>THE BOARD RESETS · AVENGERS: SECRET WARS</p></div>
    <div class="ctl"><button type="button" data-a="again">WATCH AGAIN</button><button type="button" data-a="close">CLOSE ✕</button></div>
  </section>`);
  document.body.append(pcs);
  pcs.querySelector('[data-a=close]').onclick = () => closePcs();
  pcs.querySelector('[data-a=again]').onclick = () => { closePcs(true); setTimeout(playPcs, 900); };
}
let pcsTimers = [];
function playPcs() {
  if (!pcs) buildPcs();
  pcsTimers.forEach(clearTimeout); pcsTimers = [];
  const at = (ms, fn) => pcsTimers.push(setTimeout(fn, ms));
  pcs.className = ''; void pcs.offsetWidth;
  pcs.classList.add('on');
  ctx.sfx.stopClip?.();
  at(1500, () => pcs.classList.add('s1'));                                    // black, then the king fades up, pushing in
  at(4150, () => ctx.sfx.clip?.('/audio/mm/l3.mp3'));                          // "…everything here at the TVA is perfectly under con—"
  at(5300, () => { pcs.classList.add('s2'); ctx.sfx.boom?.(0.5); });          // the king cracks, sand pours
  at(7400, () => { pcs.classList.add('s3'); ctx.sfx.stopClip?.(); ctx.sfx.boom?.(1); }); // hard cut to black on "con—"
  at(9400, () => pcs.classList.add('s4'));                                    // title card
}
function closePcs(quick) {
  pcsTimers.forEach(clearTimeout); pcsTimers = [];
  ctx.sfx.stopClip?.();
  pcs.classList.remove('on');
  if (!quick) setTimeout(() => (pcs.className = ''), 1400);
}

// ---------------------------------------------------------------- wiring
export function initSecrets(c) {
  ctx = c;
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  try { got = new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { got = new Set(); }
  hud = $('<div id="anom-hud"></div>'); document.body.append(hud);
  tab = $('<button id="file-tab" type="button">▣ CLASSIFIED FILE</button>'); document.body.append(tab);
  tab.onclick = () => openFile(true);
  if (got.size === SPOTS.length) tab.classList.add('on');
  stay = $('<div id="stay">STAY FOR THE POST-CREDITS SCENE</div>'); document.body.append(stay);
  for (const s of SPOTS) {
    const el = $(`<button class="anom" type="button" aria-label="Temporal anomaly">${CLOCK}</button>`);
    el.style.left = s.x * 100 + 'vw'; el.style.top = s.y * 100 + 'vh';
    el.onclick = (e) => { e.stopPropagation(); prune(s, el); };
    document.body.append(el); nodes[s.id] = el;
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape') { openFile(false); if (pcs?.classList.contains('on')) closePcs(); } });
}

// called every frame from the main loop
export function tickSecrets(phase, p, t, dt, ready) {
  for (const s of SPOTS) {
    const el = nodes[s.id];
    const vis = !got.has(s.id) && s.where === phase && (phase !== 'loading' || ready) && (s.from == null || (p > s.from && p < s.to));
    if (vis !== el.classList.contains('on')) el.classList.toggle('on', vis);
    if (vis) el.style.translate = `${Math.sin(t * 0.7 + s.x * 9) * 10}px ${Math.cos(t * 0.53 + s.y * 7) * 8}px`;
  }
  // post-credits: sit at the very end for a few seconds
  const atEnd = phase === 'journey' && p > 0.993;
  stay.classList.toggle('on', phase === 'journey' && p > 0.982 && !pcsDone);
  endT = atEnd ? endT + dt : 0;
  if (endT > 6 && !pcsDone && !fileEl?.classList.contains('on')) { pcsDone = true; stay.classList.remove('on'); playPcs(); }
}
