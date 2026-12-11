// Road to Doomsday: the watch list Marvel published ahead of Avengers: Doomsday, as a carousel of title cards.
// Drop an official title logo at /art/road/<id>.webp and its card uses it; until then the card is typeset.
const FILMS = [
  ['xmen', 'X-Men', 2000, 'FILM'],
  ['x2', 'X2', 2003, 'FILM'],
  ['cap1', 'Captain America: The First Avenger', 2011, 'FILM'],
  ['avengers', 'The Avengers', 2012, 'FILM'],
  ['infinitywar', 'Avengers: Infinity War', 2018, 'FILM'],
  ['endgame', 'Avengers: Endgame', 2019, 'FILM'],
  ['loki', 'Loki', 2021, 'SERIES'],
  ['shangchi', 'Shang-Chi and the Legend of the Ten Rings', 2021, 'FILM'],
  ['nwh', 'Spider-Man: No Way Home', 2021, 'FILM'],
  ['mom', 'Doctor Strange in the Multiverse of Madness', 2022, 'FILM'],
  ['wakanda', 'Black Panther: Wakanda Forever', 2022, 'FILM'],
  ['dpw', 'Deadpool & Wolverine', 2024, 'FILM'],
  ['bnw', 'Captain America: Brave New World', 2025, 'FILM'],
  ['thunderbolts', 'Thunderbolts*', 2025, 'FILM'],
  ['f4', 'The Fantastic Four: First Steps', 2025, 'FILM'],
];

export function initRoad() {
  const $ = (id) => document.getElementById(id);
  const track = $('rtd-track'), sec = $('rtd');
  FILMS.forEach(([id, title, year, kind], i) => {
    const card = document.createElement('article'); card.className = 'rtd-card';
    const [pre, main] = title.includes(': ') ? title.split(': ') : ['', title];
    card.innerHTML = `<span class="rtd-n">${String(i + 1).padStart(2, '0')}</span>
      <div class="rtd-logo"><img alt="${title}" loading="lazy" /><div class="rtd-type">${pre ? `<small>${pre}</small>` : ''}<b>${main}</b></div></div>
      <div class="rtd-meta"><span>${year}</span><i></i><span>${kind}</span></div>`;
    const img = card.querySelector('img');
    img.onload = () => card.classList.add('has-logo');
    img.onerror = () => img.remove();
    img.src = `/art/road/${id}.webp`;
    track.appendChild(card);
  });
  const cards = [...track.children];
  const go = (d) => { const w = cards[0].offsetWidth + parseFloat(getComputedStyle(track).columnGap || 0); track.scrollBy({ left: d * w, behavior: 'smooth' }); };
  const count = () => {
    const mid = track.scrollLeft + track.clientWidth / 2;
    let best = 0, bd = 1e9;
    cards.forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } c.classList.toggle('on', false); });
    cards[best].classList.add('on');
    $('rtd-count').textContent = `${String(best + 1).padStart(2, '0')} / ${cards.length}`;
  };
  track.addEventListener('scroll', () => requestAnimationFrame(count), { passive: true });
  // vertical wheel scrolls the carousel sideways instead of the page underneath
  track.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); track.scrollLeft += e.deltaY; } }, { passive: false });
  sec.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  $('rtd-prev').onclick = () => go(-1); $('rtd-next').onclick = () => go(1);
  const open = (el, on) => { el.classList.toggle('hidden', !on); document.documentElement.classList.toggle('modal', on); };
  const rb = $('rtd-btn'); if (rb) rb.onclick = () => { open(sec, true); track.scrollLeft = 0; requestAnimationFrame(count); };
  $('rtd-close').onclick = () => open(sec, false);
  $('cred-btn').onclick = () => open($('creds'), true);
  $('creds-close').onclick = () => open($('creds'), false);
  addEventListener('keydown', (e) => {
    if (sec.classList.contains('hidden')) { if (e.key === 'Escape') open($('creds'), false); return; }
    if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); if (e.key === 'Escape') open(sec, false);
  });
}
