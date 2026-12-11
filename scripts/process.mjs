// Turns Gemini plates into web-ready layers: chroma-keyed RGBA webp + depth map (Depth Anything V2).
// Usage: node scripts/process.mjs [name ...]
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { pipeline, RawImage } from '@huggingface/transformers';

const SRC = path.resolve('public/art');
const OUT = path.resolve('public/art/web');
fs.mkdirSync(OUT, { recursive: true });

const KEYED = /^(hero_|sentinel|doom_cut|king_hand|mm|phone|terminal|grp_|debris_|king_piece|pst_)/;
const DEPTH = /^(hero_|sentinel|doom_|king_hand|mm|phone|terminal|tva_room|doors|shot_|board_reveal|king_lift|grp_|pst_|debris_|doomchess|sky_)/;
const MAXW = { sky_storm: 3000, doomchess: 1728, board_reveal: 2400, king_lift: 2400, tva_room: 2400, doom_plate: 2400, doors: 2048, logo: 2400, sand: 1024, marble_board: 2048 };

let depthPipe;
function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) { let acc = 0; for (let x = -r; x <= r; x++) acc += src[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { tmp[y * w + x] = acc / (2 * r + 1); acc += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = acc / (2 * r + 1); acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
  return out;
}
async function depth(file, w, h, alpha) {
  depthPipe ??= await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', { dtype: 'fp32' });
  const img = await RawImage.read(file);
  const { depth: d } = await depthPipe(img);
  let buf = await sharp(Buffer.from(d.data), { raw: { width: d.width, height: d.height, channels: 1 } }).resize(w, h, { kernel: 'cubic' }).raw().toBuffer();
  if (alpha) for (let i = 0; i < buf.length; i++) buf[i] = Math.round(buf[i] * Math.min(1, alpha[i] / 200));
  // smooth in float to kill 8-bit terracing, keep it as a plain 8-bit buffer for packing
  let f = Float32Array.from(buf);
  const r = Math.max(2, Math.round(w / 300));
  for (let pass = 0; pass < 3; pass++) f = boxBlur(f, w, h, r);
  return sharp(Buffer.from(f.map((v) => Math.round(v))), { raw: { width: w, height: h, channels: 1 } });
}

function key(data, w, h) {
  // background colour from the corners, flood-fill from the border so similar interior colours survive
  const px = (i) => [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
  const cs = [0, w - 1, (h - 1) * w, h * w - 1].map(px);
  const bg = [0, 1, 2].map((k) => cs.reduce((s, c) => s + c[k], 0) / 4);
  const dist = (i) => Math.hypot(data[i * 3] - bg[0], data[i * 3 + 1] - bg[1], data[i * 3 + 2] - bg[2]);
  const isBg = new Uint8Array(w * h), q = new Int32Array(w * h); let qh = 0, qt = 0;
  const greenBg = bg[1] > 1.5 * Math.max(bg[0], bg[2]);
  const mag = greenBg
    ? (i) => { const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2]; return g > 30 && g > 1.35 * Math.max(r, b); }
    : (i) => { const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2]; return r > 120 && b > 120 && g < 0.62 * Math.min(r, b); };
  const cd = (i, j) => Math.abs(data[i * 3] - data[j * 3]) + Math.abs(data[i * 3 + 1] - data[j * 3 + 1]) + Math.abs(data[i * 3 + 2] - data[j * 3 + 2]);
  // region growing: follows smooth background gradients, stops at object edges
  const push = (i, from) => { if (!isBg[i] && (dist(i) < 70 || mag(i) || (from >= 0 && cd(i, from) < 9 && dist(i) < 160))) { isBg[i] = 1; q[qt++] = i; } };
  for (let x = 0; x < w; x++) { push(x, -1); push((h - 1) * w + x, -1); }
  for (let y = 0; y < h; y++) { push(y * w, -1); push(y * w + w - 1, -1); }
  while (qh < qt) { const i = q[qh++], x = i % w; if (x > 0) push(i - 1, i); if (x < w - 1) push(i + 1, i); if (i >= w) push(i - w, i); if (i < w * (h - 1)) push(i + w, i); }
  for (let i = 0; i < w * h; i++) if (mag(i)) isBg[i] = 1; // enclosed holes (cord loops, between arms)
  const out = Buffer.alloc(w * h * 4), a = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    let r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    let al = isBg[i] ? (mag(i) ? 0 : Math.min(1, Math.max(0, (dist(i) - 35) / 55))) : 1;
    // despill magenta on edges
    if (greenBg) { const m = Math.max(r, b); if (g > m) g = m + (g - m) * 0.25; } else { const m = Math.min(r, b); if (m > g + 10) { const s = (m - g) * (isBg[i] ? 0.9 : 0.35); r -= s; b -= s; } }
    out[i * 4] = Math.max(0, r); out[i * 4 + 1] = g; out[i * 4 + 2] = Math.max(0, b); out[i * 4 + 3] = a[i] = Math.round(al * 255);
  }
  const a2 = Uint8Array.from(a);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; a2[i] = Math.min(a[i], a[i - 1], a[i + 1], a[i - w], a[i + w]); out[i * 4 + 3] = a2[i]; }
  return { out, a: a2 };
}

async function run(name) {
  const file = path.join(SRC, `${name}.png`);
  const meta = await sharp(file).metadata();
  const W = Math.min(meta.width, MAXW[name] || 1400), H = Math.round(meta.height * W / meta.width);
  if (KEYED.test(name)) {
    let out, a;
    if (/^pst_/.test(name)) {
      // already matted (poster cut-outs): take alpha as-is
      out = await sharp(file).resize(W, H).ensureAlpha().raw().toBuffer();
      a = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) a[i] = out[i * 4 + 3];
    } else {
      const { data } = await sharp(file).resize(W, H).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      ({ out, a } = key(data, W, H));
    }
    // trim to content bbox
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[y * W + x] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const pad = 8; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
    const ext = { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
    await sharp(out, { raw: { width: W, height: H, channels: 4 } }).extract(ext).webp({ quality: 88, alphaQuality: 95 }).toFile(path.join(OUT, `${name}.webp`));
    if (DEPTH.test(name)) {
      const d = await (await depth(file, W, H, a)).extract(ext).raw().toBuffer();
      const bulge = await sharp(Buffer.from(a), { raw: { width: W, height: H, channels: 1 } }).extract(ext).blur(Math.max(4, ext.width / 40)).raw().toBuffer();
      const rgb = Buffer.alloc(ext.width * ext.height * 3);
      for (let i = 0; i < ext.width * ext.height; i++) { rgb[i * 3] = d[i]; rgb[i * 3 + 1] = bulge[i]; rgb[i * 3 + 2] = 0; }
      await sharp(rgb, { raw: { width: ext.width, height: ext.height, channels: 3 } }).png().toFile(path.join(OUT, `${name}_d.png`));
    }
    fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify({ w: ext.width, h: ext.height, feet: (y1 - y0) / ext.height }));
  } else if (name === 'logo') {
    // alpha from luminance/chroma over black, trimmed
    const { data } = await sharp(file).resize(W, H).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const out = Buffer.alloc(W * H * 4); let x0 = W, y0 = H, x1 = 0, y1 = 0;
    for (let i = 0; i < W * H; i++) {
      const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2], m = Math.max(r, g, b);
      const al = Math.min(1, Math.max(0, (m - 14) / 40));
      const k = al > 0 ? 1 / Math.max(al, 0.35) : 0;
      out[i * 4] = Math.min(255, r * k); out[i * 4 + 1] = Math.min(255, g * k); out[i * 4 + 2] = Math.min(255, b * k); out[i * 4 + 3] = al * 255;
      if (al > 0.3) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    const pad = 30; const ext = { left: Math.max(0, x0 - pad), top: Math.max(0, y0 - pad) }; ext.width = Math.min(W, x1 + pad) - ext.left; ext.height = Math.min(H, y1 + pad) - ext.top;
    await sharp(out, { raw: { width: W, height: H, channels: 4 } }).extract(ext).webp({ quality: 92, alphaQuality: 100 }).toFile(path.join(OUT, 'logo.webp'));
    // height map for bevel normals
    await sharp(out, { raw: { width: W, height: H, channels: 4 } }).extract(ext).extractChannel(3).blur(3).png().toFile(path.join(OUT, 'logo_h.png'));
    fs.writeFileSync(path.join(OUT, 'logo.json'), JSON.stringify({ w: ext.width, h: ext.height }));
  } else {
    await sharp(file).resize(W, H).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(OUT, `${name}.jpg`));
    if (DEPTH.test(name)) { const d = await depth(file, W, H); await d.png().toFile(path.join(OUT, `${name}_d.png`)); }
  }
  console.log('done', name);
}

const names = process.argv.slice(2);
const list = names.length ? names : fs.readdirSync(SRC).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4));
for (const n of list) { try { await run(n); } catch (e) { console.log('ERR', n, e.message); } }
