// Super-resolve a reference poster crop (x4) then matte the figures out with RMBG -> RGBA plate in public/art/<name>.png
import { pipeline, RawImage } from '@huggingface/transformers';
import sharp from 'sharp';
const [src, name, l, t, w, h] = process.argv.slice(2);
const crop = await sharp(src).extract({ left: +l, top: +t, width: +w, height: +h }).png().toBuffer();
const sr = await pipeline('image-to-image', 'Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr', { dtype: 'fp32' });
const img = await RawImage.fromBlob(new Blob([crop]));
const up = await sr(img);
const upPng = await sharp(Buffer.from(up.data), { raw: { width: up.width, height: up.height, channels: up.channels } }).png().toBuffer();
const seg = await pipeline('background-removal', process.env.MATTE || 'onnx-community/BiRefNet_lite-ONNX', { dtype: 'fp32' });
let out = await seg(await RawImage.fromBlob(new Blob([upPng])));
if (Array.isArray(out)) out = out[0]; if (out.toRawImage) out = out.toRawImage?.() || out;
console.log('matte', out.constructor.name, out.width, out.height, out.channels);
await sharp(Buffer.from(out.data), { raw: { width: out.width, height: out.height, channels: out.channels } }).png().toFile(`public/art/${name}.png`);
console.log('ok', name, out.width, out.height, out.channels);
