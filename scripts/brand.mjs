// Usage: node scripts/brand.mjs  (writes public/og.jpg and the favicon set)
// OG card + favicon set for doomsdayis.here
import sharp from 'sharp';
import fs from 'node:fs';
const R = process.argv[2] || '.', W = R + '/public/art/web/', P = R + '/public/';

// ---------- OG 1200x630
const bg = await sharp(W + 'doom_key.jpg').resize(1200, 675).extract({ left: 0, top: 20, width: 1200, height: 630 }).modulate({ brightness: 0.92 }).toBuffer();
const shade = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
<defs>
 <linearGradient id="l" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".92"/><stop offset=".36" stop-color="#000" stop-opacity=".5"/><stop offset=".5" stop-color="#000" stop-opacity="0"/></linearGradient>
 <linearGradient id="b" y1="0" y2="1" x1="0" x2="0"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".85"/></linearGradient>
 <radialGradient id="g" cx=".24" cy=".46" r=".4"><stop offset="0" stop-color="#3dff8a" stop-opacity=".16"/><stop offset="1" stop-color="#3dff8a" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1200" height="630" fill="url(#l)"/><rect width="1200" height="630" fill="url(#b)"/><rect width="1200" height="630" fill="url(#g)"/>
<rect x="0" y="0" width="1200" height="630" fill="none" stroke="#5dffa0" stroke-opacity=".18" stroke-width="2"/>
<g font-family="Avenir Next Condensed" fill="#a8ffc8">
 <text x="62" y="98" font-size="19" font-weight="600" letter-spacing="7" fill-opacity=".75">TVA // INCURSION DETECTED</text>
 <rect x="62" y="372" width="120" height="2" fill="#5dffa0" fill-opacity=".8"/>
 <text x="62" y="420" font-size="30" font-weight="700" letter-spacing="5" fill="#ffffff">EVERY MOVE WAS HIS.</text>
 <text x="62" y="460" font-size="19" font-weight="500" letter-spacing="5" fill-opacity=".8">A CINEMATIC SCROLL EXPERIENCE · FAN MADE BY LGS</text>
 <text x="62" y="568" font-size="26" font-weight="700" letter-spacing="8" fill="#5dffa0">DOOMSDAYIS.HERE</text>
</g></svg>`);
const logo = await sharp(W + 'logo.webp').resize(520).toBuffer();
const glow = await sharp(W + 'logo.webp').resize(520).blur(18).modulate({ brightness: 1.4 }).toBuffer();
await sharp(bg).composite([{ input: shade }, { input: glow, left: 50, top: 150, blend: 'screen' }, { input: logo, left: 50, top: 150 }])
  .jpeg({ quality: 86, mozjpeg: true }).toFile(P + 'og.jpg');

// ---------- favicon: Doom's king piece, green rim light, on black
const king = (s, pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${s}" height="${s}">
<defs><linearGradient id="k" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#d9ffe8"/><stop offset=".55" stop-color="#6dff9e"/><stop offset="1" stop-color="#13a350"/></linearGradient>
<radialGradient id="h" cx=".5" cy=".55" r=".55"><stop offset="0" stop-color="#1fff7a" stop-opacity=".35"/><stop offset="1" stop-color="#1fff7a" stop-opacity="0"/></radialGradient></defs>
${pad ? '<rect width="64" height="64" rx="14" fill="#040806"/><rect width="64" height="64" rx="14" fill="url(#h)"/>' : '<rect width="64" height="64" rx="14" fill="#040806"/>'}
<g fill="url(#k)" transform="${pad ? 'translate(9 9) scale(.72)' : ''}">
 <rect x="29.5" y="4" width="5" height="14" rx="1"/><rect x="25" y="8" width="14" height="5" rx="1"/>
 <path d="M18 19 H46 L40 33 H24 Z"/><rect x="21" y="33" width="22" height="4.5" rx="2"/>
 <path d="M26.5 37.5 H37.5 L41 51 H23 Z"/><rect x="17" y="50.5" width="30" height="7" rx="2.5"/>
</g></svg>`;
fs.writeFileSync(P + 'favicon.svg', king(64, false).replace(' width="64" height="64"', ''));
const png = (s, pad) => sharp(Buffer.from(king(s, pad))).png().toBuffer();
fs.writeFileSync(P + 'apple-touch-icon.png', await png(180, true));
fs.writeFileSync(P + 'icon-192.png', await png(192, true));
fs.writeFileSync(P + 'icon-512.png', await png(512, true));
// .ico with 16/32/48 PNG entries
const sizes = [16, 32, 48], imgs = await Promise.all(sizes.map((s) => png(s, false)));
const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let off = head.length; sizes.forEach((s, i) => { const o = 6 + 16 * i; head[o] = s; head[o + 1] = s; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(imgs[i].length, o + 8); head.writeUInt32LE(off, o + 12); off += imgs[i].length; });
fs.writeFileSync(P + 'favicon.ico', Buffer.concat([head, ...imgs]));
// alarm variant (tab hidden): TVA orange
fs.writeFileSync(P + 'favicon-alarm.svg', king(64, false).replace(' width="64" height="64"', '').replace('#d9ffe8', '#fff0d0').replace('#6dff9e', '#ffa040').replace('#13a350', '#c4380c'));
if (process.env.PREVIEW) fs.writeFileSync(process.env.PREVIEW, await sharp({ create: { width: 320, height: 200, channels: 4, background: '#222' } }).composite([{ input: await png(180, true), left: 10, top: 10 }, { input: await png(32, false), left: 220, top: 10 }, { input: await png(16, false), left: 270, top: 10 }]).png().toBuffer());
console.log('done');
