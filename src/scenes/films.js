import { canvasTex, rng } from '../core/util.js';

// Procedural "memory glimpses" of past films. Drop real stills into /public/films/<id>.jpg to override the artwork.
export const FILMS = [
  { id: 'avengers-2012', branch: 0, title: 'THE AVENGERS', year: '2012', tag: 'THE BATTLE OF NEW YORK' },
  { id: 'age-of-ultron', branch: 0, title: 'AGE OF ULTRON', year: '2015', tag: 'SOKOVIA RISES' },
  { id: 'infinity-war', branch: 1, title: 'INFINITY WAR', year: '2018', tag: 'THE SNAP' },
  { id: 'endgame', branch: 1, title: 'ENDGAME', year: '2019', tag: 'THE TIME HEIST' },
  { id: 'loki', branch: 2, title: 'THE GOD OF STORIES', year: '2023', tag: 'THE LOOM BREAKS' },
  { id: 'first-steps', branch: 2, title: 'FIRST STEPS', year: '2025', tag: 'A NEW FAMILY ARRIVES' },
];

const art = {
  'avengers-2012'(ctx, w, h, r) {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#05121c'); g.addColorStop(1, '#2a3a44'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // portal
    const px = w * 0.62, py = h * 0.22;
    const pg = ctx.createRadialGradient(px, py, 4, px, py, 120); pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.2, '#7fd4ff'); pg.addColorStop(0.55, 'rgba(40,80,160,0.6)'); pg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(px, py, 150, 70, -0.1, 0, 7); ctx.fill();
    ctx.strokeStyle = '#bfefff'; ctx.lineWidth = 6; ctx.shadowColor = '#7fd4ff'; ctx.shadowBlur = 30; ctx.beginPath(); ctx.moveTo(px - 10, py + 20); ctx.lineTo(w * 0.52, h * 0.55); ctx.stroke(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#04070a';
    for (let x = 0; x < w; x += 18 + r() * 30) { const bh = 60 + r() * 170; ctx.fillRect(x, h - bh, 16 + r() * 34, bh); }
    ctx.fillRect(w * 0.5, h * 0.55, 34, h);
    for (let i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(180,220,255,0.7)'; ctx.fillRect(px + (r() - 0.5) * 380, py + r() * 160, 3, 2); }
  },
  'age-of-ultron'(ctx, w, h, r) {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1a0605'); g.addColorStop(1, '#5a1e10'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0b0605'; ctx.beginPath(); ctx.moveTo(w * 0.2, h * 0.45); ctx.lineTo(w * 0.8, h * 0.42); ctx.lineTo(w * 0.6, h * 0.8); ctx.lineTo(w * 0.47, h * 0.95); ctx.lineTo(w * 0.38, h * 0.75); ctx.closePath(); ctx.fill();
    for (let x = w * 0.24; x < w * 0.76; x += 14 + r() * 16) { const bh = 20 + r() * 70; ctx.fillRect(x, h * 0.44 - bh, 12 + r() * 10, bh); }
    for (let i = 0; i < 30; i++) { ctx.fillStyle = 'rgba(10,5,5,0.9)'; ctx.beginPath(); ctx.arc(r() * w, h * 0.5 + r() * h * 0.5, 2 + r() * 8, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#ff3b2a'; ctx.shadowColor = '#ff3b2a'; ctx.shadowBlur = 25; ctx.beginPath(); ctx.ellipse(w * 0.42, h * 0.18, 26, 7, 0.15, 0, 7); ctx.ellipse(w * 0.58, h * 0.18, 26, 7, -0.15, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  },
  'infinity-war'(ctx, w, h, r) {
    const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.7); g.addColorStop(0, '#3a2440'); g.addColorStop(1, '#0a0510'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // gauntlet fist silhouette
    ctx.fillStyle = '#c99a3a'; ctx.shadowColor = '#ffcf6a'; ctx.shadowBlur = 20;
    ctx.beginPath(); ctx.moveTo(w * 0.42, h * 0.95); ctx.lineTo(w * 0.4, h * 0.5); ctx.quadraticCurveTo(w * 0.4, h * 0.22, w * 0.5, h * 0.2); ctx.quadraticCurveTo(w * 0.62, h * 0.22, w * 0.6, h * 0.5); ctx.lineTo(w * 0.58, h * 0.95); ctx.fill();
    ctx.shadowBlur = 0;
    for (let i = 0; i < 4; i++) { ctx.fillStyle = '#a77a28'; ctx.fillRect(w * (0.415 + i * 0.045), h * 0.22, w * 0.035, h * 0.16); }
    ['#ff3b30', '#7a3bff', '#2f6bff', '#ffd23b', '#ff8a1c', '#35ff6a'].forEach((c, i) => { ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(w * (0.432 + (i % 4) * 0.045), h * (i < 4 ? 0.42 : 0.56), 7, 0, 7); ctx.fill(); });
    ctx.shadowBlur = 0;
    for (let i = 0; i < 300; i++) { ctx.fillStyle = `rgba(${150 + r() * 80},${120 + r() * 60},${100},${r() * 0.8})`; ctx.fillRect(w * 0.6 + r() * w * 0.4, r() * h, 2 + r() * 3, 2 + r() * 3); }
  },
  endgame(ctx, w, h, r) {
    ctx.fillStyle = '#04060c'; ctx.fillRect(0, 0, w, h);
    for (let i = 14; i > 0; i--) { ctx.strokeStyle = `hsla(${200 + i * 12},90%,${40 + i * 3}%,${0.9 - i * 0.05})`; ctx.lineWidth = 3; ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 14; ctx.beginPath(); ctx.ellipse(w / 2, h / 2, i * 24, i * 13, 0, 0, 7); ctx.stroke(); }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#05070a';
    for (let k = 0; k < 6; k++) { const x = w * 0.2 + k * w * 0.12; ctx.fillRect(x, h * 0.62, 16, 70); ctx.beginPath(); ctx.arc(x + 8, h * 0.6, 10, 0, 7); ctx.fill(); }
  },
  loki(ctx, w, h, r) {
    const g = ctx.createRadialGradient(w / 2, h * 0.6, 10, w / 2, h / 2, w * 0.7); g.addColorStop(0, '#0d3a22'); g.addColorStop(1, '#010604'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round';
    const branch = (x, y, a, l, d) => { if (d > 8) return; const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; ctx.strokeStyle = `rgba(110,255,150,${0.9 - d * 0.08})`; ctx.lineWidth = 8 - d; ctx.shadowColor = '#6dff9c'; ctx.shadowBlur = 16; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke(); branch(x2, y2, a - 0.4 - r() * 0.3, l * 0.78, d + 1); branch(x2, y2, a + 0.4 + r() * 0.3, l * 0.78, d + 1); };
    branch(w / 2, h, -Math.PI / 2, 70, 0); ctx.shadowBlur = 0;
    ctx.fillStyle = '#010302'; ctx.fillRect(w / 2 - 26, h * 0.62, 52, 70); ctx.beginPath(); ctx.arc(w / 2, h * 0.58, 18, 0, 7); ctx.fill();
    ctx.strokeStyle = '#010302'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(w / 2 - 22, h * 0.5, 18, 0.2, 1.6); ctx.stroke(); ctx.beginPath(); ctx.arc(w / 2 + 22, h * 0.5, 18, 1.5, 2.9); ctx.stroke();
  },
  'first-steps'(ctx, w, h, r) {
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0d1d3a'); g.addColorStop(1, '#e0a24a'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,240,200,0.9)'; ctx.beginPath(); ctx.arc(w * 0.75, h * 0.3, 40, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10; ctx.shadowColor = '#7fb8ff'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(w * 0.35, h * 0.45, 70, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 110px Anton'; ctx.textAlign = 'center'; ctx.fillText('4', w * 0.35, h * 0.45 + 40); ctx.textAlign = 'left'; ctx.shadowBlur = 0;
    ctx.fillStyle = '#1a1208'; for (let x = 0; x < w; x += 30) ctx.fillRect(x, h * 0.85 - r() * 30, 26, h);
  },
};

export function filmTexture(film) {
  const W = 768, H = 432;
  const r = rng(film.title.length * 31);
  const c = canvasTex(W, H, () => {});
  const paint = (img) => {
    const { ctx } = c;
    if (img) { const s = Math.max(W / img.width, H / img.height); ctx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s); }
    else art[film.id](ctx, W, H, r);
    // filmic overlay
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.65); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.75)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 2500; i++) { ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; ctx.fillRect(Math.random() * W, Math.random() * H, 1, 1); }
    ctx.fillStyle = 'rgba(0,0,0,0.8)'; ctx.fillRect(0, 0, W, 34); ctx.fillRect(0, H - 34, W, 34);
    ctx.font = '13px "Share Tech Mono"'; ctx.fillStyle = 'rgba(160,255,190,0.85)'; ctx.fillText(`TVA ARCHIVE // BRANCH 0${film.branch + 1} // ${film.year}`, 18, 22);
    ctx.textAlign = 'right'; ctx.fillText('● REC', W - 18, 22); ctx.textAlign = 'left';
    ctx.font = '58px "Bebas Neue"'; ctx.fillStyle = '#ffffff'; ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 12;
    ctx.fillText(film.title, 26, H - 54); ctx.shadowBlur = 0;
    ctx.font = '14px "Share Tech Mono"'; ctx.fillStyle = 'rgba(200,255,220,0.9)'; ctx.fillText(film.tag, 28, H - 44 + 30);
    c.tex.needsUpdate = true;
  };
  paint(null);
  const img = new Image(); img.onload = () => paint(img); img.src = `/films/${film.id}.jpg`;
  return c.tex;
}
