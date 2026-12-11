// x2/x4 super-resolution of a source image into public/art/<name>.png
import { pipeline, RawImage } from '@huggingface/transformers';
import sharp from 'sharp';
const [src, name, model = 'Xenova/swin2SR-classical-sr-x2-64'] = process.argv.slice(2);
const sr = await pipeline('image-to-image', model, { dtype: 'fp32' });
const buf = await sharp(src).removeAlpha().png().toBuffer();
const up = await sr(await RawImage.fromBlob(new Blob([buf])));
await sharp(Buffer.from(up.data), { raw: { width: up.width, height: up.height, channels: up.channels } }).png().toFile(`public/art/${name}.png`);
console.log('ok', name, up.width, up.height);
