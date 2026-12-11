import * as THREE from 'three';
import { tex } from '../core/card.js';

// Miss Minutes, as she is in the show: hand-drawn 1960s cel animation, projected as a hologram from a desk puck.
// Six drawn frames (idle, two mouth shapes, blink, two wave poses) played "on twos" like real cel animation.
const holoUniforms = { uTime: { value: 0 }, uFade: { value: 1 }, uGlitch: { value: 0 } };
const FR = { idle: 0, talkA: 1, talkB: 2, blink: 3, waveA: 4, waveB: 5, sadTalk: 6, sad: 7 };

export class MissMinutes {
  constructor() {
    const g = (this.group = new THREE.Group());
    this.uniforms = holoUniforms;
    this.pivot = new THREE.Group(); this.pivot.position.y = 0.05; g.add(this.pivot);
    const atlas = tex('/art/web/mm_cel.webp');
    atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter;
    this.celMat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: atlas }, uFrame: { value: 0 }, uTime: holoUniforms.uTime, uFade: holoUniforms.uFade, uGlitch: holoUniforms.uGlitch, uFlick: { value: 1 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uFrame, uTime, uFade, uGlitch, uFlick; varying vec2 vUv;
        float h(float x){ return fract(sin(x*91.7)*43758.5); }
        vec4 cel(vec2 uv){ uv = clamp(uv, .002, .998); vec2 cell = vec2(mod(uFrame, 4.), 1. - floor(uFrame / 4.)); return texture2D(uMap, (cell + uv) / vec2(4., 2.)); }
        void main(){
          vec2 uv = vUv;
          // projector tearing when glitching
          float band = step(.93, h(floor(uv.y*40.) + floor(uTime*24.))) * uGlitch;
          uv.x += (h(floor(uv.y*40.)+floor(uTime*30.)) - .5) * .08 * band;
          vec4 c = cel(uv);
          // soft emissive halo hugging the drawing (the projection bleeding into the air)
          float halo = 0.; for (int i = 0; i < 8; i++) { float a = float(i)*.785; halo += cel(uv + vec2(cos(a), sin(a))*.012).a; } halo /= 8.;
          float scan = .9 + .1*sin(vUv.y*420. - uTime*6.);
          vec3 col = c.rgb * scan * uFlick * 1.12;
          col += vec3(1., .55, .2) * pow(1. - vUv.y, 3.) * .08 * c.a;                 // warmed by the puck below
          vec3 glow = vec3(1., .5, .16) * halo * .55 * (1. - c.a);
          float a = max(c.a * .96, halo * .35) * uFade;
          gl_FragColor = vec4(col * c.a + glow, a); }`,
    });
    const card = (this.card = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), this.celMat));
    card.position.y = 0.4; card.renderOrder = 3;
    this.pivot.add(card);
    this.frame = FR.idle; this.nextBlink = 2; this.celT = 0;

    // projector puck + light cone
    const puck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.035, 64), new THREE.MeshPhysicalMaterial({ color: 0x1c1410, metalness: 0.9, roughness: 0.3, clearcoat: 0.5 }));
    puck.position.y = 0.0175; puck.castShadow = true; g.add(puck);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.005, 12, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff8a2c).multiplyScalar(3) }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.036; g.add(ring);
    this.coneMat = new THREE.ShaderMaterial({
      uniforms: { uTime: holoUniforms.uTime, uFade: holoUniforms.uFade }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime,uFade; varying vec2 vUv; void main(){ float a = pow(1.-vUv.y, 2.)*0.16*(0.8+0.2*sin(vUv.x*80.+uTime*4.)); gl_FragColor = vec4(vec3(1.,.5,.15)*a*uFade, 1.); }`,
    });
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.12, 0.8, 64, 1, true), this.coneMat);
    cone.position.y = 0.43; g.add(cone);
    this.light = new THREE.PointLight(0xff8030, 1.4, 2.5, 1.5); this.light.position.set(0, 0.4, 0.2); g.add(this.light);

    this.talking = false; this.wave = 0; this.fade = 1; this.sad = false;
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.8, 0.2), new THREE.MeshBasicMaterial({ visible: false }));
    this.hit.position.y = 0.4; g.add(this.hit);
  }

  update(t, dt) {
    holoUniforms.uTime.value = t;
    holoUniforms.uFade.value = this.fade;
    // cel timing: hold drawings for 2 frames at 24fps (12 drawings/s), like hand animation
    this.celT += dt;
    if (this.celT >= 1 / 12) {
      this.celT = 0;
      let f = FR.idle;
      if (this.sad) f = this.talking && Math.random() < 0.6 ? FR.sadTalk : FR.sad;   // something hit the TVA: she's frightened
      else if (this.wave > 0) f = Math.floor(t * 6) % 2 ? FR.waveA : FR.waveB;
      else if (this.talking) { const r = Math.random(); f = r < 0.42 ? FR.talkA : r < 0.78 ? FR.talkB : FR.idle; }
      else if (t > this.nextBlink) { f = FR.blink; if (t > this.nextBlink + 0.14) this.nextBlink = t + 2.2 + Math.random() * 2.8; }
      this.celMat.uniforms.uFrame.value = f;
    }
    if (this.wave > 0) this.wave -= dt;
    // a hologram, not a bouncing sticker: barely-there hover and the projector's flicker
    this.pivot.position.y = 0.05 + Math.sin(t * 1.6) * 0.003;
    const g = holoUniforms.uGlitch.value;
    this.celMat.uniforms.uFlick.value = (0.95 + 0.05 * Math.sin(t * 37) * Math.sin(t * 13)) * (g > 0 && Math.random() < 0.15 * g ? 0.4 : 1);
    this.pivot.position.x = g > 0 ? (Math.random() - 0.5) * 0.03 * g : 0;
    this.light.intensity = 1.4 * this.fade;
  }
}
