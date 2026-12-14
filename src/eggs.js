// Little things for the curious: lines and tricks that only turn up if you go looking.
// None of them are announced anywhere on the page. Spoilers below.
const css = `
#egg { position: fixed; left: 50%; bottom: 13vh; transform: translateX(-50%); z-index: 60; pointer-events: none;
  font: 400 clamp(11px, 1.05vw, 15px)/1.4 'Share Tech Mono', monospace; letter-spacing: .38em; text-transform: uppercase;
  color: rgba(150, 255, 190, .82); text-shadow: 0 0 18px rgba(80, 255, 150, .45); white-space: nowrap;
  opacity: 0; transition: opacity 1.2s ease, letter-spacing 2.4s ease; }
#egg.on { opacity: 1; letter-spacing: .5em; }
#egg.tva { color: rgba(255, 180, 110, .9); text-shadow: 0 0 18px rgba(255, 120, 40, .5); }
#egg small { display: block; margin-top: .6em; font-size: .7em; letter-spacing: .3em; opacity: .5; }
#eggfx { position: fixed; inset: 0; z-index: 59; pointer-events: none; opacity: 0; background: #e8f4ff; }
#eggfx.flash { animation: egg-flash .9s ease-out; }
@keyframes egg-flash { 0% { opacity: 0 } 8% { opacity: .85 } 14% { opacity: .1 } 22% { opacity: .6 } 100% { opacity: 0 } }
#gl { transition: transform 1.4s ease, filter 1.4s ease; }
html.egg-snap #gl { filter: grayscale(1) contrast(1.15) brightness(.8); transition: filter 1.6s; }
html.egg-snap #egg { color: rgba(230, 230, 230, .85); text-shadow: 0 0 14px rgba(255, 255, 255, .3); }
html.egg-kneel #gl { transform: translateY(5vh) scale(1.06) rotate(-1.2deg); filter: brightness(.55) sepia(.3) hue-rotate(70deg); transition: transform 1.8s cubic-bezier(.2,.8,.2,1), filter 1.8s; }
html.egg-smash #gl { animation: egg-shake .08s 9 linear; }
@keyframes egg-shake { 0% { transform: translate(0, 0) } 25% { transform: translate(-9px, 4px) } 50% { transform: translate(7px, -6px) } 75% { transform: translate(-4px, -3px) } 100% { transform: translate(0, 0) } }
html.egg-ant #gl { transform: scale(.97); filter: hue-rotate(-40deg) saturate(1.4); }
html.egg-chaos #gl { filter: hue-rotate(250deg) saturate(1.6); transition: filter .6s; }`;

let el, fx, hideT;
const root = document.documentElement;
export function whisper(line, who = '', opts = {}) {
  clearTimeout(hideT);
  el.innerHTML = '';
  el.className = opts.tva ? 'tva' : '';
  el.append(line);
  if (who) { const s = document.createElement('small'); s.textContent = '— ' + who; el.append(s); }
  requestAnimationFrame(() => el.classList.add('on'));
  hideT = setTimeout(() => el.classList.remove('on'), opts.hold || 3600);
}
const pulse = (cls, ms) => { root.classList.add(cls); setTimeout(() => root.classList.remove(cls), ms); };
const flash = () => { fx.classList.remove('flash'); void fx.offsetWidth; fx.classList.add('flash'); };
const later = (ms, fn) => setTimeout(fn, ms);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ------------------------------------------------------------------ typed words
// type any of these anywhere on the page
const WORDS = {
  doom: () => whisper('Victor von Doom kneels to no one.', 'Latveria'),
  latveria: () => whisper('Doom\'s borders are closed. You may stay. For now.', 'Latverian Embassy'),
  kneel: () => { pulse('egg-kneel', 4200); whisper('Good. Doom accepts your fealty.', 'Doom', { hold: 3800 }); },
  rdj: () => whisper('Same face. New mask.', 'Casting, probably'),
  tony: () => { whisper('I am… Iron Man.', 'Tony Stark'); later(3900, () => whisper('Not this time.', 'Doom')); },
  3000: () => whisper('I love you 3000.', 'Morgan Stark'),
  loki: () => whisper(pick(['Glorious purpose.', 'I am burdened with glorious purpose.', 'For you. For all of us.']), 'Loki'),
  sylvie: () => whisper('I don\'t need to know what\'s coming. I need to be ready for it.', 'Sylvie'),
  mobius: () => whisper('Jet ski.', 'Mobius M. Mobius'),
  variant: () => whisper('Variant detected. Please remain calm, sugar.', 'Miss Minutes', { tva: true }),
  minutes: () => whisper('Well, hey there! Didn\'t see you lurkin\'.', 'Miss Minutes', { tva: true }),
  tva: () => whisper('For all time. Always.', 'TVA', { tva: true }),
  nexus: () => { pulse('egg-chaos', 2600); whisper('Nexus event detected. Pruning in 3… 2…', 'TVA', { tva: true }); },
  kang: () => whisper('He Who Remains… didn\'t.', 'Case file, closed'),
  multiverse: () => whisper('There are infinite branches. Doom wants all of them.', 'TVA analyst'),
  thor: () => { flash(); whisper('Bring me Thanos!', 'Thor, Wakanda'); },
  hammer: () => { flash(); whisper('Whosoever holds this hammer, if they be worthy…', 'Inscription'); },
  hulk: () => { pulse('egg-smash', 900); whisper('That\'s my secret. I\'m always angry.', 'Bruce Banner'); },
  smash: () => { pulse('egg-smash', 900); whisper('Puny god.', 'Hulk'); },
  cap: () => whisper('I can do this all day.', 'Steve Rogers'),
  avengers: () => { flash(); whisper('Avengers… assemble.', 'Steve Rogers'); },
  wanda: () => whisper('What is grief, if not love persevering?', 'Vision'),
  vision: () => whisper('A thing isn\'t beautiful because it lasts.', 'Vision'),
  groot: () => whisper(pick(['I am Groot.', 'I am Groot!', 'I… am… Groot.', 'We are Groot.']), 'Groot'),
  wakanda: () => whisper('Wakanda forever.', 'T\'Challa'),
  strange: () => { whisper('14,000,605.', 'Stephen Strange'); later(3900, () => whisper('We\'re in the endgame now.', 'Stephen Strange')); },
  14000605: () => whisper('…and in one of them, we win.', 'Stephen Strange'),
  spidey: () => { pulse('egg-snap', 4000); whisper('Mr. Stark… I don\'t feel so good.', 'Peter Parker'); },
  snap: () => { pulse('egg-snap', 5200); whisper('Perfectly balanced. As all things should be.', 'Thanos', { hold: 4800 }); },
  thanos: () => { pulse('egg-snap', 5200); whisper('I am… inevitable.', 'Thanos', { hold: 4800 }); },
  inevitable: () => { whisper('And I… am Iron Man.', 'Tony Stark'); later(3900, () => whisper('Doom has heard this one before.', 'Doom')); },
  shawarma: () => whisper('There\'s a shawarma joint about two blocks from here.', 'Tony Stark'),
  jarvis: () => whisper('Sometimes you gotta run before you can walk.', 'Tony Stark'),
  xmen: () => whisper('To me, my X-Men.', 'Charles Xavier'),
  magneto: () => whisper('Peace was never an option.', 'Magneto'),
  reed: () => whisper('Reed Richards has a plan. Doom has a better one.', 'Doom'),
  fantastic: () => whisper('Four of them. One of him.', 'Latverian intelligence'),
  antman: () => { pulse('egg-ant', 3200); whisper('Wait, is this the quantum realm?', 'Scott Lang'); },
  excelsior: () => { flash(); whisper('Excelsior! \'Nuff said.', 'Stan Lee', { hold: 4600 }); },
  lgs: () => whisper('Built by hand. Every frame rendered live.', 'Limegreen Studio'),
  whatever: () => whisper('…it takes.', 'Natasha Romanoff'),
};

// ------------------------------------------------------------------ console
function consoleTerminal() {
  console.log('%cTVA // TEMPKEEPER TERMINAL', 'color:#ff8a2c;font:700 14px monospace;letter-spacing:4px');
  console.log('%cA variant has accessed the console.\nSomeone is always watching the Sacred Timeline, sugar.\n\nAvailable commands:  doom()   kneel()   snap()   TVA.status()   TVA.prune()\nOr type a name on the page while you scroll…', 'color:#9fffc4;font:12px monospace');
  const say = (t, c = '#9fffc4') => console.log('%c' + t, `color:${c};font:12px monospace`);
  window.doom = () => { WORDS.doom(); say('You requested an audience with Doom.\nDoom has granted it. That was the audience. Leave.', '#7dffa8'); return 'Ⓓ'; };
  window.kneel = () => { WORDS.kneel(); return 'Doom is pleased.'; };
  window.snap = () => { WORDS.snap(); say('Half of your console logs have turned to dust.', '#ccc'); return '🫰'; };
  window.TVA = {
    status() { const n = +localStorage.getItem('tva.visits') || 1; say(`VARIANT FILE\nvisits to this timeline : ${n}\nbranch                  : ${location.hostname || 'local'}\nthreat level            : ${n > 5 ? 'PERSISTENT' : 'MILD'}\nverdict                 : under observation`, '#ffb36b'); return 'For all time. Always.'; },
    prune() { WORDS.nexus(); say('Pruning… just kidding. You\'re a guest, sugar.', '#ffb36b'); return '🕰️'; },
  };
}

export function initEggs() {
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  el = document.createElement('div'); el.id = 'egg'; document.body.append(el);
  fx = document.createElement('div'); fx.id = 'eggfx'; document.body.append(fx);
  consoleTerminal();

  // leave the tab: the title calls you back and the favicon goes into TVA alarm
  const title = document.title;
  const icon = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
  document.addEventListener('visibilitychange', () => {
    document.title = document.hidden ? 'Whatever it takes… come back.' : title;
    if (icon) icon.href = document.hidden ? '/favicon-alarm.svg' : '/favicon.svg';
  });

  // the TVA keeps count of your visits
  let visits = 1;
  try { visits = (+localStorage.getItem('tva.visits') || 0) + 1; localStorage.setItem('tva.visits', visits); } catch { /* private mode: the TVA forgets */ }
  const greet = visits === 3 ? ['Back again? The TVA has opened a file on you.', 'Miss Minutes']
    : visits === 10 ? ['Ten visits. You\'re practically staff, sugar.', 'Miss Minutes']
    : visits === 25 ? ['Twenty-five branches. Doom has noticed you.', 'Latveria'] : null;

  // dates and hours
  const now = new Date();
  const dateLine = now.getMonth() === 11 && now.getDate() === 18 ? ['It is the day. Doomsday is here.', 'Doom']
    : now.getMonth() === 11 && now.getDate() === 28 ? ['Happy birthday, Stan. Excelsior.', 'December 28'] // Stan Lee's birthday
    : now.getHours() === 3 ? ['3 a.m. and still scrolling. Doom never sleeps either.', 'Latveria'] : null;
  const first = dateLine || greet;
  if (first) later(9000, () => whisper(first[0], first[1], { tva: !dateLine, hold: 4600 }));

  // type a name anywhere; or the old cheat code
  let buf = '';
  const KONAMI = 'ArrowUp,ArrowUp,ArrowDown,ArrowDown,ArrowLeft,ArrowRight,ArrowLeft,ArrowRight,b,a';
  let keys = [];
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    keys = [...keys, e.key].slice(-10);
    if (keys.join(',') === KONAMI) { flash(); whisper('Avengers… assemble.', 'Steve Rogers'); keys = []; return; }
    if (e.key.length !== 1 || e.metaKey || e.ctrlKey) return;
    buf = (buf + e.key.toLowerCase()).replace(/[^a-z0-9]/g, '').slice(-16);
    const hit = Object.keys(WORDS).filter((w) => buf.endsWith(w)).sort((a, b) => b.length - a.length)[0];
    if (hit) { WORDS[hit](); buf = ''; }
  });

  // sit still for a while and someone notices
  let idle = 0, said = 0;
  const bump = () => (idle = 0);
  ['scroll', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach((ev) => addEventListener(ev, bump, { passive: true }));
  setInterval(() => {
    idle += 1; if (document.hidden) return;
    if (idle === 50 && said === 0) { said = 1; whisper('I can do this all day.', 'Steve Rogers'); }
    if (idle === 120 && said === 1) { said = 2; whisper('Still here? Doom admires patience.', 'Doom'); }
  }, 1000);

  // click like mad and Miss Minutes has words; press and hold perfectly still for three seconds: a snap
  let clicks = [];
  addEventListener('pointerdown', (e) => {
    const t = performance.now(); clicks = [...clicks.filter((c) => t - c < 2200), t];
    if (clicks.length === 9) { clicks = []; whisper('Careful with the equipment, hon! That\'s TVA property.', 'Miss Minutes', { tva: true }); }
    const x = e.clientX, y = e.clientY;
    const hold = setTimeout(() => { off(); WORDS.snap(); }, 3000);
    const cancel = (ev) => { if (ev.type !== 'pointermove' || Math.hypot(ev.clientX - x, ev.clientY - y) > 6) { clearTimeout(hold); off(); } };
    const off = () => ['pointerup', 'pointermove', 'pointercancel'].forEach((n) => removeEventListener(n, cancel));
    ['pointerup', 'pointermove', 'pointercancel'].forEach((n) => addEventListener(n, cancel));
  });

  // shake the mouse hard and someone gets angry
  let lastX = 0, lastDir = 0, flips = [];
  addEventListener('pointermove', (e) => {
    const dx = e.clientX - lastX; lastX = e.clientX;
    if (Math.abs(dx) < 40) return;
    const dir = Math.sign(dx); if (dir === lastDir) return; lastDir = dir;
    const t = performance.now(); flips = [...flips.filter((f) => t - f < 900), t];
    if (flips.length >= 8) { flips = []; WORDS.smash(); }
  }, { passive: true });

  // right-click, copy, and shrinking the window
  addEventListener('contextmenu', () => whisper('Doom has no secrets to show you.', 'Doom'));
  addEventListener('copy', () => whisper('Copying the Sacred Timeline is a Nexus event, sugar.', 'Miss Minutes', { tva: true }));
  let tiny = innerWidth < 560 && innerHeight < 560;
  addEventListener('resize', () => { const t = innerWidth < 560 && innerHeight < 560; if (t && !tiny) WORDS.antman(); tiny = t; });

  // the countdown doesn't like being poked
  const cd = document.getElementById('countdown');
  if (cd) { let n = 0; cd.addEventListener('click', () => { n += 1; if (n === 3) { n = 0; whisper('Doom does not wait. Neither does time.', 'Doom'); } }); }

  // tooltips on the quiet corners of the page
  const tip = (id, t) => { const nd = document.getElementById(id); if (nd) nd.title = t; };
  tip('cred-btn', 'Excelsior!');
  tip('countdown', 'Every move was his.');
  tip('sound-btn', 'Miss Minutes insists you keep the sound on.');
}
