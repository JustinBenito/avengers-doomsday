import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Feeds, screenMaterial, portraitTexture } from './tva-feeds.js';
import { MissMinutes } from './missminutes.js';
import { depthCard } from '../core/card.js';
import { canvasTex, damp, clamp, wait, tween, easeInOut, easeIn, easeOut, rng, GLSL_NOISE } from '../core/util.js';
import * as UI from '../ui.js';

const LINES = {
  intro: [
    'Well hey there! Welcome to the Time Variance Authority. I\'m Miss Minutes.',
    'Those monitors on the desk keep an eye on the whole multiverse for us. Click one and have a little look-see.',
    'Now don\'t you worry, sugar. Everything here at the TVA is perfectly under con—',
  ],
  mm: ['Careful with the equipment, hon!', 'Every screen in here watches a timeline. Pretty, huh?', 'For all time. Always!',
],
};
// Miss Minutes' recorded lines (voice designed in ElevenLabs); anything not here falls back to the browser's voice
const MM_CLIPS = {
  [LINES.intro[0]]: 'l1', [LINES.intro[1]]: 'l2', [LINES.intro[2]]: 'l3',
  'Whoa! Somethin\'s hit us! We\'re closin\' the TVA, everybody out!': 'l4',
  'Doors are sealed, the TVA is closed. Stay safe out there, sugar…': 'l5',
  [LINES.mm[0]]: 'l6', [LINES.mm[1]]: 'l7', [LINES.mm[2]]: 'l8',
};
const VOICES = {
  mm: { pitch: 1.55, rate: 1.06, prefer: ['Samantha', 'Karen', 'Victoria', 'Google US English'] },
  loki: { pitch: 0.85, rate: 0.95, prefer: ['Daniel', 'Arthur', 'Google UK English Male'] },
  thor: { pitch: 0.55, rate: 0.92, prefer: ['Fred', 'Ralph', 'Aaron', 'Google UK English Male'] },
};

export class TVAScene {
  constructor(ctx) {
    this.ctx = ctx;
    this.sfx = ctx.sfx;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x0a0302);
    s.fog = new THREE.FogExp2(0x0a0302, 0.035);
    this.camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.05, 80);
    this.camBase = new THREE.Vector3(0, 2.05, 5.6);
    this.camTarget = new THREE.Vector3(0, 1.45, -2);
    this.camera.position.copy(this.camBase);
    const pm = new THREE.PMREMGenerator(ctx.renderer);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    s.environmentIntensity = 0.12;

    this.look = { bloom: 0.7, radius: 0.5, threshold: 0.82, vig: 1, grain: 0.06, ca: 0.004, sat: 1.05, tint: [1.05, 0.98, 0.92], lift: [0.006, 0.002, 0], exposure: 1.0 };
    this.feeds = new Feeds();
    this.screens = [];
    this.hits = [];
    this.raycaster = new THREE.Raycaster();
    this.hover = null;
    this.shake = 0;
    this.alarm = false;
    this.state = 'idle';

    this.buildRoom();
    this.buildWall();
    this.buildDesk();
    this.buildDoors();
    this.buildSparkle();
    this.mm = new MissMinutes();
    this.mm.group.position.set(-1.0, 0.99, 2.25);
    this.mm.group.rotation.y = 0.28;
    this.mm.hit.userData.hit = { type: 'mm' };
    this.hits.push(this.mm.hit);
    { const c = this.deskShadow(0.46, 0.3, 0.7); c.position.set(0, 0.003, 0); this.mm.group.add(c); }
    s.add(this.mm.group);

    addEventListener('pointermove', (e) => (this.pointer = { x: e.clientX, y: e.clientY }));
    addEventListener('click', () => this.onClick());
  }

  async load() {
    this.phones = [];
    this.monitors = [this.buildMonitor(0, 0.72, 2.05, -0.32), this.buildMonitor(1, 1.42, 2.2, -0.55)];
  }

  resize(a) { this.camera.aspect = a; this.camera.fov = a < 1.5 ? 50 : 42; this.camera.updateProjectionMatrix(); }

  // ------------------------------------------------------------------ build
  buildRoom() {
    const s = this.scene;
    const wallTex = canvasTex(1024, 512, (ctx, w, h) => {
      ctx.fillStyle = '#5a2011'; ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 64) { const g = ctx.createLinearGradient(x, 0, x + 64, 0); g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(0.08, 'rgba(255,140,80,0.08)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.25)'); ctx.fillStyle = g; ctx.fillRect(x, 0, 64, h); }
      for (let i = 0; i < 4000; i++) { ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    }, { repeat: true });
    wallTex.tex.repeat.set(3, 1);
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex.tex, roughness: 0.75, metalness: 0.05 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(22, 8), wallMat); back.position.set(0, 4, -5.1); back.receiveShadow = true; s.add(back);
    for (const sx of [-1, 1]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), wallMat); side.position.set(sx * 9, 4, 0); side.rotation.y = -sx * Math.PI / 2; s.add(side); }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(22, 16), new THREE.MeshStandardMaterial({ color: 0x1a0c07, roughness: 0.35, metalness: 0.2 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; s.add(floor);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(22, 16), new THREE.MeshStandardMaterial({ color: 0x120604, roughness: 0.9 }));
    ceil.rotation.x = Math.PI / 2; ceil.position.y = 6.6; s.add(ceil);
    // ceiling light strips
    const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.62, 0.35).multiplyScalar(3) });
    this.stripMat = stripMat;
    for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(14, 0.06, 0.18), stripMat); st.position.set(0, 6.5, -4 + i * 2.6); s.add(st); }

    // lights
    this.amb = new THREE.HemisphereLight(0xffb27a, 0x1a0602, 0.35); s.add(this.amb);
    this.wallLights = [];
    for (const x of [-5, 0, 5]) { const l = new THREE.PointLight(0xff7a2a, 28, 9, 1.6); l.position.set(x, 2.3, -3.2); s.add(l); this.wallLights.push(l); }
    const spot = (this.deskSpot = new THREE.SpotLight(0xffc896, 16, 12, 0.62, 0.85, 1.4));
    spot.position.set(0.6, 4.2, 4.2); spot.target.position.set(0, 0.95, 2.2);
    spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0004; spot.shadow.radius = 4;
    s.add(spot, spot.target);
    const rim = new THREE.DirectionalLight(0xff9a5a, 0.6); rim.position.set(-3, 3, -4); s.add(rim);

    // alarm beacons
    this.beacons = [];
    for (const x of [-6.2, 6.2]) {
      const b = new THREE.Group(); b.position.set(x, 4.9, -4.6);
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.32, 24), new THREE.MeshBasicMaterial({ color: 0x330000 }));
      b.add(bulb);
      const sl = new THREE.SpotLight(0xff1a0a, 0, 18, 0.45, 0.5, 1.2); sl.position.set(0, 0, 0.2); b.add(sl); sl.target.position.set(0, -3, 6); b.add(sl.target);
      s.add(b); this.beacons.push({ g: b, bulb, sl });
    }
    this.redFill = new THREE.PointLight(0xff1a0a, 0, 14, 1.3); this.redFill.position.set(0, 3.2, 3.2); s.add(this.redFill);
  }

  buildWall() {
    const s = this.scene;
    const caseMat = new THREE.MeshStandardMaterial({ color: 0x241a16, roughness: 0.5, metalness: 0.25 });
    const innerMat = new THREE.MeshStandardMaterial({ color: 0x050302, roughness: 0.4 });
    const r = rng(42);
    const cols = 13, rows = 4, cw = 1.12, ch = 0.86;
    const big = { x: 0, y: 3.55, w: 3.6, h: 2.3 };
    const mk = (x, y, w, h, feed, isBig) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new RoundedBoxGeometry(w, h, isBig ? 0.8 : 0.55, 5, Math.min(w, h) * 0.18), caseMat);
      body.castShadow = true; g.add(body);
      const inner = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, h * 0.8), innerMat); inner.position.z = (isBig ? 0.4 : 0.275) + 0.002; g.add(inner);
      const sw = w * 0.8, sh = h * 0.72;
      const mat = screenMaterial(feed.tex, { aspect: sw / sh, round: 0.14, seed: r() });
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), mat);
      scr.position.z = inner.position.z + 0.004; g.add(scr);
      g.position.set(x, y, -4.7);
      g.rotation.y = -x * 0.012;
      s.add(g);
      const entry = { g, mat, feed, base: feed, isBig, delay: r() * 0.9, hover: 0 };
      scr.userData.hit = { type: 'screen', entry };
      this.hits.push(scr);
      this.screens.push(entry);
      return entry;
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = (i - (cols - 1) / 2) * cw, y = 0.95 + j * ch * 1.04;
      if (Math.abs(x) < big.w / 2 + 0.45 && y > 2.2) continue;
      mk(x, y, 0.98, 0.74, this.feeds.list[(i * 3 + j * 5) % this.feeds.list.length]);
    }
    this.bigScreen = mk(big.x, big.y, big.w, big.h, this.feeds.big, true);
    // TVA wordmark plaque above
    const plaque = canvasTex(512, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h); ctx.font = '72px "Bebas Neue"'; ctx.fillStyle = '#ffb070'; ctx.textAlign = 'center'; ctx.shadowColor = '#ff6a1a'; ctx.shadowBlur = 20;
      ctx.fillText('TIME  VARIANCE  AUTHORITY', w / 2, 88);
    });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.05), new THREE.MeshBasicMaterial({ map: plaque.tex, transparent: true, color: new THREE.Color(2, 2, 2) }));
    pm.position.set(0, 5.35, -4.95); s.add(pm);
  }

  buildDesk() {
    const s = this.scene;
    const wood = canvasTex(1024, 256, (ctx, w, h) => {
      ctx.fillStyle = '#5b2d14'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i++) { ctx.strokeStyle = `rgba(${30 + Math.random() * 40},${10 + Math.random() * 15},0,${0.2 + Math.random() * 0.3})`; ctx.lineWidth = 1 + Math.random() * 2; ctx.beginPath(); const y = Math.random() * h; ctx.moveTo(0, y); for (let x = 0; x < w; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * 6); ctx.stroke(); }
    }, { repeat: true });
    const woodMat = new THREE.MeshStandardMaterial({ map: wood.tex, roughness: 0.38, metalness: 0.05 });
    const top = new THREE.Mesh(new RoundedBoxGeometry(4.8, 0.09, 1.5, 3, 0.03), woodMat);
    top.position.set(0, 0.945, 2.25); top.receiveShadow = true; top.castShadow = true; s.add(top);
    const brass = new THREE.MeshStandardMaterial({ color: 0xc89650, metalness: 1, roughness: 0.3 });
    const trim = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.03, 0.03), brass); trim.position.set(0, 0.9, 3.0); s.add(trim);
    // ribbed front (slats)
    const slatGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.86, 12);
    const slatMat = new THREE.MeshStandardMaterial({ color: 0x8a4a22, roughness: 0.45, metalness: 0.1 });
    const slats = new THREE.InstancedMesh(slatGeo, slatMat, 52);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 52; i++) { m4.makeTranslation(-2.35 + i * 0.092, 0.45, 2.96); slats.setMatrixAt(i, m4); }
    s.add(slats);
    const under = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.25).multiplyScalar(4) }));
    under.position.set(0, 0.88, 2.98); s.add(under);

    // yellow terminal (incursion source): fully modelled 1970s CRT + keyboard
    const term = (this.terminal = new THREE.Group());
    const yellow = new THREE.MeshPhysicalMaterial({ color: 0xe0a425, roughness: 0.38, metalness: 0.0, clearcoat: 0.35, clearcoatRoughness: 0.4 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x120a06, roughness: 0.55 });
    const cream = new THREE.MeshStandardMaterial({ color: 0xeee6d2, roughness: 0.55 });
    const add = (geo, mat, x, y, z, o = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz; m.castShadow = true; m.receiveShadow = true; term.add(m); return m; };
    // housing: rounded front shell, tapering tube cowl behind it
    add(new RoundedBoxGeometry(0.6, 0.48, 0.3, 6, 0.09), yellow, 0, 0.34, 0.0);
    const cowl = new RoundedBoxGeometry(0.5, 0.4, 0.34, 6, 0.1);
    { const P = cowl.attributes.position; for (let i = 0; i < P.count; i++) { const z = P.getZ(i), k = 1 - Math.max(0, -z) * 1.3; P.setX(i, P.getX(i) * k); P.setY(i, P.getY(i) * k); } cowl.computeVertexNormals(); }
    add(cowl, yellow, 0, 0.35, -0.26);
    // vents on the cowl
    for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.006, 0.02, 0.2), dark, 0.205 + 0.001, 0.3 + i * 0.022, -0.24, { rz: 0 }).scale.set(1, 1, 1);
    for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.006, 0.02, 0.2), dark, -0.206, 0.3 + i * 0.022, -0.24);
    // swivel base
    add(new THREE.CylinderGeometry(0.17, 0.2, 0.05, 40), yellow, 0, 0.025, -0.05);
    add(new THREE.CylinderGeometry(0.08, 0.1, 0.08, 32), yellow, 0, 0.08, -0.05);
    // recessed bezel + curved glass
    add(new RoundedBoxGeometry(0.5, 0.38, 0.03, 4, 0.05), dark, 0, 0.35, 0.145);
    this.termFeed = this.feeds.list[0];
    this.termMat = screenMaterial(this.termFeed.tex, { aspect: 0.44 / 0.32, round: 0.2, seed: 0.3 });
    const sg = new THREE.PlaneGeometry(0.44, 0.32, 24, 16);
    { const P = sg.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) / 0.22, y = P.getY(i) / 0.16; P.setZ(i, (1 - x * x * 0.5 - y * y * 0.5) * 0.018); } }
    const ts = new THREE.Mesh(sg, this.termMat); ts.position.set(0, 0.35, 0.158); term.add(ts);
    // glass reflection sheen
    const sheen = new THREE.Mesh(sg, new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.18, clearcoat: 1, envMapIntensity: 3, depthWrite: false }));
    sheen.position.set(0, 0.35, 0.16); term.add(sheen);
    // brand + power lamp + dials
    const badge = canvasTex(256, 64, (ctx, w, h) => { ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#3a2208'; ctx.font = '44px "Bebas Neue"'; ctx.fillText('TVA  TEMPPAD-9000', 8, 48); });
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.04), new THREE.MeshStandardMaterial({ map: badge.tex, transparent: true, roughness: 0.6 })); bd.position.set(-0.17, 0.125, 0.151); term.add(bd);
    this.termLed = add(new THREE.SphereGeometry(0.009, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.5, 0.1).multiplyScalar(4) }), 0.23, 0.125, 0.152);
    for (const x of [0.12, 0.17]) add(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 24), dark, x, 0.125, 0.152, { rx: Math.PI / 2 });
    // keyboard: wedge body, 5 rows of cream keys with amber function row
    const kbg = new THREE.Group(); kbg.position.set(0, 0, 0.36); kbg.rotation.x = 0.07; term.add(kbg);
    const kb = new THREE.Mesh(new RoundedBoxGeometry(0.64, 0.045, 0.24, 3, 0.018), yellow); kb.position.y = 0.024; kb.castShadow = kb.receiveShadow = true; kbg.add(kb);
    const keyGeo = new RoundedBoxGeometry(0.036, 0.022, 0.034, 2, 0.007);
    const keyM = new THREE.InstancedMesh(keyGeo, cream, 70), fnM = new THREE.InstancedMesh(keyGeo, new THREE.MeshStandardMaterial({ color: 0xd8641c, roughness: 0.5 }), 14);
    let ki = 0, fi = 0;
    for (let r = 0; r < 5; r++) for (let c = 0; c < 14; c++) {
      const x = -0.28 + c * 0.043 + (r % 2) * 0.01, z = -0.085 + r * 0.042;
      if (r === 4 && c > 2 && c < 11) { if (c === 3) { m4.compose(new THREE.Vector3(0.0, 0.055, z), new THREE.Quaternion(), new THREE.Vector3(7.5, 1, 1)); keyM.setMatrixAt(ki++, m4); } continue; }
      m4.makeTranslation(x, 0.055, z);
      if (r === 0) fnM.setMatrixAt(fi++, m4); else keyM.setMatrixAt(ki++, m4);
    }
    keyM.count = ki; fnM.count = fi; keyM.castShadow = fnM.castShadow = true; kbg.add(keyM, fnM);
    // coiled cord from keyboard to the CRT
    const pts = []; for (let i = 0; i <= 400; i++) { const k = i / 400; const base = new THREE.Vector3(0.26 + Math.sin(k * Math.PI) * 0.12, 0.02 + Math.sin(k * Math.PI) * 0.02, 0.26 - k * 0.36); const a = k * 60; pts.push(base.add(new THREE.Vector3(Math.cos(a) * 0.012, Math.sin(a) * 0.012, 0))); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 600, 0.0035, 6), new THREE.MeshStandardMaterial({ color: 0xd8c9a8, roughness: 0.5 }), 0, 0, 0);
    { const c1 = this.deskShadow(0.95, 0.6, 0.55); c1.position.set(0, 0.003, 0.1); term.add(c1); }
    term.position.set(-0.08, 0.99, 1.8); term.rotation.y = 0.05; term.scale.setScalar(1.1);
    s.add(term);
    this.termScreen = ts;

    // papers, folders, mug, lamp
    const paperTex = canvasTex(256, 330, (ctx, w, h) => {
      ctx.fillStyle = '#e9dcc0'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#5a4a3a'; ctx.font = '14px "Share Tech Mono"'; ctx.fillText('TVA FORM 77-B', 18, 28);
      ctx.fillStyle = 'rgba(60,40,30,0.5)'; for (let i = 0; i < 18; i++) ctx.fillRect(18, 48 + i * 14, 80 + Math.random() * 140, 4);
      ctx.strokeStyle = '#b23a2a'; ctx.lineWidth = 3; ctx.strokeRect(150, 250, 80, 50); ctx.fillStyle = '#b23a2a'; ctx.font = '16px "Bebas Neue"'; ctx.fillText('PRUNED', 162, 282);
    });
    const paperMat = new THREE.MeshStandardMaterial({ map: paperTex.tex, roughness: 0.9 });
    const r = rng(5);
    for (let i = 0; i < 9; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.002, 0.34), paperMat);
      const left = i < 5;
      p.position.set(left ? -1.85 + r() * 0.5 : 1.6 + r() * 0.5, 0.992 + i * 0.002, 1.8 + r() * 0.8); p.rotation.y = (r() - 0.5) * 1.2; p.receiveShadow = true; s.add(p);
    }
    const folderMat = new THREE.MeshStandardMaterial({ color: 0xd6b064, roughness: 0.8 });
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.012, 0.4), folderMat); f.position.set(1.95, 1.0 + i * 0.013, 2.0); f.rotation.y = 0.2 + i * 0.05; f.castShadow = true; s.add(f); }
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.11, 24), new THREE.MeshStandardMaterial({ color: 0x8a2a14, roughness: 0.4 }));
    mug.position.set(1.75, 1.045, 2.65); mug.castShadow = true; s.add(mug);
    const lamp = new THREE.Group();
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x2a2420, metalness: 0.8, roughness: 0.3 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.03, 24), lampMat);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 8), lampMat); arm.position.set(0, 0.25, 0); arm.rotation.z = 0.25;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.14, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a3430, metalness: 0.7, roughness: 0.3, side: THREE.DoubleSide }));
    shade.position.set(-0.06, 0.5, 0.02); shade.rotation.z = -0.6;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.8, 0.5).multiplyScalar(6) })); bulb.position.set(-0.1, 0.46, 0.02);
    lamp.add(base, arm, shade, bulb); lamp.position.set(-1.95, 0.99, 2.0); s.add(lamp);
    const ll = new THREE.PointLight(0xffb070, 1.2, 2.2, 1.5); ll.position.set(-2.0, 1.4, 2.1); s.add(ll);
  }

  deskShadow(w, d, a = 0.75) {
    // soft contact + cast shadow on the desk (the plates are pictures, so they get a painted-in shadow like a matte shot)
    if (!this._shTex) this._shTex = canvasTex(128, 128, (ctx, W, H) => { const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }).tex;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this._shTex, transparent: true, opacity: a, depthWrite: false, color: 0x000000 }));
    m.renderOrder = 1;
    return m;
  }

  buildMonitor(i, x, z, ry) {
    // small 3D desk CRT watching the incursions
    const g = new THREE.Group();
    const caseMat = new THREE.MeshPhysicalMaterial({ color: 0x3a2a20, roughness: 0.45, clearcoat: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0b0604, roughness: 0.5 });
    const mk = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    mk(new RoundedBoxGeometry(0.46, 0.36, 0.26, 5, 0.06), caseMat, 0, 0.26, 0);
    const cowl = new RoundedBoxGeometry(0.38, 0.3, 0.24, 5, 0.07);
    { const P = cowl.attributes.position; for (let k = 0; k < P.count; k++) { const zz = P.getZ(k), f = 1 - Math.max(0, -zz) * 1.6; P.setX(k, P.getX(k) * f); P.setY(k, P.getY(k) * f); } cowl.computeVertexNormals(); }
    mk(cowl, caseMat, 0, 0.26, -0.2);
    mk(new RoundedBoxGeometry(0.38, 0.29, 0.02, 3, 0.04), dark, 0, 0.27, 0.127);
    mk(new THREE.BoxGeometry(0.3, 0.06, 0.22), caseMat, 0, 0.03, -0.04);
    const feed = this.feeds.desk[i];
    const mat = screenMaterial(feed.tex, { aspect: 0.34 / 0.25, round: 0.2, seed: 0.7 + i });
    const sg = new THREE.PlaneGeometry(0.34, 0.25, 16, 12);
    { const P = sg.attributes.position; for (let k = 0; k < P.count; k++) { const xx = P.getX(k) / 0.17, yy = P.getY(k) / 0.125; P.setZ(k, (1 - xx * xx * 0.5 - yy * yy * 0.5) * 0.014); } }
    const scr = new THREE.Mesh(sg, mat); scr.position.set(0, 0.27, 0.138); g.add(scr);
    const led = mk(new THREE.SphereGeometry(0.007, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.4, 0.2) }), 0.17, 0.1, 0.131);
    const glowL = new THREE.PointLight(0xff8a3a, 0.5, 1.3, 1.6); glowL.position.set(0, 0.27, 0.35); g.add(glowL);
    { const c1 = this.deskShadow(0.7, 0.45, 0.55); c1.position.set(0, 0.003, 0); g.add(c1); }
    g.position.set(x, 0.99, z); g.rotation.y = ry;
    this.scene.add(g);
    const entry = { g, mat, feed, base: feed, isBig: false, isDesk: true, deskIndex: i, delay: 0.2 + i * 0.3, hover: 0, led, glowL };
    scr.userData.hit = { type: 'screen', entry };
    this.hits.push(scr); this.screens.push(entry);
    return entry;
  }

  buildDoors() {
    const makeDoorTex = (side) => canvasTex(1024, 1024, (ctx, w, h) => {
      const L = side < 0; // left door: seam on the right edge
      const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#3b3d3f'); g.addColorStop(0.5, '#55585a'); g.addColorStop(1, '#383a3c');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { ctx.fillStyle = `rgba(${Math.random() > 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.05})`; ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1); }
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 6;
      for (let y = 0; y < h; y += 170) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.fillStyle = '#222';
      for (let y = 20; y < h; y += 170) for (let x = 20; x < w; x += 60) { ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill(); }
      // hazard bands
      const band = (y0, hh) => { ctx.save(); ctx.beginPath(); ctx.rect(0, y0, w, hh); ctx.clip(); ctx.fillStyle = '#f0bd00'; ctx.fillRect(0, y0, w, hh); ctx.fillStyle = '#121212'; for (let x = -hh * 2; x < w + hh; x += 120) { ctx.beginPath(); ctx.moveTo(x, y0 + hh); ctx.lineTo(x + 60, y0 + hh); ctx.lineTo(x + 60 + hh, y0); ctx.lineTo(x + hh, y0); ctx.fill(); } ctx.restore(); };
      band(330, 110); band(900, 90);
      const vband = () => { const x0 = L ? w - 110 : 0; ctx.save(); ctx.beginPath(); ctx.rect(x0, 0, 110, h); ctx.clip(); ctx.fillStyle = '#f0bd00'; ctx.fillRect(x0, 0, 110, h); ctx.fillStyle = '#121212'; for (let y = -200; y < h; y += 120) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + 110, y + 110); ctx.lineTo(x0 + 110, y + 170); ctx.lineTo(x0, y + 60); ctx.fill(); } ctx.restore(); };
      vband();
      ctx.textAlign = L ? 'right' : 'left'; const tx = L ? w - 170 : 170;
      ctx.fillStyle = 'rgba(240,200,20,0.85)'; ctx.font = '120px Anton'; ctx.fillText(L ? 'TVA' : 'LOCK', tx, 650);
      ctx.font = '40px "Share Tech Mono"'; ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillText(L ? 'SECTOR 7' : 'DOWN · 07', tx, 720); ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(80,50,20,0.25)'; for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 60, 0, 7); ctx.fill(); }
    });
    this.doors = [];
    const geo = new RoundedBoxGeometry(5.2, 7, 0.32, 3, 0.04);
    for (const s of [-1, 1]) {
      const tex = makeDoorTex(s).tex;
      const mat = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.75, roughness: 0.45 });
      const d = new THREE.Mesh(geo, mat);
      d.castShadow = true; d.receiveShadow = true;
      d.userData.open = s * 8.4; d.userData.closed = s * 2.6;
      d.position.set(d.userData.open, 3.5, -0.75);
      this.scene.add(d); this.doors.push(d);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(18, 0.5, 0.6), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.8, roughness: 0.4 }));
    beam.position.set(0, 7.0, -0.75); this.scene.add(beam);
    // dust burst
    const N = 400, pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = { geo: dg, vel, life: 0, N };
    this.dustMat = new THREE.PointsMaterial({ color: 0x8a7060, size: 0.06, transparent: true, opacity: 0, depthWrite: false });
    this.scene.add(new THREE.Points(dg, this.dustMat));
  }

  buildSparkle() {
    this.sparkMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uI: { value: 0 } }, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uTime,uI; varying vec2 vUv;
        void main(){ vec2 p = vUv-.5; float r = length(p); float a = atan(p.y,p.x);
          float core = exp(-r*r*900.)*4.;
          float rays = pow(abs(cos(a*2. + uTime*1.5)), 60.) * exp(-r*9.) * 2.5 + pow(abs(cos(a*2. + .785 - uTime)), 90.) * exp(-r*14.)*1.5;
          float halo = exp(-r*12.)*.6;
          float tw = .75 + .25*sin(uTime*23.)*sin(uTime*7.);
          vec3 c = vec3(.45,1.,.6)*(rays+halo)*tw + vec3(.9,1.,.92)*core;
          gl_FragColor = vec4(c*uI, 1.); }`,
    });
    this.spark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.sparkMat);
    this.spark.renderOrder = 10;
    this.spark.visible = false;
    this.scene.add(this.spark);
  }

  // ------------------------------------------------------------------ flow
  async say(who, text) {
    const cls = who === 'mm' ? '' : who;
    const name = { mm: 'MISS MINUTES', loki: 'LOKI · LINE 01', thor: 'THOR · LINE 02' }[who];
    this.speaking = who;
    if (who === 'mm') this.mm.talking = true;
    const dlg = document.getElementById('dialog');
    dlg.setAttribute('aria-busy', 'true'); // #dialog is a live region: read the line once it's typed, not letter by letter
    const typed = UI.dialog(name, text, cls);
    const rec = who === 'mm' && MM_CLIPS[text];
    const spoken = rec ? this.sfx.clip(`/audio/mm/${MM_CLIPS[text]}.mp3`) : this.sfx.speak(text, VOICES[who]);
    await typed;
    dlg.setAttribute('aria-busy', 'false');
    this.mm.talking = who === 'mm' && this.speaking === 'mm';
    // a recorded line plays to its end (the next line would otherwise cut it off); synthesized speech gets a time cap
    await Promise.race([spoken, wait(rec ? 15000 : 1800 + text.length * 25)]);
    await wait(500);
    this.mm.talking = false;
    this.speaking = null;
  }

  // keyboard / screen-reader access to what the mouse can click: focusing a button lights the same thing a hover does,
  // and Enter/Space fires a click that bubbles to the window listener, so onClick (and its guards) does the rest
  keysOn() {
    const wall = this.screens.filter((s) => !s.isDesk && !s.isBig && Math.abs(s.g.position.x) < 4); // ones in frame
    const items = [
      ['Next feed on desk monitor 1', () => ({ type: 'screen', entry: this.monitors[0] })],
      ['Next feed on desk monitor 2', () => ({ type: 'screen', entry: this.monitors[1] })],
      ['Next feed on a wall screen', () => ({ type: 'screen', entry: wall[(Math.random() * wall.length) | 0] })],
      ['Talk to Miss Minutes', () => ({ type: 'mm' })],
    ];
    const box = (this.keys = document.createElement('div'));
    box.id = 'tva-keys'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'TVA controls');
    for (const [txt, pick] of items) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = txt;
      b.onfocus = () => (this.focusHit = this.hover = this.alarm ? null : pick());
      b.onblur = () => { this.focusHit = null; this.hover = this.mouseHit; };
      box.append(b);
    }
    document.body.append(box);
  }
  keysOff() { if (this.keys) this.keys.remove(); this.keys = this.focusHit = null; }

  async start(alarmNow = false) {
    this.startT = performance.now();
    this.keysOn();
    UI.show('dialog');
    if (alarmNow) { this.triggerAlarm(); return; }
    this.state = 'intro';
    this.mm.wave = 2.2;
    await wait(900);
    for (const l of LINES.intro) { if (this.alarm) return; await this.say('mm', l); }
    if (this.alarm) return;
    this.state = 'idle';
    this.alarmAt = performance.now() + 600;
  }

  async triggerAlarm() {
    if (this.alarm) return;
    this.alarm = true; this.alarmT = 0; this.state = 'alarm';
    const sfx = this.sfx;
    if (window.speechSynthesis) speechSynthesis.cancel();
    sfx.stopClip();
    sfx.siren(true); sfx.glitch();
    this.feeds.alarmOn = true;
    UI.show('alarm-banner');
    this.look = { ...this.look, tint: [1.15, 0.85, 0.8], sat: 1.15 };
    this.screens.forEach((sc) => setTimeout(() => { sc.mat.uniforms.uGlitch.value = 1; sc.mat.uniforms.map.value = sc.isBig ? this.feeds.alarmBig.tex : this.feeds.alarm.tex; setTimeout(() => (sc.mat.uniforms.uGlitch.value = 0.15), 260); }, sc.delay * 900));
    setTimeout(() => { this.termMat.uniforms.map.value = this.feeds.alarm.tex; }, 400);
    this.shake = 1.0; this.mm.sad = true; this.mm.wave = 0;
    this.say('mm', 'Whoa! Somethin\'s hit us! We\'re closin\' the TVA, everybody out!');
    await wait(3000);
    // close doors
    UI.show('lockdown');
    sfx.noise && sfx.ctx && sfx.noise(sfx.now, 2.0, 0.25, sfx.out(0.4), { type: 'bandpass', f0: 200, f1: 90, q: 2, attack: 0.4 });
    await tween(2.0, (k) => this.doors.forEach((d) => (d.position.x = THREE.MathUtils.lerp(d.userData.open, d.userData.closed, k))), easeIn);
    sfx.slam(); this.shake = 1.4; this.burstDust();
    this.screens.forEach((sc) => tween(0.4, (k) => (sc.mat.uniforms.uOn.value = 1 - k)));
    UI.show('lockdown', false);
    await wait(900);
    this.say('mm', 'Doors are sealed, the TVA is closed. Stay safe out there, sugar…');
    await wait(1900);
    this.mm.uniforms.uGlitch.value = 1; sfx.glitch();
    await tween(1.0, (k) => (this.mm.fade = 1 - k));
    UI.hideDialog();
    sfx.siren(false);
    UI.show('alarm-banner', false);
    await wait(700);
    // sparkle emerges from the incursion terminal
    this.termMat.uniforms.uGlitch.value = 0.8; this.termMat.uniforms.uGreen.value = 1;
    sfx.sparkle(); sfx.crackle(2.2);
    this.spark.visible = true;
    const sp = new THREE.Vector3(); this.termScreen.getWorldPosition(sp); sp.z += 0.06;
    this.spark.position.copy(sp);
    await tween(2.2, (k) => { this.sparkMat.uniforms.uI.value = k * 1.2; this.spark.scale.setScalar(0.05 + k * 0.5); }, easeOut);
    sfx.whoosh(1.4, 0.8);
    const cam = this.camera.position.clone().add(new THREE.Vector3(0, -0.05, -0.4));
    await tween(1.3, (k) => {
      this.spark.position.lerpVectors(sp, cam, k);
      this.spark.scale.setScalar(0.55 + k * k * 3);
      this.sparkMat.uniforms.uI.value = 1.2 + k * 3;
      this.ctx.flash.v = k * k; this.ctx.flash.color.setRGB(0.5, 1, 0.62);
    }, easeIn);
    sfx.boom(0.8);
    sfx.stopDrone('tva');
    this.ctx.toJourney();
    tween(1.6, (k) => (this.ctx.flash.v = 1 - k), easeOut);
  }

  burstDust() {
    const { geo, vel, N } = this.dust; const p = geo.attributes.position.array;
    for (let i = 0; i < N; i++) { p[i * 3] = (Math.random() - 0.5) * 0.6; p[i * 3 + 1] = Math.random() * 6.5; p[i * 3 + 2] = -0.4; vel[i * 3] = (Math.random() - 0.5) * 3; vel[i * 3 + 1] = (Math.random() - 0.3) * 1.2; vel[i * 3 + 2] = Math.random() * 2.5; }
    geo.attributes.position.needsUpdate = true; this.dust.life = 1;
  }

  onClick() {
    if (!this.hover || this.ctx.phaseOverride) return;
    const h = this.hover;
    this.sfx.init();
    if (h.type === 'screen') {
      const u = h.entry.mat.uniforms; this.sfx.glitch();
      u.uGlitch.value = 1; setTimeout(() => (u.uGlitch.value = this.alarm ? 0.15 : 0), 250);
      if (!this.alarm && h.entry.isDesk) { const L = this.feeds.desk; h.entry.feed = L[(L.indexOf(h.entry.feed) + 1) % L.length]; u.map.value = h.entry.feed.tex; }
      else if (!this.alarm && !h.entry.isBig) { const L = this.feeds.list; h.entry.feed = L[(L.indexOf(h.entry.feed) + 1) % L.length]; u.map.value = h.entry.feed.tex; }
    } else if (h.type === 'mm' && this.state === 'idle' && !this.speaking) {
      this.mm.wave = 1.2; this.say('mm', LINES.mm[(Math.random() * LINES.mm.length) | 0]);
    }
  }

  // ------------------------------------------------------------------ update
  update(t, dt, mouse) {
    if (!this.startT) return;
    this.feeds.update(dt);
    if (this.alarm) this.alarmT += dt;
    if (!this.alarm && this.alarmAt && performance.now() > this.alarmAt && this.speaking !== 'mm') this.triggerAlarm();

    // camera parallax
    const c = this.camera;
    const tx = this.camBase.x + mouse.x * 0.28, ty = this.camBase.y + mouse.y * 0.14;
    c.position.x = damp(c.position.x, tx, 3, dt); c.position.y = damp(c.position.y, ty, 3, dt); c.position.z = this.camBase.z;
    c.lookAt(this.camTarget.x + mouse.x * 0.4, this.camTarget.y + mouse.y * 0.25, this.camTarget.z);
    this.shake = Math.max(0, this.shake - dt * 1.8);

    // hover
    let hov = null;
    if (this.pointer && !this.alarm) {
      this.raycaster.setFromCamera({ x: mouse.x, y: mouse.y }, c);
      const hit = this.raycaster.intersectObjects(this.hits, false)[0];
      hov = hit ? hit.object.userData.hit : null;
    }
    this.mouseHit = hov;
    this.hover = (!this.alarm && this.focusHit) || hov; // a focused keyboard button wins over the mouse
    document.body.style.cursor = hov ? 'pointer' : '';
    if (hov && this.pointer) {
      const txt = hov.type === 'mm' ? 'MISS MINUTES' : hov.entry && hov.entry.isDesk ? 'INCURSION MONITOR · CLICK' : 'TIMELINE MONITOR · CLICK';
      UI.tooltip(txt, this.pointer.x, this.pointer.y);
    } else UI.tooltip(null);

    for (const sc of this.screens) {
      const target = this.hover && this.hover.entry === sc ? 1 : 0;
      sc.hover = damp(sc.hover, target, 10, dt);
      sc.mat.uniforms.uHover.value = sc.hover; sc.mat.uniforms.uTime.value = t;
      if (sc.isDesk) { sc.led.material.color.setRGB(4 * ((t * 2 + sc.deskIndex | 0) % 2), 0.4, 0.2); sc.glowL.intensity = 0.4 + sc.hover * 0.8; }
      else sc.g.position.z = -4.7 + sc.hover * 0.12;
    }
    this.termMat.uniforms.uTime.value = t;
    this.termLed.material.color.setRGB(1, 0.5, 0.1).multiplyScalar(2 + 2 * Math.sin(t * 3));
    this.mm.update(t, dt);
    if (this.mm.uniforms.uGlitch.value > 0 && this.mm.fade > 0.99 && !this.alarm) this.mm.uniforms.uGlitch.value = 0;

    // alarm lighting
    const A = this.alarm ? clamp(this.alarmT * 2) : 0;
    const pulse = 0.5 + 0.5 * Math.sin(t * 7);
    this.amb.intensity = 0.35 * (1 - A * 0.7);
    this.amb.color.setRGB(1, 0.7 - A * 0.55, 0.48 - A * 0.4);
    this.wallLights.forEach((l) => (l.intensity = 28 * (1 - A * 0.6)));
    this.stripMat.color.setRGB(1, 0.62 - A * 0.55, 0.35 - A * 0.33).multiplyScalar(3 * (1 - A * 0.5 * pulse));
    this.redFill.intensity = A * 9 * pulse;
    this.beacons.forEach((b, i) => {
      b.g.rotation.y = t * 5 + i * Math.PI;
      b.sl.intensity = A * 220;
      b.bulb.material.color.setRGB(0.2 + A * 4 * pulse, 0.02, 0.01);
    });
    this.deskSpot.intensity = 16 * (1 - A * 0.4);
    // dust
    if (this.dust.life > 0) {
      this.dust.life -= dt * 0.35;
      const p = this.dust.geo.attributes.position.array, v = this.dust.vel;
      for (let i = 0; i < this.dust.N; i++) { p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt; v[i * 3 + 1] -= dt * 0.3; }
      this.dust.geo.attributes.position.needsUpdate = true;
      this.dustMat.opacity = Math.max(0, this.dust.life) * 0.8;
    }
    if (this.spark.visible) { this.spark.lookAt(c.position); this.sparkMat.uniforms.uTime.value = t; }
  }
}
