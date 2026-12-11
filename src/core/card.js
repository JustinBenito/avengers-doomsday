// 2.5D "depth card": an AI plate displaced by its depth map, relit in-engine.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = new Map();
export function tex(url, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const k = url + srgb + repeat;
  if (cache.has(k)) return cache.get(k);
  const t = loader.load(url);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache.set(k, t);
  return t;
}
export async function texAsync(url, opts) {
  const t = tex(url, opts);
  if (t.image) return t;
  await new Promise((res) => { const i = setInterval(() => { if (t.image) { clearInterval(i); res(); } }, 30); });
  return t;
}
export async function meta(name) {
  try { return await (await fetch(`/art/web/${name}.json`)).json(); } catch { return null; }
}

const VS = /* glsl */`
uniform sampler2D uDepth; uniform float uDepthAmt, uBulge, uTime, uSway, uSeed;
varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying float vD;
void main(){
  vUv = uv;
  // smooth the depth (mip) and pin it flat toward the matte edge, so the silhouette never stretches into steps
  vec3 d = textureLod(uDepth, uv, 2.5).rgb;
  float inside = smoothstep(.12, .55, textureLod(uDepth, uv, 4.).g);
  float z = (d.r*uDepthAmt + d.g*uBulge) * inside;
  vec3 p = position + vec3(0., 0., z);
  // gentle secondary motion: cloth/hair sway increases with height
  float h = uv.y;
  p.x += sin(uTime*1.3 + uSeed*6. + uv.y*3.)*uSway*h*h;
  p.z += cos(uTime*1.1 + uSeed*4. + uv.x*4.)*uSway*.6*h*h;
  vD = texture2D(uDepth, uv).g;
  vec4 w = modelMatrix * vec4(p,1.); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FS = /* glsl */`
uniform sampler2D uMap, uDepth; uniform vec3 uRim, uTint, uKeyDir, uFog; uniform float uRimAmt, uOpacity, uExpo, uFogAmt, uDissolve, uGlow, uTime, uLit;
uniform vec2 uTexel; uniform float uFadeB; uniform vec3 uFadeTX;
varying vec2 vUv; varying vec3 vW; varying float vD;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
void main(){
  vec4 c = texture2D(uMap, vUv);
  if (c.a < .04) discard;
  // normal from depth+bulge for relighting
  float dx = (texture2D(uDepth, vUv+vec2(uTexel.x,0.)).r + texture2D(uDepth, vUv+vec2(uTexel.x,0.)).g) - (texture2D(uDepth, vUv-vec2(uTexel.x,0.)).r + texture2D(uDepth, vUv-vec2(uTexel.x,0.)).g);
  float dy = (texture2D(uDepth, vUv+vec2(0.,uTexel.y)).r + texture2D(uDepth, vUv+vec2(0.,uTexel.y)).g) - (texture2D(uDepth, vUv-vec2(0.,uTexel.y)).r + texture2D(uDepth, vUv-vec2(0.,uTexel.y)).g);
  vec3 n = normalize(vec3(-dx*1.6, -dy*1.6, 1.));
  vec3 col = c.rgb * uTint * uExpo;
  float key = clamp(dot(n, normalize(uKeyDir)), 0., 1.);
  col *= mix(1., .55 + key*.8, uLit);
  // rim from the edge of the matte (alpha gradient) + normal grazing
  float edge = 1. - smoothstep(.0, .45, vD);
  float graze = pow(1. - n.z, 2.);
  col += uRim * (edge*.8 + graze*.6*uLit) * uRimAmt * c.a;
  col += uRim * uGlow;
  // dissolve (landing / teleport)
  float n0 = h(floor(vUv*vec2(90., 140.)));
  float dz = smoothstep(uDissolve - .08, uDissolve, n0 + (1.-vUv.y)*.0);
  if (uDissolve > 0.001 && n0 < uDissolve) discard;
  col += vec3(.4, 1., .6) * (1. - smoothstep(0., .06, n0 - uDissolve)) * step(.001, uDissolve) * 3.;
  float f = 1. - exp(-uFogAmt);
  col = mix(col, uFog, f);
  float fb = uFadeB > 0. ? smoothstep(0., uFadeB, vUv.y) : 1.;
  if (uFadeTX.x > 0.) fb *= 1. - smoothstep(1. - uFadeTX.x, 1., vUv.y);
  if (uFadeTX.y > 0.) fb *= smoothstep(0., uFadeTX.y, vUv.x) * (1. - smoothstep(1. - uFadeTX.y, 1., vUv.x));
  gl_FragColor = vec4(col, c.a * uOpacity * fb);
}`;

export function depthCard(name, { height = 2, segs = 220, depth = 0.35, bulge = 0.25, rim = [0.25, 1.0, 0.5], rimAmt = 0.6, sway = 0, keyed = true, ext = keyed ? 'webp' : 'jpg', anchor = 'bottom', aspect } = {}) {
  const map = tex(`/art/web/${name}.${ext}`);
  const dmap = tex(`/art/web/${name}_d.png`, { srgb: false });
  const uniforms = {
    uMap: { value: map }, uDepth: { value: dmap }, uDepthAmt: { value: depth }, uBulge: { value: bulge },
    uTime: { value: 0 }, uSway: { value: sway }, uSeed: { value: Math.random() },
    uRim: { value: new THREE.Color(...rim) }, uRimAmt: { value: rimAmt }, uTint: { value: new THREE.Color(1, 1, 1) },
    uKeyDir: { value: new THREE.Vector3(-0.4, 0.5, 1) }, uLit: { value: 1 },
    uOpacity: { value: 1 }, uExpo: { value: 1 }, uFog: { value: new THREE.Color(0, 0, 0) }, uFogAmt: { value: 0 },
    uDissolve: { value: 0 }, uGlow: { value: 0 }, uFadeB: { value: 0 }, uFadeTX: { value: new THREE.Vector3() }, uTexel: { value: new THREE.Vector2(1 / 512, 1 / 512) },
  };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: true, side: THREE.DoubleSide });
  const asp = aspect || 0.75;
  const geo = new THREE.PlaneGeometry(height * asp, height, Math.round(segs * asp), segs);
  if (anchor === 'bottom') geo.translate(0, height / 2, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.card = { name, height };
  // fix aspect once metadata/texture is known
  const fit = (w, h) => {
    const a = w / h;
    const g = new THREE.PlaneGeometry(height * a, height, Math.max(2, Math.round(segs * a)), segs);
    if (anchor === 'bottom') g.translate(0, height / 2, 0);
    mesh.geometry.dispose(); mesh.geometry = g;
    uniforms.uTexel.value.set(6 / w, 6 / h);
  };
  meta(name).then((m) => { if (m) fit(m.w, m.h); else if (map.image) fit(map.image.width, map.image.height); });
  mesh.update = (t) => { uniforms.uTime.value = t; };
  return mesh;
}
