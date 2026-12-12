// The finale's two DOM beats: the title slamming in out of the silence, then a first-day-first-show celebration:
// a theatre crowd roaring and paper confetti, cut like the heroes, raining over the countdown.
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// the title is about to burn in as the opening's metal slab (titleslam.js): the image steps aside for it
export function logoSlam() { document.getElementById('finale').classList.add('slam'); }
export function unslam() { document.getElementById('finale').classList.remove('slam'); }

const INK = ['#e9e1cd', '#e9e1cd', '#ddd3bb', '#f3eee2', '#c8323a', '#2f55a8', '#d9a640', '#6dff9c', '#7a4cc2'];
let cv, raf = 0;
export function confetti(n = 170) {
  if (calm.matches) return;   // reduced motion: the cheer still plays, nothing rains
  if (!cv) { cv = document.createElement('canvas'); cv.id = 'confetti'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv); }
  const pr = Math.min(devicePixelRatio, 2); cv.width = innerWidth * pr; cv.height = innerHeight * pr;
  const x = cv.getContext('2d'); x.setTransform(pr, 0, 0, pr, 0, 0);
  const s = Math.min(1, innerWidth / 1440) * 0.5 + 0.5;
  const P = Array.from({ length: n }, () => ({
    x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.9, w: (11 + Math.random() * 11) * s, h: (7 + Math.random() * 7) * s,
    vy: 70 + Math.random() * 90, sway: 20 + Math.random() * 40, f: 1 + Math.random() * 2, ph: Math.random() * 7,
    rot: Math.random() * 7, vr: (Math.random() - 0.5) * 4, flip: 3 + Math.random() * 6, c: INK[(Math.random() * INK.length) | 0], dots: Math.random() < 0.35,
  }));
  cancelAnimationFrame(raf);
  let last = performance.now(), T = 0;
  const step = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
    x.clearRect(0, 0, innerWidth, innerHeight);
    let alive = 0;
    for (const p of P) {
      p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.y > innerHeight + 30) continue; alive++;
      const px = p.x + Math.sin(T * p.f + p.ph) * p.sway, fl = Math.cos(T * p.flip + p.ph);   // flutter and tumble
      x.save(); x.translate(px, p.y); x.rotate(p.rot); x.scale(1, fl);
      x.fillStyle = p.c; x.globalAlpha = 0.92; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      if (p.dots) { x.fillStyle = 'rgba(30,24,18,.45)'; for (let i = -1; i <= 1; i++) { x.beginPath(); x.arc(i * p.w * 0.28, 0, p.h * 0.16, 0, 7); x.fill(); } }   // a scrap of halftone print
      x.restore();
    }
    if (alive) raf = requestAnimationFrame(step); else x.clearRect(0, 0, innerWidth, innerHeight);
  };
  raf = requestAnimationFrame(step);
}
