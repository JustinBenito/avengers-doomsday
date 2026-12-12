import * as THREE from 'three';
import { logoSlab } from './loader.js';
import { texAsync } from '../core/card.js';
import { clamp, damp } from '../core/util.js';

// Silence, then slam. Doom finishes his line; the music drops out and the screen sinks to black, and out of that
// silence the title lands with a trailer "braam" and burns in exactly as it did on the opening card: the same metal
// slab (loader.js), the same wipe from the A outward with glowing green edges, relit by the cursor. It sits on the
// finale's logo spot (the DOM image there only holds the layout while the slab is up; finale-fx.js, style.css).
export const SLAM = 1.3; // seconds of silence before the title lands
const BURN = 1.9;        // seconds for the burn-in to cross the logo
const D = 6;             // distance in front of the camera

export class TitleSlam {
  constructor(ctx, look, scene, camera) {
    this.ctx = ctx; this.look = look; this.expo = look.exposure; this.camera = camera;
    this.shake = 0; this.flash = 0; this.light = new THREE.Vector2();
    scene.add(camera);   // the slab rides in camera space, pinned to where the logo sits on screen
    this.reset();
  }

  async load() {
    const [map, hmap] = await Promise.all([texAsync('/art/web/logo.webp'), texAsync('/art/web/logo_h.png', { srgb: false })]);
    this.slab = logoSlab(map, hmap);
    this.slab.group.visible = false;
    for (const m of this.slab.mats) { m.depthTest = false; m.fog = false; }
    this.slab.group.children.forEach((c) => (c.renderOrder += 1000));   // over the whole set, still under the HUD
    this.camera.add(this.slab.group);
  }

  reset() {
    this.state = 'idle'; this.reveal = false; this.done = false; this.tok = null;
    this.look.exposure = this.expo;
    if (this.slab) this.slab.group.visible = false;
  }
  // Doom's line has started; the slam follows once it has finished (and never sooner than minDelay)
  arm(t, linePromise, minDelay = 2.5) {
    this.reset(); this.state = 'armed'; this.armT = t; this.lineDone = false; this.minDelay = minDelay;
    const tok = (this.tok = {}); linePromise.then(() => { if (this.tok === tok) this.lineDone = true; });
  }

  // put the slab exactly over the logo's box on screen (unprojecting its corners copes with the view offset)
  place(r) {
    const cam = this.camera, g = this.slab.group, at = (x, y) => {
      const v = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(cam);
      cam.worldToLocal(v); return v.multiplyScalar(-D / v.z);
    };
    const a = at(r.left, r.top + r.height / 2), b = at(r.right, r.top + r.height / 2), c = at(r.left + r.width / 2, r.top + r.height / 2);
    g.position.copy(c); g.scale.setScalar(a.distanceTo(b) / this.slab.W);
  }

  update(t, dt, mouse) {
    this.shake = Math.max(0, this.shake - dt * 2.5); this.flash = Math.max(0, this.flash - dt * 4);
    const sfx = this.ctx.sfx;
    if (this.state === 'armed' && this.lineDone && t - this.armT >= this.minDelay) {
      this.state = 'run'; this.t0 = t; sfx.stopDrone('doom', 0.2);   // dead silence
    }
    if (this.state !== 'run' && this.state !== 'done') return;
    const el = t - this.t0;
    // the scene sinks to black for the silence and comes back up under the title
    this.look.exposure = this.state === 'run' ? this.expo * 0.12 : this.expo;
    if (el >= SLAM && this.state === 'run') {
      this.state = 'done'; this.done = this.reveal = true;
      sfx.braam(); sfx.boom(1); sfx.slam(); this.shake = 1.1; this.flash = 0.35;
      setTimeout(() => this.done && sfx.drone('doom', { base: 36.7, color: 300, gain: 0.1 }), 2500);
    }
    // the slab shows only while the finale is up and this run slammed it in
    const fin = document.getElementById('finale'), on = this.done && fin.classList.contains('slam') && !fin.classList.contains('hidden');
    if (!this.slab) return;
    this.slab.group.visible = on;
    if (!on) return;
    this.place(fin.querySelector('.fin-logo-w').getBoundingClientRect());
    const k = clamp((el - SLAM) / BURN), p = 1 - (1 - k) ** 2;   // fast at the hit, settling as it reaches the edges
    this.light.set(damp(this.light.x, mouse.x, 3, dt), damp(this.light.y, mouse.y, 3, dt));
    const g = this.slab.group;
    g.rotation.y = this.light.x * 0.18 + Math.sin(t * 0.4) * 0.02; g.rotation.x = -this.light.y * 0.1 + Math.sin(t * 0.33) * 0.015;
    for (const m of this.slab.mats) { const u = m.uniforms; u.uP.value = p; u.uTime.value = t; u.uLight.value.copy(this.light); }
  }
}
