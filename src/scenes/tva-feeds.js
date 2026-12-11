import * as THREE from 'three';
import { canvasTex, rng, GLSL_NOISE } from '../core/util.js';

// TVA phosphor palette: everything is one warm amber tube, red only for alerts
const AMBER = '#ffa645', DIM = '#7a3510', FAINT = 'rgba(255,150,60,0.16)', BG = '#120502', CREAM = '#ffe6c2', RED = '#ff3d2e';
const MONO = (px) => `${px}px "Share Tech Mono", monospace`;
const BEBAS = (px) => `${px}px "Bebas Neue", sans-serif`;
const SS = 2; // supersample: feeds are drawn in a 320x240 design space on a 2x canvas

function glow(ctx, color, blur) { ctx.shadowColor = color; ctx.shadowBlur = blur * SS; }
function frame(ctx, w, h, label, t, alert = false) {
  // inverted label tab, timecode, rule, corner brackets
  const col = alert ? RED : AMBER;
  ctx.font = MONO(10); const lw = ctx.measureText(label).width + 12;
  ctx.fillStyle = col; ctx.fillRect(8, 7, lw, 14);
  ctx.fillStyle = BG; ctx.fillText(label, 14, 18);
  ctx.fillStyle = col; glow(ctx, col, 4);
  const tc = new Date(Date.UTC(1965, 0, 1) + t * 1000).toISOString().slice(11, 19);
  ctx.textAlign = 'right'; ctx.fillText('TVA ' + tc, w - 10, 18); ctx.textAlign = 'left';
  ctx.fillRect(8, 25, w - 16, 1);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = DIM; ctx.lineWidth = 1.5;
  for (const [x, y, dx, dy] of [[6, h - 6, 1, -1], [w - 6, h - 6, -1, -1]]) { ctx.beginPath(); ctx.moveTo(x, y + dy * 10); ctx.lineTo(x, y); ctx.lineTo(x + dx * 10, y); ctx.stroke(); }
}
function gridBg(ctx, x, y, w, h, step) {
  ctx.strokeStyle = FAINT; ctx.lineWidth = 0.6; ctx.beginPath();
  for (let gx = x; gx <= x + w + 0.1; gx += step) { ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); }
  for (let gy = y; gy <= y + h + 0.1; gy += step) { ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); }
  ctx.stroke();
}
export function drawTVA(ctx, cx, cy, s, color = AMBER) {
  // stylised TVA wordmark: slanted T, V and A sharing a diagonal
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s / 100, s / 100); glow(ctx, color, 6);
  ctx.fillStyle = color;
  ctx.beginPath(); // T
  ctx.moveTo(-95, -40); ctx.lineTo(-30, -40); ctx.lineTo(-36, -24); ctx.lineTo(-52, -24); ctx.lineTo(-62, 40); ctx.lineTo(-80, 40); ctx.lineTo(-70, -24); ctx.lineTo(-99, -24); ctx.closePath(); ctx.fill();
  ctx.beginPath(); // V
  ctx.moveTo(-30, -40); ctx.lineTo(-11, -40); ctx.lineTo(2, 16); ctx.lineTo(30, -40); ctx.lineTo(48, -40); ctx.lineTo(8, 40); ctx.lineTo(-6, 40); ctx.closePath(); ctx.fill();
  ctx.beginPath(); // A
  ctx.moveTo(30, -40); ctx.lineTo(56, -40); ctx.lineTo(96, 40); ctx.lineTo(74, 40); ctx.lineTo(64, 18); ctx.lineTo(38, 18); ctx.lineTo(44, 6); ctx.lineTo(58, 6); ctx.lineTo(44, -22); ctx.lineTo(16, 40); ctx.lineTo(4, 40); ctx.closePath(); ctx.fill();
  ctx.restore(); ctx.shadowBlur = 0;
}
function globe(ctx, cx, cy, R, rot, color) {
  ctx.save(); ctx.strokeStyle = color; glow(ctx, color, 3);
  ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
  ctx.lineWidth = 0.8; ctx.globalAlpha = 0.75;
  for (let i = 0; i < 6; i++) { const a = rot + (i / 6) * Math.PI; const rx = Math.cos(a) * R; if (Math.abs(rx) < 1) continue; ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(rx), R, 0, -Math.PI / 2, Math.PI / 2, rx < 0); ctx.stroke(); }
  for (let j = 1; j < 6; j++) { const y = -R + (j / 6) * 2 * R; const rx = Math.sqrt(R * R - y * y); ctx.beginPath(); ctx.moveTo(cx - rx, cy + y); ctx.lineTo(cx + rx, cy + y); ctx.stroke(); }
  ctx.restore();
}
// Yggdrasil as the TVA sees it: a braided trunk of timelines rising out of spreading roots into a balanced dome
// of curved branches, nexus nodes at the tips. Built once; drawn from a cached glow layer plus live energy pulses.
function makeTree(seed) {
  const r = rng(seed), segs = [], leaves = [], roots = [];
  const UP = -Math.PI / 2;
  const grow = (x, y, a, len, w, d, chain, out) => {
    a = Math.min(-0.3, Math.max(-Math.PI + 0.3, a));                      // keep the crown a dome, never weeping
    const bend = (r() - 0.5) * 0.6;
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    const s = { x1: x, y1: y, cx: x + Math.cos(a + bend) * len * 0.55, cy: y + Math.sin(a + bend) * len * 0.55, x2, y2, w, d };
    out.push(s); const ch = chain.concat(s);
    if (d >= 7 || len < 5) { leaves.push(ch); return; }
    const kids = d === 0 ? 3 : r() < 0.22 ? 3 : 2, spread = (d === 0 ? 0.62 : 0.3 + r() * 0.1);
    for (let i = 0; i < kids; i++) {
      const f = (i / (kids - 1) - 0.5) * 2;
      // the outer branches lean out more so the crown fills sideways
      const lean = (a - UP) * 0.1;
      grow(x2, y2, a + f * spread + lean + (r() - 0.5) * 0.16, len * (0.78 + r() * 0.08), w * 0.7, d + 1, ch, out);
    }
  };
  const TOP = -58;
  grow(0, TOP, UP, 36, 4.6, 0, [], segs);
  // roots: short, curling out sideways under the trunk
  const root = (x, y, a, len, w, d) => {
    if (d > 3) return;
    const bend = (r() - 0.5) * 0.7, x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
    roots.push({ x1: x, y1: y, cx: x + Math.cos(a + bend) * len * 0.5, cy: y + Math.sin(a + bend) * len * 0.5, x2, y2, w, d });
    for (let i = 0; i < 2; i++) root(x2, y2, a + (i ? 1 : -1) * (0.3 + r() * 0.3) * 0.6, len * 0.68, w * 0.62, d + 1);
  };
  for (const a of [0.08, 0.38, Math.PI - 0.38, Math.PI - 0.08]) root(0, 0, a, 17 + r() * 6, 2.4, 0);
  // the trunk: six timelines braided together
  const trunk = Array.from({ length: 6 }, (_, i) => Array.from({ length: 30 }, (_, k) => {
    const v = k / 29, y = TOP * v, amp = 3.2 + 6 * (1 - v) ** 2.2;
    return [Math.sin(v * 7.5 + i * 1.047) * amp, y];
  }));
  return { segs, leaves, roots, trunk };
}
function qpt(s, u) { const v = 1 - u; return [v * v * s.x1 + 2 * v * u * s.cx + u * u * s.x2, v * v * s.y1 + 2 * v * u * s.cy + u * u * s.y2]; }
const EARTHS = [['EARTH-616', 'EARTH-838'], ['EARTH-1610', 'EARTH-10005'], ['EARTH-199999', 'EARTH-828'], ['EARTH-8311', 'EARTH-TRN414'], ['EARTH-92131', 'EARTH-51778']];

export class Feeds {
  constructor() {
    this.list = [];
    this.kinds = ['tva', 'timeline', 'radar', 'terminal', 'wave', 'dial', 'globe', 'clock', 'bars'];
    for (const k of this.kinds) this.list.push(this.make(k, 320, 240));
    this.tree = makeTree(7);
    this.big = this.make('tree', 480, 300);
    this.alarm = this.make('alarm', 320, 240);
    this.alarmBig = this.make('alarm', 480, 300);
    this.desk = [this.make('incursion', 320, 240), this.make('collide', 320, 240), this.make('multimap', 320, 240)];
    this.lines = Array.from({ length: 40 }, (_, i) => this.fakeLine(i));
    this.acc = 0; this.time = 0;
  }
  make(kind, w, h) { const c = canvasTex(w * SS, h * SS); c.tex.anisotropy = 4; return { kind, ...c, w, h }; }
  fakeLine(i) {
    const words = ['NEXUS', 'BRANCH', 'VARIANT', 'PRUNE', 'TEMPORAL', 'LOOM', 'FLUX', 'SECTOR', 'MINUTEMEN', 'RESET', 'CHARGE', 'DEVIATION', 'L1130', 'KANG?', 'DOOM'];
    const r = rng(i * 77 + 3);
    return `${words[(r() * words.length) | 0].padEnd(10)}${String((r() * 9999) | 0).padStart(4, '0')}  ${(r() * 100).toFixed(2).padStart(6)}%  ${r() > 0.82 ? '!!' : 'OK'}`;
  }
  update(dt) {
    this.time += dt; this.acc += dt;
    if (this.acc < 1 / 15) return;
    this.acc = 0;
    const t = this.time;
    for (const f of this.list) this.draw(f, t);
    this.draw(this.big, t);
    for (const f of this.desk) this.draw(f, t);
    if (this.alarmOn) { this.draw(this.alarm, t); this.draw(this.alarmBig, t); }
  }
  draw(f, t) {
    const { ctx, w, h } = f;
    ctx.setTransform(SS, 0, 0, SS, 0, 0);
    ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.75); g.addColorStop(0, 'rgba(255,120,40,0.09)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    this['d_' + f.kind](ctx, w, h, t);
    ctx.shadowBlur = 0; ctx.globalAlpha = 1; ctx.textAlign = 'left';
    f.tex.needsUpdate = true;
  }
  d_tva(ctx, w, h, t) {
    frame(ctx, w, h, 'BROADCAST', t);
    drawTVA(ctx, w / 2, h / 2, 92);
    ctx.font = BEBAS(15); ctx.fillStyle = CREAM; ctx.textAlign = 'center'; glow(ctx, AMBER, 4);
    ctx.fillText('FOR ALL TIME.  ALWAYS.', w / 2, h - 30);
    ctx.font = MONO(8); ctx.fillStyle = DIM; ctx.fillText('TIME VARIANCE AUTHORITY · PUBLIC SERVICE', w / 2, h - 16);
  }
  d_timeline(ctx, w, h, t) {
    frame(ctx, w, h, 'SACRED TIMELINE', t);
    const y0 = h / 2 + 8; gridBg(ctx, 10, 34, w - 20, h - 62, 20);
    ctx.strokeStyle = AMBER; glow(ctx, AMBER, 4); ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(10, y0); ctx.lineTo(w - 10, y0); ctx.stroke();
    // branches sprout off the line, then get pruned
    for (let i = 0; i < 4; i++) {
      const life = (t * 0.32 + i * 0.25) % 1, x0 = 40 + i * 70, dir = i % 2 ? 1 : -1;
      const len = Math.min(life * 2.2, 1);
      ctx.lineWidth = 1.4; ctx.strokeStyle = life > 0.7 ? RED : AMBER; ctx.globalAlpha = life > 0.85 ? (1 - life) / 0.15 : 1;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.bezierCurveTo(x0 + 20, y0, x0 + 24, y0 + dir * 30 * len, x0 + 50 * len, y0 + dir * 44 * len); ctx.stroke();
      if (life > 0.7) { const cx = x0 + 50, cy = y0 + dir * 44; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 5, cy - 5); ctx.lineTo(cx + 5, cy + 5); ctx.moveTo(cx + 5, cy - 5); ctx.lineTo(cx - 5, cy + 5); ctx.stroke(); }
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    ctx.font = MONO(9); ctx.fillStyle = CREAM; ctx.fillText('BRANCHES PRUNED  ' + String(1200 + (t * 3 | 0)).padStart(6, '0'), 12, h - 14);
  }
  d_radar(ctx, w, h, t) {
    frame(ctx, w, h, 'NEXUS SCAN', t);
    const cx = w / 2, cy = h / 2 + 12, R = 88;
    ctx.strokeStyle = DIM; ctx.lineWidth = 1;
    for (let r = 22; r <= R; r += 22) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    for (let i = 0; i < 36; i++) { const a = i / 36 * 6.283; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.lineTo(cx + Math.cos(a) * (R + (i % 3 ? 3 : 7)), cy + Math.sin(a) * (R + (i % 3 ? 3 : 7))); ctx.stroke(); }
    const a = t * 1.6;
    if (ctx.createConicGradient) { const grd = ctx.createConicGradient(a - 1.2, cx, cy); grd.addColorStop(0, 'rgba(255,166,69,0)'); grd.addColorStop(0.19, 'rgba(255,166,69,0.45)'); grd.addColorStop(0.191, 'rgba(255,166,69,0)'); ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill(); }
    glow(ctx, AMBER, 5);
    for (let i = 0; i < 7; i++) { const ba = i * 1.7, br = 25 + ((i * 37) % 58); const fade = ((a - ba) % 6.283 + 6.283) % 6.283; ctx.globalAlpha = Math.max(0, 1 - fade / 3.5); ctx.fillStyle = i === 3 ? RED : CREAM; ctx.beginPath(); ctx.arc(cx + Math.cos(ba) * br, cy + Math.sin(ba) * br, 2.6, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  d_terminal(ctx, w, h, t) {
    frame(ctx, w, h, 'CASE FILE L-1130', t);
    ctx.font = MONO(10.5); glow(ctx, AMBER, 2.5);
    const off = (t * 3) | 0;
    for (let i = 0; i < 13; i++) { const l = this.lines[(i + off) % this.lines.length]; ctx.fillStyle = l.includes('!!') ? RED : i === 12 ? CREAM : AMBER; ctx.fillText('> ' + l, 12, 44 + i * 14.5); }
    if ((t * 2 | 0) % 2) { ctx.fillStyle = CREAM; ctx.fillRect(12, 44 + 12 * 14.5 + 3, 7, 2); }
  }
  d_wave(ctx, w, h, t) {
    frame(ctx, w, h, 'TEMPORAL FLUX', t);
    gridBg(ctx, 10, 34, w - 20, h - 56, 25);
    ctx.strokeStyle = AMBER; glow(ctx, AMBER, 5); ctx.lineWidth = 1.8; ctx.beginPath();
    for (let x = 10; x <= w - 10; x += 2) { const y = h / 2 + 6 + Math.sin(x * 0.045 + t * 3) * 26 * Math.sin(t * 0.6) + Math.sin(x * 0.21 - t * 9) * 4; x > 10 ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke(); ctx.shadowBlur = 0;
    ctx.font = MONO(9); ctx.fillStyle = CREAM; ctx.fillText('AMPLITUDE ' + (Math.abs(Math.sin(t * 0.6)) * 99).toFixed(1) + ' TV', 12, h - 12);
  }
  d_dial(ctx, w, h, t) {
    frame(ctx, w, h, 'TEMPORAL LOOM // OUTPUT', t);
    const cx = w / 2, cy = h - 50, R = 110;
    ctx.lineWidth = 10; ctx.strokeStyle = DIM; ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI, 0); ctx.stroke();
    ctx.strokeStyle = RED; ctx.beginPath(); ctx.arc(cx, cy, R, -0.55, 0); ctx.stroke();
    ctx.lineWidth = 1.2; ctx.strokeStyle = AMBER;
    for (let i = 0; i <= 20; i++) { const a = Math.PI + i / 20 * Math.PI; const r1 = R - 12, r2 = R - (i % 5 ? 18 : 26); ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2); ctx.stroke(); }
    const v = 0.62 + Math.sin(t * 0.9) * 0.18 + Math.sin(t * 7.3) * 0.02, a = Math.PI + v * Math.PI;
    glow(ctx, CREAM, 6); ctx.strokeStyle = CREAM; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8)); ctx.stroke();
    ctx.fillStyle = AMBER; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    ctx.font = BEBAS(22); ctx.textAlign = 'center'; ctx.fillStyle = CREAM; ctx.fillText((v * 100).toFixed(1) + '%', cx, cy + 32);
  }
  d_globe(ctx, w, h, t) {
    frame(ctx, w, h, 'EARTH-616 // PRIME', t);
    globe(ctx, w / 2, h / 2 + 12, 80, t * 0.4, AMBER);
    const a = t * 0.4 + 1.1, px = w / 2 + Math.sin(a) * 80 * 0.6, py = h / 2 - 8;
    if (Math.cos(a) > 0) { glow(ctx, RED, 6); ctx.strokeStyle = RED; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px, py, 6 + (t * 8 % 6), 0, 7); ctx.stroke(); ctx.shadowBlur = 0; }
  }
  d_clock(ctx, w, h, t) {
    frame(ctx, w, h, 'TIME KEEPING', t);
    const cx = w / 2, cy = h / 2 + 12, R = 82;
    glow(ctx, AMBER, 4); ctx.strokeStyle = AMBER; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, R - 6, 0, 7); ctx.stroke();
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; const l = i % 5 ? 0.92 : 0.82; ctx.lineWidth = i % 5 ? 1 : 2.5; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * l, cy + Math.sin(a) * R * l); ctx.lineTo(cx + Math.cos(a) * R * 0.97, cy + Math.sin(a) * R * 0.97); ctx.stroke(); }
    const hand = (a, l, wd, c) => { ctx.strokeStyle = c; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - Math.PI / 2) * l, cy + Math.sin(a - Math.PI / 2) * l); ctx.stroke(); };
    hand(t * 0.05 + 2, R * 0.5, 5, AMBER); hand(t * 0.6, R * 0.74, 3, AMBER); hand(Math.floor(t) * 0.1047, R * 0.86, 1.2, RED);
    ctx.fillStyle = CREAM; ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, 7); ctx.fill();
  }
  d_bars(ctx, w, h, t) {
    frame(ctx, w, h, 'VARIANCE INDEX', t);
    gridBg(ctx, 12, 34, w - 24, h - 62, 18);
    for (let i = 0; i < 14; i++) {
      const v = 0.25 + 0.7 * Math.abs(Math.sin(t * (0.5 + i * 0.09) + i)); const bh = v * (h - 70);
      ctx.fillStyle = v > 0.88 ? RED : AMBER; glow(ctx, ctx.fillStyle, 3);
      for (let y = 0; y < bh; y += 5) ctx.fillRect(16 + i * 21, h - 28 - y - 4, 15, 3.5); // segmented LED bars
    }
    ctx.shadowBlur = 0;
  }
  treeLayer(w, h) {
    // the static tree with its phosphor bloom, rendered once at full resolution
    const c = document.createElement('canvas'); c.width = w * SS; c.height = h * SS;
    const x = c.getContext('2d'); x.setTransform(SS, 0, 0, SS, 0, 0); x.lineCap = 'round'; x.lineJoin = 'round';
    x.translate(w / 2, h - 46);
    const T = this.tree, stroke = (s) => { x.beginPath(); x.moveTo(s.x1, s.y1); x.quadraticCurveTo(s.cx, s.cy, s.x2, s.y2); x.stroke(); };
    const all = [...T.roots, ...T.segs];
    // pass 1: wide soft bloom, pass 2: hot core, pass 3: cream filament on the thick limbs
    for (const [mul, alpha, blur, col] of [[2.6, 0.18, 10, AMBER], [0.9, 0.9, 4, '#ffb45c'], [0.35, 0.9, 0, CREAM]]) {
      x.globalAlpha = alpha; x.strokeStyle = col; glow(x, AMBER, blur);
      for (const s of all) { if (col === CREAM && s.d > 3) continue; x.lineWidth = Math.max(0.5, s.w * mul * (1 - s.d * 0.04)); stroke(s); }
      for (const th of T.trunk) { x.lineWidth = 1.5 * mul + (col === CREAM ? 0.3 : 0); x.beginPath(); th.forEach(([px, py], k) => k ? x.lineTo(px, py) : x.moveTo(px, py)); x.stroke(); }
    }
    // nexus nodes at the tips, a few already red
    x.globalAlpha = 1;
    T.leaves.forEach((ch, i) => { const s = ch[ch.length - 1]; const red = i % 23 === 5; x.fillStyle = red ? RED : CREAM; glow(x, red ? RED : AMBER, red ? 6 : 4); x.beginPath(); x.arc(s.x2, s.y2, red ? 1.5 : 0.9, 0, 7); x.fill(); });
    // a ground line the roots sit on
    x.shadowBlur = 0; x.globalAlpha = 0.5; x.strokeStyle = DIM; x.lineWidth = 0.8; x.beginPath(); x.moveTo(-120, 2); x.lineTo(120, 2); x.stroke();
    return c;
  }
  d_tree(ctx, w, h, t) {
    frame(ctx, w, h, 'SACRED TIMELINE // LOOM OUTPUT', t);
    gridBg(ctx, 10, 34, w - 20, h - 60, 24);
    if (!this.treeImg) this.treeImg = this.treeLayer(w, h);
    // the whole tree breathes
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.82 + 0.18 * Math.sin(t * 1.3); ctx.drawImage(this.treeImg, 0, 0);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.12 + 0.1 * Math.sin(t * 2.1); ctx.drawImage(this.treeImg, 0, 0);
    ctx.restore();
    // energy rises from the roots up the braid and out along timelines to the nexus points
    ctx.save(); ctx.translate(w / 2, h - 46); ctx.globalCompositeOperation = 'lighter';
    const T = this.tree, L = T.leaves;
    for (let k = 0; k < 22; k++) {
      const period = 3.2 + (k % 5) * 0.45, ph = (t / period + k * 0.137) % 1, cyc = Math.floor(t / period + k * 0.137);
      const ch = L[(k * 37 + cyc * 61) % L.length];
      const tr = T.trunk[k % 6];
      for (let q = 0; q < 5; q++) {
        const u = ph - q * 0.012; if (u < 0) continue;
        let px, py;
        if (u < 0.28) { const f = u / 0.28 * 29, i = Math.min(28, f | 0), fr = f - i; px = tr[i][0] + (tr[i + 1][0] - tr[i][0]) * fr; py = tr[i][1] + (tr[i + 1][1] - tr[i][1]) * fr; }
        else { const f = (u - 0.28) / 0.72 * ch.length, i = Math.min(ch.length - 1, f | 0); [px, py] = qpt(ch[i], f - i); }
        const a = (1 - q / 5) * (u > 0.94 ? (1 - u) / 0.06 : 1);
        ctx.globalAlpha = a; ctx.fillStyle = q ? '#ffb45c' : '#fff3dc'; glow(ctx, AMBER, q ? 2 : 6);
        ctx.beginPath(); ctx.arc(px, py, q ? 1.1 : 1.7, 0, 7); ctx.fill();
      }
      // arrival: the nexus node flares
      if (ph > 0.9) { const s = ch[ch.length - 1], f = (ph - 0.9) / 0.1; ctx.globalAlpha = 1 - f; ctx.strokeStyle = CREAM; glow(ctx, AMBER, 6); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(s.x2, s.y2, 1 + f * 7, 0, 7); ctx.stroke(); }
    }
    // a branch gets pruned now and then: it flashes red and goes dark
    { const cyc = Math.floor(t / 2.6), f = (t / 2.6) % 1, ch = L[(cyc * 97) % L.length];
      if (f < 0.6) { ctx.globalAlpha = Math.sin(f / 0.6 * Math.PI) * 0.9; ctx.strokeStyle = RED; glow(ctx, RED, 8); ctx.lineWidth = 1.4;
        for (const s of ch.slice(-3)) { ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.quadraticCurveTo(s.cx, s.cy, s.x2, s.y2); ctx.stroke(); } } }
    ctx.restore(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    ctx.font = MONO(10); ctx.fillStyle = CREAM; ctx.fillText('BRANCH COUNT ' + String(T.leaves.length * 17 + ((t * 7) | 0)).padStart(5, '0'), 14, h - 12);
    ctx.textAlign = 'right'; ctx.fillStyle = (t * 2 | 0) % 2 ? RED : DIM; ctx.fillText('● NEXUS EVENTS RISING', w - 14, h - 12);
  }
  // ---- desk monitors: incursion status
  d_incursion(ctx, w, h, t) {
    frame(ctx, w, h, 'INCURSION STATUS', t, true);
    ctx.font = MONO(9); ctx.fillStyle = DIM; ctx.fillText('PAIR                         STABILITY', 12, 40);
    EARTHS.forEach(([a, b], i) => {
      const y = 58 + i * 34, st = Math.max(0.04, (0.9 - i * 0.13) - ((t * 0.006 * (i + 1)) % 0.5));
      const crit = st < 0.3;
      ctx.font = MONO(10.5); ctx.fillStyle = crit ? RED : CREAM; glow(ctx, ctx.fillStyle, 3);
      ctx.fillText(`${a} × ${b}`, 12, y);
      ctx.shadowBlur = 0; ctx.fillStyle = DIM; ctx.fillRect(12, y + 6, w - 70, 6);
      ctx.fillStyle = crit ? RED : AMBER; ctx.fillRect(12, y + 6, (w - 70) * st, 6);
      ctx.font = MONO(10); ctx.textAlign = 'right'; ctx.fillStyle = crit && (t * 3 | 0) % 2 ? RED : AMBER; ctx.fillText((st * 100).toFixed(0) + '%', w - 12, y + 12); ctx.textAlign = 'left';
    });
  }
  d_collide(ctx, w, h, t) {
    frame(ctx, w, h, 'COLLISION TRACK', t, true);
    const k = (t * 0.05) % 1, cy = h / 2 + 2, gap = 150 * (1 - k * 0.75);
    const lx = w / 2 - gap / 2, rx = w / 2 + gap / 2, R = 46;
    globe(ctx, lx, cy, R, t * 0.7, AMBER); globe(ctx, rx, cy, R, -t * 0.5, AMBER);
    if (gap < R * 2.2) { glow(ctx, RED, 10); ctx.fillStyle = 'rgba(255,61,46,' + (0.4 + 0.3 * Math.sin(t * 20)) + ')'; ctx.beginPath(); ctx.ellipse(w / 2, cy, 6, R * 0.9, 0, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
    ctx.font = MONO(9); ctx.fillStyle = CREAM; ctx.textAlign = 'center';
    ctx.fillText('E-616', lx, cy + R + 14); ctx.fillText('E-838', rx, cy + R + 14);
    const s = Math.max(0, (1 - k) * 600) | 0;
    ctx.font = BEBAS(18); ctx.fillStyle = (t * 2 | 0) % 2 ? RED : CREAM; ctx.fillText(`T-MINUS ${String(s / 60 | 0).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`, w / 2, h - 12);
  }
  d_multimap(ctx, w, h, t) {
    frame(ctx, w, h, 'MULTIVERSE MAP', t);
    const r = rng(3); gridBg(ctx, 10, 34, w - 20, h - 50, 20);
    const pts = Array.from({ length: 22 }, () => [20 + r() * (w - 40), 42 + r() * (h - 70), r()]);
    ctx.strokeStyle = DIM; ctx.lineWidth = 0.8; ctx.beginPath();
    pts.forEach((p, i) => { const q = pts[(i * 7 + 3) % pts.length]; ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }); ctx.stroke();
    pts.forEach((p, i) => {
      const hot = p[2] > 0.78; ctx.fillStyle = hot ? RED : AMBER; glow(ctx, ctx.fillStyle, hot ? 6 : 2);
      ctx.beginPath(); ctx.arc(p[0], p[1], hot ? 3.2 : 2, 0, 7); ctx.fill();
      if (hot) { ctx.strokeStyle = RED; ctx.lineWidth = 1; ctx.globalAlpha = 1 - ((t * 0.8 + i * 0.3) % 1); ctx.beginPath(); ctx.arc(p[0], p[1], 3 + ((t * 0.8 + i * 0.3) % 1) * 16, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
    });
    ctx.shadowBlur = 0; ctx.font = MONO(9); ctx.fillStyle = CREAM; ctx.fillText('ACTIVE INCURSIONS  ' + pts.filter((p) => p[2] > 0.78).length, 12, h - 10);
  }
  d_alarm(ctx, w, h, t) {
    const blink = (t * 2.5 | 0) % 2;
    ctx.fillStyle = blink ? '#2c0503' : '#160302'; ctx.fillRect(0, 0, w, h);
    frame(ctx, w, h, 'IMPACT // CODE RED', t, true);
    drawTVA(ctx, w / 2, h * 0.42, w * 0.3, blink ? RED : '#7a1a10');
    // shock rings
    ctx.strokeStyle = RED; ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { const k = (t * 0.7 + i / 3) % 1; ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(w / 2, h * 0.42, 20 + k * w * 0.45, 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    if (blink) { ctx.fillStyle = RED; glow(ctx, RED, 8); ctx.fillRect(w * 0.08, h * 0.74, w * 0.84, h * 0.13); ctx.shadowBlur = 0; ctx.fillStyle = '#200302'; ctx.font = BEBAS(Math.round(w / 13)); ctx.fillText('SOMETHING HAS HIT US', w / 2, h * 0.835); }
    else { ctx.fillStyle = CREAM; ctx.font = MONO(Math.round(w / 30)); ctx.fillText('TVA CLOSING · ALL PERSONNEL EVACUATE', w / 2, h * 0.82); }
  }
}

// CRT screen material
export function screenMaterial(map, { aspect = 4 / 3, round = 0.12, seed = Math.random() } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map }, uTime: { value: 0 }, uHover: { value: 0 }, uOn: { value: 1 }, uGlitch: { value: 0 },
      uBright: { value: 1 }, uSeed: { value: seed }, uAspect: { value: aspect }, uRound: { value: round }, uGreen: { value: 0 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D map; uniform float uTime,uHover,uOn,uGlitch,uBright,uSeed,uAspect,uRound,uGreen; varying vec2 vUv;
      ${GLSL_NOISE}
      float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return length(max(q,0.)) + min(max(q.x,q.y),0.) - r; }
      void main(){
        vec2 uv = vUv*2.-1.;
        vec2 cuv = uv * (1. + dot(uv,uv)*0.06);
        vec2 p = cuv * vec2(uAspect,1.);
        float mask = smoothstep(0.01, -0.01, sdRR(p, vec2(uAspect,1.)*0.98, uRound*2.));
        vec2 tuv = cuv*.5+.5;
        float on = uOn;
        tuv.y = (tuv.y-.5)/max(on, 0.02)+.5;
        float row = floor(tuv.y*60.);
        float g = uGlitch * step(0.75, hash12(vec2(row, floor(uTime*24.)+uSeed*10.)));
        tuv.x += g*(hash12(vec2(row,uTime))-.5)*0.25;
        float ca = 0.002 + g*0.02;
        vec3 c = vec3(texture2D(map, tuv+vec2(ca,0)).r, texture2D(map, tuv).g, texture2D(map, tuv-vec2(ca,0)).b);
        c *= step(0.,tuv.y)*step(tuv.y,1.);
        float scan = .86 + .14*sin(tuv.y*3.14159*130.);
        float flick = .94 + .06*sin(uTime*55. + uSeed*20.);
        float vig = smoothstep(1.5, 0.4, length(cuv));
        c *= scan * flick * vig * uBright * (1. + uHover*0.55);
        c += vec3(1.,.42,.12) * 0.025 * vig * on;
        c += vec3(.9,1.,.95) * exp(-abs(uv.y)*80.) * step(on,0.98) * step(0.03,on) * 2.;
        c = mix(c, c.ggr*vec3(.35,1.2,.55), uGreen);
        c += (hash12(vUv*500.+uTime)-.5)*0.015*on;
        gl_FragColor = vec4(c * 1.9 * mask, 1.);
      }`,
  });
}

export function portraitTexture(kind, img) {
  return canvasTex(320, 240, (ctx, w, h) => {
    ctx.fillStyle = '#0a0302'; ctx.fillRect(0, 0, w, h);
    if (img) {
      const s = Math.max(w / img.width, h / img.height) * 1.25;
      const iw = img.width * s, ih = img.height * s;
      ctx.drawImage(img, (w - iw) / 2 + 20, (h - ih) / 2 + 10, iw, ih);
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = kind === 'loki' ? '#9cff9a' : '#9cc8ff'; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    } else if (kind === 'thor') {
      // stylised Mjolnir + lightning
      ctx.save(); ctx.translate(w / 2, h / 2 - 6); ctx.rotate(-0.35);
      const g = ctx.createLinearGradient(-60, 0, 60, 0); g.addColorStop(0, '#5a6f86'); g.addColorStop(0.5, '#e6f1ff'); g.addColorStop(1, '#5a6f86');
      ctx.fillStyle = g; ctx.shadowColor = '#7fc4ff'; ctx.shadowBlur = 30;
      ctx.fillRect(-62, -70, 124, 62); ctx.fillStyle = '#7a4a2a'; ctx.fillRect(-9, -8, 18, 86);
      ctx.fillStyle = '#d6c08a'; ctx.fillRect(-11, 74, 22, 10);
      ctx.restore();
      ctx.strokeStyle = '#cfe8ff'; ctx.shadowColor = '#6fb8ff'; ctx.shadowBlur = 16; ctx.lineWidth = 2.5;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); let x = 40 + k * 75, y = 0; ctx.moveTo(x, y); while (y < h) { x += (Math.random() - 0.5) * 30; y += 14 + Math.random() * 12; ctx.lineTo(x, y); } ctx.globalAlpha = 0.45; ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }
    const lg = ctx.createLinearGradient(0, h * 0.55, 0, h); lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, w, h);
    ctx.font = '46px "Bebas Neue"'; ctx.fillStyle = kind === 'loki' ? '#8dffb0' : '#a8d6ff'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
    ctx.fillText(kind.toUpperCase(), 16, h - 34);
    ctx.font = '13px "Share Tech Mono"'; ctx.fillStyle = '#fff3e0'; ctx.shadowBlur = 4;
    ctx.fillText(kind === 'loki' ? 'GOD OF STORIES · LINE 01' : 'GOD OF THUNDER · LINE 02', 18, h - 14);
    ctx.shadowBlur = 0;
  }).tex;
}
