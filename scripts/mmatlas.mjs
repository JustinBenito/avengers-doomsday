// key the cel frames off magenta and pack a 3x2 atlas: public/art/web/mm_cel.webp
import sharp from 'sharp';
const N = ['mmc_base', 'mmc_talk1', 'mmc_talk2', 'mmc_blink', 'mmc_wave1', 'mmc_wave2', 'mmc_sad1', 'mmc_sad2'];
const W = 600, H = 800;
const frames = await Promise.all(N.map(async (n) => {
  const { data, info } = await sharp(`public/art/${n}.png`).resize(W, H, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2];
    const key = Math.min(r, b) - g;                       // magenta-ness
    let a = 1 - Math.min(1, Math.max(0, (key - 60) / 90));
    let R = r, B = b;
    if (key > 0) { const m = Math.max(g, Math.min(r, b) - key * 0.9); R = Math.min(r, m + (r - Math.min(r, b))); B = Math.min(b, m + (b - Math.min(r, b))); }   // despill
    out[i * 4] = R; out[i * 4 + 1] = g; out[i * 4 + 2] = B; out[i * 4 + 3] = Math.round(a * 255);
  }
  return sharp(out, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}));
await sharp({ create: { width: W * 4, height: H * 2, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(frames.map((b, i) => ({ input: b, left: (i % 4) * W, top: Math.floor(i / 4) * H })))
  .webp({ quality: 92, alphaQuality: 100 }).toFile('public/art/web/mm_cel.webp');
console.log('ok');
