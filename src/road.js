// Road to Doomsday: the watch list Marvel published ahead of Avengers: Doomsday, as a carousel of title cards.
// Cards are typeset, each in its own accent colour ([id, title, year, kind, accent]).
const FILMS = [
  ['xmen', 'X-Men', 2000, 'FILM', '#f0b43c'],
  ['x2', 'X2', 2003, 'FILM', '#6c9cff'],
  ['cap1', 'Captain America: The First Avenger', 2011, 'FILM', '#d2a86e'],
  ['avengers', 'The Avengers', 2012, 'FILM', '#5aa9ff'],
  ['infinitywar', 'Avengers: Infinity War', 2018, 'FILM', '#b47cff'],
  ['endgame', 'Avengers: Endgame', 2019, 'FILM', '#ff6a5a'],
  ['loki', 'Loki', 2021, 'SERIES', '#7fd88c'],
  ['shangchi', 'Shang-Chi and the Legend of the Ten Rings', 2021, 'FILM', '#ffa24a'],
  ['nwh', 'Spider-Man: No Way Home', 2021, 'FILM', '#ff5468'],
  ['mom', 'Doctor Strange in the Multiverse of Madness', 2022, 'FILM', '#e06cff'],
  ['wakanda', 'Black Panther: Wakanda Forever', 2022, 'FILM', '#9b8cff'],
  ['dpw', 'Deadpool & Wolverine', 2024, 'FILM', '#ffcf3a'],
  ['bnw', 'Captain America: Brave New World', 2025, 'FILM', '#6f8dff'],
  ['thunderbolts', 'Thunderbolts*', 2025, 'FILM', '#c9d2dc'],
  ['f4', 'The Fantastic Four: First Steps', 2025, 'FILM', '#56c2ff'],
];
// Ids that have an official title logo at /art/road/<id>.webp (that card then shows the logo instead of the
// typeset title). Add the id here when you drop the file in; ids not listed make no image request.
const LOGOS = new Set([]);

export function initRoad() {
  const $ = (id) => document.getElementById(id);
  const track = $('rtd-track'), sec = $('rtd');
  FILMS.forEach(([id, title, year, kind, accent], i) => {
    const card = document.createElement('article'); card.className = 'rtd-card';
    card.style.setProperty('--a', accent);
    const [pre, main] = title.includes(': ') ? title.split(': ') : ['', title];
    card.innerHTML = `<span class="rtd-n">${String(i + 1).padStart(2, '0')}</span>
      <div class="rtd-logo"><div class="rtd-type">${pre ? `<small>${pre}</small>` : ''}<b>${main}</b></div></div>
      <div class="rtd-meta"><span>${year}</span><i></i><span>${kind}</span></div>`;
    if (LOGOS.has(id)) {
      const img = new Image(); img.alt = title; img.loading = 'lazy';
      img.onload = () => card.classList.add('has-logo');
      img.onerror = () => img.remove();
      img.src = `/art/road/${id}.webp`;
      card.querySelector('.rtd-logo').prepend(img);
    }
    track.appendChild(card);
  });
  const cards = [...track.children];
  // step from the card we're heading to, not the mid-scroll position, so quick repeated presses don't lose steps
  let best = 0, target = null;
  const go = (d) => {
    target = Math.max(0, Math.min(cards.length - 1, (target ?? best) + d));
    const c = cards[target]; track.scrollTo({ left: c.offsetLeft - (track.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' });
  };
  const count = () => {
    const mid = track.scrollLeft + track.clientWidth / 2;
    let bd = 1e9;
    cards.forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } c.classList.toggle('on', false); });
    cards[best].classList.add('on');
    $('rtd-count').textContent = `${String(best + 1).padStart(2, '0')} / ${cards.length}`;
  };
  track.addEventListener('scroll', () => requestAnimationFrame(count), { passive: true });
  track.addEventListener('scrollend', () => { target = null; });
  // vertical wheel scrolls the carousel sideways instead of the page underneath
  track.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); track.scrollLeft += e.deltaY; } target = null; }, { passive: false });
  sec.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  $('rtd-prev').onclick = () => go(-1); $('rtd-next').onclick = () => go(1);
  // opening a modal moves focus into it; closing returns focus to whatever opened it
  let back = null;
  const open = (el, on) => {
    el.classList.toggle('hidden', !on); document.documentElement.classList.toggle('modal', on);
    if (on) { back = document.activeElement; (el === sec ? track : $('creds-close')).focus({ preventScroll: true }); }
    else if (back) { back.focus({ preventScroll: true }); back = null; }
  };
  const rb = $('rtd-btn'); if (rb) rb.onclick = () => { track.scrollLeft = 0; target = null; open(sec, true); requestAnimationFrame(count); };
  $('rtd-close').onclick = () => open(sec, false);
  $('cred-btn').onclick = () => open($('creds'), true);
  $('creds-close').onclick = () => open($('creds'), false);
  addEventListener('keydown', (e) => {
    if (sec.classList.contains('hidden')) { if (e.key === 'Escape' && !$('creds').classList.contains('hidden')) open($('creds'), false); return; }
    // preventDefault so a focused track doesn't also scroll natively on top of go()
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } if (e.key === 'Escape') open(sec, false);
  });
}
