import * as THREE from 'three';
import { GLSL_NOISE, rng, clamp, sstep, lerp, glowSprite } from '../core/util.js';
import { tex } from '../core/card.js';

// The last stand, played like an in-engine cut-scene: full-frame shots (teaser footage + generated
// cinematic frames) rebuilt as depth meshes, a virtual camera dollying through each one for real parallax,
// graded into one look, stitched with dissolves, and dressed with volumetric dust, embers and falling sand.
// Shot plates are 1 unit tall; x/y in the camera moves are in plate units, z is distance from the plate.
const SHOTS = [
  { id: 'shot_arrive', video: true, aspect: 1280 / 530, b: [0.0, 0.15], depth: 0.16, from: [0.04, 0.0, 1.8], to: [-0.04, 0.0, 1.6], expo: 1.05, flashIn: 1 },
  { id: 'shot_lineup', video: true, aspect: 1280 / 530, b: [0.15, 0.29], depth: 0.16, from: [-0.06, 0.0, 1.78], to: [0.05, 0.02, 1.6], expo: 1.05 },
  { id: 'shot_sentinel', video: true, aspect: 1280 / 530, b: [0.29, 0.42], depth: 0.2, from: [0.0, -0.03, 1.62], to: [0.0, 0.02, 1.82], expo: 1.1 },
  { id: 'shot_battle', video: true, aspect: 1280 / 530, b: [0.42, 0.54], depth: 0.18, from: [0.06, 0.0, 1.8], to: [-0.04, 0.0, 1.62], expo: 1.05, embers: 1 },
  { id: 'board_reveal', video: false, aspect: 16 / 9, b: [0.54, 0.68], depth: 0.22, from: [0.02, -0.06, 0.8], to: [0.0, 0.0, 1.8], expo: 1.0, dust: 1 },
  { id: 'king_lift', video: false, aspect: 16 / 9, b: [0.68, 0.8], depth: 0.25, from: [0.1, -0.1, 1.35], to: [0.06, 0.04, 1.75], expo: 1.0, sand: 1 },
  { id: 'doom_shot', depthId: 'doom_frame', video: true, aspect: 1280 / 530, b: [0.8, 1.0], depth: 0.2, from: [0.0, 0.04, 1.3], to: [0.0, 0.0, 1.8], expo: 1.0, finale: 1 },
];
const XF = 0.022; // dissolve length in b

const VS = /* glsl */`
uniform sampler2D uDepth; uniform float uDepthAmt; varying vec2 vUv; varying float vZ;
void main(){ vUv = uv; float d = texture2D(uDepth, uv).r; vZ = d;
  vec3 p = position; p.z += d*uDepthAmt;
  gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`;

const FS = /* glsl */`
uniform sampler2D uMap; uniform float uA, uExpo, uTime, uFlash, uFeather, uSeed; varying vec2 vUv; varying float vZ;
${GLSL_NOISE}
vec3 grade(vec3 c){
  c *= uExpo;
  float l = dot(c, vec3(.2126,.7152,.0722));
  c = mix(vec3(l), c, .86);                                   // pull saturation like the teaser
  c = c/(1.+c*.15);
  vec3 sh = vec3(.0,.03,.022), hi = vec3(1.02,1.0,.94);       // teal-green shadows, neutral-warm highs
  c = mix(c*.92 + sh*(1.-l)*.5, c*hi, smoothstep(.2,.8,l));
  c = pow(max(c, 0.), vec3(1.06));
  c = clamp(c, 0., 1.); c = mix(c, c*c*(3.-2.*c), .6);         // filmic contrast
  c *= .95;
  return c;
}
void main(){
  vec3 c = grade(texture2D(uMap, vUv).rgb);
  // atmospheric depth: far planes sink into haze
  // dissolve between shots: burns through with noise, edges glow
  float n = fbm(vUv*vec2(6.,3.) + uSeed*10.);
  float a = smoothstep(n - .12, n + .02, uA*1.14 - .07);
  float edge = smoothstep(n - .12, n - .02, uA*1.14 - .07) - a;
  c += vec3(.5,1.,.7) * edge * 1.4 * step(uA, .995);
  // feathered frame for the final pull-back
  vec2 q = abs(vUv - .5)*2.;
  float fr = 1. - smoothstep(1. - uFeather, 1., max(q.x*.92, q.y));
  fr *= mix(1., smoothstep(1.05, .35, length((vUv-.5)*vec2(1.3,1.9))), step(.001, uFeather));
  c += uFlash;
  gl_FragColor = vec4(c, a*fr);
}`;

export class Battlefield {
  constructor(ctx) {
    this.ctx = ctx;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x000000);
    this.camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 50);
    this.look = { bloom: 0.42, radius: 0.55, threshold: 0.78, vig: 1.2, grain: 0.06, ca: 0.002, sat: 1.0, tint: [0.98, 1.02, 1.0], lift: [0, 0.002, 0.001], exposure: 1.0 };
    this.uTime = { value: 0 };
    this.flash = 0; this.shake = 0;
    this.shots = SHOTS.map((d, i) => this.buildShot(d, i));
    this.buildAtmos();
  }

  async load() {}

  buildShot(d, i) {
    let map, video;
    if (d.video) {
      video = document.createElement('video');
      Object.assign(video, { src: `/films/${d.id}.mp4`, muted: true, loop: true, playsInline: true, preload: 'auto' });
      video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
      map = new THREE.VideoTexture(video); map.colorSpace = THREE.SRGBColorSpace;
    } else map = tex(`/art/web/${d.id}.jpg`);
    const depth = tex(`/art/web/${d.depthId || d.id}_d.png`, { srgb: false });
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uDepth: { value: depth }, uDepthAmt: { value: d.depth }, uA: { value: 0 }, uExpo: { value: d.expo }, uTime: this.uTime, uFlash: { value: 0 }, uFeather: { value: 0 }, uSeed: { value: i * 1.7 } },
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(d.aspect, 1, 320, Math.round(320 / d.aspect)), mat);
    mesh.position.z = -i * 0.001; mesh.renderOrder = i;
    mesh.visible = false;
    this.scene.add(mesh);
    return { d, mesh, mat, video };
  }

  buildAtmos() {
    // camera-space volumetric dust + embers + falling sand, all depth-sorted soft sprites
    const r = rng(9), N = 1600;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N), kind = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos.set([(r() - 0.5) * 2.4, (r() - 0.5) * 1.2, -0.2 - r() * 1.2], i * 3); seed[i] = r(); kind[i] = i % 3; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1)); g.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
    this.atmos = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, map: { value: glowSprite(64) }, uDust: { value: 0 }, uEmber: { value: 0 }, uSand: { value: 0 }, uSandX: { value: 0.1 } },
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float seed, kind; uniform float uTime, uDust, uEmber, uSand, uSandX; varying float vA; varying vec3 vC;
        void main(){ vec3 p = position; float t = uTime;
          if (kind < .5) { p.x += mod(t*.03*(.5+seed) + seed*3., 2.4) - 1.2 - position.x*0.; p.y += sin(t*.4+seed*30.)*.04; vA = uDust*(.25+.75*seed); vC = vec3(.75,.8,.72); }
          else if (kind < 1.5) { p.y = mod(position.y + t*(.05+seed*.08) + .6, 1.2) - .6; p.x += sin(t*1.3+seed*40.)*.05; vA = uEmber*(.5+.5*sin(t*6.+seed*50.)); vC = vec3(1.,.45,.15); }
          else { p.x = uSandX + (seed-.5)*.09 + sin(seed*90.)*.02; p.y = .32 - mod(t*(.18+seed*.25) + seed*2., 1.1); p.z = -1.; vA = uSand*(.4+.6*seed); vC = vec3(.85,.72,.55); }
          vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
          gl_PointSize = (kind < .5 ? 1.+seed*4. : kind < 1.5 ? 1.+seed*2.5 : 1.+seed*2.) * (1.2/-mv.z);
        }`,
      fragmentShader: `uniform sampler2D map; varying float vA; varying vec3 vC; void main(){ float a = texture2D(map, gl_PointCoord).a*vA; gl_FragColor = vec4(vC*a*.3, 1.); }`,
    });
    const pts = new THREE.Points(g, this.atmos); pts.frustumCulled = false;
    this.camera.add(pts);
    this.scene.add(this.camera);
  }

  resize(a) { this.camera.aspect = a; this.camera.updateProjectionMatrix(); }

  update(b, t, dt, mouse) {
    this.uTime.value = t;
    const cam = this.camera;
    let lead = null, flash = 0;
    for (const s of this.shots) {
      const [b0, b1] = s.d.b;
      const a = sstep(b0 - XF, b0 + 0.002, b) * (s.d.finale ? 1 : 1 - sstep(b1 - 0.002, b1 + XF, b));
      const on = a > 0.001;
      s.mesh.visible = on;
      s.mat.uniforms.uA.value = b0 <= 0 ? 1 : a;
      if (s.video) {
        const near = b > b0 - 0.06 && b < b1 + 0.04;
        if (near && s.video.paused) s.video.play().catch(() => {});
        if (!near && !s.video.paused) s.video.pause();
      }
      if (b >= b0 - XF * 0.5 && b < b1 + XF * 0.5) lead = s;
      if (s.d.flashIn && on) flash = Math.max(flash, 1 - sstep(b0, b0 + 0.03, b));
    }
    lead = lead || this.shots[this.shots.length - 1];
    const d = lead.d, k = clamp((b - d.b[0]) / (d.b[1] - d.b[0]));
    const e = k * k * (3 - 2 * k);
    // camera moves in plate units, with a little handheld life and cursor parallax
    const hx = Math.sin(t * 0.7) * 0.004 + Math.sin(t * 1.9) * 0.002, hy = Math.cos(t * 0.6) * 0.003;
    let x = lerp(d.from[0], d.to[0], e) + mouse.x * 0.02 + hx;
    let y = lerp(d.from[1], d.to[1], e) + mouse.y * 0.012 + hy;
    let z = lerp(d.from[2], d.to[2], e);
    // finale: the whole Doom shot recedes into the void until it fills about a quarter of the screen, upper centre
    const fin = d.finale ? sstep(0.45, 1, k) : 0;
    if (fin > 0) { z = lerp(z, 4.4, fin); y = lerp(y, -0.62, fin); x = lerp(x, 0, fin); }
    cam.position.set(x, y, z);
    cam.lookAt(x * 0.85, y + fin * 0.0, 0);
    cam.rotation.z = Math.sin(t * 0.35) * 0.003;
    for (const s of this.shots) s.mat.uniforms.uFeather.value = s.d.finale ? fin * 0.6 : 0;

    // dressing
    const at = this.atmos.uniforms;
    at.uDust.value = lead.d.dust ? 0.8 : 0.35;
    at.uEmber.value = lead.d.embers || lead.d.id === 'shot_sentinel' ? 0.9 : 0.2;
    at.uSand.value = lead.d.sand ? sstep(0.68, 0.71, b) : 0;
    at.uSandX.value = 0.05 - x;
    this.flash = flash * 0.9;
    this.shake = lead.d.id === 'shot_arrive' ? Math.max(0, 1 - k * 4) * 0.4 : 0;
  }
}
