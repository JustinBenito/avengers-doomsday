import * as THREE from 'three';

// Paper cut-out puppets: a picture is cut into pieces (body, arms, head, props) by polygons, each piece pinned at a joint.
// Every pixel belongs to exactly one piece (a mask decides), each piece gets a white scissor-cut border, a cardboard back
// with a little thickness, a soft drop shadow on the layer beneath and a real shadow on the ground.

const HEAD = /* glsl */`
  uniform sampler2D uMask; uniform float uId, uCap, uSelf, uBack, uPaper; uniform vec2 uPv, uO, uWH; uniform vec3 uTint;
  float pid(vec2 uv){ return floor(texture2D(uMask, uv).r * 255. / 40. + .5); }
  float mine(vec2 uv){
    float inb = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
    float id = pid(uv);
    float m = step(abs(id - uId), .5);
    // round joint: a part also owns the body's pixels in a disc around its pin, so it never opens a gap when it turns
    if (uId > .5) m = max(m, step(length((uv - uPv) * uWH), uCap) * step(id, .5));
    return m * inb;
  }
  float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
  // morphological erosion/opening on the cut-out alpha: anything thinner than ~3 texels (electric crackle, stray
  // hair, compression fringe) is not part of the paper, so it gets neither ink nor a border
  float er(sampler2D map, vec2 uv, vec2 t){ return min(min(texture2D(map, uv + vec2(t.x, 0.)).a, texture2D(map, uv - vec2(t.x, 0.)).a), min(texture2D(map, uv + vec2(0., t.y)).a, texture2D(map, uv - vec2(0., t.y)).a)); }
  float opn(sampler2D map, vec2 uv, vec2 t){ return max(er(map, uv, t), max(max(er(map, uv + vec2(t.x, 0.), t), er(map, uv - vec2(t.x, 0.), t)), max(er(map, uv + vec2(0., t.y), t), er(map, uv - vec2(0., t.y), t)))); }
  // the paper margin follows the silhouette only (never the internal cut lines between pieces), with a wobble like a
  // hand-held scissor cut
  float paperA(sampler2D map, vec2 uv, out float img){
    vec2 tx = uO / 6. * 1.6;
    float a = texture2D(map, uv).a * smoothstep(.3, .6, opn(map, uv, tx)); img = a * mine(uv);
    if (uPaper < .5) return img;
    float wob = .7 + .6 * vn(uv * uWH * 7.) + .15 * vn(uv * uWH * 31.);
    vec2 tb = tx * 1.6; float d = step(.6, er(map, uv, tb));
    for (int i = 0; i < 12; i++){ float an = float(i) * .5236; vec2 o = vec2(cos(an), sin(an)) * uO * wob; d = max(d, step(.6, er(map, uv + o, tb))); }
    return max(img, d * mine(uv));
  }
  float fib(vec2 uv){ vec2 p = floor(uv * uWH * 260.); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
`;

function paperMaterial(map, U, back) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <map_fragment>', /* glsl */`
        float img; float pa = paperA(map, vMapUv, img);
        vec4 tc = texture2D(map, vMapUv);
        float fb = fib(vMapUv);
        float grain = vn(vMapUv * uWH * 90.);
        vec3 paper = vec3(.86, .83, .75) * (.9 + .06 * fb + .06 * grain);          // newsprint stock
        // printed photo: faded, slightly desaturated ink with a 45deg halftone screen in the mids and shadows
        vec3 ink = tc.rgb * uTint;
        float il = dot(ink, vec3(.299, .587, .114));
        ink = mix(vec3(il), ink, .78) * vec3(1.02, 1., .93);
        ink = mix(ink, paper * il * 1.15, .12);                                       // ink sits in the paper
        vec2 hp = mat2(.7071, -.7071, .7071, .7071) * (vMapUv * uWH * 95.);
        float hd = length(fract(hp) - .5), hr = sqrt(clamp(1. - il * 1.15, 0., 1.)) * .62;
        float aa = max(fwidth(hd) * 1.2, .02);
        float dot = 1. - smoothstep(hr - aa, hr + aa, hd);
        vec3 printed = mix(ink * 1.12, ink * .62, dot * .55);
        printed *= .94 + .06 * fb;
        vec3 pcol = mix(paper, printed, smoothstep(.4, .7, img));
        vec3 board = vec3(.21, .14, .08) * (.85 + .15 * fb);
        if (!gl_FrontFacing || uBack > .5) pcol = board;
        diffuseColor.rgb *= pcol;
        diffuseColor.a = smoothstep(.42, .58, pa);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += pcol * uSelf * (uBack > .5 ? .3 : mix(.22, 1., smoothstep(.4, .7, img)));');
  };
  m.customProgramCacheKey = () => 'paper-v1';
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5, side: THREE.DoubleSide });
  d.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
      .replace('#include <alphatest_fragment>', 'float img; if (paperA(map, vMapUv, img) < .5) discard;');
  };
  d.customProgramCacheKey = () => 'paper-depth-v1';
  return { m, d };
}

function dropShadowMaterial(map, U) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, ...U, uOp: { value: 0.45 } }, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vMapUv; void main(){ vMapUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform sampler2D map; uniform float uOp; varying vec2 vMapUv; ${HEAD}
      void main(){ float img; float a = paperA(map, vMapUv, img); if (a < .5) discard; gl_FragColor = vec4(0., 0., 0., uOp); }`,
  });
}

let _pin;
function pinMaterial() {
  return (_pin ||= new THREE.MeshStandardMaterial({ color: 0xc9a25a, metalness: 1, roughness: 0.3 }));
}

export class PaperPuppet {
  constructor(id, rig, map, meta, { paper = true, height } = {}) {
    this.id = id; this.rig = rig;
    const Hh = height || rig.h, W = Hh * (meta.w / meta.h);
    this.W = W; this.H = Hh;
    // part mask: every pixel belongs to one piece; later parts win where polygons overlap
    const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const cx = cv.getContext('2d'); cx.fillStyle = '#000'; cx.fillRect(0, 0, S, S);
    rig.parts.forEach((p, i) => { cx.fillStyle = `rgb(${(i + 1) * 40},0,0)`; cx.beginPath(); p.poly.forEach(([u, v], k) => (k ? cx.lineTo(u * S, v * S) : cx.moveTo(u * S, v * S))); cx.closePath(); cx.fill(); });
    const mask = new THREE.CanvasTexture(cv); mask.magFilter = mask.minFilter = THREE.NearestFilter; mask.generateMipmaps = false;
    this.root = new THREE.Group();   // at the feet
    this.yaw = new THREE.Group();    // turns to face the camera
    this.hinge = new THREE.Group();  // pop-up hinge along the feet
    this.body = new THREE.Group();   // whole-body motion (bob, lunge, shrink)
    this.root.add(this.yaw); this.yaw.add(this.hinge); this.hinge.add(this.body);
    this.pieces = []; this.parts = {}; this.uniforms = [];
    const o = new THREE.Vector2(6 / meta.w, 6 / meta.h).multiplyScalar(Math.max(1, meta.h / 900));
    const pv = (u, v) => new THREE.Vector2((u - 0.5) * W, (1 - v) * Hh);
    const mkPiece = (idx, part) => {
      const pvUV = part ? new THREE.Vector2(part.pv[0], 1 - part.pv[1]) : new THREE.Vector2(0.5, 0);
      const U = {
        uMask: { value: mask }, uId: { value: idx }, uPv: { value: pvUV }, uCap: { value: part ? Hh * 0.045 : 0 }, uO: { value: o },
        uWH: { value: new THREE.Vector2(W, Hh) }, uSelf: { value: 0.45 }, uBack: { value: 0 }, uPaper: { value: paper ? 1 : 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) },
      };
      this.uniforms.push(U);
      const g = new THREE.Group();
      const p0 = part ? pv(part.pv[0], part.pv[1]) : new THREE.Vector2(0, 0);
      const geo = new THREE.PlaneGeometry(W, Hh).translate(-p0.x, Hh / 2 - p0.y, 0);
      const { m, d } = paperMaterial(map, U, false);
      const mesh = new THREE.Mesh(geo, m); mesh.customDepthMaterial = d; mesh.castShadow = true; mesh.receiveShadow = true;
      g.add(mesh);
      if (paper) {
        // cardboard thickness behind the face
        const bU = { ...U, uBack: { value: 1 } };
        const bm = paperMaterial(map, bU, true).m;
        const back = new THREE.Mesh(geo, bm); back.position.set(0.004, -0.004, -0.006); g.add(back);
        if (part) {
          // soft drop shadow onto the layer beneath + a brass split pin through the joint
          const sh = new THREE.Mesh(geo, dropShadowMaterial(map, U)); sh.position.set(0.025, -0.03, -0.012); sh.renderOrder = 1; g.add(sh);
          const pin = new THREE.Mesh(new THREE.CylinderGeometry(Hh * 0.008, Hh * 0.008, 0.01, 16).rotateX(Math.PI / 2), pinMaterial()); pin.position.z = 0.006; pin.castShadow = true; g.add(pin);
        }
      }
      return { g, mesh, U, p0 };
    };
    const base = mkPiece(0, null);
    this.body.add(base.g); this.pieces.push(base);
    rig.parts.forEach((part, i) => {
      const pc = mkPiece(i + 1, part);
      pc.g.position.set(pc.p0.x, pc.p0.y, (part.z + 1) * (paper ? 0.03 : 0.004));
      this.body.add(pc.g); this.pieces.push(pc); this.parts[part.n] = pc;
    });
    // fx anchor (in the space of the part that carries it)
    this.fx = rig.fx || null;
    if (this.fx) {
      const host = this.fx.part ? this.parts[this.fx.part] : null, p = pv(...this.fx.at);
      this.fxLocal = host ? new THREE.Vector3(p.x - host.p0.x, p.y - host.p0.y, 0.05) : new THREE.Vector3(p.x, p.y, 0.05);
      this.fxHost = host ? host.g : this.body;
    }
  }
  fxWorld(out = new THREE.Vector3()) { this.fxHost.updateWorldMatrix(true, false); return this.fxHost.localToWorld(out.copy(this.fxLocal)); }
  set(key, v) { for (const U of this.uniforms) U[key].value = v; }
}

// shared FX sprites
export function ringTexture(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), r = size / 2;
  const g = x.createRadialGradient(r, r, r * 0.55, r, r, r);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.9)'); g.addColorStop(0.7, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); return t;
}
export function puffTexture(size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * 6.28, d = Math.random() * size * 0.22, rr = size * (0.1 + Math.random() * 0.16);
    const px = size / 2 + Math.cos(a) * d, py = size / 2 + Math.sin(a) * d;
    const g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, rr, 0, 7); x.fill();
  }
  return new THREE.CanvasTexture(c);
}
