import * as THREE from 'three';
import { GLSL_NOISE, rng, damp, gauss, clamp, sstep, easeInOut, glowSprite } from '../core/util.js';

// The Loom's branches: braided bundles of thousands of fine glowing fibres. The camera skims each branch so
// close that the strands fill the frame, and the film for that branch plays *through* the fibres.
export const FILMS = [
  { id: 'avengers-2012', branch: 0, title: 'THE AVENGERS', year: '2012' },
  { id: 'age-of-ultron', branch: 0, title: 'AGE OF ULTRON', year: '2015' },
  { id: 'infinity-war', branch: 1, title: 'INFINITY WAR', year: '2018' },
  { id: 'endgame', branch: 1, title: 'ENDGAME', year: '2019' },
  { id: 'first-steps', branch: 2, title: 'FIRST STEPS', year: '2025' },
];

const Z0 = 22, Z1 = -300, ZEND = -338;
const camPath = (z, out = new THREE.Vector3()) => out.set(Math.sin(z * 0.021) * 2.2, 1.2 * Math.sin(z * 0.017 + 1.0), z);
const conv = (z) => sstep(ZEND, -240, z);
const BRANCHES = [
  { zc: -62, ang: -0.45, side: 1 },
  { zc: -148, ang: 2.75, side: -1 },
  { zc: -230, ang: 0.6, side: 1 },
];
const WIN = 17; // half length of each film window along z
const filmZ = (f) => { const sib = FILMS.filter((g) => g.branch === f.branch); return BRANCHES[f.branch].zc + (sib.length < 2 ? 0 : sib.indexOf(f) === 0 ? 19 : -19); };

function center(i, z, out = new THREE.Vector3()) {
  const b = BRANCHES[i];
  const near = gauss(z, b.zc, 36);
  const d = (16 - 12.2 * near) * conv(z);
  const a = b.ang + 0.25 * Math.sin(z * 0.025 + i * 2.1);
  camPath(z, out);
  return out.add(new THREE.Vector3(Math.cos(a) * d, Math.sin(a) * d * 0.75, 0));
}

const SHARED = /* glsl */`
uniform float uTime, uPump, uHL, uEnd;
uniform vec2 uRes;
uniform sampler2D uVidA, uVidB; uniform float uWA, uWB, uVidOn;
float hsh(float n){ return fract(sin(n*127.1)*43758.5453); }
vec3 film(vec2 suv, float wz, vec3 nrm, out float win){
  vec2 uv = suv;
  float a = uRes.x/uRes.y, va = 16./9.;
  if (a > va) uv.y = (uv.y-.5)*va/a + .5; else uv.x = (uv.x-.5)*a/va + .5;
  uv += nrm.xy*.012;
  uv = clamp(uv*.94 + .03, 0., 1.);
  float near = smoothstep(70., 8., abs(wz - cameraPosition.z));
  win = max(uWA, uWB) * uVidOn * near * .35;   // just a reflection on the fibres: the picture itself plays centre frame
  return uWA > uWB ? texture2D(uVidA, uv).rgb : texture2D(uVidB, uv).rgb;
}`;

const TUBE_VS = /* glsl */`
uniform float uTime, uR; attribute float aTaper;
varying vec2 vUv; varying vec3 vN, vW; varying float vTaper;
${GLSL_NOISE}
void main(){
  vUv = uv; vTaper = aTaper;
  vec3 p = position - normal*uR*(1.-aTaper);
  float ridge = vnoise(vec2(uv.y*28., uv.x*90.)) * .5 + vnoise(vec2(uv.y*70., uv.x*260. - uTime*.3))*.5;
  p += normal * (ridge - .5) * uR * .28 * aTaper;
  vec4 w = modelMatrix*vec4(p,1.); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal);
  gl_Position = projectionMatrix*viewMatrix*w;
}`;

const TUBE_FS = /* glsl */`
${SHARED}
uniform float uSeed, uRich;
varying vec2 vUv; varying vec3 vN, vW; varying float vTaper;
${GLSL_NOISE}
float strands(float s, float wBase, float seed, out float idv){
  float id = floor(s); idv = id; float f = fract(s);
  float w = wBase * mix(.35, 1., hsh(id+seed));
  float fw = fwidth(s);
  float l = 1. - smoothstep(w - fw, w + fw, abs(f-.5));
  return mix(l, w*2., smoothstep(.25, .9, fw));
}
void main(){
  float wz = vW.z;
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  float fres = pow(1. - abs(dot(N, V)), 2.5);
  float id1, id2, id3;
  float s1 = vUv.y*38. + wz*.55 + sin(wz*.11 + vUv.y*9. + uSeed)*.8;
  float s2 = vUv.y*120. - wz*1.2 + vnoise(vec2(vUv.y*20., wz*.2))*2.;
  float s3 = vUv.y*340. + wz*2.6;
  float f1 = strands(s1, .18, uSeed, id1);
  float f2 = strands(s2, .14, uSeed+7., id2);
  float f3 = strands(s3, .12, uSeed+3., id3);
  float b1 = .35 + .65*hsh(id1+uSeed), b2 = .3 + .7*hsh(id2+uSeed*3.), b3 = hsh(id3);
  float pulse = pow(fract(wz*.035 + hsh(id1)*7. + uTime*(.35+hsh(id1+2.)*.6)), 18.) * 2.2;
  float fill = smoothstep(-24., 0., uPump*${(Z0 - ZEND).toFixed(1)} - (${Z0.toFixed(1)} - wz));
  float fib = f1*b1*(1.+pulse) + f2*b2*.6 + f3*b3*.35;
  float win; vec3 mov = film(gl_FragCoord.xy/uRes, wz, N, win);
  vec3 green = mix(vec3(.05,.55,.24), vec3(.35,1.,.6), b1);
  vec3 base = green * fib * (.06 + .3*fill) * (.45 + .55*uHL);
  base += mix(vec3(.4,1.,.65), vec3(1.,.82,.4), .55) * f1 * pulse * fill * .45;
  vec3 movie = mov * (.45 + 1.1*fib) * (.7 + .4*uHL);
  vec3 col = mix(base, movie + base*.25, win * uRich);
  col += vec3(.1,.7,.35) * fres * (.08 + .2*uHL) * fill * (1.-win*.7);
  col = mix(col, mix(vec3(.6,.7,.75), spectrum(vUv.y*2. + wz*.02 + uTime*.2), .4) * fib * 1.1, uEnd*.45);
  float alpha = clamp(.7 + fib*.6 + win, 0., 1.) * smoothstep(0., .15, vTaper);
  gl_FragColor = vec4(col, alpha);
}`;

const LINE_VS = /* glsl */`
attribute float aT, aSeed; uniform float uTime;
varying float vT, vSeed; varying vec3 vW;
void main(){ vT = aT; vSeed = aSeed;
  vec3 p = position;
  p += vec3(sin(uTime*.6 + aSeed*30. + aT*12.), cos(uTime*.5 + aSeed*20. + aT*9.), 0.) * .05;
  vec4 w = modelMatrix*vec4(p,1.); vW = w.xyz;
  gl_Position = projectionMatrix*viewMatrix*w; }`;

const LINE_FS = /* glsl */`
${SHARED}
${GLSL_NOISE}
uniform float uBright;
varying float vT, vSeed; varying vec3 vW;
void main(){
  float wz = vW.z;
  float fill = smoothstep(-24., 0., uPump*${(Z0 - ZEND).toFixed(1)} - (${Z0.toFixed(1)} - wz));
  float pulse = pow(fract(vT*3. - uTime*(.25 + vSeed*.5) + vSeed*9.), 30.) * 3.;
  float b = (.25 + .75*fract(vSeed*91.7)) * (.35 + .8*fill) + pulse*fill;
  vec3 col = mix(vec3(.04,.5,.22), vec3(.5,1.,.7), fract(vSeed*13.3)) * b;
  float win; vec3 mov = film(gl_FragCoord.xy/uRes, wz, vec3(0.), win);
  col = mix(col, mov*1.2*(.5+pulse) + col*.2, win*.8);
  col = mix(col, mix(vec3(.6,.7,.75), spectrum(vT*3. + uTime*.3 + vSeed), .4) * b, uEnd*.45);
  float fade = smoothstep(0., .06, vT) * smoothstep(1., .94, vT);
  gl_FragColor = vec4(col * uBright * fade * (.6+.4*uHL), 1.);
}`;

export class Branches {
  constructor() {
    const s = (this.scene = new THREE.Scene());
    this.fogColor = new THREE.Color(0x020e0a);
    s.background = this.fogColor.clone();
    this.camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.05, 700);
    this.look = { bloom: 0.55, radius: 0.6, threshold: 0.62, vig: 1.2, grain: 0.05, ca: 0.004, sat: 1.08, tint: [0.95, 1.04, 0.99], lift: [0, 0.004, 0.003], exposure: 1.05 };
    this.uTime = { value: 0 };
    this.uPump = { value: 0 };
    this.uEnd = { value: 0 };
    const pr = Math.min(devicePixelRatio, 2);
    this.uRes = { value: new THREE.Vector2(innerWidth * pr, innerHeight * pr) };

    this.videos = FILMS.map((f) => {
      const v = document.createElement('video');
      Object.assign(v, { src: `/films/${f.id}.mp4`, muted: true, loop: true, playsInline: true, preload: 'auto' });
      v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
      const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace;
      return { f, v, t, z: filmZ(f) };
    });
    this.black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;

    this.buildSky();
    this.buildBranches();
    this.buildFarFibres();
    this.buildMotes();
    this.buildTree();
    this.buildNexus();
    this.buildScreen();
    this.lookAt = new THREE.Vector3(0, 0, -20);
    this.active = null;
  }

  uniformsFor(i, extra = {}) {
    const vids = this.videos.filter((v) => v.f.branch === i);
    return {
      uTime: this.uTime, uPump: this.uPump, uEnd: this.uEnd, uRes: this.uRes, uHL: { value: 0 },
      uVidA: { value: vids[0] ? vids[0].t : this.black }, uVidB: { value: vids[1] ? vids[1].t : this.black },
      uWA: { value: 0 }, uWB: { value: 0 }, uVidOn: { value: i < 0 ? 0 : 1 },
      ...extra,
    };
  }

  buildSky() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, uEnd: this.uEnd }, side: THREE.BackSide, depthWrite: false,
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime, uEnd; varying vec3 vD; ${GLSL_NOISE}
        void main(){ vec3 d = normalize(vD);
          float f = fbm3(d*2.4 + vec3(0., uTime*.015, uTime*.01));
          vec3 c = mix(vec3(.002,.016,.011), vec3(.01,.07,.05), pow(f,2.));
          float fw = pow(max(0., -d.z), 5.);
          float shafts = pow(vnoise(vec2(atan(d.y,d.x)*7., uTime*.05)), 3.);
          c += vec3(.004,.03,.017) * fw * (.4 + shafts) * (1.-uEnd);
          c += mix(vec3(.5,.6,.65), spectrum(uTime*.1 + d.x*2.), .35) * pow(max(0.,-d.z), 14.) * uEnd * .5;
          float st = step(.998, hash13(floor(d*380.))); c += st*vec3(.5,1.,.7)*.25;
          gl_FragColor = vec4(c, 1.); }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(600, 48, 32), mat);
    this.scene.add(this.sky);
  }

  tube(curve, segs, R, radial, taperFn, mat) {
    const g = new THREE.TubeGeometry(curve, segs, R, radial, false);
    const tp = new Float32Array(g.attributes.position.count);
    for (let k = 0; k <= segs; k++) for (let j = 0; j <= radial; j++) tp[k * (radial + 1) + j] = taperFn(k / segs);
    g.setAttribute('aTaper', new THREE.BufferAttribute(tp, 1));
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    this.scene.add(m);
    return m;
  }

  tubeMat(i, R, seed, rich = 1) {
    return new THREE.ShaderMaterial({
      uniforms: this.uniformsFor(i, { uR: { value: R }, uSeed: { value: seed }, uRich: { value: rich } }),
      vertexShader: TUBE_VS, fragmentShader: TUBE_FS, transparent: true, depthWrite: true,
    });
  }

  buildBranches() {
    const r = rng(7);
    this.hl = [];
    BRANCHES.forEach((b, i) => {
      const zs = Z0 + 30, ze = ZEND;
      const pts = (fn) => { const a = []; for (let z = zs; z >= ze; z -= 2) a.push(fn(z)); return new THREE.CatmullRomCurve3(a); };
      const mats = [];
      // braid of 4 strands around the branch centre
      for (let k = 0; k < 4; k++) {
        const ph = (k / 4) * Math.PI * 2, rr = k % 2 ? 1.0 : 0.8;
        const curve = pts((z) => {
          const c = center(i, z), tw = z * 0.09 * b.side + ph;
          return c.add(new THREE.Vector3(Math.cos(tw) * rr, Math.sin(tw) * rr, 0).multiplyScalar(conv(z) * 0.9 + 0.1));
        });
        const R = 0.95 - k * 0.08;
        const m = this.tubeMat(i, R, k * 3.1 + i, 1);
        this.tube(curve, 900, R, 40, (u) => sstep(0, 0.02, u), m);
        mats.push(m);
      }
      // offshoots splitting off and wandering away (Yggdrasil)
      for (let k = 0; k < 7; k++) {
        const z0 = b.zc + 70 - r() * 140, len = 40 + r() * 70;
        const dir = new THREE.Vector3(r() - 0.5, r() - 0.5, 0).normalize();
        const curve = pts((z) => {
          const c = center(i, Math.max(z, ZEND));
          const u = clamp((z0 - z) / len);
          return c.add(dir.clone().multiplyScalar(Math.pow(u, 1.6) * (6 + k * 2) + Math.sin(z * 0.08 + k) * u));
        });
        const R = 0.16 + r() * 0.16;
        const m = this.tubeMat(i, R, 20 + k, 0.7);
        const u0 = (zs - z0) / (zs - ze), u1 = (zs - (z0 - len)) / (zs - ze);
        this.tube(curve, 500, R, 12, (u) => (u < u0 ? 0 : sstep(u0, u0 + 0.02, u) * (1 - sstep(u0, u1, u))), m);
        mats.push(m);
      }
      // hundreds of hair-fine filaments spiralling round the bundle
      const N = 130, P = 260, pos = new Float32Array(N * P * 3), aT = new Float32Array(N * P), aS = new Float32Array(N * P), idx = [];
      for (let f = 0; f < N; f++) {
        const ph = r() * 6.28, rad = 1.2 + Math.pow(r(), 1.8) * 2.6, tw = (0.04 + r() * 0.12) * (r() < 0.5 ? -1 : 1), seed = r();
        const fs = zs - r() * 60, fe = Math.max(ze, fs - 120 - r() * 300);
        for (let k = 0; k < P; k++) {
          const u = k / (P - 1), z = fs + (fe - fs) * u;
          const c = center(i, z), a = ph + z * tw, rr = rad * (0.9 + 0.2 * Math.sin(z * 0.05 + seed * 9)) * (conv(z) * 0.9 + 0.1);
          const o = f * P + k;
          pos[o * 3] = c.x + Math.cos(a) * rr; pos[o * 3 + 1] = c.y + Math.sin(a) * rr; pos[o * 3 + 2] = z;
          aT[o] = u; aS[o] = seed;
          if (k < P - 1) idx.push(o, o + 1);
        }
      }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      lg.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
      lg.setAttribute('aSeed', new THREE.BufferAttribute(aS, 1));
      lg.setIndex(idx);
      const lm = new THREE.ShaderMaterial({ uniforms: this.uniformsFor(i, { uBright: { value: 0.45 } }), vertexShader: LINE_VS, fragmentShader: LINE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const lines = new THREE.LineSegments(lg, lm); lines.frustumCulled = false; this.scene.add(lines);
      mats.push(lm);
      this.hl.push(mats);
    });
  }

  buildFarFibres() {
    const r = rng(31), N = 140, P = 90;
    const pos = new Float32Array(N * P * 3), aT = new Float32Array(N * P), aS = new Float32Array(N * P), idx = [];
    for (let f = 0; f < N; f++) {
      const a0 = r() * 6.28, d0 = 6 + Math.pow(r(), 0.6) * 60, fr = 0.008 + r() * 0.03, ph = r() * 10, amp = 2 + r() * 10, seed = r();
      const zs = Z0 + 40 - r() * 100, ze = Math.max(ZEND, zs - 100 - r() * 300);
      for (let k = 0; k < P; k++) {
        const u = k / (P - 1), z = zs + (ze - zs) * u, c = conv(z), a = a0 + Math.sin(z * fr + ph) * 0.6;
        const p = camPath(z), o = f * P + k;
        pos[o * 3] = p.x + Math.cos(a) * (d0 + Math.sin(z * fr * 2 + ph) * amp) * c;
        pos[o * 3 + 1] = p.y + Math.sin(a) * (d0 + Math.cos(z * fr * 1.7 + ph) * amp) * c * 0.75;
        pos[o * 3 + 2] = z;
        aT[o] = u; aS[o] = seed;
        if (k < P - 1) idx.push(o, o + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(aS, 1));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ uniforms: this.uniformsFor(-1, { uBright: { value: 0.07 } }), vertexShader: LINE_VS, fragmentShader: LINE_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    m.uniforms.uHL.value = 0.6;
    const l = new THREE.LineSegments(g, m); l.frustumCulled = false; this.scene.add(l);
  }

  buildMotes() {
    const r = rng(5), N = 2600, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const z = Z0 - r() * (Z0 - ZEND), p = camPath(z), a = r() * 6.28, d = 0.6 + Math.pow(r(), 1.5) * 14;
      pos.set([p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, z], i * 3); seed[i] = r();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.moteMat = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, map: { value: glowSprite(64) }, uEnd: this.uEnd }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float seed; uniform float uTime; varying float vA, vS;
        void main(){ vec3 p = position + vec3(sin(uTime*.4+seed*30.), cos(uTime*.3+seed*20.), 0.)*.3; vS = seed;
          vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv;
          gl_PointSize = (1.5 + seed*5.) * (12./-mv.z); vA = smoothstep(80., 6., -mv.z) * smoothstep(.3, 2., -mv.z) * (.4+.6*sin(uTime*2.+seed*40.)); }`,
      fragmentShader: `uniform sampler2D map; uniform float uEnd; varying float vA, vS; ${GLSL_NOISE}
        void main(){ float a = texture2D(map, gl_PointCoord).a * vA; vec3 c = mix(vec3(.5,1.,.7), vec3(.7,.8,.85), uEnd); gl_FragColor = vec4(c*a*.3, 1.); }`,
    });
    const pts = new THREE.Points(g, this.moteMat); pts.frustumCulled = false; this.scene.add(pts);
  }

  buildTree() {
    // Yggdrasil: where every branch converges, the timelines braid into the World Tree
    const tx = new THREE.TextureLoader().load('/art/web/yggdrasil.jpg'); tx.colorSpace = THREE.SRGBColorSpace;
    this.treeMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: tx }, uA: { value: 0 }, uGhost: { value: 0 }, uTime: this.uTime }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uA, uGhost, uTime; varying vec2 vUv; ${GLSL_NOISE}
        void main(){ vec3 c = texture2D(uMap, vUv).rgb;
          vec2 cq = (vUv - vec2(.5, .45)) * vec2(1.6, 1.); float e = smoothstep(.95, .35, length(cq)) * smoothstep(0., .08, vUv.y) * smoothstep(1., .78, vUv.y) * smoothstep(0., .1, vUv.x) * smoothstep(1., .9, vUv.x);
          // the tree lights up from the trunk to the canopy as it is revealed, and its light breathes
          float grow = smoothstep(uA*1.25 - .25, uA*1.25, 1. - vUv.y + .02*vnoise(vUv*40.)) ;
          float br = .85 + .15*sin(uTime*1.3 + vUv.y*6.);
          // long before the reveal it hangs in the far dark as a faint ghost, so the journey has somewhere to go
          float ghost = uGhost * (.75 + .25*sin(uTime*.7 + vUv.x*5.)) * smoothstep(.0, .5, dot(c, vec3(.33)));
          gl_FragColor = vec4(c * e * max(1. - grow, ghost) * br * 1.25, 1.); }`,
    });
    // sits far beyond the convergence, trunk rooted at the nexus; the camera tilts up to take it in whole
    this.tree = new THREE.Mesh(new THREE.PlaneGeometry(290, 163), this.treeMat);
    const p = camPath(ZEND - 130); this.tree.position.set(p.x, p.y + 62, p.z);
    this.tree.renderOrder = -1;
    this.scene.add(this.tree);
  }

  buildNexus() {
    this.nexusMat = new THREE.SpriteMaterial({ map: glowSprite(256), color: 0x66ffaa, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    this.nexus = new THREE.Sprite(this.nexusMat);
    this.nexus.position.copy(camPath(ZEND - 6));
    this.scene.add(this.nexus);
  }

  buildScreen() {
    // the branch's film, woven out of the same threads, held dead centre in frame while the camera skims the branch
    this.scrMat = new THREE.ShaderMaterial({
      uniforms: { uVid: { value: this.black }, uA: { value: 0 }, uTime: this.uTime, uRes: this.uRes, uEnd: this.uEnd },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `uniform sampler2D uVid; uniform float uA, uTime; uniform vec2 uRes; varying vec2 vUv; ${GLSL_NOISE}
        float hh(float n){ return fract(sin(n*127.1)*43758.5453); }
        void main(){
          float asp = uRes.x / uRes.y;
          vec2 p = (vUv - .5) * vec2(asp, 1.);
          float W = min(.62 * asp, 1.02) * .5, H = W * 9. / 16.;
          vec2 q = p / vec2(W, H);                                   // -1..1 inside the frame
          vec2 uv = q * .5 + .5;
          // edges fray into loose threads instead of a hard rectangle
          float fray = .07 * (vnoise(vec2(uv.y * 30., uTime * .4)) - .5) + .05 * (vnoise(vec2(uv.x * 26., uTime * .3 + 9.)) - .5);
          vec2 e = 1. - abs(q) + fray;
          float m = smoothstep(0., .16, e.x) * smoothstep(0., .2, e.y);
          if (m <= 0.) discard;
          // horizontal fibres the picture is carried on, drifting like the Loom's threads
          float s = uv.y * 150. + sin(uv.x * 5. + uTime * .5) * 1.4 + vnoise(vec2(uv.x * 3., uv.y * 40.)) * 2.;
          float id = floor(s), f = fract(s);
          float strand = smoothstep(.5, .12, abs(f - .5)) * (.55 + .45 * hh(id));
          float pulse = pow(fract(uv.x * .6 - uTime * (.15 + hh(id + 3.) * .3) + hh(id) * 5.), 22.) * 1.5;
          vec3 v = texture2D(uVid, clamp(uv, 0., 1.)).rgb;
          vec3 col = v * (.4 + .85 * strand) + vec3(.4, 1., .65) * pulse * strand * .25;
          col = mix(col, col * vec3(.7, 1.1, .85), (1. - m) * .8);   // frayed edge goes Loom-green
          gl_FragColor = vec4(col * m * uA, 1.);
        }`,
    });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.scrMat);
    q.frustumCulled = false; q.renderOrder = 20;
    this.scene.add(q);
  }

  resize(a) {
    this.camera.aspect = a; this.camera.updateProjectionMatrix();
    const pr = Math.min(devicePixelRatio, 2);
    this.uRes.value.set(innerWidth * pr, innerHeight * pr);
  }

  update(lp, t, dt, mouse) {
    this.uTime.value = t;
    const z = THREE.MathUtils.lerp(Z0, Z1, easeInOut(clamp(lp)) * 0.15 + clamp(lp) * 0.85);
    const cam = this.camera;
    camPath(z, cam.position);
    { const fi = BRANCHES.findIndex((b) => Math.abs(z - b.zc) < 70);
      if (fi >= 0) { let fw = 0; for (const v of this.videos) if (v.f.branch === fi) fw = Math.max(fw, sstep(0.1, 0.6, gauss(z - 9, v.z, WIN * 0.75)));
        this._close = damp(this._close || 0, fw, 2.5, dt);
        cam.position.lerp(center(fi, z - 2), 0.62 * this._close); } else this._close = damp(this._close || 0, 0, 2.5, dt); }
    cam.position.x += mouse.x * 0.35; cam.position.y += mouse.y * 0.25;

    let best = null, bw = 0;
    for (const v of this.videos) {
      const w = gauss(z - 9, v.z, WIN * 0.75);
      const want = w > 0.08;
      if (want && v.v.paused) v.v.play().catch(() => {});
      if (!want && !v.v.paused) v.v.pause();
      if (w > bw) { bw = w; best = v; }
    }
    this.hl.forEach((mats, i) => {
      const w = gauss(z, BRANCHES[i].zc, 40);
      const vs = this.videos.filter((v) => v.f.branch === i).map((v) => sstep(0.12, 0.55, gauss(z - 9, v.z, WIN * 0.75)));
      for (const m of mats) {
        const u = m.uniforms;
        u.uHL.value = damp(u.uHL.value, w, 3, dt);
        u.uWA.value = damp(u.uWA.value, vs[0], 4, dt); u.uWB.value = damp(u.uWB.value, vs[1], 4, dt);
      }
    });
    const ahead = camPath(z - 18);
    const tr = sstep(0.62, 0.86, lp) * (1 - sstep(0.04, 0.3, bw));
    ahead.lerp(this.tree.position, tr * 0.8);
    const bi = BRANCHES.findIndex((b) => Math.abs(z - b.zc) < 70);
    if (bi >= 0) ahead.lerp(center(bi, z - 10), 0.62 * gauss(z, BRANCHES[bi].zc, 44));
    // steer by direction, never by a point the camera can overtake on a fast scroll (that flipped it round),
    // and never let it look back down the path
    const want = ahead.sub(cam.position).normalize();
    if (want.z > -0.3) { want.z = -0.3; want.normalize(); }
    this.lookDir = this.lookDir || want.clone();
    this.lookDir.lerp(want, 1 - Math.exp(-dt * 4)).normalize();
    if (this.lookDir.z > -0.3) { this.lookDir.z = -0.3; this.lookDir.normalize(); }
    this.lookAt.copy(cam.position).addScaledVector(this.lookDir, 20);
    cam.lookAt(this.lookAt);
    cam.rotation.z += Math.sin(z * 0.018) * 0.05;

    this.treeMat.uniforms.uA.value = tr * (1 - sstep(0.93, 1, lp) * 0.6);
    this.treeMat.uniforms.uGhost.value = 0.3 * this.uPump.value * (1 - bw * 0.6);
    this.tree.lookAt(cam.position);
    const end = sstep(0.86, 1, lp);
    this.uEnd.value = end;
    this.nexus.scale.setScalar(0.01 + end * 34 + Math.sin(t * 8) * 1.2 * end);
    this.nexusMat.color.setRGB(0.3 + end * 0.7, 0.8 + end * 0.2, 0.5 + end * 0.5);
    { const w = best ? sstep(0.15, 0.6, bw) : 0;
      if (best && w > 0.02) this.scrMat.uniforms.uVid.value = best.t;
      this.scrMat.uniforms.uA.value = damp(this.scrMat.uniforms.uA.value, w * 0.95, 4, dt); }
    this.active = best && bw > 0.4 ? { branch: best.f.branch, film: best.f } : null;
    return this.active;
  }
}
