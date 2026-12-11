import * as THREE from 'three';
import { GLSL_NOISE } from '../core/util.js';

// Full-screen Bifrost: a white, glowing tunnel of refracted light accelerating to a white blast.
export class Bifrost {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.look = { bloom: 0.85, radius: 0.85, threshold: 0.9, vig: 0.55, grain: 0.035, ca: 0.01, sat: 1.1, tint: [1, 1, 1], lift: [0, 0, 0], exposure: 1.0 };
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uQ: { value: 0 }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) }, uMouse: { value: new THREE.Vector2() } },
      depthTest: false, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader: `uniform float uTime, uQ; uniform vec2 uRes, uMouse; varying vec2 vUv; ${GLSL_NOISE}
        // The Bifrost: riding a beam of white light through a tunnel of refracted, prismatic glass.
        // Layers: luminous haze -> caustic glass bands -> fine motion lines -> prismatic filaments -> sparks -> blinding core.
        float lines(float a, float z, float dens, float len, float seed){
          float s = a*dens/6.2831853;
          float id = floor(s), f = fract(s);
          float h = hash12(vec2(id, seed));
          float w = mix(.02, .09, h);                                     // each line has its own thickness
          float across = smoothstep(w, 0., abs(f - .5));
          float along = fract(z*(.35 + h*.5) + h*7.);                       // dash travelling outwards
          float dash = smoothstep(0., .08, along) * smoothstep(len, len*.3, along);
          return across * dash * step(.35, h);
        }
        void main(){
          vec2 uv = (vUv - .5) * vec2(uRes.x/uRes.y, 1.);
          uv -= uMouse * .03;
          float q = uQ;
          float r = length(uv);
          float speed = mix(1.2, 9., q*q);
          float twist = .25 + q*.6;
          float a = atan(uv.y, uv.x) + twist/(r + .25) + uTime*.05;
          float z = .55/(r + .03) + uTime*speed*.35 + q*16.;
          vec2 tp = vec2(a/6.2831853, z*.08);

          // luminous haze: pearl white at the core, cooling to ice blue at the walls (never black)
          vec3 hazeC = mix(vec3(.62,.78,.95), vec3(1.,.98,.95), exp(-r*2.2));
          float glass = fbm(vec2(tp.x*7., z*.18));
          float glass2 = fbm(vec2(tp.x*15. + glass*.6, z*.42 - uTime*.2));
          vec3 col = hazeC * (.16 + .2*glass) * mix(1., .55, smoothstep(.15, 1.1, r)) + hazeC * .25 * exp(-r*3.5);

          // caustic bands, like light through ribbed crystal
          float caus = pow(abs(sin((glass2*6. + tp.x*24.) )), 18.) * smoothstep(.05, .45, r);
          col += vec3(.85,.95,1.) * caus * .3;

          // fine white motion lines (many) + prismatic filaments (fewer, coloured)
          float ml = lines(a, z, 220., .55, 1.) * .7 + lines(a + .4, z*1.3, 140., .4, 2.);
          col += vec3(1.) * ml * smoothstep(.04, .3, r) * (.5 + q*.8);
          vec3 pr = vec3(0.);
          for (int i = 0; i < 3; i++) {
            float fi = float(i);
            float l = lines(a + fi*1.3, z*(.8 + fi*.35), 46. + fi*31., .35, 9. + fi);
            pr += spectrum(fract(a/6.2831853*3. + fi*.21 + z*.015)) * l;
          }
          col += pr * smoothstep(.06, .4, r) * (1.1 + q*1.2);
          // chromatic fringe: the glass splits the light at the walls
          col += spectrum(fract(r*2.5 - uTime*.4 + glass)) * .12 * smoothstep(.35, 1., r);

          // sparks streaming past
          vec2 sg = vec2(a*30./6.2831853, z*2.2);
          vec2 sid = floor(sg); vec2 sf = fract(sg) - .5;
          float sh = hash12(sid);
          float spark = step(.93, sh) * smoothstep(.12, .0, length(sf*vec2(1., .25)));
          col += vec3(1.,.95,.9) * spark * 2.2 * smoothstep(.1, .5, r);

          // blinding core with a soft star
          float core = exp(-r*mix(14., 4.5, q));
          float star = pow(abs(cos(atan(uv.y,uv.x)*3.)), 40.) * exp(-r*6.) * .6;
          col += vec3(1.,.99,.96) * (core*(1.1 + q*1.8) + star);

          col *= .9 + .1*sin(uTime*13.)*q;                                  // energy flicker at speed
          float blast = smoothstep(.84, 1., q);
          col = mix(col, vec3(5.), blast);
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }
  resize() { this.mat.uniforms.uRes.value.set(innerWidth, innerHeight); }
  update(q, t, dt, mouse) {
    this.mat.uniforms.uQ.value = q; this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uMouse.value.lerp(mouse, 0.05);
  }
}
