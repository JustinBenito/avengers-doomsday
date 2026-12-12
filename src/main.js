import * as THREE from 'three';
import { createPost } from './core/post.js';
import { Sfx } from './core/audio.js';
import { clamp, damp, tween, updateTweens, easeIn, easeOut } from './core/util.js';
import { LoaderScene } from './scenes/loader.js';
import * as UI from './ui.js';
import { initRoad } from './road.js';
import { initEggs } from './eggs.js';

const params = new URLSearchParams(location.search);
const narrow = matchMedia('(max-width: 860px)').matches;
const calm = matchMedia('(prefers-reduced-motion: reduce)'); // read live (.matches) so a mid-visit change applies
const touchOnly = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;

// phones get it in landscape only: portrait shows the Infinity Vision card asking for a tilt, and turning the phone starts it
const phone = (touchOnly || (narrow && matchMedia('(pointer: coarse)').matches)) && !params.has('force');
let booted = false;
const start = () => { if (booted) return; booted = true; initRoad(); initEggs(); boot(); };
if (phone) {
  const portrait = matchMedia('(orientation: portrait)');
  const check = () => { if (portrait.matches) UI.mobileGate(); else { UI.mobileGate(false); start(); } };
  portrait.addEventListener('change', check); check();
} else start();

async function boot() {
  history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);
  document.body.classList.add('locked');

  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const pr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const post = createPost(renderer);
  post.resize(innerWidth, innerHeight, pr);
  const sfx = new Sfx();
  const flash = { v: 0, color: new THREE.Color(1, 1, 1) };
  const mouse = new THREE.Vector2();
  let mouseTravel = 0;
  addEventListener('pointermove', (e) => {
    const nx = (e.clientX / innerWidth) * 2 - 1, ny = -(e.clientY / innerHeight) * 2 + 1;
    mouseTravel += Math.hypot(nx - mouse.x, ny - mouse.y);
    mouse.set(nx, ny);
  });

  // ---------- loading ----------
  const loader = new LoaderScene(renderer);
  await Promise.all([loader.init(), document.fonts.ready]);
  let shown = 0;
  UI.show('loader-ui');

  let real = 0;
  const ctx = { renderer, sfx, post, flash, mouse, params };
  let tva, journey;
  window.__dbg = { loader, post, ctx, get tva() { return tva; }, get journey() { return journey; } };
  const loadAll = (async () => {
    const steps = [
      import('./scenes/tva.js').then((m) => (tva = new m.TVAScene(ctx))),
      import('./scenes/journey.js').then((m) => (journey = new m.Journey(ctx))),
    ];
    let done = 0;
    steps.forEach((p) => p.then(() => (real = ++done / (steps.length + 1))));
    await Promise.all(steps);
    await Promise.all([tva.load(), journey.load()]);
    // compile shaders off the critical path
    renderer.compile(tva.scene, tva.camera);
    journey.compile(renderer);
    real = 1;
  })();
  loadAll.catch((e) => console.error(e));

  let phase = 'loading';
  let charge = 0;
  const jump = params.get('s');

  const startTVA = async () => {
    phase = 'tva';
    UI.show('loader-ui', false);
    UI.show('sound-btn');
    tva.start(jump === 'alarm');
  };
  const startJourney = () => {
    phase = 'journey';
    UI.show('loader-ui', false); UI.show('dialog', false); UI.show('sound-btn');
    document.body.classList.remove('locked');
    journey.start();
    if (reel) journey.reel = true;
    tva.keysOff();
    UI.show('auto-btn'); setAuto(!calm.matches);
    const p = parseFloat(params.get('p') || '0');
    if (p > 0) requestAnimationFrame(() => { window.scrollTo(0, p * (document.documentElement.scrollHeight - innerHeight)); journey.read(); journey.p = journey.target; });
  };
  ctx.toJourney = startJourney;

  // scroll (or swipe / key) to enter: scrubs the push-through, commits past a threshold
  let enterK = 0, entering = false, ready = false;
  const enterInput = (d) => {
    if (phase !== 'loading' || !ready || entering) return;
    enterK = clamp(enterK + d);
  };
  addEventListener('wheel', (e) => enterInput(e.deltaY / 900), { passive: true });
  let ty = 0;
  addEventListener('touchstart', (e) => (ty = e.touches[0].clientY), { passive: true });
  addEventListener('touchmove', (e) => { enterInput((ty - e.touches[0].clientY) / 500); ty = e.touches[0].clientY; }, { passive: true });
  addEventListener('keydown', (e) => { if (['ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) enterInput(0.34); });
  const commitEnter = async () => {
    entering = true;
    sfx.init();
    sfx.whoosh(1.2, 0.6);
    sfx.drone('tva', { base: 49, color: 500, gain: 0.08 });
    UI.show('enter-btn', false);
    const k0 = loader.exit;
    await tween(0.9, (k) => { loader.exit = k0 + (1 - k0) * k; flash.v = loader.exit ** 3; flash.color.setRGB(0.6, 1, 0.75); }, easeIn);
    startTVA();
    tween(1.2, (k) => (flash.v = 1 - k), easeOut);
  };
  ctx.enterTick = (dt) => {
    if (entering) return;
    if (!ready && shown > 0.995 && real === 1) { ready = true; UI.show('enter-btn'); }
    enterK = Math.max(0, enterK - dt * 0.12);
    loader.exit = damp(loader.exit, enterK * 0.35, 6, dt);
    document.getElementById('enter-fill').style.setProperty('--k', (enterK / 0.6).toFixed(3));
    if (enterK > 0.6) commitEnter();
  };
  // Shift+R: reel mode. Hides the cursor and chrome, enters by itself, lets the TVA play out, then rides the whole journey
  // to the final frame at a capture-friendly pace. Start your screen recorder, press Shift+R, sit back.
  let reel = false;
  addEventListener('keydown', async (e) => {
    if (reel || !(e.shiftKey && e.key === 'R')) return;
    reel = true; document.documentElement.classList.add('reel');
    if (journey) journey.reel = true;
    if (phase === 'loading') {
      while (!ready) await new Promise((r) => setTimeout(r, 200));
      enterK = 1; commitEnter();
    } else if (phase === 'journey') journey.reel = true;
  });
  ctx.isReel = () => reel;

  document.getElementById('sound-btn').addEventListener('click', (e) => {
    sfx.setMuted(!sfx.muted);
    e.currentTarget.querySelector('b').textContent = sfx.muted ? 'OFF' : 'ON';
    e.currentTarget.setAttribute('aria-pressed', !sfx.muted);
  });
  // AUTO: pause the guided ride and scroll by hand. Reduced-motion visitors start with it off.
  const autoBtn = document.getElementById('auto-btn');
  const setAuto = (on) => {
    journey.setAuto(on);
    autoBtn.querySelector('b').textContent = on ? 'ON' : 'OFF';
    autoBtn.setAttribute('aria-pressed', on);
  };
  // no letter shortcut: typed words are easter eggs (eggs.js), and 'cap' / 'parker' would toggle it
  autoBtn.addEventListener('click', () => setAuto(journey.auto === false));

  if (jump) {
    await loadAll;
    sfx.init();
    if (jump === 'tva' || jump === 'alarm') startTVA();
    else startJourney();
  }

  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    post.resize(innerWidth, innerHeight, pr);
    const a = innerWidth / innerHeight;
    loader.resize(a); tva && tva.resize(a); journey && journey.resize(a);
  });
  loader.resize(innerWidth / innerHeight);

  // ---------- loop ----------
  const clock = new THREE.Clock();
  let calmFlash = 0;
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    updateTweens(dt);

    if (phase === 'loading') {
      charge = clamp(charge + dt * 0.24 + Math.min(mouseTravel, 0.5) * 0.06);
      mouseTravel = 0;
      const target = Math.min(real, charge);
      shown = damp(shown, target, 6, dt);
      loader.update(t, dt, mouse, shown);
      document.getElementById('ld-pct').textContent = String(Math.round(shown * 100)).padStart(3, '0') + '%';
      ctx.enterTick(dt);
      post.setScene(loader.scene, loader.camera);
      post.setLook({ bloom: 0.45, radius: 0.5, threshold: 0.7, vig: 1.1, grain: 0.05, ca: 0.004, sat: 1.05, tint: [0.97, 1.02, 1], lift: [0, 0.002, 0.001], exposure: 1.0 });
    } else if (phase === 'tva') {
      tva.update(t, dt, mouse);
      post.setScene(tva.scene, tva.camera);
      post.setLook(tva.look);
    } else {
      const r = journey.update(t, dt, mouse);
      post.setScene(r.scene, r.camera);
      post.setLook(r.look);
    }
    const jf = phase === 'journey' ? journey.flash : 0;
    const u = post.grade.uniforms;
    // reduced motion: full-screen flashes are a photosensitivity risk, so they're capped at 0.35 and eased in and out
    // slowly enough that nothing can strobe; screen shake is dropped entirely
    const fl = Math.max(flash.v, jf);
    calmFlash = damp(calmFlash, Math.min(fl, 0.35), 2.5, dt);
    u.uFlash.value = calm.matches ? calmFlash : fl;
    u.uFlashColor.value.copy(jf > flash.v ? journey.flashColor : flash.color);
    u.uShake.value = calm.matches ? 0 : (tva && phase === 'tva' ? tva.shake : 0) + (phase === 'journey' ? journey.shake : 0);
    post.render(dt, t);
    requestAnimationFrame(frame);
  }
  frame();
}
