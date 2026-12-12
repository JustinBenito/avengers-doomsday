import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLSL_NOISE, rng, clamp, sstep, lerp, glowSprite } from '../core/util.js';
import { makePiece, marbleTexture } from './doom.js';
import { tex, depthCard, meta } from '../core/card.js';
import { PaperPuppet, ringTexture, puffTexture } from '../core/paper.js';
import RIGS from './paper-rigs.json';
import { TitleSlam } from './titleslam.js';

// A real 3D set: Earth's mightiest (image->3D meshes) slam down out of the Bifrost onto wet, rippled, displaced sand,
// cast real shadows, Sentinels (armoured hard-surface robots) loom out of the haze and open fire, the camera pulls back,
// the sand blows off a colossal marble chessboard, and Doom's gauntlet lifts the white king.
const TILE = 40;
const H = new THREE.Vector3(20, 0, 60);      // heroes' square
const KING = new THREE.Vector3(100, 0, -140); // the white king, in check right under Doom's hand
const PATCH = 34;                            // half-size of the displaced terrain patch around the heroes

// Earth's mightiest as paper cut-out puppets, in a loose battle formation: [id, x, z, landAt]
const FORM = [
  // one Bifrost strike per hero, each finished before the next begins (the journey gives this stretch extra scroll)
  // a shallow zig-zag line, not two deep ranks: each hero stands in a screen gap of its neighbours, and the small depth steps
  // keep those gaps open while the camera swings from the close shots (b 0-0.14) to the pull-back (b 0.28)
  ['cyclops', -1.75, -1.05, 0.0], ['steve', 0.6, -1.45, 0.0125], ['yelena', -2.35, -0.4, 0.025], ['thor', 2.8, -2.2, 0.0375],
  ['magneto', -0.2, -1.9, 0.05], ['gambit', -3.2, -1.1, 0.0625], ['mystique', 1.4, -2.05, 0.075], ['antman', 2.0, -1.05, 0.0875],
  ['profx', -1.15, -1.35, 0.1], ['nightcrawler', -3.9, -0.95, 0.1125],
];
const FXCOL = { lightning: 0x9fd0ff, optic: 0xff2a1a, card: 0xff3cd2, magnet: 0xb04cff, psychic: 0xff7ae0, shrink: 0xff3a2a, morph: 0x4aa8ff, baton: 0xffe04a, bamf: 0x6a3cff };
// three different Sentinel poses; palms = emitter positions in the image (u from left, v from bottom)
const SV = {
  sentinel_a: [[0.863, 0.791]],
  sentinel_b: [[0.152, 0.877]],
  sentinel_c: [[0.133, 0.583], [0.868, 0.73]],
};
const SENTINELS = [
  { at: [-22, -40], h: 21, ry: 0.35, v: 'sentinel_a' }, { at: [6, -62], h: 26, ry: -0.05, v: 'sentinel_c' }, { at: [30, -36], h: 19, ry: -0.45, v: 'sentinel_b' },
  { at: [-46, -76], h: 24, ry: 0.5, v: 'sentinel_b' }, { at: [48, -84], h: 23, ry: -0.55, v: 'sentinel_a' },
];
const KEYS = [
  { b: 0.0, p: [H.x + 0.3, 1.0, H.z + 6.6], t: [H.x, 1.45, H.z - 1], fov: 38 },
  { b: 0.14, p: [H.x + 1.6, 0.7, H.z + 6.1], t: [H.x - 0.2, 1.5, H.z - 1], fov: 38 },
  { b: 0.28, p: [H.x - 2.6, 2.6, H.z + 13], t: [H.x + 2, 7, H.z - 30], fov: 44 },
  { b: 0.42, p: [H.x + 4, 12, H.z + 38], t: [H.x - 2, 9, H.z - 40], fov: 46 },
  { b: 0.56, p: [30, 80, 230], t: [0, 10, 0], fov: 46 },
  { b: 0.72, p: [70, 105, 470], t: [70, 165, -200], fov: 44 },
  { b: 0.84, p: [25, 270, 690], t: [35, 365, -290], fov: 40 },
  { b: 1.0, p: [10, 300, 870], t: [25, 398, -320], fov: 38 },
];

// ---------------------------------------------------------------- terrain
const TERRAIN = /* glsl */`
uniform float uReveal, uTime, uLand; uniform vec2 uH, uLandPos; uniform vec3 uCraters[9]; uniform sampler2D uSand, uBoard;
${GLSL_NOISE}
float boardMask(vec2 p){
  float R = mix(900., ${(TILE * 0.62).toFixed(1)}, uReveal);
  float dist = length(p - uH) + (fbm(p*.03)-.5)*60.*(1.-uReveal*.6);
  return smoothstep(R, R + 20., dist);
}
float wetMask(vec2 p){ return smoothstep(.52, .66, fbm(p*.11 + 3.1)); }
float sandH(vec2 p){
  vec2 q = p + vec2(fbm(p*.08), fbm(p*.08+5.))*6.;
  float rip = sin(q.x*9. + q.y*3.)*.5 + .5;                    // wind ripples
  float dune = ((fbm(p*.045)-.5)*1.4 + (fbm(p*.16)-.5)*.3) * smoothstep(2.5, 14., length(p - uH));
  float clump = vnoise(p*3.5)*.04;
  float w = wetMask(p);
  float rip2 = sin(q.x*23. + q.y*7. + vnoise(p*2.)*3.)*.5+.5;
  float h = dune + rip*.05*(1.-w*.8) + rip2*.012*(1.-w) + clump - w*.06;
  for (int i = 0; i < 9; i++) {                               // landing craters with thrown-up rims
    vec3 c = uCraters[i]; float r = length(p - c.xy);
    h += c.z * (-.32*exp(-r*r*1.1) + .1*exp(-pow((r-1.35)*2.6, 2.)));
  }
  return h;
}
`;

function terrainMaterial(U, hole) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${TERRAIN}\nvarying vec3 vWP;`)
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        float fade = 1. - smoothstep(${(PATCH * 0.7).toFixed(1)}, ${PATCH.toFixed(1)}, max(abs(position.x-uH.x), abs(position.z-uH.y)));
        ${hole ? '' : 'transformed.y += sandH(position.xz) * fade * (1. - boardMask(position.xz));'}
        vWP = (modelMatrix*vec4(transformed,1.)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${TERRAIN}\nvarying vec3 vWP; float gRough; vec3 gN; float gGlow;`)
      .replace('#include <map_fragment>', `
        vec2 p = vWP.xz;
        ${hole ? `if (max(abs(p.x-uH.x), abs(p.y-uH.y)) < ${(PATCH - 0.5).toFixed(1)}) discard;` : ''}
        float e = .025, h0 = sandH(p), hx = sandH(p+vec2(e,0.)), hz = sandH(p+vec2(0.,e));
        vec3 nS = normalize(vec3(-(hx-h0)/e, 1., -(hz-h0)/e));
        // fine grain: per-grain micro-normals and sparkle
        vec2 gp = p*140.; vec2 gi = floor(gp); float g1 = hash12(gi), g2 = hash12(gi+7.3);
        nS = normalize(nS + vec3(g1-.5, 0., g2-.5)*.35);
        float w = wetMask(p);
        vec3 sand = texture2D(uSand, p/3.).rgb * vec3(.95,.86,.72) * (.8 + .35*g1);
        vec3 mud = vec3(.075,.062,.05) * (.85 + .3*vnoise(p*6.));
        vec3 sc = mix(sand, mud, w);
        sc *= .75 + .35*smoothstep(-.02,.03, h0 - sandH(p+vec2(.3,.1))*1.); // cavities darker
        float mB = boardMask(p);
        vec2 bu = p/${(TILE * 8).toFixed(1)} + .5;
        float inB = step(0., bu.x)*step(bu.x, 1.)*step(0., bu.y)*step(bu.y, 1.);
        vec3 bc = texture2D(uBoard, vec2(bu.x, 1.-bu.y)).rgb * .85;
        vec2 gg = abs(fract(p/${TILE.toFixed(1)}) - .5);
        bc *= 1. - smoothstep(.492, .5, max(gg.x, gg.y))*.6;
        diffuseColor.rgb = mix(sc, bc*inB, mB);
        gN = normalize(mix(nS, vec3(0.,1.,0.), mB));
        gRough = mix(mix(.95, .28, w), mix(1., .16, inB), mB);
        float lr = length(p - uLandPos);
        gGlow = exp(-pow((lr - uLand*7.)*1.2, 2.)) * (1.-uLand) * (1.-mB) + step(.996, g1)*.0;
      `)
      .replace('#include <normal_fragment_maps>', `normal = normalize((viewMatrix*vec4(gN,0.)).xyz);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = gRough;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(.5,1.,.75)*gGlow*1.6;`);
  };
  return m;
}

// ---------------------------------------------------------------- hard-surface Sentinel
function panelTex() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d'), r = rng(11);
  x.fillStyle = '#808080'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(20,20,20,${0.4 + r() * 0.5})`; x.lineWidth = 1 + r() * 2; const v = r() < 0.5; const o = r() * 512; x.beginPath(); v ? (x.moveTo(o, 0), x.lineTo(o, 512)) : (x.moveTo(0, o), x.lineTo(512, o)); x.stroke(); }
  for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},${r() < 0.5 ? 0 : 255},${r() * 0.12})`; x.fillRect(r() * 512, r() * 512, 1 + r() * 40, 1 + r() * 2); }
  for (let i = 0; i < 160; i++) { x.fillStyle = 'rgba(30,30,30,.8)'; x.beginPath(); x.arc(r() * 512, r() * 512, 2.5, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

function buildSentinel(env, eyeMat) {
  const g = new THREE.Group();
  const bump = panelTex();
  const armor = new THREE.MeshStandardMaterial({ color: 0x3a3d44, metalness: 0.85, roughness: 0.38, envMap: env, envMapIntensity: 0.6, bumpMap: bump, bumpScale: 0.12 });
  const frame = new THREE.MeshStandardMaterial({ color: 0x15161a, metalness: 0.7, roughness: 0.6, envMap: env, envMapIntensity: 0.5 });
  const glow = new THREE.MeshBasicMaterial({ color: 0x6dff9c });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m; };
  const rb = (w, h, d, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, r);
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 16);
  for (const s of [-1, 1]) {
    // legs: armoured thigh, knee, shin, heavy foot
    add(cap(0.05, 0.16), frame, s * 0.075, 0.42, 0);
    add(rb(0.12, 0.2, 0.13, 0.03), armor, s * 0.078, 0.43, 0.012);
    add(new THREE.SphereGeometry(0.05, 20, 14), armor, s * 0.078, 0.3, 0.03);
    add(rb(0.13, 0.24, 0.14, 0.035), armor, s * 0.08, 0.16, 0.0, 0.05);
    add(rb(0.15, 0.05, 0.24, 0.02), armor, s * 0.08, 0.025, 0.04);
    // arms
    add(new THREE.SphereGeometry(0.085, 24, 16), frame, s * 0.24, 0.83, 0);
    add(rb(0.2, 0.12, 0.2, 0.05), armor, s * 0.25, 0.88, 0, 0, 0, s * -0.25);
    add(cap(0.045, 0.15), frame, s * 0.27, 0.71, 0.01, 0, 0, s * 0.08);
    add(rb(0.11, 0.14, 0.11, 0.03), armor, s * 0.27, 0.7, 0.012, 0, 0, s * 0.08);
    const fa = add(rb(0.12, 0.2, 0.12, 0.035), armor, s * 0.29, 0.52, 0.05, -0.35, 0, s * 0.05);
    add(rb(0.09, 0.09, 0.07, 0.02), frame, s * 0.3, 0.4, 0.1, -0.35);
    add(new THREE.CylinderGeometry(0.018, 0.018, 0.005, 16).rotateX(Math.PI / 2), glow, s * 0.3, 0.4, 0.14);
    fa.userData.palm = s;
  }
  // pelvis, abdomen, chest, back pack
  add(rb(0.26, 0.1, 0.15, 0.03), armor, 0, 0.53, 0);
  add(cap(0.08, 0.06), frame, 0, 0.6, 0);
  add(rb(0.38, 0.24, 0.22, 0.05), armor, 0, 0.75, 0.0);
  add(rb(0.24, 0.12, 0.05, 0.02), armor, 0, 0.79, 0.11, -0.15);
  add(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 24).rotateX(Math.PI / 2), glow, 0, 0.75, 0.125);
  add(rb(0.28, 0.26, 0.1, 0.03), frame, 0, 0.76, -0.14);
  // neck & head: angular helm, visor, eyes
  add(new THREE.CylinderGeometry(0.04, 0.05, 0.06, 16), frame, 0, 0.89, 0);
  add(rb(0.13, 0.13, 0.14, 0.035), armor, 0, 0.955, 0.01);
  add(rb(0.11, 0.035, 0.03, 0.01), frame, 0, 0.965, 0.075);
  for (const s of [-1, 1]) add(rb(0.03, 0.012, 0.01, 0.004), eyeMat, s * 0.028, 0.967, 0.091);
  add(rb(0.02, 0.06, 0.15, 0.01), armor, 0, 1.0, 0.0);
  return g;
}

// ---------------------------------------------------------------- Doom's gauntlet
function buildGauntlet(env) {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8bfc4, metalness: 1, roughness: 0.26, envMap: env, envMapIntensity: 1.4, bumpMap: panelTex(), bumpScale: 0.4 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2e30, metalness: 0.9, roughness: 0.45, envMap: env, envMapIntensity: 0.8 });
  const cloth = new THREE.MeshPhysicalMaterial({ color: 0x0f2a1c, roughness: 0.9, sheen: 1, sheenColor: new THREE.Color(0x3dff8a), sheenRoughness: 0.6 });
  const add = (geo, mat, p, r = [0, 0, 0], parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.rotation.set(...r); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
  // unit: grip radius ~1 around +y axis at origin; forearm rises up and back
  const arm = new THREE.Group(); arm.position.set(0, 0.6, -2.2); arm.rotation.x = -0.75; g.add(arm);
  add(new THREE.CylinderGeometry(1.05, 0.95, 3.2, 48, 1), steel, [0, 2, 0], [0, 0, 0], arm);
  for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(1.02 + i * 0.008, 0.06, 10, 64), dark, [0, 0.6 + i * 0.7, 0], [Math.PI / 2, 0, 0], arm);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; add(new THREE.SphereGeometry(0.06, 10, 8), steel, [Math.cos(a) * 1.07, 3.35, Math.sin(a) * 1.07], [0, 0, 0], arm); }
  // sleeve with heavy folds
  const sl = new THREE.CylinderGeometry(1.35, 1.6, 6, 64, 24, true);
  const sp = sl.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < sp.count; i++) { v.fromBufferAttribute(sp, i); const a = Math.atan2(v.z, v.x); const k = 1 + 0.08 * Math.sin(a * 7 + v.y * 0.6) + 0.05 * Math.sin(a * 13 - v.y); sp.setXYZ(i, v.x * k, v.y, v.z * k); }
  sl.computeVertexNormals();
  add(sl, cloth, [0, 6.4, 0], [0, 0, 0], arm).material.side = THREE.DoubleSide;
  // back of hand plate + knuckles
  add(new RoundedBoxGeometry(2.1, 1.7, 0.6, 4, 0.2), steel, [0, 0.2, -1.25], [0.15, 0, 0]);
  add(new RoundedBoxGeometry(1.6, 0.4, 0.35, 3, 0.12), dark, [0, 0.95, -1.05], [0.3, 0, 0]);
  // four fingers curling around the piece (3 plated segments each) + thumb
  for (let f = 0; f < 4; f++) {
    const y = 0.75 - f * 0.48, base = new THREE.Group(); base.position.set(0, y, 0); g.add(base);
    let ang = -Math.PI * 0.62; const R = 1.12;
    for (let s = 0; s < 3; s++) {
      const len = [0.75, 0.6, 0.45][s], a0 = ang + (len / R) * 0.5;
      add(new THREE.CapsuleGeometry(0.2 - s * 0.02, len * 0.85, 6, 16), steel, [Math.cos(a0) * R, 0, Math.sin(a0) * R], [Math.PI / 2, -a0, 0], base);
      add(new THREE.SphereGeometry(0.17 - s * 0.02, 16, 12), dark, [Math.cos(ang) * R, 0, Math.sin(ang) * R], [0, 0, 0], base);
      ang += len / R;
    }
    base.rotation.y = -0.15;
  }
  const th = new THREE.Group(); th.position.set(0.2, 0.5, 0); th.rotation.set(0, 0, -0.35); g.add(th);
  add(new THREE.CapsuleGeometry(0.24, 0.8, 6, 16), steel, [Math.cos(-0.2) * 1.15, 0, Math.sin(-0.2) * 1.15], [Math.PI / 2, 0.2, 0], th);
  add(new THREE.CapsuleGeometry(0.2, 0.55, 6, 16), steel, [Math.cos(0.45) * 1.12, 0, Math.sin(0.45) * 1.12], [Math.PI / 2, -0.45, 0], th);
  return g;
}

export class Battlefield {
  constructor(ctx) {
    this.ctx = ctx;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x000000);
    s.fog = new THREE.FogExp2(0x000000, 0.03);
    this.camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.05, 3000);
    this.look = { bloom: 0.62, radius: 0.6, threshold: 0.66, vig: 1.3, grain: 0.06, ca: 0.003, sat: 0.95, tint: [0.97, 1.02, 0.98], lift: [0, 0.002, 0.001], exposure: 1.05 };
    this.uTime = { value: 0 };
    this.heroes = []; this.sentinels = []; this.blasts = [];
    this.flash = 0; this.shake = 0;
    const pm = new THREE.PMREMGenerator(ctx.renderer);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.buildGround();
    this.buildLights();
    this.buildChess();
    this.buildDust();
    this.buildBeams();
    this.camCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.p)), false, 'centripetal');
    this.tgtCurve = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k.t)), false, 'centripetal');
    this.landed = new Set();
  }

  async load() {
    // the rendered plates themselves, standing in the 3D set; they always face the camera, leaving only a subtle tilt
    const plate = (name, o) => {
      const c = depthCard(name, { segs: 240, sway: 0, ...o });
      const u = c.material.uniforms;
      u.uLit.value = 0; u.uRimAmt.value = 0;
      c.material.depthWrite = true;
      const root = new THREE.Group(); root.add(c);
      root.userData.card = c;
      return root;
    };
    await Promise.all(FORM.map(async ([id, x, z, landAt], i) => {
      const m = await fetch(`/art/heroes/${id}.json`).then((r) => r.json()).catch(() => null);
      if (!m) return;
      const P = new PaperPuppet(id, RIGS[id], tex(`/art/heroes/${id}.webp`, { aniso: 4 }), m);
      P.root.position.set(H.x + x, 0, H.z + z);
      P.root.userData = { landAt, base: P.root.position.clone(), ph: (i * 0.37) % 1, idx: i };
      const cs = this.contactShadow(0.55); cs.scale.set(1.2, 1, 0.7); P.root.add(cs); P.cs = cs;
      P.root.visible = false;
      this.scene.add(P.root); this.heroes[i] = P;
    }));
    this.heroes = this.heroes.filter(Boolean);
    this.slam = new TitleSlam(this.ctx, this.look, this.scene, this.camera); await this.slam.load();
    this.thor = null;
    this.buildHeroFx();
    // battlefield dressing: wrecked Sentinel heads on the horizon, rubble in the foreground
    this.dressing = [];
    const dress = (name, h, x, z, y = 0) => { const r = plate(name, { height: h, depth: h * 0.06, bulge: h * 0.05 }); r.position.set(H.x + x, y, H.z + z); this.scene.add(r); this.dressing.push(r); return r; };
    const soft = (r, t, x) => { const u = r.userData.card.material.uniforms; u.uFadeTX.value.set(t, x, 0); if (t > 0.5) u.uExpo.value = 0.7; return r; };
    if (await meta('debris_bg')) {
      soft(dress('debris_bg', 34, 0, -120, -2), 0.85, 0.22);
      soft(dress('debris_bg', 30, -60, -130, -2), 0.85, 0.25).userData.card.scale.x = -1;
      soft(dress('debris_bg', 30, 60, -130, -2), 0.85, 0.25);
    }
    if (await meta('debris_fg')) {
      const f = soft(dress('debris_fg', 1.15, 1.4, 2.2, -0.12), 0.2, 0.12); f.userData.card.material.uniforms.uDepthAmt.value = 0.02; f.userData.card.material.uniforms.uBulge.value = 0.02;
      soft(dress('debris_fg', 3.5, -9, -6, -0.4), 0.2, 0.12).userData.card.scale.x = -1;
      soft(dress('debris_fg', 3.2, 10, -9, -0.4), 0.2, 0.12);
    }
    const sm = {}; for (const k of Object.keys(SV)) sm[k] = await meta(k);
    if (sm.sentinel_a) {
      // rigged Sentinels: arms on shoulder pins that track, recoil and fire from the palms; real lit, fogged, shadow-casting
      SENTINELS.forEach((sd, i) => {
        sd.asp = sm[sd.v].w / sm[sd.v].h;
        const P = new PaperPuppet(sd.v, RIGS[sd.v], tex(`/art/web/${sd.v}.webp`, { aniso: 4 }), sm[sd.v], { paper: false, height: sd.h });
        P.set('uSelf', 0.3); P.set('uTint', new THREE.Vector3(0.85, 0.85, 0.9));
        P.root.traverse((o) => { if (o.material) o.material.fog = false; });
        P.root.position.set(H.x + sd.at[0], 0, H.z + sd.at[1]);
        P.palms = RIGS[sd.v].palms.map(([n, u, v]) => { const pc = P.parts[n]; return { g: pc.g, local: new THREE.Vector3((u - 0.5) * P.W - pc.p0.x, (1 - v) * P.H - pc.p0.y, 0.3), part: n }; });
        const cs = this.contactShadow(sd.h * 0.4); cs.scale.set(1.3, 1, 0.8); P.root.add(cs);
        P.root.userData = { sd, P, ph: i * 0.83, recoil: { armA: 0, armB: 0 } };
        P.root.visible = false;
        this.scene.add(P.root); this.sentinels.push(P.root);
      });
    }
    this.buildSmoke();
    // storm sky: a wide matte painting on a far cylinder arc, its horizon on the ground line
    {
      const R = 620, arc = 2.6, hgt = (R * arc) / (3000 / 1273);
      const g = new THREE.CylinderGeometry(R, R, hgt, 96, 1, true, Math.PI - arc / 2, arc);
      this.skyMat = new THREE.MeshBasicMaterial({ map: tex('/art/web/sky_storm.jpg'), side: THREE.BackSide, fog: false, transparent: true, depthWrite: false });
      this.sky = new THREE.Mesh(g, this.skyMat);
      this.sky.position.set(H.x, hgt * 0.5 - hgt * 0.255, H.z);
      this.sky.renderOrder = -5;
      this.scene.add(this.sky);
    }
    this.buildDoom();
    this.buildDoomWorld();
    await this.buildDoomFigure();
    this.buildStorm();
  }

  contactShadow(r) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 1.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowSprite(64, 'rgba(0,0,0,0.85)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }));
    m.position.y = 0.03; m.renderOrder = -1;
    return m;
  }

  face(root, cam, maxTilt = 0.1) {
    // turn the plate toward the camera, keep a small residual angle so its depth reads as a gentle tilt
    const c = root.userData.card;
    const yaw = Math.atan2(cam.position.x - root.position.x, cam.position.z - root.position.z);
    const resid = clamp(yaw * 0.15, -maxTilt, maxTilt);
    c.rotation.y = yaw - resid;
  }

  buildGround() {
    const sand = tex('/art/web/sand.jpg', { repeat: true });
    const board = tex('/art/web/marble_board.jpg');
    this.U = {
      uSand: { value: sand }, uBoard: { value: board }, uReveal: { value: 0 }, uTime: this.uTime, uH: { value: new THREE.Vector2(H.x, H.z) },
      uLand: { value: 1 }, uLandPos: { value: new THREE.Vector2(H.x, H.z) }, uCraters: { value: Array.from({ length: 9 }, () => new THREE.Vector3(0, 0, 0)) },
    };
    const patch = new THREE.PlaneGeometry(PATCH * 2, PATCH * 2, 640, 640).rotateX(-Math.PI / 2).translate(H.x, 0, H.z);
    const pm = new THREE.Mesh(patch, terrainMaterial(this.U, false)); pm.receiveShadow = true;
    const big = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800, 1, 1).rotateX(-Math.PI / 2), terrainMaterial(this.U, true)); big.receiveShadow = true;
    this.scene.add(pm, big);
    this.patch = pm;
  }

  buildLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x8a9a90, 0x0a0806, 0.3));
    const k = (this.key = new THREE.DirectionalLight(0xffe6cc, 4.2));
    k.position.set(H.x - 34, 12, H.z + 14); k.target.position.copy(H);
    k.castShadow = true; k.shadow.mapSize.set(4096, 4096); k.shadow.bias = -0.0004; k.shadow.normalBias = 0.02; k.shadow.radius = 3;
    s.add(k, k.target);
    this.rim = new THREE.DirectionalLight(0x7dffb0, 1.1); this.rim.position.set(H.x + 20, 14, H.z - 40); s.add(this.rim);
    this.fill = new THREE.DirectionalLight(0x6f8cff, 0.4); this.fill.position.set(H.x + 30, 6, H.z + 10); s.add(this.fill);
    this.doomLight = new THREE.PointLight(0x6dff9c, 0, 900, 1.2); this.doomLight.position.set(-60, 120, -120); s.add(this.doomLight);
    this.boltLight = new THREE.PointLight(0xffffff, 0, 40, 2); s.add(this.boltLight);
  }

  fitShadow(wide) {
    const c = this.key.shadow.camera, k = this.key;
    if (wide === this._wide) return; this._wide = wide;
    if (wide === 'mid') { k.position.set(H.x - 90, 55, H.z + 20); k.target.position.set(H.x, 0, H.z - 38); Object.assign(c, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 320 }); }
    else if (wide) { k.position.set(-260, 320, 300); k.target.position.set(0, 0, 0); Object.assign(c, { left: -230, right: 230, top: 230, bottom: -230, near: 10, far: 1200 }); }
    else { k.position.set(H.x - 34, 12, H.z + 14); k.target.position.copy(H); Object.assign(c, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 120 }); }
    c.updateProjectionMatrix();
  }

  buildChess() {
    const lm = marbleTexture(false), dm = marbleTexture(true);
    const light = new THREE.MeshPhysicalMaterial({ color: 0xe6e7de, map: lm, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12, envMap: this.env, envMapIntensity: 0.7 });
    const dark = new THREE.MeshPhysicalMaterial({ color: 0x8fa597, map: dm, roughness: 0.18, clearcoat: 0.9, clearcoatRoughness: 0.1, envMap: this.env, envMapIntensity: 0.8 });
    const sq = (c, r) => new THREE.Vector3(-140 + c * TILE, 0, -140 + r * TILE);
    const S = 2.6;
    const place = [
      ['rook', 0, 7, light], ['pawn', 1, 6, light], ['bishop', 2, 7, light], ['pawn', 3, 5, light], ['queen', 6, 6, light], ['pawn', 7, 6, light], ['pawn', 5, 7, light],
      ['rook', 7, 0, dark], ['queen', 3, 1, dark], ['bishop', 5, 1, dark], ['pawn', 0, 2, dark], ['pawn', 2, 1, dark], ['pawn', 6, 2, dark], ['king', 4, 0, dark], ['pawn', 1, 3, dark],
    ];
    this.pieces = new THREE.Group();
    for (const [type, c, r, mat] of place) {
      const pc = makePiece(type, mat);
      pc.scale.setScalar(S); pc.position.copy(sq(c, r));
      this.pieces.add(pc);
    }
    this.king = makePiece('king', light); this.king.scale.setScalar(S); this.king.position.copy(KING);
    this.scene.add(this.king);
    this.scene.add(this.pieces);
  }

  buildDust() {
    const r = rng(4), N = 5000, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos.set([H.x + (r() - 0.5) * 120, r() * 30, H.z + (r() - 0.7) * 120], i * 3); seed[i] = r(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.dustMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, map: { value: glowSprite(64) }, uA: { value: 1 }, uBlow: { value: 0 }, uWar: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float seed; uniform float uTime, uBlow; varying float vA;
        void main(){ vec3 p = position; p.x += mod(uTime*(1.5+seed*3.) + seed*120. + uBlow*200.*seed, 120.) - 60.; p.y += sin(uTime*.5+seed*30.)*.5 + uBlow*seed*40.;
          vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; gl_PointSize = (1. + seed*3.)*(20./-mv.z); vA = smoothstep(200.,3.,-mv.z) * smoothstep(.4, 2., -mv.z) * (.3+.7*seed); }`,
      fragmentShader: `uniform sampler2D map; uniform float uA, uWar; varying float vA; void main(){ gl_FragColor = vec4(vec3(.8,.78,.7)*texture2D(map, gl_PointCoord).a*vA*uA*(.16 + uWar*.22), 1.); }`,
    });
    const pts = new THREE.Points(g, this.dustMat); pts.frustumCulled = false; this.scene.add(pts);
    // impact debris: sand thrown up in a crown when a hero lands
    const M = 1400, dp = new Float32Array(M * 3), ds = new Float32Array(M);
    for (let i = 0; i < M; i++) { const a = r() * Math.PI * 2, sp = 0.4 + r(); dp.set([Math.cos(a) * sp, 0.5 + r() * 2.2, Math.sin(a) * sp], i * 3); ds[i] = r(); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dg.setAttribute('seed', new THREE.BufferAttribute(ds, 1));
    this.debris = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 9 }, uPos: { value: new THREE.Vector3() }, map: { value: glowSprite(32) } }, transparent: true, depthWrite: false,
      vertexShader: `attribute float seed; uniform float uT; uniform vec3 uPos; varying float vA;
        void main(){ float t = uT*(.7+seed*.6); vec3 v = position*vec3(5.,3.2,5.); vec3 p = uPos + vec3(v.x*t*(1.-t*.25), max(0., v.y*t - 4.9*t*t), v.z*t*(1.-t*.25));
          vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; gl_PointSize = (1.5+seed*5.)*(10./-mv.z); vA = smoothstep(1.6, .2, uT) * step(.001, uT); }`,
      fragmentShader: `uniform sampler2D map; varying float vA; void main(){ float a = texture2D(map, gl_PointCoord).a; gl_FragColor = vec4(vec3(.22,.19,.15), a*vA*.8); }`,
    });
    const dpts = new THREE.Points(dg, this.debris); dpts.frustumCulled = false; this.scene.add(dpts);
  }

  buildBeams() {
    this.beamMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime, uA; varying vec2 vUv; ${GLSL_NOISE}
        void main(){ float x = abs(vUv.x-.5)*2.; float core = exp(-x*x*14.); float glass = pow(vnoise(vec2(vUv.x*40., vUv.y*60. - uTime*30.)), 3.);
          vec3 c = mix(vec3(.85,1.,.95), spectrum(vUv.x*2. + vUv.y*8. - uTime*2.), .28) * (core*2.2 + glass*.9*(1.-x));
          gl_FragColor = vec4(c * uA * .55 * smoothstep(0., .02, vUv.y), 1.); }`,
    });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 300, 48, 1, true).translate(0, 150, 0), this.beamMat);
    this.beam.visible = false; this.scene.add(this.beam);
    this.ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(128), color: 0xb8ffd8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.scene.add(this.ring);
    this.beamLight = new THREE.PointLight(0xc8ffe4, 0, 18, 1.6); this.scene.add(this.beamLight);
    const boltMat = (this.boltMat = () => new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, uA: { value: 0 }, uCol: { value: new THREE.Color(0.4, 1.0, 0.55) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime, uA; uniform vec3 uCol; varying vec2 vUv; ${GLSL_NOISE}
        void main(){ float x = abs(vUv.x-.5)*2.; float n = vnoise(vec2(vUv.y*30. - uTime*30., 1.)); float c = exp(-x*x*(8.+n*20.));
          gl_FragColor = vec4((uCol*2. + vec3(1.)*c)*c*uA, 1.); }`,
    }));
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), boltMat());
      m.visible = false; this.scene.add(m);
      const hit = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(64), color: i === 3 ? 0x9fd8ff : 0x7dffa0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      this.scene.add(hit);
      const muzzle = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(64), color: 0xd8ecff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
      this.scene.add(muzzle);
      this.blasts.push({ m, hit, muzzle, phase: i * 0.29, thor: i === 3 });
    }
  }

  buildHeroFx() {
    // each hero's power, staged as simple light effects on top of the paper: beams, rings, cards, puffs
    const ring = ringTexture(), puff = puffTexture();
    const spr = (map, col, add = true) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: col, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, transparent: true, opacity: 0 })); m.visible = false; this.scene.add(m); return m; };
    for (const P of this.heroes) {
      if (!P.fx) continue;
      const col = FXCOL[P.fx.type], F = { type: P.fx.type };
      if (P.fx.type === 'lightning' || P.fx.type === 'optic') { F.beam = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.boltMat()); F.beam.material.uniforms.uCol.value.set(col).multiplyScalar(P.fx.type === 'optic' ? 1.4 : 1); F.beam.visible = false; this.scene.add(F.beam); }
      F.glow = spr(glowSprite(64), col);
      F.hit = spr(glowSprite(64), col);
      if (P.fx.type === 'magnet' || P.fx.type === 'psychic') F.rings = [0, 1, 2].map(() => spr(ring, col));
      if (P.fx.type === 'card') F.card = spr(glowSprite(64, 'rgba(255,255,255,1)', 'rgba(255,60,210,0)'), col);
      if (P.fx.type === 'bamf') F.puffs = [0, 1].map(() => spr(puff, 0x2a1a40, false));
      if (P.fx.type === 'shrink' || P.fx.type === 'morph' || P.fx.type === 'baton') F.spark = spr(glowSprite(64), col);
      F.light = new THREE.PointLight(col, 0, 9, 1.8); this.scene.add(F.light);
      P.F = F;
    }
  }

  animateHeroes(b, t, dt, cam, fog) {
    // smooth, weighted puppet motion (no stepping, no jitter): breathing, weight shifts, lunges into each attack
    const tq = t, fr = Math.floor(t * 24);
    const fight = sstep(0.2, 0.3, b) * (1 - sstep(0.5, 0.6, b));
    const sentOn = this.sentinels.length ? sstep(0.2, 0.3, b) * (1 - sstep(0.6, 0.7, b)) : 0;
    const hash = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
    let beamA = 0, active = null, impact = 9, impactAt = null;
    const tmp = new THREE.Vector3(), tgt = new THREE.Vector3();
    this.heroes.forEach((P, i) => {
      const ud = P.root.userData, k = (b - ud.landAt) / 0.011;
      // Bifrost strike, then the cut-out flips up off the sand like a pop-up page
      const show = k > 0.38;
      if (show && ud.popT == null) { ud.popT = t; this.ctx.sfx.boom(0.35); }
      if (!show) ud.popT = null;
      P.root.visible = show;
      const pt = show ? t - ud.popT : 0;
      const pop = show ? 1 - Math.exp(-pt * 5.5) * Math.cos(pt * 11) : 0;
      P.hinge.rotation.x = -(Math.PI / 2) * (1 - Math.min(pop, 1.15));
      P.cs.material.opacity = clamp(pop) * 0.9;
      const a = Math.max(0, 1 - Math.abs(k - 0.35) * 1.5);
      if (a > beamA) { beamA = a; active = P.root; }
      this.U.uCraters.value[i % 9].set(ud.base.x, ud.base.z, sstep(0.45, 0.6, k) * 0.5);
      const since = (k - 0.4) * 0.5;
      if (since > 0 && since < impact) { impact = since; impactAt = ud.base; }

      // face the camera, keeping a slight angle so the cardboard edge reads
      const yaw = Math.atan2(cam.position.x - P.root.position.x, cam.position.z - P.root.position.z);
      P.yaw.rotation.y = yaw * 0.82 + 0.08;

      // pose
      const ph = ud.ph, A = P.parts.armA, B = P.parts.armB, Hd = P.parts.head;
      const cyc = ((tq / 3.2) + ph) % 1;
      const ease = (x) => x * x * (3 - 2 * x);
      const wind = ease(clamp(cyc / 0.3)), strike = 1 - Math.pow(1 - clamp((cyc - 0.3) / 0.07), 3), rel = ease(clamp((cyc - 0.62) / 0.3));
      const att = fight * (wind * 0.4 + strike * 0.6) * (1 - rel);
      const lunge = fight * strike * (1 - rel);
      const fxOn = fight * sentOn * (cyc > 0.34 && cyc < 0.62 ? 1 : 0);
      const hitBack = fight * Math.max(0, Math.sin(((tq * 0.43 + ph * 3) % 1) * Math.PI * 6)) * (((tq * 0.43 + ph * 3) % 1) < 0.17 ? 1 : 0);
      const side = Math.sign(P.root.position.x - H.x || 1);
      const breathe = Math.sin(tq * 1.6 + ph * 6);
      // weight shift + breathing at rest; in the fight they surge forward on the strike and get rocked by hits
      P.body.position.set(Math.sin(tq * 0.7 + ph * 5) * 0.03 - lunge * 0.12 * side, Math.max(0, breathe) * 0.008 + lunge * 0.05, -lunge * 0.25 + hitBack * 0.18);
      P.body.rotation.z = Math.sin(tq * 0.7 + ph * 5) * 0.02 - att * 0.07 * side + hitBack * 0.06 * side;
      P.body.scale.set(1, 1 + breathe * 0.006, 1);
      P.hinge.rotation.x += -lunge * 0.08 + hitBack * 0.1;   // leans into the blow, rocks back when hit
      if (Hd) Hd.g.rotation.z = Math.sin(tq * 0.9 + ph * 5) * 0.06 - att * 0.08 + hitBack * 0.1;
      if (A) A.g.rotation.z = -(0.06 + Math.sin(tq * 1.0 + ph * 4) * 0.05) - att * (P.id === 'steve' || P.id === 'thor' ? -0.7 : 0.95);
      if (B) B.g.rotation.z = (0.06 + Math.sin(tq * 1.05 + ph * 3) * 0.05) + att * 0.75;
      P.yaw.rotation.y += (P.id === 'mystique' ? Math.PI * sstep(0.36, 0.46, cyc) * (1 - sstep(0.5, 0.6, cyc)) * fight : 0);
      P.root.position.x = ud.base.x + (P.id === 'nightcrawler' && fxOn ? -1.6 : 0);
      if (P.id === 'antman') P.body.scale.multiplyScalar(1 - 0.82 * fight * sstep(0.34, 0.4, cyc) * (1 - sstep(0.56, 0.62, cyc)));
      P.set('uSelf', 0.42 + (this.boltLight.intensity > 1 ? 0.15 : 0));

      // powers
      const F = P.F; if (!F) return;
      const on = fxOn * (0.75 + 0.25 * hash(fr + i));
      P.fxWorld(tmp);
      const s = this.sentinels[i % Math.max(1, this.sentinels.length)];
      if (s) tgt.copy(s.position).add(new THREE.Vector3((hash(i) - 0.5) * 4, s.userData.sd.h * (0.45 + hash(i + 3) * 0.3), 0)); else tgt.copy(tmp).add(new THREE.Vector3(0, 10, -30));
      const fk = clamp((cyc - 0.34) / 0.28);
      F.glow.visible = on > 0.01; F.glow.material.opacity = on; F.glow.position.copy(tmp); F.glow.scale.setScalar(0.5 + on * 0.5);
      F.light.position.copy(tmp); F.light.intensity = on * 14;
      F.hit.visible = false;
      if (F.beam) {
        const flick = F.type === 'lightning' ? (hash(fr * 7 + i) > 0.3 ? 1 : 0.2) : 1;
        F.beam.visible = on > 0.01; F.beam.material.uniforms.uA.value = on * flick;
        F.beam.position.copy(tmp).add(tgt).multiplyScalar(0.5);
        F.beam.scale.set(F.type === 'optic' ? 0.22 : 0.35, tmp.distanceTo(tgt), 1);
        F.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tgt.clone().sub(tmp).normalize());
        F.hit.visible = on > 0.01; F.hit.material.opacity = on; F.hit.position.copy(tgt); F.hit.scale.setScalar(3 + on * 3);
      }
      if (F.rings) F.rings.forEach((r, j) => { const rk = (fk + j / 3) % 1; r.visible = on > 0.01; r.position.copy(tmp); r.scale.setScalar(0.3 + rk * (F.type === 'magnet' ? 4 : 2.4)); r.material.opacity = on * (1 - rk) * 0.9; });
      if (F.card) { F.card.visible = on > 0.01; F.card.position.lerpVectors(tmp, tgt, fk); F.card.scale.setScalar(0.35 + fk * 1.2); F.card.material.opacity = on; F.hit.visible = fk > 0.9 && on > 0.01; F.hit.position.copy(tgt); F.hit.scale.setScalar(6); F.hit.material.opacity = on; }
      if (F.spark) { F.spark.visible = on > 0.01; F.spark.position.copy(tmp); F.spark.scale.setScalar((0.4 + hash(fr + i * 5)) * 0.9); F.spark.material.opacity = on; }
      if (F.puffs) {
        const edge = (c0) => { const d = Math.abs(cyc - c0); return d < 0.06 ? 1 - d / 0.06 : 0; };
        [[0.34, 0], [0.62, -1.6]].forEach(([c0, dx], j) => { const e = edge(c0) * fight; const pf = F.puffs[j]; pf.visible = e > 0.01; pf.position.set(ud.base.x + dx, 1.0, ud.base.z + 0.3); pf.scale.setScalar(1.6 + (1 - e) * 1.4); pf.material.opacity = e * 0.85; });
        F.glow.visible = false; F.light.intensity = 0;
      }
    });
    return { beamA, active, impact, impactAt };
  }

  buildSmoke() {
    // atmospheric layering: drifting smoke banks at every depth, so no ground line, horizon or plate edge shows a seam
    this.smokeMat = (seed, dense) => new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, uA: { value: 1 }, uSeed: { value: seed }, uFlash: { value: 0 }, uDense: { value: dense }, uCol: { value: new THREE.Color(0.05, 0.075, 0.065) } },
      transparent: true, depthWrite: false, fog: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime, uA, uSeed, uFlash, uDense; uniform vec3 uCol; varying vec2 vUv; ${GLSL_NOISE}
        void main(){
          vec2 p = vec2(vUv.x*3., vUv.y*1.2) + vec2(uTime*.025 + uSeed*3.7, -uTime*.012);
          float n = fbm(p + fbm(p*1.7 + uSeed)*1.1);
          float shape = smoothstep(0., .22, vUv.x) * smoothstep(1., .78, vUv.x) * smoothstep(1., .25, vUv.y) * smoothstep(0., .04, vUv.y);
          float a = smoothstep(.32 - uDense*.12, .78, n) * shape;
          vec3 c = uCol * (.7 + n*.9) + vec3(.55,.7,.8) * uFlash * n * .5;
          gl_FragColor = vec4(c, a * uA * (.55 + uDense*.35)); }`,
    });
    const r = rng(77), add = (w, h, x, z, seed, dense, ro) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, h / 2 - h * 0.05, 0), this.smokeMat(seed, dense));
      m.position.set(x, 0, z); m.renderOrder = ro; this.scene.add(m); this.smokeLayers.push(m); return m;
    };
    this.smokeLayers = []; this.footSmoke = [];
    // around each Sentinel's legs: a bank behind, two in front at different depths, plus rubble
    for (const s of this.sentinels) {
      const { sd } = s.userData;
      for (const [dz, w, h, dn] of [[-3, 1.6, 0.32, 0.6], [2.5, 1.3, 0.22, 0.9], [5, 1.8, 0.16, 0.7]]) {
        const m = add(sd.h * w, sd.h * h, s.position.x + (r() - 0.5) * 3, s.position.z + dz, r() * 10, dn, 2);
        this.footSmoke.push(m);
      }
    }
    // mid-field and horizon banks
    for (let i = 0; i < 18; i++) { const a = (r() - 0.5) * 2.4, R = 18 + r() * 120; add(25 + r() * 40, 3 + r() * 6, H.x + Math.sin(a) * R, H.z - 10 - Math.cos(a) * R, r() * 10, 0.15 + r() * 0.3, 1); }
    for (let i = 0; i < 18; i++) { const a = (i / 17 - 0.5) * 2.8, R = 200 + r() * 160; add(150 + r() * 80, 45 + r() * 40, H.x + Math.sin(a) * R, H.z - Math.cos(a) * R, r() * 10, 0.8, -3); }
    // low foreground wisps right at the heroes' feet
    for (let i = 0; i < 6; i++) add(5 + r() * 4, 0.9 + r() * 0.6, H.x + (r() - 0.5) * 12, H.z + 1.5 - r() * 6, r() * 10, 0.3, 3);
    // the fight itself: churned-up battle dust rolling between and behind the heroes, low drifts in front of their boots
    this.warSmoke = [];
    const war = (m) => { m.material.uniforms.uCol.value.setRGB(0.26, 0.24, 0.2); this.warSmoke.push(m); };
    for (let i = 0; i < 14; i++) war(add(16 + r() * 18, 5 + r() * 7, H.x + (r() - 0.5) * 50, H.z - 4 - r() * 14, r() * 10, 0.75, 1));
    for (let i = 0; i < 8; i++) war(add(7 + r() * 7, 1.3 + r() * 1.6, H.x + (r() - 0.5) * 30, H.z + 1 + r() * 5, r() * 10, 0.6, 3));
  }

  buildStorm() {
    // living sky: forked lightning striking the horizon (and lighting the clouds), black smoke columns rising off the wreckage
    this.storm = new THREE.Group(); this.scene.add(this.storm);
    this.bolts = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { uA: { value: 0 }, uSeed: { value: i * 7.3 }, uTime: this.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `uniform float uA, uSeed; varying vec2 vUv; ${GLSL_NOISE}
          float path(float y, float s){ return .5 + (fbm(vec2(y*3., s))-.5)*.55 + (vnoise(vec2(y*22., s+4.))-.5)*.08; }
          void main(){ float y = vUv.y;
            float d = abs(vUv.x - path(y, uSeed));
            float core = exp(-d*900.) + exp(-d*90.)*.35;
            // a fork splitting off two thirds of the way down
            float fy = smoothstep(.62, .58, y);
            float d2 = abs(vUv.x - (path(y, uSeed) + (.62 - y)*.6*(fbm(vec2(y*4., uSeed+9.))+.2)));
            core += (exp(-d2*1100.) + exp(-d2*120.)*.25) * fy * smoothstep(.0, .25, y);
            float glow = exp(-d*12.)*.12;
            gl_FragColor = vec4(vec3(.75,.85,1.)*(core*2.5 + glow)*uA, 1.); }`,
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(140, 340), mat);
      m.visible = false; this.storm.add(m);
      this.bolts.push({ m, mat, next: 2 + i * 3.1, until: 0 });
    }
    // smoke columns
    this.colMat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: 1 }, uTime: this.uTime }, transparent: true, depthWrite: false, fog: false,
      vertexShader: `attribute float seed; varying vec2 vUv; varying float vS; void main(){ vUv = uv; vS = seed; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uA, uTime; varying vec2 vUv; varying float vS; ${GLSL_NOISE}
        void main(){ float y = vUv.y;
          float w = mix(.12, .45, pow(y, 1.4));                                  // plume widens as it rises
          float bend = (fbm(vec2(y*2., vS*7.)) - .5)*.5*y + y*y*.25*(vS-.5);
          vec2 p = vec2((vUv.x - .5 - bend)/w, y*4. - uTime*.12*(.6+vS));
          float s = fbm(p*1.5 + fbm(p*2. + vS*20.)*1.2);
          float a = smoothstep(1., .2, abs(vUv.x - .5 - bend)/w) * smoothstep(.25, .75, s) * smoothstep(1., .55, y) * smoothstep(.0, .06, y);
          vec3 c = mix(vec3(.01,.012,.012), vec3(.06,.07,.065), s) + vec3(.5,.18,.04)*smoothstep(.12, .0, y)*.6; // fire glow at the base
          gl_FragColor = vec4(c, a*uA*.9); }`,
    });
    const r = rng(19);
    for (let i = 0; i < 7; i++) {
      const g = new THREE.PlaneGeometry(70 + r() * 40, 160 + r() * 80); g.translate(0, g.parameters.height / 2, 0);
      g.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(r()), 1));
      const m = new THREE.Mesh(g, this.colMat);
      const a = (i / 6 - 0.5) * 2.0 + (r() - 0.5) * 0.2, R = 260 + r() * 140;
      m.position.set(H.x + Math.sin(a) * R, -6, H.z - Math.cos(a) * R);
      m.renderOrder = -4; this.storm.add(m);
    }
  }

  buildDoomWorld() {
    // Doom inside the world: a giant plate behind the far edge of the real 3D board, revealed out of the black,
    // a turning Latverian sigil behind his head, smoke banks between him and the board, embers rising.
    const W = this.doomW = new THREE.Group(); this.scene.add(W);
    const HH = 600, crop = 0.72, WW = HH * (1728 / 3072) / crop;
    this.dwMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex('/art/web/doomchess.jpg') }, uDepth: { value: tex('/art/web/doomchess_d.png', { srgb: false }) }, uRv: { value: 0 }, uDim: { value: 0 }, uTime: this.uTime },
      transparent: true, depthWrite: false,
      vertexShader: `uniform sampler2D uDepth; varying vec2 vUv, tUv; void main(){ vUv = uv; tUv = vec2(uv.x, ${(1 - crop).toFixed(2)} + uv.y*${crop.toFixed(2)});
        vec3 p = position; p.z += textureLod(uDepth, tUv, 3.).r * 60.; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uRv, uDim, uTime; varying vec2 vUv, tUv; ${GLSL_NOISE}
        void main(){ vec3 c = max(texture2D(uMap, tUv).rgb, 0.);
          float l = dot(c, vec3(.2126,.7152,.0722));
          // revealed from the black: the brightest metal catches first, the shadows last
          float th = 1.05 - uRv*1.35 + (fbm(vUv*6. + uTime*.05) - .5)*.25;
          float m = smoothstep(th, th + .22, l + uRv*.35);
          c *= m * (.25 + .75*uRv);
          c += vec3(.15,.55,.3)*smoothstep(.25,.6,c.g - c.r)*(.3+.15*sin(uTime*2.))*.5*uRv;
          c *= 1. - uDim;
          float e = smoothstep(0., .16, vUv.x)*smoothstep(1., .84, vUv.x)*smoothstep(0., .3, vUv.y)*smoothstep(1., .94, vUv.y);
          gl_FragColor = vec4(c, e * smoothstep(0., .08, uRv)); }`,
    });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(WW, HH, 160, 220), this.dwMat);
    plate.position.set(0, HH / 2 - 40, -380); plate.renderOrder = -2;
    W.add(plate); this.doomPlate = plate;
    // sigil: concentric rune rings turning behind his head
    this.sigMat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0 }, uTime: this.uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uA, uTime; varying vec2 vUv; ${GLSL_NOISE}
        float ring(float r, float R, float w){ return exp(-abs(r-R)*w); }
        void main(){ vec2 p = vUv - .5; float r = length(p), a = atan(p.y, p.x);
          float a1 = a + uTime*.05, a2 = a - uTime*.08;
          float c = ring(r, .46, 220.) + ring(r, .43, 400.)*.6 + ring(r, .33, 260.) + ring(r, .2, 300.)*.7;
          float runes = step(.5, hash12(vec2(floor(a1*28./6.2832), 3.))) * step(abs(r-.395), .022) * step(.25, fract(a1*28./6.2832)) * step(fract(a1*28./6.2832), .75);
          float ticks = step(.82, fract(a2*72./6.2832)) * step(abs(r-.265), .03);
          float spokes = smoothstep(.012, .0, abs(fract(a1*6./6.2832 + .5) - .5)*r) * step(.2, r) * step(r, .33);
          float v = c + runes*.8 + ticks*.7 + spokes*.35;
          v *= .75 + .25*sin(uTime*1.7 + r*20.);
          gl_FragColor = vec4(vec3(.3,1.,.55)*v*uA*.55, 1.); }`,
    });
    const sig = (this.sigil = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), this.sigMat));
    sig.position.set(0, 470, -660); sig.scale.setScalar(1.35); sig.renderOrder = -3; W.add(sig);
    // Latverian heraldry engraved in light behind him: the mask, a laurel of runes, his name around the ring, god-rays
    const herald = document.createElement('canvas'); herald.width = herald.height = 2048;
    { const x = herald.getContext('2d'), C = 1024; x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
      for (const [r, w] of [[980, 6], [940, 2], [700, 4], [670, 1.5], [420, 3]]) { x.lineWidth = w; x.beginPath(); x.arc(C, C, r, 0, 7); x.stroke(); }
      x.font = '64px "Cinzel", "Times New Roman", serif'; x.textAlign = 'center';
      const txt = ' VICTOR · VON · DOOM · LATVERIA · DOOMSDAY · ANNO · MMXXVI ·'.split('');
      txt.forEach((ch, i) => { const a = (i / txt.length) * Math.PI * 2; x.save(); x.translate(C + Math.sin(a) * 840, C - Math.cos(a) * 840); x.rotate(a); x.fillText(ch, 0, 22); x.restore(); });
      for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2, r1 = 700, r2 = i % 4 ? 760 : 800; x.lineWidth = i % 4 ? 2 : 5; x.beginPath(); x.moveTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1); x.lineTo(C + Math.cos(a) * r2, C + Math.sin(a) * r2); x.stroke(); }
      // laurel of leaf marks inside the ring
      for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; x.save(); x.translate(C + Math.cos(a) * 560, C + Math.sin(a) * 560); x.rotate(a + 0.6); x.beginPath(); x.ellipse(0, 0, 46, 14, 0, 0, 7); x.lineWidth = 3; x.stroke(); x.restore(); }
      // the mask: cowl, faceplate, eye slits, nose ridge, mouth grille
      x.lineWidth = 7; x.beginPath(); x.moveTo(C - 300, C + 380); x.bezierCurveTo(C - 360, C - 200, C - 220, C - 420, C, C - 430); x.bezierCurveTo(C + 220, C - 420, C + 360, C - 200, C + 300, C + 380); x.stroke();
      x.lineWidth = 6; x.beginPath(); x.moveTo(C - 170, C - 230); x.lineTo(C + 170, C - 230); x.lineTo(C + 185, C + 60); x.quadraticCurveTo(C + 150, C + 250, C, C + 300); x.quadraticCurveTo(C - 150, C + 250, C - 185, C + 60); x.closePath(); x.stroke();
      x.fillRect(C - 140, C - 105, 105, 22); x.fillRect(C + 35, C - 105, 105, 22);
      x.lineWidth = 5; x.beginPath(); x.moveTo(C, C - 225); x.lineTo(C, C + 40); x.stroke();
      for (let i = 0; i < 6; i++) { x.fillRect(C - 95 + i * 34, C + 120, 12, 90); }
      x.lineWidth = 4; x.beginPath(); x.moveTo(C - 185, C + 60); x.lineTo(C - 120, C + 20); x.moveTo(C + 185, C + 60); x.lineTo(C + 120, C + 20); x.stroke(); }
    const htx = new THREE.CanvasTexture(herald); htx.anisotropy = 8;
    this.motifMat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0 }, uTime: this.uTime, uMap: { value: htx } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uA, uTime; uniform sampler2D uMap; varying vec2 vUv; ${GLSL_NOISE}
        void main(){ vec2 p = vUv - .5; float r = length(p), a = atan(p.y, p.x);
          float ink = texture2D(uMap, vUv).a;
          float shimmer = .6 + .4*smoothstep(.3, .7, fbm(vec2(a*3., r*8. - uTime*.15)));
          float rays = pow(abs(sin(a*14. + uTime*.03)), 24.) * exp(-r*3.2) * .55 + pow(abs(sin(a*5. - uTime*.02)), 8.) * exp(-r*2.5) * .25;
          float halo = exp(-r*5.5) * .9;
          vec3 c = vec3(.3,1.,.55) * (ink * shimmer * .55 + rays) + vec3(.55,1.,.7) * halo * .5 + vec3(1.,.8,.4) * ink * smoothstep(.45, .48, r) * .15;
          gl_FragColor = vec4(c * uA * smoothstep(.5, .35, r), 1.); }`,
    });
    const motif = new THREE.Mesh(new THREE.PlaneGeometry(1300, 1300), this.motifMat);
    motif.position.set(0, 480, -760); motif.renderOrder = -4; W.add(motif);
    // smoke banks between the board and Doom
    this.bankMat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0 }, uTime: this.uTime }, transparent: true, depthWrite: false,
      vertexShader: `varying vec2 vUv; varying float vS; attribute float seed; void main(){ vUv = uv; vS = seed; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uA, uTime; varying vec2 vUv; varying float vS; ${GLSL_NOISE}
        void main(){ vec2 p = vUv*vec2(3.,1.) + vec2(uTime*.02*(vS+.5), -uTime*.03) + vS*9.;
          float s = fbm(p*1.6 + fbm(p*1.1 - uTime*.03)*1.4);
          float a = smoothstep(.4, .85, s) * smoothstep(0., .35, vUv.y) * smoothstep(1., .45, vUv.y) * smoothstep(0., .2, vUv.x) * smoothstep(1., .8, vUv.x);
          vec3 c = mix(vec3(.02,.05,.035), vec3(.12,.3,.2), s);
          gl_FragColor = vec4(c, a*uA*.75); }`,
    });
    const bg = new THREE.PlaneGeometry(760, 260);
    [[-200, 40, 0.1], [-260, 70, 0.5], [-320, 30, 0.8], [-180, 10, 0.3]].forEach(([z, y, sd]) => {
      const g = bg.clone(); g.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(sd), 1));
      const m = new THREE.Mesh(g, this.bankMat); m.position.set((sd - 0.5) * 120, y + 80, z); m.renderOrder = 2; W.add(m);
    });
    // embers drifting up around him
    const r = rng(77), N = 700, pos = new Float32Array(N * 3), sd = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos.set([(r() - 0.5) * 600, r() * 520, -180 - r() * 220], i * 3); sd[i] = r(); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); eg.setAttribute('seed', new THREE.BufferAttribute(sd, 1));
    this.emberMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, uA: { value: 0 }, map: { value: glowSprite(64) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float seed; uniform float uTime; varying float vA, vS;
        void main(){ vec3 p = position; p.y = mod(position.y + uTime*(8.+seed*22.), 520.); p.x += sin(uTime*.5 + seed*40.)*12.; vS = seed;
          vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; gl_PointSize = (2. + seed*5.)*(500./-mv.z);
          vA = (.4 + .6*sin(uTime*3. + seed*50.)) * smoothstep(0., 60., p.y) * smoothstep(520., 380., p.y); }`,
      fragmentShader: `uniform sampler2D map; uniform float uA; varying float vA, vS; void main(){ vec3 c = mix(vec3(.35,1.,.55), vec3(1.,.75,.35), step(.8, vS)); gl_FragColor = vec4(c*texture2D(map, gl_PointCoord).a*vA*uA, 1.); }`,
    });
    const em = new THREE.Points(eg, this.emberMat); em.frustumCulled = false; W.add(em);
    // his green light falls across the far side of the board
    this.dwLight = new THREE.PointLight(0x4dff8a, 0, 700, 1.2); this.dwLight.position.set(0, 120, -260); W.add(this.dwLight);
    W.visible = false;
  }

  async buildDoomFigure() {
    // Doom enthroned: a lit 2.5D statue that rises out of the black behind the board. As the board sinks into darkness
    // his throne base materialises from rolling green ground-mist. Staging is a lighting move: two green eyes open,
    // a green rim traces throne and cowl, then a cold key slides down through drifting smoke (the key follows the cursor).
    const IMG_W = 1516, IMG_H = 1717, PX = 0.37;
    const PW = IMG_W * PX, PH = IMG_H * PX;
    const uni = {
      uMap: { value: tex('/art/doom/doom_statue.webp') }, uAux: { value: tex('/art/doom/doom_statue_aux.png', { srgb: false }) },
      uRv: { value: 0 }, uDim: { value: 0 }, uBase: { value: 0 }, uTime: this.uTime, uTexel: { value: new THREE.Vector2(1 / IMG_W, 1 / IMG_H) },
      uMouse: { value: new THREE.Vector2() },
    };
    const vert = `uniform sampler2D uAux; varying vec2 vUv;
      void main(){ vUv = uv; vec3 p = position; p.z += textureLod(uAux, uv, 2.).g * 40.;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
    const frag = `uniform sampler2D uMap, uAux; uniform float uRv, uDim, uBase, uTime; uniform vec2 uTexel, uMouse; varying vec2 vUv;
      ${GLSL_NOISE}
      float A(vec2 o){ return texture2D(uMap, vUv + o*uTexel).a; }
      void main(){
        vec4 c = texture2D(uMap, vUv); vec3 aux = texture2D(uAux, vUv).rgb;
        float a = c.a * mix(smoothstep(.36, .5, vUv.y), 1., uBase);      // the base only exists once the board is gone
        if (a < 0.01) discard;
        vec2 t = uTexel * 3.;
        float hx = texture2D(uAux, vUv + vec2(t.x,0.)).g - texture2D(uAux, vUv - vec2(t.x,0.)).g;
        float hy = texture2D(uAux, vUv + vec2(0.,t.y)).g - texture2D(uAux, vUv - vec2(0.,t.y)).g;
        vec3 N = normalize(vec3(-hx*5., -hy*5., 1.));
        float lum = dot(c.rgb, vec3(.2126,.7152,.0722));
        float eyes = smoothstep(.0, .18, uRv), rimOn = smoothstep(.12, .42, uRv), key = smoothstep(.3, 1., uRv);
        // the cold key slides down from the throne's crown through drifting smoke
        float edge = 1.1 - key * 1.3;
        float n = fbm(vUv*vec2(5.,8.) + vec2(0., uTime*.06));
        float lit = smoothstep(edge - .02, edge + .18, vUv.y + (n - .5)*.22);
        vec3 L = normalize(vec3(-.35 + uMouse.x*.8 + .06*sin(uTime*.23), .6 + uMouse.y*.45, .65));
        float dif = max(dot(N, L), 0.);
        float spec = pow(max(dot(reflect(-L, N), vec3(0.,0.,1.)), 0.), 20.) * smoothstep(.2, .6, lum);
        // grade: stone falls to green-black, steel stays cold silver
        vec3 base = mix(c.rgb * vec3(.62,.8,.72), c.rgb * vec3(.9,.97,1.05), smoothstep(.25, .6, lum));
        vec3 col = base * (.14 + 1.1*dif) + vec3(.75,.88,1.)*spec*.95;
        // gold inlay on the throne answers with a warm glint that travels across it
        float gold = smoothstep(.05, .16, c.r - c.b) * smoothstep(.25, .55, lum) * step(.62, vUv.y);
        float sweep = smoothstep(.06, 0., abs(fract(uTime*.07) * 2.2 - .6 - (vUv.x + vUv.y*.6)));
        col += vec3(1., .72, .32) * gold * (spec*1.6 + .18 + sweep*1.2);
        // pools of shadow: the crown of the throne and his mask brightest, the base and flanks sink away
        float fall = mix(.32, 1., smoothstep(.0, .55, vUv.y)) * mix(.5, 1., smoothstep(0., .32, vUv.x)*smoothstep(1., .68, vUv.x));
        vec3 o = col * lit * fall * (.15 + .85*key);
        // the stained glass in the plinth burns green and throws it up the greaves and stone
        float flick = .85 + .15*sin(uTime*7.3)*sin(uTime*3.1 + 1.);
        o += c.rgb * vec3(.4, 1.6, .7) * aux.b * 2.6 * flick * rimOn;
        o += c.rgb * vec3(.04, .5, .2) * pow(smoothstep(.55, .12, vUv.y), 1.6) * smoothstep(.06, .2, vUv.y) * flick * rimOn * uBase;
        // a ghost of him in the black before the light arrives
        o += c.rgb * .05 * rimOn * (1. - lit);
        // green rim around throne and cowl
        float ab = (A(vec2(7.,0.)) + A(vec2(-7.,0.)) + A(vec2(0.,7.)) + A(vec2(0.,-7.)) + A(vec2(5.,5.)) + A(vec2(-5.,5.)) + A(vec2(5.,-5.)) + A(vec2(-5.,-5.)))/8.;
        float rim = clamp((c.a - ab) * 3., 0., 1.) * smoothstep(.3, .75, vUv.y);
        o += vec3(.22, 1., .48) * rim * rimOn * (.9 + .25*sin(uTime*1.7));
        // the eyes open first and keep burning
        o += vec3(.35, 1., .5) * aux.r * eyes * (3.4 + .7*sin(uTime*2.3));
        // smoke drifts in front of him, swallowing the light in passing
        float sm = smoothstep(.5, .85, fbm(vUv*vec2(2.2, 3.2) + vec2(uTime*.025, -uTime*.04)));
        o *= 1. - sm * .45 * (1. - smoothstep(.75, .95, vUv.y));
        o *= 1. - uDim*.4;
        gl_FragColor = vec4(o, a);
      }`;
    const body = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: true });
    const cy = 277;   // plinth foot just below the ground line: the board's far edge sits in front of it
    const fig = new THREE.Group(); fig.position.set(25, cy, -300);
    const mb = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH, 150, 170), body); mb.renderOrder = 9; mb.frustumCulled = false;
    fig.add(mb); this.doomW.add(fig);
    const footY = cy - PH / 2 + 40, headY = cy + PH / 2 - 380 * PX;

    // the void behind him: domain-warped smoke, lit from behind the throne, god-rays fanning out, a slow green storm
    this.voidMat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0 }, uCov: { value: 0 }, uTime: this.uTime, uSrc: { value: new THREE.Vector2(25, headY + 120) }, uMouse: uni.uMouse },
      // premultiplied: glows over the board while it is still there, then fully covers it as he takes the stage
      transparent: true, depthWrite: false, depthTest: false, fog: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uA, uCov, uTime; uniform vec2 uSrc, uMouse; varying vec3 vW; ${GLSL_NOISE}
        void main(){
          vec2 q = (vW.xy - uSrc) / 900.; float r = length(q), ang = atan(q.y, q.x);
          vec2 p = q*2.2 + vec2(0., -uTime*.018);
          vec2 w = vec2(fbm(p*1.3 + uTime*.02), fbm(p*1.3 + 7.1 - uTime*.015));
          float smoke = fbm(p*1.6 + w*1.6);
          float smoke2 = fbm(p*4. - w*2. + uTime*.03);
          float dens = smoothstep(.3, .85, smoke) * (.6 + .4*smoke2);
          float rays = pow(fbm(vec2(ang*7. + uMouse.x*.15, uTime*.04)), 3.) * 2.2 + pow(abs(sin(ang*11. + uTime*.03)), 30.) * .5;
          rays *= exp(-r*1.5) * smoothstep(-.6, .4, q.y + .3);
          float halo = exp(-r*3.2);
          float storm = pow(max(0., sin(uTime*.61) * sin(uTime*1.73 + 1.3) * sin(uTime*.37 + 2.)), 6.) * 6.;
          vec3 c = vec3(.012, .03, .022) * (.4 + dens*1.6);
          c += vec3(.16, .75, .4) * rays * (.25 + dens) * .55;
          c += vec3(.25, .9, .5) * halo * .18 * (.6 + dens);
          c += vec3(.4, 1., .65) * storm * dens * smoothstep(-.2, .6, q.y) * .22;
          // the floor: a dark slab of mist the throne stands on
          float floorY = smoothstep(.06, -.36, q.y + .62);
          c = mix(c, vec3(.006, .018, .012) * (1. + dens), floorY * .7 * uCov);
          c *= smoothstep(1.7, .35, length(q*vec2(.75, 1.)));
          // the board stays as a faint ghost at his feet: the floor zone is only partly covered
          gl_FragColor = vec4(c * uA, uCov * (1. - .72 * smoothstep(-.36, -.56, q.y))); }`,
    });
    const vd = new THREE.Mesh(new THREE.PlaneGeometry(5200, 3200), this.voidMat);
    vd.position.set(25, 300, -700); vd.renderOrder = -6; this.doomW.add(vd);

    // a green pool of light from the plinth glass, spilling across the floor
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowSprite(128, 'rgba(90,255,150,1)', 'rgba(90,255,150,0)'), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 }));
    pool.scale.set(PW * 1.5, 220, 1); pool.position.set(25, footY + 60, -310); pool.renderOrder = 8; this.doomW.add(pool); this.pool = pool;

    // ground mist that rolls across his plinth, drawn over the figure
    this.mistMat = new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0 }, uTime: this.uTime }, transparent: true, depthWrite: false, depthTest: false, fog: false,
      vertexShader: `varying vec2 vUv; varying float vS; attribute float seed; void main(){ vUv = uv; vS = seed; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uA, uTime; varying vec2 vUv; varying float vS; ${GLSL_NOISE}
        void main(){ vec2 p = vUv*vec2(4., 1.2) + vec2(uTime*.03*(vS+.4)*(vS > .5 ? 1. : -1.), 0.) + vS*13.;
          float s = fbm(p*1.4 + fbm(p*1.1 + uTime*.04)*1.5);
          float a = smoothstep(.35, .8, s) * smoothstep(0., .3, vUv.y) * smoothstep(1., .35, vUv.y) * smoothstep(0., .25, vUv.x) * smoothstep(1., .75, vUv.x);
          vec3 c = mix(vec3(.01,.03,.02), vec3(.09,.32,.18), s * smoothstep(1., .2, vUv.y));
          gl_FragColor = vec4(c, a * uA * .85); }`,
    });
    const mg = new THREE.PlaneGeometry(1500, 300);
    [[footY + 40, -240, 0.15], [footY + 10, -200, 0.62], [footY - 30, -160, 0.85]].forEach(([y, z, sd], i) => {
      const g = mg.clone(); g.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(sd), 1));
      const m = new THREE.Mesh(g, this.mistMat); m.position.set(25 + (sd - .5) * 160, y, z); m.renderOrder = 10 + i; m.frustumCulled = false; this.doomW.add(m);
    });
    this.figU = uni; this.fig = fig; this.figInfo = { footY, headY };
    this.buildWitches();
    this.doomPlate.visible = false;
    this.sigil.position.set(25, headY + 150, -680);
  }

  buildWitches() {
    // Latverian witches standing in the smoke behind the throne: dark shapes that only take light at the rim and mask.
    // The middle witch from the reference is pushed violet and sits closest, lit in purple.
    const W = [
      { id: 'witch_purple', asp: 629 / 1140, x: -300, z: -500, h: 660, rim: [0.72, 0.35, 1.0], key: 1.0, ph: 0.0 },
      { id: 'witch_brown', asp: 634 / 1116, x: 330, z: -520, h: 650, rim: [0.35, 1.0, 0.55], key: 0.7, ph: 2.1 },
      { id: 'witch_green', asp: 593 / 1149, x: -505, z: -620, h: 640, rim: [0.35, 1.0, 0.55], key: 0.55, ph: 4.2 },
    ];
    this.witchU = { uA: { value: 0 }, uTime: this.uTime };
    for (const w of W) {
      const t = tex(`/art/witches/${w.id}.webp`);
      const m = new THREE.ShaderMaterial({
        uniforms: { ...this.witchU, uMap: { value: t }, uRim: { value: new THREE.Color(...w.rim) }, uKey: { value: w.key }, uPh: { value: w.ph } },
        transparent: true, depthWrite: false, fog: false,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `uniform sampler2D uMap; uniform float uA, uTime, uKey, uPh; uniform vec3 uRim; varying vec2 vUv; ${GLSL_NOISE}
          float A(vec2 o){ return texture2D(uMap, vUv + o).a; }
          void main(){
            vec4 c = texture2D(uMap, vUv); if (c.a < .02) discard;
            float l = dot(c.rgb, vec3(.2126,.7152,.0722));
            // they stay in shadow: light falls from above onto hood and mask, the robes sink into the mist
            float top = smoothstep(.35, .95, vUv.y);
            vec3 o = c.rgb * (.1 + .7 * top * top * uKey);
            float mask = smoothstep(.45, .8, l) * step(.72, vUv.y);           // the metal masks catch the light
            o += c.rgb * mask * 1.1 * uKey;
            float e = .006, ab = (A(vec2(e,0.)) + A(vec2(-e,0.)) + A(vec2(0.,e)) + A(vec2(0.,-e)))*.25;
            o += uRim * .55 * clamp((c.a - ab) * 4., 0., 1.) * (.5 + .5*top) * (.8 + .2*sin(uTime*1.3 + uPh));
            o += uRim * .05 * top;
            // drifting smoke passes in front of them
            float sm = smoothstep(.45, .85, fbm(vUv*vec2(2.,3.) + vec2(uTime*.02 + uPh, -uTime*.035)));
            o *= 1. - sm * .65;
            o *= mix(.35, 1., smoothstep(.2, .7, vUv.y));   // robes sink into the dark
            float a = c.a * smoothstep(.05, .45, vUv.y) * uA * (1. - sm * .25);
            gl_FragColor = vec4(o, a); }`,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w.h * w.asp, w.h), m);
      mesh.position.set(w.x, w.h / 2 - 110, w.z); mesh.renderOrder = 5; mesh.frustumCulled = false;
      this.doomW.add(mesh);
    }
  }

  async loadDoomModel() {
    // the Victor von Doom model (Little Cammie, CC-BY 4.0) standing behind the board, waist hidden by the ground, hand closing on the king
    let gltf; try { gltf = await new GLTFLoader().loadAsync('/models/doom_hd.glb'); } catch (e) { return; }
    const D = (this.doom3 = gltf.scene);
    this.doomU = { uRv: { value: 0 }, uDim: { value: 0 }, uTime: this.uTime };
    D.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false; o.castShadow = false;
      const m = o.material;
      m.envMap = this.env; m.envMapIntensity = 0.35;

      if (m.map) m.map.anisotropy = 8;
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, this.doomU);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform float uRv, uDim, uTime;\n${GLSL_NOISE}`)
          .replace('#include <dithering_fragment>', `#include <dithering_fragment>
            // emerges out of the black: a smoky dissolve climbing from the board up to the crown, with a burning green edge
            float n = fbm(vWP.xy * .012 + vec2(0., uTime * .03)) * .55 + fbm(vWP.xz * .03) * .2;
            float h = clamp((vWP.y + 60.) / 640., 0., 1.);
            float th = uRv * 1.55 - (1. - h) * .55;   // crown first: his face is the first thing out of the dark
            float m = smoothstep(n - .06, n + .06, th);
            float edge = smoothstep(.035, .0, abs(th - n)) * step(.02, uRv) * (1. - step(.999, uRv));
            vec3 V = normalize(vViewPosition);
            float fr = pow(1. - abs(dot(normalize(normal), V)), 2.5);
            gl_FragColor.rgb += diffuseColor.rgb * .035;   // never crushes to black
            gl_FragColor.rgb += vec3(.25, 1., .5) * fr * .12 * m;
            gl_FragColor.rgb *= m * (1. - uDim);
            gl_FragColor.rgb += vec3(.35, 1., .55) * edge * .7;`);
      };
      m.customProgramCacheKey = () => 'doom3';
    });
    this.bones = {}; D.traverse((o) => { if (o.isBone) { const k = o.name.replace(/^mixamorig:?/, '').replace(/(_\d+)+$/, ''); this.bones[k] ??= o; } });
    D.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(D);
    const S = 1120 / box.getSize(new THREE.Vector3()).y; D.scale.setScalar(S);
    // face the camera: his left hand must sit on screen-right (+x)
    const lp = new THREE.Vector3(), rp = new THREE.Vector3(); D.updateMatrixWorld(true);
    this.bones.LeftHand.getWorldPosition(lp); this.bones.RightHand.getWorldPosition(rp);
    if (lp.x < rp.x) D.rotation.y = Math.PI;
    D.updateMatrixWorld(true); box = new THREE.Box3().setFromObject(D);
    const c = box.getCenter(new THREE.Vector3());
    D.position.set(-c.x, -640 - box.min.y, -310 - c.z);
    this.doomW.add(D);
    this.bonesRest = {}; for (const [k, b] of Object.entries(this.bones)) this.bonesRest[k] = b.quaternion.clone();
    // lighting just for him: a cold key from above the board, green rims from behind, a low under-glow from the pieces
    const L = (this.doomLights = []);
    const key = new THREE.SpotLight(0xdfe8ff, 0, 1600, 0.5, 0.6, 0); key.position.set(120, 900, 150); key.target.position.set(0, 380, -400); this.doomW.add(key, key.target); L.push([key, 2.2]);
    for (const x of [-420, 420]) { const r = new THREE.PointLight(0x4dff8a, 0, 1400, 0); r.position.set(x, 520, -700); this.doomW.add(r); L.push([r, 0.9]); }
    // a hard cold key on the mask from above-left, so the face reads at every point of the scroll
    const face = new THREE.SpotLight(0xf0f4ff, 0, 1400, 0.22, 0.5, 0); face.position.set(-260, 760, 400); this.doomW.add(face, face.target); L.push([face, 2.6]); this.faceLight = face;
    const under = new THREE.PointLight(0x6dff9c, 0, 700, 0); under.position.set(0, 60, -200); this.doomW.add(under); L.push([under, 0.8]);
    this.doomPlate.visible = false;
    this.solveReach();
    this.orb = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(128), color: 0x7dffa8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.orbCore = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(64), color: 0xeafff0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    this.orbLight = new THREE.PointLight(0x6dff9c, 0, 500, 0);
    this.doomW.add(this.orb, this.orbCore, this.orbLight);
  }

  solveReach() {
    // The poster pose, solved on the real skeleton (coordinate-descent IK with human joint limits):
    // he leans over the board, his left gauntlet plucks the white king and raises it beside his mask,
    // his right hand comes up as a clenched fist.
    const B = this.bones;
    if (!B.LeftHandMiddle1 || !B.RightHandMiddle1) return;
    const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
    const wp = (n) => B[n].getWorldPosition(V());
    this.king.updateWorldMatrix(true, true);
    const kb = new THREE.Box3().setFromObject(this.king), kc = kb.getCenter(V());
    const W = { sp: 30, ru: 2, rf: 2, rh: 5, lu: 2, lf: 2, lh: 5 };
    const LIM = {
      sp: [[0, 0.45], [-0.25, 0.25], [-0.2, 0.2]],
      ru: [[-1.7, 1.7], [-0.6, 0.6], [-1.7, 1.7]], lu: [[-1.7, 1.7], [-0.6, 0.6], [-1.7, 1.7]],
      rf: [[-2.5, 2.5], [-0.4, 0.4], [-2.5, 2.5]], lf: [[-2.5, 2.5], [-0.4, 0.4], [-2.5, 2.5]],
      rh: [[-0.8, 0.8], [-0.5, 0.5], [-0.6, 0.6]], lh: [[-0.8, 0.8], [-0.5, 0.5], [-0.6, 0.6]],
    };
    this.grip = 0; this.lift = 0; this.poseDoom(0, 1, true);
    for (const k in LIM) this.doomPose[k] = [0, 0, 0];
    this.doomPose.sp = [0.32, 0, 0];   // the lean over the board
    // per hand: palm centre, finger direction and palm normal (the way the fingers curl) in world space
    const curlAxis = (side) => {
      const f1 = B[side + 'HandMiddle1'], tip = B[side + 'HandMiddle4'];
      this.doom3.updateMatrixWorld(true);
      const t0 = tip.getWorldPosition(V()), r0 = f1.quaternion.clone();
      const best = [1, 0, 0];   // measured on this Mixamo rig: +X folds the fingers into the palm on both hands (tips end ~40 from the palm centre vs ~80 for -X)
      // the palm normal, in hand-local space: where the fingertip goes when it curls
      f1.quaternion.copy(r0).multiply(new THREE.Quaternion().setFromAxisAngle(V(...best), 0.6)); this.doom3.updateMatrixWorld(true);
      const n = tip.getWorldPosition(V()).sub(t0).normalize();
      f1.quaternion.copy(r0); this.doom3.updateMatrixWorld(true);
      const hq = B[side + 'Hand'].getWorldQuaternion(new THREE.Quaternion());
      return { ax: V(...best), nLocal: n.applyQuaternion(hq.invert()) };
    };
    const cR = curlAxis('Right'), cL = curlAxis('Left');
    this.curlAx = { Right: cR.ax, Left: cL.ax };
    this.palmN = { Right: cR.nLocal, Left: cL.nLocal };
    this.handFrame = (side, o = {}) => {
      const h = wp(side + 'Hand'), m = wp(side + 'HandMiddle1');
      const fd = m.clone().sub(h); const len = fd.length(); fd.normalize();
      const n = this.palmN[side].clone().applyQuaternion(B[side + 'Hand'].getWorldQuaternion(new THREE.Quaternion())).normalize();
      o.palm = h.clone().addScaledVector(fd, len * 0.55).addScaledVector(n, len * 0.35); o.fd = fd; o.n = n; o.len = len; return o;
    };
    const solve = (keys, side, tgt, fdWant, nWant, wf = 60, wn = 80) => {
      const cost = () => {
        this.poseDoom(0, 1, true); this.doom3.updateMatrixWorld(true);
        const F = this.handFrame(side);
        let c = F.palm.distanceTo(tgt);
        if (fdWant) c += wf * (1 - F.fd.dot(fdWant));
        if (nWant) c += wn * (1 - F.n.dot(nWant));
        for (const k of keys) for (const a of this.doomPose[k]) c += W[k] * a * a;
        return c;
      };
      let best = cost();
      for (const s0 of [0.5, 0.25]) {        // two passes from coarse to fine
        let step = s0;
        for (let it = 0; it < 90; it++) {
          let improved = false;
          for (const k of keys) for (let i = 0; i < 3; i++) for (const d of [step, -step]) {
            const old = this.doomPose[k][i], nv = Math.min(LIM[k][i][1], Math.max(LIM[k][i][0], old + d));
            if (nv === old) continue;
            this.doomPose[k][i] = nv; const c = cost();
            if (c < best) { best = c; improved = true; } else this.doomPose[k][i] = old;
          }
          if (!improved) step *= 0.6; if (step < 0.003) break;
        }
      }
      return Object.fromEntries(keys.map((k) => [k, this.doomPose[k].slice()]));
    };
    this.poseDoom(0, 1, true); this.doom3.updateMatrixWorld(true);
    const head = wp('Head'), hips = wp('Hips');
    const kR = (kb.max.x - kb.min.x) * 0.5;
    // the hand closes on the king from his right side (screen right), palm facing the piece, fingers wrapping behind it
    const toward = V(-1, 0, -0.15).normalize(), fingers = V(-0.25, 0.05, -1).normalize();
    const grip = solve(['lu', 'lf', 'lh'], 'Left', kc.clone().add(V(kR + 6, -4, 0)), fingers, toward);
    this.doomPose.lu = grip.lu.slice(); this.doomPose.lf = grip.lf.slice(); this.doomPose.lh = grip.lh.slice();
    const hover = solve(['lu', 'lf', 'lh'], 'Left', kc.clone().add(V(kR + 40, 70, 30)), fingers, toward, 30, 40);
    // the king raised beside the mask, a little in front of it, held upright
    this.liftAt = V(head.x + 95, head.y - 55, head.z + 215);
    const lift = solve(['lu', 'lf', 'lh'], 'Left', this.liftAt.clone().add(V(kR * 1.8 + 6, 0, 0)), V(-0.3, 0.15, -1).normalize(), toward);
    // the clenched right fist, raised in front of his chest, knuckles up
    const fist = solve(['ru', 'rf', 'rh'], 'Right', V(hips.x - 175, head.y - 115, head.z + 175), V(0.25, 0.85, 0.3).normalize(), V(0.8, 0, -0.3).normalize(), 70, 40);
    this.reach = {
      hover: { ...hover, ...fist, sp: [0.34, 0, 0] }, grip: { ...grip, ...fist, sp: [0.36, 0, 0] }, lift: { ...lift, ...fist, sp: [0.26, 0, 0] },
    };
    this.poseDoom(0, 1, true);
  }

  poseDoom(t, rv, still = false) {
    // the poster: leaning over the board, the left gauntlet holding the king up by his mask, the right a clenched fist
    if (!this.bones) return;
    const B = this.bones, R = this.bonesRest, q = new THREE.Quaternion(), e = new THREE.Euler();
    const set = (n, x, y, z) => { const b = B[n]; if (!b) return; e.set(x, y, z); b.quaternion.copy(R[n]).multiply(q.setFromEuler(e)); };
    const w = still ? 0 : Math.sin(t * 0.45), w2 = still ? 0 : Math.sin(t * 0.31 + 1);
    const P = this.doomPose || (this.doomPose = { ru: [0, 0, 0], rf: [0, 0, 0], rh: [0, 0, 0], lu: [0, 0, 0], lf: [0, 0, 0], lh: [0, 0, 0], hd: [0, 0, 0], sp: [0, 0, 0] });
    const calm = 1 - (this.grip || 0) * 0.8;   // the gripping hand goes still
    set('RightArm', P.ru[0], P.ru[1] + w * 0.02, P.ru[2]);
    set('RightForeArm', P.rf[0], P.rf[1], P.rf[2] + w2 * 0.025);
    set('RightHand', P.rh[0], P.rh[1], P.rh[2]);
    set('LeftArm', P.lu[0], P.lu[1] - w2 * 0.02 * calm, P.lu[2]);
    set('LeftForeArm', P.lf[0], P.lf[1], P.lf[2] - w * 0.025 * calm);
    set('LeftHand', P.lh[0], P.lh[1], P.lh[2]);
    // head: bowed toward the board, then turning to regard the king he's holding up
    const lk = this.lift || 0;
    set('Neck', 0.12 * (1 - lk), 0, 0);
    set('Head', 0.16 - lk * 0.26, (still ? 0 : Math.sin(t * 0.2) * 0.03) + lk * 0.22, -lk * 0.05);
    set('Spine2', P.sp[0] + (still ? 0 : Math.sin(t * 0.5) * 0.008), P.sp[1] + (still ? 0 : Math.sin(t * 0.25) * 0.015), P.sp[2]);
    set('Spine1', P.sp[0] * 0.45, 0, 0);
    // shoulders hunch with the lean
    set('LeftShoulder', 0, 0, 0); set('RightShoulder', 0, 0, 0);
    if (this.curlAx) for (const [side, amt] of [['Right', 1.3], ['Left', 0.25 + (this.grip || 0) * 0.95]]) {
      const ax = this.curlAx[side];
      ['Index', 'Middle', 'Ring', 'Pinky'].forEach((f, fi) => { for (const [j, k] of [[1, 0.85], [2, 1.0], [3, 0.75]]) {
        const b = B[side + 'Hand' + f + j]; if (!b) continue; b.quaternion.copy(R[side + 'Hand' + f + j]).multiply(q.setFromAxisAngle(ax, Math.min(1.45, amt * k * (1 + fi * 0.06))));
      } });
      for (const j of [2, 3]) { const th = B[side + 'HandThumb' + j]; if (th) th.quaternion.copy(R[side + 'HandThumb' + j]).multiply(q.setFromAxisAngle(ax, amt * 0.4)); }
    }
  }

  buildDoom() {
    // Endgame set, built in camera space in "frame units" (frame height = 1): the Doom-at-the-board plate with depth
    // parallax, a living green smoke volume behind and in front, real 3D dark-marble pieces tumbling off the board,
    // chips and embers flying, a green sorcery light. The whole set recedes for the finale.
    const set = (this.doomSet = new THREE.Group());
    set.visible = false;
    this.camera.add(set); this.scene.add(this.camera);
    const SMOKE = `${GLSL_NOISE}
      float smoke(vec2 p, float t){ return fbm(p*2.2 + vec2(t*.05, -t*.08) + fbm(p*1.3 - t*.04)*1.6); }`;
    // backdrop smoke
    this.smokeMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, uA: { value: 0 }, uFeather: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime, uA, uFeather; varying vec2 vUv; ${SMOKE}
        void main(){ vec2 p = vUv*vec2(3.,1.2); float s = smoke(p, uTime);
          vec3 c = mix(vec3(.004,.012,.008), vec3(.05,.16,.09), smoothstep(.35,.85,s)) + vec3(.06,.22,.12)*pow(smoothstep(.55,1.,s),2.)*smoothstep(.0,.6,1.-vUv.y);
          float f = mix(1., smoothstep(.62, .18, length((vUv-.5)*vec2(2.6,1.5))), uFeather);
          gl_FragColor = vec4(c, uA*f); }`,
    });
    this.veilMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, uA: { value: 0 }, uWipe: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime, uA, uWipe; varying vec2 vUv; ${SMOKE}
        void main(){ vec2 p = vUv*vec2(2.4,1.3); float s = smoke(p + vec2(0., -uWipe*.8), uTime*1.4);
          // the wipe: a smoke front rolls up from the floor and swallows the frame, then thins away
          float front = smoothstep(-.25, .25, uWipe*1.6 - vUv.y - (1.-s)*.5);
          float amb = smoothstep(.45, .95, s) * smoothstep(.75, .0, vUv.y) * .55;
          float side = smoothstep(.3, .0, min(vUv.x, 1.-vUv.x)) * (.55 + .45*s);
          amb = max(amb, side);
          vec3 c = mix(vec3(.01,.03,.02), vec3(.08,.24,.14), s) + vec3(.1,.35,.2)*pow(s, 4.);
          gl_FragColor = vec4(c, clamp(max(front*(.75+.25*s), amb), 0., 1.)*uA); }`,
    });
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.veilMat); this.veil.renderOrder = 15; this.veil.visible = false;
    this.camera.add(this.veil);
    // the plate
    const A = 1728 / 3072;
    this.dcMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tex('/art/web/doomchess.jpg') }, uDepth: { value: tex('/art/web/doomchess_d.png', { srgb: false }) }, uAmt: { value: 0.05 }, uA: { value: 0 }, uFeather: { value: 0 }, uDim: { value: 0 }, uBlur: { value: 0 }, uTime: this.uTime },
      transparent: true, depthWrite: false, depthTest: false,
      vertexShader: `uniform sampler2D uDepth; uniform float uAmt; varying vec2 vUv; void main(){ vUv = uv; vec2 m = vec2(1.-abs(mod(uv.x,2.)-1.), uv.y); float out_ = max(-uv.x, uv.x-1.); vec3 p = position; p.z += texture2D(uDepth, m).r*uAmt*(1.-clamp(out_*3.,0.,1.)); gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uA, uFeather, uTime, uDim, uBlur; varying vec2 vUv;
        void main(){ float o = max(0., max(-vUv.x, vUv.x-1.)); vec2 m = vec2(clamp(vUv.x, .015, .985), vUv.y + o*.04*sin(vUv.y*9.+uTime*.2));
          vec3 c = texture2D(uMap, m, uBlur + 3. + o*10.).rgb;
          c = mix(texture2D(uMap, vUv, uBlur).rgb, c, smoothstep(0., .03, o)) * mix(1., .3, clamp(o*2.5, 0., 1.));
          float l = dot(c, vec3(.2126,.7152,.0722));
          c = max(mix(vec3(l), c, 1.1), 0.); c = pow(c, vec3(1.08))*1.1;
          c += vec3(.15,.55,.3)*smoothstep(.25,.6,c.g - c.r)*(.35+.15*sin(uTime*2.))*.4;   // the green sorcery breathes
          c *= 1. - uDim;
          gl_FragColor = vec4(c, uA); }`,
    });
    const pgeo = new THREE.PlaneGeometry(A * 5, 1, 400, 250); { const uv = pgeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 5 - 2); }
    const plate = new THREE.Mesh(pgeo, this.dcMat); plate.renderOrder = 11;
    set.add(plate); this.dcPlate = plate;
    // tumbling 3D pieces (dark green marble, like the board)
    const marble = new THREE.MeshPhysicalMaterial({ color: 0x2a3d33, map: marbleTexture(true), roughness: 0.2, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.1, envMap: this.env, envMapIntensity: 1.1, depthTest: false });
    const PIECES = [['pawn', -0.47, -0.27, 0.15, 1.1], ['bishop', -0.36, 0.06, 0.1, 0.9], ['pawn', 0.33, -0.1, 0.2, 1.0], ['rook', 0.48, -0.34, 0.12, 1.2], ['queen', -0.62, -0.05, -0.05, 0.8], ['pawn', 0.62, 0.12, 0.0, 0.75], ['bishop', 0.22, -0.4, 0.3, 1.3]];
    this.flyers = PIECES.map(([type, x, y, z, k], i) => {
      const g = makePiece(type, marble); g.traverse((o) => { if (o.isMesh) { o.renderOrder = 12; o.material = marble; } });
      g.scale.setScalar(0.0095 * k); g.position.set(x, y, z);
      g.userData = { p: new THREE.Vector3(x, y, z), spin: new THREE.Vector3(0.3 + i * 0.13, 0.5 - i * 0.07, 0.2 + i * 0.05), seed: i * 1.7 };
      set.add(g); return g;
    });
    // chips, embers and foreground smoke wisps
    const r = rng(21), N = 900, pos = new Float32Array(N * 3), sd = new Float32Array(N), kd = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos.set([(r() - 0.5) * 1.9, (r() - 0.5) * 1.0, r() * 0.35], i * 3); sd[i] = r(); kd[i] = i < 320 ? 0 : i < 520 ? 1 : 2; }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('seed', new THREE.BufferAttribute(sd, 1)); pg.setAttribute('kind', new THREE.BufferAttribute(kd, 1));
    this.fxMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, uA: { value: 0 }, uPx: { value: 1 }, map: { value: glowSprite(64) } }, transparent: true, depthWrite: false, depthTest: false,
      vertexShader: `attribute float seed, kind; uniform float uTime, uPx; varying float vA; varying vec3 vC; varying float vK;
        void main(){ vec3 p = position; float t = uTime;
          if (kind < .5) { // chips burst outward from the hand and fall
            float ph = fract(t*.25 + seed*7.); vec2 dir = normalize(vec2(seed-.5, fract(seed*13.)-.3));
            p = vec3(-.1,-.12,.1) + vec3(dir*ph*(.4+seed*.5), 0.) + vec3(0., -ph*ph*.35, .15*seed); vA = 0.; vC = vec3(.12,.18,.15);
          } else if (kind < 1.5) { p.y = mod(position.y + t*(.03+seed*.05) + .5, 1.) - .5; p.x += sin(t+seed*30.)*.03; vA = .8*(.5+.5*sin(t*5.+seed*40.)); vC = vec3(.4,1.,.55);
          } else { p.x += mod(t*.02*(.5+seed) + seed*2., 1.9) - .95 - position.x; p.y = -.38 + seed*.35 + sin(t*.3+seed*9.)*.03; vA = .22; vC = vec3(.12,.32,.2); }
          vK = kind; vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
          gl_PointSize = uPx * (kind < .5 ? 2.+seed*4. : kind < 1.5 ? 1.5+seed*3. : 160.+seed*320.); }`,
      fragmentShader: `uniform sampler2D map; uniform float uA; varying float vA; varying vec3 vC; varying float vK;
        void main(){ float a = texture2D(map, gl_PointCoord).a; if (vK < .5) a = smoothstep(.2, .6, a); gl_FragColor = vec4(vC, a*vA*uA); }`,
    });
    this.fxMat.blending = THREE.NormalBlending;
    const fx = new THREE.Points(pg, this.fxMat); fx.renderOrder = 13; fx.frustumCulled = false; set.add(fx);
    this.setLight = new THREE.PointLight(0x5dff9c, 0, 3, 1.5); this.setLight.position.set(-0.1, -0.05, 0.5); set.add(this.setLight);
    this.setKey = new THREE.DirectionalLight(0xbfe8d0, 0); this.setKey.position.set(-1, 1, 1); set.add(this.setKey);
  }

  resize(a) { this.camera.aspect = a; this.camera.updateProjectionMatrix(); }

  keyAt(b) {
    let i = 0; while (i < KEYS.length - 2 && b > KEYS[i + 1].b) i++;
    const k0 = KEYS[i], k1 = KEYS[i + 1], f = clamp((b - k0.b) / (k1.b - k0.b));
    return { u: (i + f * f * (3 - 2 * f)) / (KEYS.length - 1), fov: lerp(k0.fov, k1.fov, f) };
  }

  update(b, t, dt, mouse) {
    this.uTime.value = t;
    const cam = this.camera;
    const { u, fov } = this.keyAt(b);
    this.camCurve.getPoint(u, cam.position);
    const tgt = this.tgtCurve.getPoint(u);
    const sm = this.sm || (this.sm = new THREE.Vector2());
    sm.lerp(mouse, 1 - Math.exp(-dt * 3));
    const par = lerp(0.25, 6, sstep(0.3, 0.8, b)) + sstep(0.62, 0.9, b) * 16;   // the Doom shot drifts with the cursor
    cam.position.x += sm.x * par; cam.position.y += sm.y * par * 0.45;
    if (this.figU) this.figU.uMouse.value.copy(sm);
    cam.position.y = Math.max(cam.position.y, 0.45);
    cam.lookAt(tgt);
    // keep the horizontal framing on tall windows: widen the vertical fov when narrower than 16:9
    const fv = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * Math.pow(Math.max(1, (16 / 9) / cam.aspect), 0.72)));   // tall windows: mostly keep the width, crop the sides a little
    if (Math.abs(cam.fov - fv) > 0.01) { cam.fov = fv; cam.updateProjectionMatrix(); }
    const off = sstep(0.76, 0.95, b) * 0.25 * Math.min(1, cam.aspect / (16 / 9)) ** 1.5;   // less lift on tall windows, so he sits centred
    if (off > 0.001) cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * off, innerWidth, innerHeight);
    else if (cam.view) cam.clearViewOffset();

    const fog = lerp(0.028, 0.0011, sstep(0.18, 0.62, b)) + sstep(0.76, 0.88, b) * 0.0007;   // the board sinks into the black as he takes the stage
    this.scene.fog.density = fog;
    { const sk = 1 - sstep(0.42, 0.56, b); this.skyMat.opacity = sk; this.sky.visible = sk > 0.001;
      this.scene.fog.color.setRGB(0.03 * sk, 0.055 * sk, 0.042 * sk);
      this.storm.visible = sk > 0.001; this.colMat.uniforms.uA.value = sk;
      for (const c of this.storm.children) if (c.material === this.colMat) c.lookAt(cam.position.x, c.position.y, cam.position.z);
      let flash = 0;
      for (const bo of this.bolts) {
        if (t > bo.next) { bo.until = t + 0.32; bo.next = t + 2.5 + Math.random() * 5;
          const a = (Math.random() - 0.5) * 1.6, R = 420 + Math.random() * 120;
          bo.m.position.set(H.x + Math.sin(a) * R, 150, H.z - Math.cos(a) * R); bo.mat.uniforms.uSeed.value = Math.random() * 100; bo.m.lookAt(cam.position);
          if (sk > 0.5) this.ctx.sfx.thunder(); }
        const k = t < bo.until ? (Math.sin((bo.until - t) * 60) > -0.3 ? 1 : 0.15) * ((bo.until - t) / 0.32) : 0;
        bo.m.visible = k > 0.01 && sk > 0.01; bo.mat.uniforms.uA.value = k * sk; flash = Math.max(flash, k);
      }
      this.skyMat.color.setScalar(1 + flash * 1.4 * sk);
      const sa = sk * (1 - sstep(0.44, 0.56, b));
      for (const m of this.smokeLayers || []) { m.visible = sa > 0.01; m.lookAt(cam.position.x, m.position.y, cam.position.z); m.material.uniforms.uFlash.value = flash; if (!this.footSmoke.includes(m) && !this.warSmoke.includes(m)) m.material.uniforms.uA.value = sa; }
      const war = sstep(0.01, 0.09, b) * (1 - sstep(0.5, 0.6, b));
      for (const m of this.warSmoke) { m.visible = war > 0.01; m.material.uniforms.uA.value = war * 0.95; }
      this.dustMat.uniforms.uWar.value = war; }
    this.fitShadow(b > 0.4 ? true : b > 0.17 ? 'mid' : false);

    // heroes pop up out of Bifrost strikes, one after another, then fight
    const { beamA, active, impact, impactAt } = this.animateHeroes(b, t, dt, cam, fog);
    this.debris.uniforms.uT.value = impactAt ? Math.min(impact + 0.02, 9) : 9;
    if (impactAt) this.debris.uniforms.uPos.value.set(impactAt.x, 0.1, impactAt.z);
    this.shake = impactAt && impact < 0.5 ? (0.5 - impact) * 0.8 : 0;
    this.beam.visible = beamA > 0.01;
    this.beamLight.intensity = beamA * 25;
    if (active) {
      this.beam.position.set(active.userData.base.x, 0, active.userData.base.z);
      this.beamMat.uniforms.uA.value = beamA;
      this.beamLight.position.set(active.userData.base.x, 2.5, active.userData.base.z + 1);
      this.ring.position.set(active.userData.base.x, 0.4, active.userData.base.z + 0.2);
      this.ring.scale.set(4 * beamA + 0.5, 0.7 * beamA, 1);
      this.ring.material.opacity = beamA * 0.5;
      this.U.uLandPos.value.set(active.userData.base.x, active.userData.base.z);
      this.U.uLand.value = 1 - beamA;
    } else this.ring.material.opacity = 0;
    this.flash = beamA * 0.04;

    // Sentinels loom out of the haze and open fire
    const sent = sstep(0.18, 0.3, b) * (1 - sstep(0.64, 0.72, b));
    for (const s of this.sentinels) {
      const { P, ph, recoil } = s.userData;
      s.visible = sent > 0.01;
      // stride out of the haze: they darken in from silhouettes as the smoke parts
      const lit = sstep(0.0, 0.8, sent);
      P.set('uSelf', 0.3 * lit); P.set('uTint', new THREE.Vector3(0.85, 0.85, 0.9).multiplyScalar(0.15 + 0.85 * lit));
      P.yaw.rotation.y = Math.atan2(cam.position.x - s.position.x, cam.position.z - s.position.z) * 0.85;
      // heavy, slow machine motion: torso sway, head scanning, arms tracking and kicking back on each shot
      P.body.rotation.z = Math.sin(t * 0.35 + ph) * 0.012;
      P.body.position.y = Math.sin(t * 0.7 + ph) * 0.05;
      if (P.parts.head) P.parts.head.g.rotation.z = Math.sin(t * 0.5 + ph * 2) * 0.12;
      for (const n of ['armA', 'armB']) { const pc = P.parts[n]; if (!pc) continue; recoil[n] = Math.max(0, recoil[n] - dt * 2.2);
        const sgn = n === 'armA' ? 1 : -1; pc.g.rotation.z = sgn * (Math.sin(t * 0.6 + ph + (n === 'armA' ? 0 : 2)) * 0.07 + recoil[n] * 0.22); }
    }
    for (const sm of this.footSmoke || []) sm.material.uniforms.uA.value = sent;
    const fight = sstep(0.24, 0.32, b) * (1 - sstep(0.46, 0.54, b));
    let boltL = 0;
    this.blasts.forEach((bl, i) => {
      if (!this.sentinels.length) { bl.m.visible = false; bl.hit.material.opacity = 0; return; }
      const cyc = (t * 0.55 + bl.phase) % 1, on = fight * (cyc < 0.22 ? Math.sin((cyc / 0.22) * Math.PI) : 0);
      bl.m.visible = on > 0.01;
      bl.hit.material.opacity = bl.m.visible ? on : 0; bl.muzzle.material.opacity = 0;
      if (!bl.m.visible) return;
      const s = this.sentinels[i % this.sentinels.length], sd = s.userData.sd, P = s.userData.P;
      // Sentinels fire from their palm emitters (which move with the rigged arms)
      const pm = P.palms[i % P.palms.length];
      pm.g.updateWorldMatrix(true, false);
      const from = pm.g.localToWorld(pm.local.clone());
      if (on > 0.6) s.userData.recoil[pm.part] = 1;
      { bl.muzzle.position.copy(from); bl.muzzle.scale.setScalar(sd.h * 0.22 * (0.6 + on)); bl.muzzle.material.opacity = on; }
      const to = H.clone().add(new THREE.Vector3((i - 1.5) * 3.5, 0.2, -5 - i * 2));
      bl.m.material.uniforms.uA.value = on;
      bl.m.material.uniforms.uCol.value.setRGB(...(bl.thor ? [0.5, 0.8, 1.6] : [0.75, 0.85, 1.2]));
      bl.m.position.copy(from).add(to).multiplyScalar(0.5);
      bl.m.scale.set(bl.thor ? 0.5 : 0.7, from.distanceTo(to), 1);
      bl.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
      bl.hit.position.copy(to); bl.hit.scale.setScalar(5 * on + 1);
      if (on > boltL) { boltL = on; this.boltLight.position.copy(to).y += 1; this.boltLight.color.set(bl.thor ? 0x9fd8ff : 0xcfe2ff); }
    });
    this.boltLight.intensity = boltL * 400;

    // the ground shifts: sand blows off the board
    const reveal = sstep(0.44, 0.64, b);
    this.U.uReveal.value = reveal;
    this.dustMat.uniforms.uBlow.value = reveal;
    this.dustMat.uniforms.uA.value = 1 - sstep(0.6, 0.72, b);
    this.pieces.visible = b > 0.36; this.king.visible = false;   // he holds the white king now

    // Doom's gauntlet descends, closes on the king and lifts it
    // dressing faces the camera like everything else
    for (const d of this.dressing || []) { this.face(d, cam, 0.06); d.userData.card.material.uniforms.uFogAmt.value = Math.pow(d.position.distanceTo(cam.position) * fog * 0.6, 1.3); }

    // endgame: Doom is in the world, behind the board, rising out of the black; the finale settles over him dimmed
    this.doomSet.visible = false; this.veil.visible = false;
    const rv = sstep(0.56, 0.7, b), dim = sstep(0.82, 0.95, b);
    if (this.figU) { const bs = sstep(0.8, 0.9, b);
      this.figU.uRv.value = sstep(0.58, 0.8, b); this.figU.uDim.value = dim * 0.12; this.figU.uBase.value = bs;
      this.witchU.uA.value = sstep(0.74, 0.9, b);
      // as Doom rises out of the dark: his line from the Special Look, once per pass
      // ...and once he has finished: silence, then the title slams in (titleslam.js)
      if (b > 0.8 && !this.saidHell) { this.saidHell = true; this.slam.arm(t, this.ctx.sfx.clip('/audio/doom_hell.mp3')); }
      if (b < 0.7 && this.saidHell) { this.saidHell = false; this.slam.reset(); }
      this.voidMat.uniforms.uA.value = sstep(0.6, 0.85, b); this.voidMat.uniforms.uCov.value = sstep(0.77, 0.88, b); this.mistMat.uniforms.uA.value = bs;
      this.pool.material.opacity = bs * (0.32 + 0.05 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1)); }
    this.doomW.visible = rv > 0.001;
    this.dwMat.uniforms.uRv.value = rv; this.dwMat.uniforms.uDim.value = dim * 0.5;
    this.sigMat.uniforms.uA.value = sstep(0.66, 0.8, b) * (1 - dim * 0.5);
    this.sigil.rotation.z = t * 0.02;
    this.bankMat.uniforms.uA.value = sstep(0.58, 0.7, b);
    this.emberMat.uniforms.uA.value = rv;
    this.dwLight.intensity = rv * (3.5 + Math.sin(t * 2.3) * 0.6) * (1 - dim * 0.4);
    if (this.doom3) {
      this.doomU.uRv.value = rv; this.doomU.uDim.value = dim * 0.18;
      for (const [l, I] of this.doomLights) l.intensity = I * sstep(0.0, 0.5, rv) * (1 - dim * 0.15);
      if (this.reach) {
        const g = sstep(0.68, 0.74, b), lk = sstep(0.755, 0.84, b), P = this.doomPose, A = this.reach;
        for (const k of ['sp', 'ru', 'rf', 'rh', 'lu', 'lf', 'lh']) for (let i = 0; i < 3; i++)
          P[k][i] = lk > 0 ? lerp(A.grip[k][i], A.lift[k][i], lk) : lerp(A.hover[k][i], A.grip[k][i], g);
        this.grip = g; this.lift = lk;
      }
      this.poseDoom(t, rv);
      // the king leaves the board in his fist: upright, held at the palm, growing a touch so it reads at poster scale
      if (this.reach && this.lift > 0) {
        this.doom3.updateMatrixWorld(true);
        const F = this.handFrame('Left'), kR = 14 * this.king.scale.x / 2.6;
        const at = F.palm.clone().addScaledVector(F.n, kR + 4); at.y -= 30 * (this.king.scale.x / 2.6);
        const a = sstep(0, 0.12, this.lift);
        this.king.position.lerpVectors(KING, at, a);
        this.king.scale.setScalar(2.6 * (1 + sstep(0.1, 1, this.lift) * 0.55));
        this.king.rotation.set(0, this.lift * 0.6, Math.sin(t * 0.7) * 0.02 * this.lift);
      } else if (this.king) { this.king.position.copy(KING); this.king.scale.setScalar(2.6); this.king.rotation.set(0, 0, 0); }
      // a faint green aura on the captured king, and a light so the piece glows against the mask
      { this.orb.position.copy(this.king.position); this.orb.position.y += 30 * this.king.scale.x / 2.6; this.orbCore.position.copy(this.orb.position); this.orbLight.position.copy(this.orb.position).add(new THREE.Vector3(0, 0, 40));
        const pu = sstep(0.3, 1, this.lift || 0) * (0.85 + 0.15 * Math.sin(t * 4.1) * Math.sin(t * 1.7));
        this.orb.material.opacity = pu * 0.35; this.orb.scale.setScalar(150 + Math.sin(t * 3) * 10); this.orbCore.material.opacity = 0; 
        this.orbLight.intensity = pu * 1.6; }
      this.motifMat.uniforms.uA.value = sstep(0.62, 0.82, b) * (1 - dim * 0.35);
    }
    this.doomLight.intensity = 0;
    this.slam.update(t, dt, mouse);
    this.shake = Math.max(this.shake, this.slam.shake); this.flash = Math.max(this.flash, this.slam.flash);
  }
}
