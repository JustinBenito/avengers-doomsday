import * as THREE from 'three';
import { Branches } from './branches.js';
import { Bifrost } from './bifrost.js';
import { Battlefield } from './battlefield.js';
import { clamp, damp, gauss, remap, sstep, tween, easeOut } from '../core/util.js';
import * as UI from '../ui.js';
import { logoSlam, unslam, confetti } from '../finale-fx.js';

// Scroll map
const B_END = 0.46; // branches
const F_END = 0.58; // bifrost
const FINALE = 0.95;
// the hero arrivals (battlefield b 0..HERO_B) get HERO_U of the battlefield's scroll, so each Bifrost strike has room
const HERO_B = 0.14, HERO_U = 0.32;

export class Journey {
  constructor(ctx) {
    this.ctx = ctx;
    this.branches = new Branches();
    this.bifrost = new Bifrost();
    this.field = new Battlefield(ctx);
    this.flash = 0; this.flashColor = new THREE.Color(1, 1, 1); this.shake = 0;
    this.p = 0; this.target = 0;
    addEventListener('scroll', () => this.read());
  }
  async load() { await this.field.load(); }
  compile(r) {
    r.compile(this.branches.scene, this.branches.camera);
    r.compile(this.bifrost.scene, this.bifrost.camera);
    r.compile(this.field.scene, this.field.camera);
  }
  read() { const max = document.documentElement.scrollHeight - innerHeight; this.target = max > 0 ? clamp(scrollY / max) : 0; }
  start() {
    this.started = true; this.read(); this.p = this.target;
    UI.show('scroll-hint');
    UI.startCountdown();
    this.ctx.sfx.drone('branches', { base: 41, color: 700, gain: 0.1 });
    tween(3.2, (k) => (this.branches.uPump.value = k), easeOut);
  }
  resize(a) { this.branches.resize(a); this.bifrost.resize(a); this.field.resize(a); }

  // one scroll is enough: the journey then plays itself as a slow guided walkthrough. Scroll back and you take the wheel;
  // scroll forward again and it carries on from there.
  autoRide(dt) {
    const max = document.documentElement.scrollHeight - innerHeight;
    if (max <= 0 || (this.auto === false && !this.reel)) return; // AUTO off: the user scrolls by hand (reel always rides)
    if (this.reel && !this.riding && this.target < 0.999) { this.riding = true; this.rideAt = this.target; }
    if (this.riding && !this.reel && this.target < this.rideAt - 0.003) { this.riding = false; this.rideFrom = this.target; return; }
    if (!this.riding) {
      if (this.rideFrom === undefined) this.rideFrom = this.target;
      if (this.target > this.rideFrom + 0.0015 && this.target < 0.999) { this.riding = true; this.rideAt = this.target; }
      else { this.rideFrom = Math.min(this.rideFrom, this.target); return; }
    }
    const at = Math.max(this.rideAt, this.target);
    // seconds per section: the branches' films, a quick Bifrost, then the battle and the reveal at a stately pace
    const k = this.reel ? 1.75 : 1;   // reel mode: the same ride, tightened for a ~90 second capture
    const rate = k * (at < B_END ? B_END / 62 : at < F_END ? (F_END - B_END) / 4 : (1 - F_END) / 80);
    this.rideAt = Math.min(1, at + dt * rate);
    if (this.rideAt >= 1) { this.riding = false; this.rideFrom = 1; }
    scrollTo(0, this.rideAt * max); this.target = this.rideAt;
  }
  // AUTO button / "p": switching on carries on from where the page is now, without waiting for another scroll
  setAuto(on) {
    this.auto = on;
    this.riding = on && this.target < 0.999; this.rideAt = this.rideFrom = this.target;
  }

  update(t, dt, mouse) {
    this.read();
    if (this.started) this.autoRide(dt);
    // weighted scroll: the scene trails the scrollbar with inertia and a speed limit, so a hard flick glides instead of jumping
    { const v = (this.target - this.p) * (1 - Math.exp(-dt * 2.4)), lim = 0.085 * dt;
      this.p += Math.max(-lim, Math.min(lim, v)); }
    const p = this.p;
    if (p > 0.01) UI.show('scroll-hint', false);
    let res;
    const sfx = this.ctx.sfx;
    if (p < B_END) {
      const active = this.branches.update(p / B_END, t, dt, mouse);
      UI.caption(active ? `BRANCH 0${active.branch + 1} // ${active.film.year}` : '', active ? active.film.title : '');
      res = this.branches;
      this.section('branches');
    } else if (p < F_END) {
      const q = remap(p, B_END, F_END);
      this.bifrost.update(q, t, dt, mouse);
      UI.caption(q < 0.75 ? 'ALL BRANCHES CONVERGE' : '', q < 0.75 ? 'THE BIFROST' : '');
      res = this.bifrost;
      this.section('bifrost');
    } else {
      const u = remap(p, F_END, 1), b = u < HERO_U ? (u / HERO_U) * HERO_B : HERO_B + (u - HERO_U) / (1 - HERO_U) * (1 - HERO_B);
      this.field.update(b, t, dt, mouse);
      const cap = b < 0.06 ? ['', ''] : b < 0.22 ? ['EARTH-616 // THE LAST STAND', 'EARTH\'S MIGHTIEST'] : b < 0.42 ? ['INCURSION // HOSTILES INBOUND', 'THE SENTINELS'] : b < 0.62 ? ['THE GROUND SHIFTS', 'IT WAS NEVER A BATTLEFIELD'] : b < 0.76 ? ['CHECK.', 'EVERY MOVE WAS HIS'] : ['', ''];
      UI.caption(...cap);
      res = this.field;
      this.section('field');
    }
    // the finale waits for the title slam (battlefield -> titleslam.js): the title lands out of the silence after Doom's
    // line, then the theatre cheers and paper rains. Without it the finale simply fades in as before.
    const slam = this.field.slam, gate = !slam || slam.reveal;
    if (slam) {
      if (slam.reveal && !this.revealed && p > FINALE) logoSlam();
      if (slam.done && !this.cheered && p > FINALE) { this.cheered = true; setTimeout(() => { sfx.crowd(); confetti(UI.isReleased() ? 360 : 200); }, 350); }
      if (!slam.reveal && this.revealed) { unslam(); this.cheered = false; }
      this.revealed = slam.reveal;
    }
    UI.show('finale', p > FINALE && gate);
    const cred = p > 0.982 && gate; UI.show('credit', cred); document.body.classList.toggle('credits', cred);
    // flashes at the seams
    this.flash = Math.max(p >= F_END ? this.field.flash : 0, gauss(p, B_END, 0.006) * 1.1, sstep(F_END - 0.02, F_END, p) * (p < F_END ? 1 : 0), p >= F_END ? 1 - sstep(F_END, F_END + 0.025, p) : 0);
    this.flashColor.setRGB(p < B_END + 0.01 ? 0.7 : 1, 1, p < B_END + 0.01 ? 0.8 : 1);
    this.shake = p > B_END && p < F_END ? remap(p, B_END, F_END) * 0.6 : p >= F_END ? this.field.shake : 0;
    return res;
  }

  section(name) {
    if (this.cur === name) return;
    const prev = this.cur; this.cur = name;
    const sfx = this.ctx.sfx;
    if (!prev) return;
    if (name === 'bifrost') { sfx.whoosh(2.5, 0.7); sfx.drone('bifrost', { base: 65, color: 1800, gain: 0.08 }); }
    if (name === 'field') { sfx.boom(1); sfx.stopDrone('bifrost'); sfx.stopDrone('branches'); sfx.drone('doom', { base: 36.7, color: 300, gain: 0.12 }); }
    if (name === 'branches') { sfx.stopDrone('bifrost'); sfx.stopDrone('doom'); sfx.drone('branches', { base: 41, color: 700, gain: 0.1 }); }
  }
}
