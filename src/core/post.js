import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLSL_NOISE } from './util.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uVig: { value: 0.9 },
    uGrain: { value: 0.05 },
    uCA: { value: 0.012 },
    uSat: { value: 1.0 },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1, 1, 1) },
    uShake: { value: 0 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain, uCA, uSat, uFlash, uShake;
    uniform vec2 uRes; uniform vec3 uTint, uLift, uFlashColor; varying vec2 vUv;
    ${GLSL_NOISE}
    void main(){
      vec2 uv = vUv;
      uv += (vec2(hash12(vec2(uTime*37.,1.)), hash12(vec2(uTime*53.,2.))) - .5) * uShake * 0.02;
      vec2 d = uv - .5;
      float ca = uCA * (0.3 + dot(d,d)*4.);
      vec3 c;
      c.r = texture2D(tDiffuse, uv - d*ca).r;
      c.g = texture2D(tDiffuse, uv).g;
      c.b = texture2D(tDiffuse, uv + d*ca).b;
      float l = dot(c, vec3(.2126,.7152,.0722));
      c = mix(vec3(l), c, uSat);
      c = c * uTint + uLift;
      float v = smoothstep(1.05, 0.25, length(d * vec2(1.15, 1.0)) * 1.25);
      c *= mix(1., v, uVig);
      float n = hash12(uv*uRes + fract(uTime*7.13)*917.) - .5;
      c += n * uGrain * (0.25 + sqrt(max(l,0.)));
      c = mix(c, uFlashColor * 2.5, clamp(uFlash, 0., 1.));
      gl_FragColor = vec4(max(c, 0.), 1.);
    }`,
};

export function createPost(renderer) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.8, 0.5, 0.8);
  const grade = new ShaderPass(GradeShader);
  // guards against NaN/Inf pixels (bloom would smear them into blocks)
  const clean = new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv);
      if (any(isnan(c.rgb)) || any(isinf(c.rgb))) c = vec4(0.); gl_FragColor = vec4(min(c.rgb, vec3(60.)), 1.); }`,
  });
  const out = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(clean);
  composer.addPass(bloom);
  composer.addPass(grade);
  composer.addPass(out);

  const look = { bloom: 0.8, radius: 0.5, threshold: 0.8, vig: 0.9, grain: 0.05, ca: 0.012, sat: 1, tint: [1, 1, 1], lift: [0, 0, 0], exposure: 1 };
  const cur = JSON.parse(JSON.stringify(look));

  return {
    composer, renderPass, bloom, grade,
    setScene(scene, camera) { renderPass.scene = scene; renderPass.camera = camera; },
    setLook(l) { Object.assign(look, l); },
    resize(w, h, pr) {
      composer.setPixelRatio(pr); composer.setSize(w, h);
      grade.uniforms.uRes.value.set(w * pr, h * pr);
    },
    render(dt, t) {
      const k = 1 - Math.exp(-dt * 3);
      for (const key of ['bloom', 'radius', 'threshold', 'vig', 'grain', 'ca', 'sat', 'exposure']) cur[key] += (look[key] - cur[key]) * k;
      for (const key of ['tint', 'lift']) for (let i = 0; i < 3; i++) cur[key][i] += (look[key][i] - cur[key][i]) * k;
      bloom.strength = cur.bloom; bloom.radius = cur.radius; bloom.threshold = cur.threshold;
      const u = grade.uniforms;
      u.uTime.value = t; u.uVig.value = cur.vig; u.uGrain.value = cur.grain; u.uCA.value = cur.ca; u.uSat.value = cur.sat;
      u.uTint.value.set(...cur.tint); u.uLift.value.set(...cur.lift);
      renderer.toneMappingExposure = cur.exposure;
      composer.render(dt);
    },
  };
}
