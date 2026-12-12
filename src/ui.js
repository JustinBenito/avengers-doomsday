const $ = (id) => document.getElementById(id);
export const show = (id, on = true) => $(id).classList.toggle('hidden', !on);

let typing = 0;
export function dialog(speaker, text, cls = '') {
  const d = $('dialog');
  d.className = cls;
  $('dlg-speaker').textContent = speaker;
  const el = $('dlg-text');
  el.textContent = '';
  const token = ++typing;
  return new Promise((res) => {
    let i = 0;
    const step = () => {
      if (token !== typing) return res();
      i += 1;
      el.textContent = text.slice(0, i);
      if (i < text.length) setTimeout(step, text[i - 1] === '.' || text[i - 1] === ',' ? 120 : 26);
      else res();
    };
    step();
  });
}
export function hideDialog() { typing++; $('dialog').classList.add('hidden'); }

export function tooltip(text, x, y) {
  const t = $('tooltip');
  if (!text) return t.classList.add('hidden');
  t.textContent = text; t.style.left = x + 'px'; t.style.top = y + 'px'; t.classList.remove('hidden');
}

let capKey = '';
export function caption(k, title) {
  const key = k + title;
  if (key === capKey) return;
  capKey = key;
  const c = $('caption');
  if (!title) return c.classList.add('hidden');
  c.classList.add('hidden');
  setTimeout(() => { if (capKey !== key) return; $('cap-k').textContent = k; $('cap-t').textContent = title; c.classList.remove('hidden'); }, 350);
}

const labelEls = {};
export function label(id, text, sub, x, y, alpha) {
  let el = labelEls[id];
  if (!el) { el = labelEls[id] = document.createElement('div'); el.className = 'hl'; el.innerHTML = `${text}<small>${sub}</small>`; $('labels').appendChild(el); }
  el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.opacity = alpha;
}

const RELEASE = new Date(2026, 11, 18, 0, 0, 0).getTime();
export const isReleased = () => new URLSearchParams(location.search).has('released') || Date.now() >= RELEASE;
export function startCountdown() {
  const target = RELEASE;
  const pad = (n) => String(Math.max(0, n)).padStart(2, '0');
  const forced = new URLSearchParams(location.search).has('released'); // ?released previews release day
  // release day: the countdown has done its job, the domain's promise comes true
  const release = () => {
    clearInterval(iv);
    $('finale').classList.add('released');
    document.querySelector('#finale .fin-title').textContent = 'DOOMSDAY IS HERE';
    document.querySelector('#finale .cd-date').textContent = 'IN THEATERS NOW';
  };
  const tick = () => {
    if (forced || Date.now() >= target) return release();
    let s = Math.max(0, Math.floor((target - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s -= d * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    const m = Math.floor(s / 60); s -= m * 60;
    $('cd-d').textContent = pad(d); $('cd-h').textContent = pad(h); $('cd-m').textContent = pad(m); $('cd-s').textContent = pad(s);
  };
  const iv = setInterval(tick, 1000); tick();
}

let gateWasLocked = null;
export function mobileGate(on = true) {
  const b = document.body.classList;
  if (on && gateWasLocked === null) { gateWasLocked = b.contains('locked'); b.add('locked'); }
  if (!on && gateWasLocked !== null) { b.toggle('locked', gateWasLocked); gateWasLocked = null; }
  show('mobile-gate', on);
}
