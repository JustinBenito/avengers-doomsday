// One key-art image: live-action Doom (teaser frame) looming over a void chessboard, the white king hovering above
// his open gauntlet. 2560x1440 -> public/art/web/doom_key.jpg
import sharp from 'sharp';
const W = 2560, H = 1440;
const svg = (w, h, body) => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">${body}</svg>`);
const dest = async (img, m) => sharp(img).ensureAlpha().composite([{ input: m, blend: 'dest-in' }]).png().toBuffer();
// Doom plate
const DW = 2200, DH = Math.round(DW * 530 / 1100), DX = (W - DW) / 2, DY = 40;
let doom = await sharp('public/art/doom_frame.png').extract({ left: 180, top: 0, width: 1100, height: 530 }).resize(DW, DH, { kernel: 'lanczos3' })
  .modulate({ brightness: 0.78, saturation: 0.6 }).linear(1.18, -16).tint({ r: 200, g: 225, b: 210 }).png().toBuffer();
{
  // computed soft falloff: radial around Doom, gone at every edge, fades out toward the board
  const m = Buffer.alloc(DW * DH);
  for (let y = 0; y < DH; y++) for (let x = 0; x < DW; x++) {
    const u = x / DW, v = y / DH;
    const r = Math.hypot((u - 0.46) / 0.62, (v - 0.4) / 0.85);
    const ss = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
    m[y * DW + x] = 255 * (1 - ss(0.45, 1.0, r)) * (1 - ss(0.7, 0.97, v)) * ss(0.0, 0.12, v);
  }
  const px = await sharp(doom).removeAlpha().raw().toBuffer();
  for (let i = 0; i < DW * DH; i++) for (let c = 0; c < 3; c++) px[i * 3 + c] = px[i * 3 + c] * m[i] / 255;
  doom = await sharp(px, { raw: { width: DW, height: DH, channels: 3 } }).png().toBuffer();
}
// board
const board = await sharp('public/art/web/board_void.jpg').resize(W, Math.round(W * 1097 / 2560), { fit: 'cover' }).png().toBuffer();
const bm = await sharp(board).metadata();
const boardM = await dest(board, svg(W, bm.height, `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0.38" stop-color="#fff" stop-opacity="0"/><stop offset="0.52" stop-color="#fff"/></linearGradient></defs><rect width="${W}" height="${bm.height}" fill="url(#g)"/>`));
// the king over his right palm (image right)
// Doom's gauntlet reaches in from the right (his outstretched arm), lifting the king off the board
const KH = 1080;
const king = await sharp('public/art/web/king_hand.webp').resize({ height: KH }).modulate({ brightness: 0.92 }).png().toBuffer();
const km = await sharp(king).metadata();
const kx = W - km.width + 40, ky = 120;
const cx = kx + Math.round(km.width * 0.27);              // the king's axis in the plate
const glow = svg(1000, 1000, `<defs><radialGradient id="g"><stop offset="0" stop-color="#8dffbe" stop-opacity="0.6"/><stop offset="0.35" stop-color="#3dff8a" stop-opacity="0.22"/><stop offset="1" stop-color="#3dff8a" stop-opacity="0"/></radialGradient></defs><circle cx="500" cy="500" r="500" fill="url(#g)"/>`);
// falling sand streams from the base down to the board
let sand = '';
for (let i = 0; i < 260; i++) { const x = 40 + Math.random() * 120, y = Math.random() * 520, r = 0.6 + Math.random() * 1.6; sand += `<circle cx="${x}" cy="${y}" r="${r}" fill="#d9c9a8" fill-opacity="${(0.15 + Math.random() * 0.5) * (1 - y / 600)}"/>`; }
const sandSvg = svg(200, 560, sand);
await sharp({ create: { width: W, height: H, channels: 3, background: '#000' } })
  .composite([
    { input: doom, left: Math.round(DX), top: DY },
    { input: boardM, left: 0, top: H - bm.height },
    { input: glow, left: cx - 500, top: ky + Math.round(KH * 0.55) - 500, blend: 'screen' },
    { input: sandSvg, left: cx - 100, top: ky + KH - 30 },
    { input: king, left: kx, top: ky },
  ])
  .jpeg({ quality: 92 }).toFile('public/art/web/doom_key.jpg');
console.log('ok', kx, ky);
