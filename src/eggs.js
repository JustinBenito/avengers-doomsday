// Little things for the curious: lines that only turn up if you go looking.
const css = `
#egg { position: fixed; left: 50%; bottom: 22vh; transform: translateX(-50%); z-index: 60; pointer-events: none; width: max-content; max-width: 90vw; text-align: center;
  font: 400 clamp(11px, 1.05vw, 15px)/1.4 'Share Tech Mono', monospace; letter-spacing: .38em; text-transform: uppercase;
  color: rgba(150, 255, 190, .82); text-shadow: 0 0 18px rgba(80, 255, 150, .45); text-wrap: balance;
  opacity: 0; transition: opacity 1.2s ease, letter-spacing 2.4s ease; }
#egg.on { opacity: 1; letter-spacing: .5em; }
#egg small { display: block; margin-top: .6em; font-size: .7em; letter-spacing: .3em; color: rgba(150, 255, 190, .4); }`;

let el, hideT;
export function whisper(line, who = '') {
  clearTimeout(hideT);
  el.innerHTML = '';
  el.append(line);
  if (who) { const s = document.createElement('small'); s.textContent = '— ' + who; el.append(s); }
  el.classList.add('on');
  hideT = setTimeout(() => el.classList.remove('on'), 3600);
}

const WORDS = {
  doom: ['Victor von Doom kneels to no one.', 'Latveria'],
  loki: ['Glorious purpose.', 'Loki'],
  3000: ['I love you 3000.', 'Morgan Stark'],
  thor: ['Bring me Thanos!', 'Thor, Wakanda'],
  hulk: ['That\'s my secret. I\'m always angry.', 'Bruce Banner'],
  wanda: ['What is grief, if not love persevering?', 'Vision'],
  tva: ['For all time. Always.', 'TVA'],
  cap: ['I can do this all day.', 'Steve Rogers'],
  ironman: ['I am Iron Man.', 'Tony Stark'],
  thanos: ['I am inevitable.', 'Thanos'],
  wakanda: ['Wakanda forever!', 'T\'Challa'],
  shuri: ['What are those?!', 'Shuri'],
  groot: ['I am Groot.', 'Groot'],
  dormammu: ['Dormammu, I\'ve come to bargain.', 'Doctor Strange'],
  parker: ['Mr. Stark, I don\'t feel so good.', 'Peter Parker'],
  fury: ['I\'m here to talk to you about the Avengers Initiative.', 'Nick Fury'],
};

export function initEggs() {
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  el = document.createElement('div'); el.id = 'egg'; document.body.append(el);

  // the console is a TVA terminal too
  console.log('%cTVA // TEMPKEEPER TERMINAL', 'color:#ff8a2c;font:700 14px monospace;letter-spacing:4px');
  console.log('%cA variant has accessed the console.\nSomeone is always watching the Sacred Timeline, sugar.\n\nTry typing a name while you scroll…', 'color:#9fffc4;font:12px monospace');

  // leave the tab and the title calls you back
  const title = document.title;
  document.addEventListener('visibilitychange', () => { document.title = document.hidden ? 'Whatever it takes… come back.' : title; });

  // type a name anywhere; or the old cheat code
  let buf = '';
  const KONAMI = 'ArrowUp,ArrowUp,ArrowDown,ArrowDown,ArrowLeft,ArrowRight,ArrowLeft,ArrowRight,b,a';
  let keys = [];
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    keys = [...keys, e.key].slice(-10);
    if (keys.join(',') === KONAMI) { whisper('Avengers… assemble.', 'Steve Rogers'); keys = []; return; }
    if (e.key.length !== 1) return;
    buf = (buf + e.key.toLowerCase()).slice(-12);
    for (const w in WORDS) if (buf.endsWith(w)) { whisper(...WORDS[w]); buf = ''; }
  });

  // sit still for a while and someone notices
  let idle = 0, said = false;
  const bump = () => (idle = 0);
  ['scroll', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach((ev) => addEventListener(ev, bump, { passive: true }));
  setInterval(() => { idle += 1; if (idle === 50 && !said && !document.hidden) { said = true; whisper('I can do this all day.', 'Steve Rogers'); } }, 1000);

  // tooltips on the quiet corners of the page
  const tip = (id, t) => { const n = document.getElementById(id); if (n) n.title = t; };
  tip('cred-btn', 'Excelsior!');
  tip('countdown', 'Every move was his.');
}
