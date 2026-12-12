import * as THREE from 'three';
import { GLSL_NOISE, clamp, damp, glowSprite } from '../core/util.js';
import { texAsync } from '../core/card.js';

// The title card: the real logo master rebuilt as a thick extruded metal slab (stacked alpha slices)
// with an in-engine bevel relight driven by the cursor. Pure black stage, like the teaser end card.
const LOGO_VS = /* glsl */`
uniform float uLayer, uLayers, uDepth;
varying vec2 vUv; varying float vL;
void main(){ vUv = uv; vL = uLayer/uLayers;
  vec3 p = position; p.z -= vL*uDepth;
  gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }`;

const LOGO_FS = /* glsl */`
uniform sampler2D uMap, uH; uniform vec2 uTexel, uLight; uniform float uP, uTime, uFront, uExit;
varying vec2 vUv; varying float vL;
${GLSL_NOISE}
void main(){
  vec4 c = texture2D(uMap, vUv);
  // reveal: a noisy wipe that burns in from the A outward, edges glow green
  float n = fbm(vUv*vec2(9.,4.))*.35;
  float wipe = uP*1.5 - (vUv.x*.9 + (1.-vUv.y)*.15) - n + .2;
  float shown = smoothstep(0., .04, wipe);
  float burn = smoothstep(.0, .03, wipe) * (1. - smoothstep(.03, .16, wipe));
  float a = c.a * shown;
  if (a < .02) discard;
  vec3 col;
  if (uFront > .5) {
    float hx = texture2D(uH, vUv+vec2(uTexel.x,0.)).r - texture2D(uH, vUv-vec2(uTexel.x,0.)).r;
    float hy = texture2D(uH, vUv+vec2(0.,uTexel.y)).r - texture2D(uH, vUv-vec2(0.,uTexel.y)).r;
    vec3 nrm = normalize(vec3(-hx*3., -hy*3., 1.));
    vec3 L = normalize(vec3(uLight*1.4, .9));
    float spec = pow(max(dot(reflect(-L, nrm), vec3(0.,0.,1.)), 0.), 28.);
    float lum = dot(c.rgb, vec3(.3,.5,.2));
    float steel = smoothstep(.2,.7,lum) * (1.-smoothstep(.0,.25, c.g - max(c.r,c.b)));
    col = c.rgb * (.85 + .25*dot(nrm, L));
    float sheen = exp(-pow((vUv.x - fract(uTime*.07)*1.8 + .4) * 6. - (vUv.y-.5)*2., 2.));
    col += vec3(.9,1.,.95) * (spec*.5 + sheen*.16) * steel;
    float trim = smoothstep(.06,.25, c.g - max(c.r,c.b));
    col += vec3(.1,.9,.35) * trim * (.12 + .12*sin(uTime*1.6));
  } else {
    float edge = 1. - vL;
    col = mix(vec3(.01,.014,.013), vec3(.05,.085,.07), edge*edge) + vec3(.0,.2,.08)*pow(edge,8.)*.5;
    col *= .6 + .5*c.a;
  }
  col += vec3(.35,1.,.55) * burn * 2.5;
  col *= 1. + uExit*1.5;
  gl_FragColor = vec4(col, a);
}`;

// the slab itself: the logo as L stacked slices, the front one relit from the height map. Also used for the finale's
// title (titleslam.js), so the title lands with the same burn-in it entered with.
export function logoSlab(map, hmap, W = 8.2, L = 26) {
  const H = W * map.image.height / map.image.width, geo = new THREE.PlaneGeometry(W, H), group = new THREE.Group(), mats = [];
  for (let i = L; i >= 0; i--) {
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: map }, uH: { value: hmap }, uTexel: { value: new THREE.Vector2(1.5 / map.image.width, 1.5 / map.image.height) },
        uLight: { value: new THREE.Vector2() }, uLayer: { value: i }, uLayers: { value: L }, uDepth: { value: 0.32 },
        uP: { value: 0 }, uTime: { value: 0 }, uFront: { value: i === 0 ? 1 : 0 }, uExit: { value: 0 },
      },
      vertexShader: LOGO_VS, fragmentShader: LOGO_FS, transparent: true, depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, m);
    mesh.renderOrder = L - i;
    group.add(mesh); mats.push(m);
  }
  return { group, mats, W, H };
}

export class LoaderScene {
  constructor(renderer) {
    this.renderer = renderer;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x000000);
    this.camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
    this.camera.position.set(0, 0, 13);

    this.smokeMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMouse: { value: new THREE.Vector2() }, uP: { value: 0 } },
      depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime,uP; uniform vec2 uMouse; varying vec2 vUv; ${GLSL_NOISE}
        void main(){ vec2 p = vUv*vec2(3.2,1.8);
          float f = fbm(p*1.1 + vec2(uTime*.02, -uTime*.015) + fbm(p*1.7+uTime*.03));
          float d = length((vUv-.5)*vec2(1.7,1.) - uMouse*vec2(.08,.05));
          float glow = exp(-d*d*9.);
          vec3 c = vec3(.004,.03,.016) * pow(f,1.8) * glow * (.4+.8*uP);
          float ang = atan(vUv.y-.55, vUv.x-.5);
          float rays = pow(.5+.5*sin(ang*9. + fbm(vec2(ang*2., uTime*.05))*6.), 3.) * exp(-d*4.5);
          c += vec3(.004,.022,.012) * rays * uP;
          gl_FragColor = vec4(c,1.); }`,
    });
    const smoke = new THREE.Mesh(new THREE.PlaneGeometry(60, 34), this.smokeMat);
    smoke.position.z = -8; s.add(smoke);

    const N = 700, pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 22; pos[i * 3 + 1] = (Math.random() - 0.5) * 12; pos[i * 3 + 2] = (Math.random() - 0.5) * 10; seed[i] = Math.random(); }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.dustMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, map: { value: glowSprite(64) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float seed; uniform float uTime; varying float vA;
        void main(){ vec3 p = position; p.y += mod(uTime*.12*(.3+seed) + seed*12., 12.) - 6.; p.x += sin(uTime*.3+seed*20.)*.3;
          vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; gl_PointSize = (4.+seed*14.)*(10./-mv.z);
          vA = (.2+.8*seed) * smoothstep(-6.,-3.,p.y) * smoothstep(6.,3.,p.y) * exp(-abs(p.x)*.12); }`,
      fragmentShader: `uniform sampler2D map; varying float vA; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vec3(.5,1.,.7)*t.a*vA*.35, 1.); }`,
    });
    s.add(new THREE.Points(dg, this.dustMat));

    this.lineMat = new THREE.ShaderMaterial({
      uniforms: { uP: { value: 0 }, uTime: { value: 0 }, uA: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uP,uTime,uA; varying vec2 vUv;
        void main(){ float y = abs(vUv.y-.5)*2.; float x = vUv.x;
          float fill = smoothstep(uP+.002, uP-.002, x);
          float core = exp(-y*y*120.); float glow = exp(-y*9.)*.25;
          float head = exp(-pow((x-uP)*80.,2.)) * 2.;
          vec3 c = vec3(.3,1.,.5)*(core+glow)*fill*.9 + vec3(.8,1.,.9)*head*(core*2.+glow) + vec3(.05,.12,.08)*core*.3;
          gl_FragColor = vec4(c*uA,1.); }`,
    });
    this.line = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 0.12), this.lineMat);
    this.line.position.set(0, -2.35, 0.5); s.add(this.line);

    this.mouse = new THREE.Vector2();
    this.progress = 0; this.exit = 0;
  }

  async init() {
    const [map, hmap] = await Promise.all([texAsync('/art/web/logo.webp'), texAsync('/art/web/logo_h.png', { srgb: false })]);
    const slab = logoSlab(map, hmap);
    this.group = slab.group; this.layers = slab.mats;
    this.group.position.y = 0.25;
    this.scene.add(this.group);
  }

  resize(a) { this.camera.aspect = a; this.camera.updateProjectionMatrix(); this.camera.position.z = a < 1.5 ? 13 * (1.5 / a) : 13; }

  update(t, dt, mouse, progress) {
    this.progress = progress;
    this.mouse.set(damp(this.mouse.x, mouse.x, 3, dt), damp(this.mouse.y, mouse.y, 3, dt));
    const g = this.group, e = this.exit;
    g.rotation.y = this.mouse.x * 0.22 + Math.sin(t * 0.4) * 0.02;
    g.rotation.x = -this.mouse.y * 0.12 + Math.sin(t * 0.33) * 0.015;
    g.position.z = e * e * 12.4;
    g.position.y = 0.25 + e * 0.6;
    for (const m of this.layers) {
      const u = m.uniforms;
      u.uP.value = progress; u.uTime.value = t; u.uExit.value = e;
      u.uLight.value.set(this.mouse.x, this.mouse.y);
    }
    this.smokeMat.uniforms.uTime.value = t; this.smokeMat.uniforms.uMouse.value.copy(this.mouse); this.smokeMat.uniforms.uP.value = progress * (1 - e);
    this.dustMat.uniforms.uTime.value = t;
    this.lineMat.uniforms.uP.value = progress; this.lineMat.uniforms.uTime.value = t;
    // once loaded the line has done its job: it fades so the 'scroll to enter' prompt sits clear of it
    // pin the line to the HTML readout: it sits a fixed gap above "TEMPORAL LOAD" and matches its width at any screen size
    const meta = this.metaEl || (this.metaEl = document.querySelector('.ld-meta'));
    if (meta) { const r = meta.getBoundingClientRect(), cam = this.camera;
      const hh = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * (cam.position.z - this.line.position.z), hw = hh * cam.aspect;
      this.line.position.y = (1 - 2 * (r.top - 26) / innerHeight) * hh;
      this.line.scale.x = (r.width * 1.15 / innerWidth) * 2 * hw / 5.6; }
    this.lineGone = progress >= 1 ? Math.min(1, (this.lineGone || 0) + dt * 1.5) : 0;
    this.lineMat.uniforms.uA.value = clamp(1 - e * 3) * (1 - this.lineGone);
  }
}
