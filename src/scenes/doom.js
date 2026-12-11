import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from '../core/util.js';

// ---------- chess pieces (lathe-turned) ----------
const P = (arr) => arr.map(([x, y]) => new THREE.Vector2(x, y));
const PROFILES = {
  pawn: P([[0, 0], [4.4, 0], [4.4, 0.9], [3.9, 1.3], [3.7, 2], [2.8, 2.4], [1.9, 5.8], [3.0, 6.3], [3.0, 6.8], [1.7, 7.2], [2.5, 8.0], [2.7, 9.0], [2.4, 10.0], [1.4, 10.7], [0, 11]]),
  rook: P([[0, 0], [5, 0], [5, 1], [4.4, 1.5], [4.2, 2.3], [3.2, 2.8], [2.8, 9.5], [3.9, 10], [3.9, 13], [0, 13]]),
  bishop: P([[0, 0], [4.6, 0], [4.6, 1], [4, 1.5], [3.8, 2.3], [2.8, 2.8], [2, 9], [3.2, 9.6], [3.2, 10.2], [2, 10.6], [3, 12], [3.1, 13.4], [2.2, 15], [1, 15.8], [1.2, 16.4], [0, 17]]),
  queen: P([[0, 0], [5.2, 0], [5.2, 1.1], [4.5, 1.7], [4.3, 2.6], [3.2, 3.2], [2.3, 12], [3.6, 12.8], [3.6, 13.5], [2.5, 14], [3.8, 17], [3.4, 17.6], [0, 17.8]]),
  king: P([[0, 0], [5.4, 0], [5.4, 1.2], [4.7, 1.8], [4.5, 2.8], [3.4, 3.4], [2.5, 13.5], [3.8, 14.3], [3.8, 15], [2.6, 15.5], [3.6, 18.5], [3.1, 19.2], [0, 19.4]]),
};

export function marbleTexture(dark) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = dark ? '#0c2219' : '#c9cbbd'; ctx.fillRect(0, 0, 512, 512);
  const r = rng(dark ? 3 : 9);
  for (let i = 0; i < 70; i++) {
    ctx.strokeStyle = dark ? `rgba(${60 + r() * 60},${150 + r() * 90},${110 + r() * 60},${0.08 + r() * 0.22})` : `rgba(${70 + r() * 40},${80 + r() * 40},${70},${0.08 + r() * 0.2})`;
    ctx.lineWidth = 0.5 + r() * 2.5; ctx.beginPath(); let x = r() * 512, y = r() * 512; ctx.moveTo(x, y);
    for (let k = 0; k < 12; k++) { x += (r() - 0.3) * 60; y += (r() - 0.5) * 60; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  for (let i = 0; i < 3000; i++) { ctx.fillStyle = `rgba(0,0,0,${r() * 0.08})`; ctx.fillRect(r() * 512, r() * 512, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

export function makePiece(type, mat) {
  const g = new THREE.Group();
  const lathe = new THREE.Mesh(new THREE.LatheGeometry(PROFILES[type], 64), mat);
  lathe.castShadow = true; lathe.receiveShadow = true; g.add(lathe);
  if (type === 'rook') for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.6, 1.2), mat); const a = (i / 6) * Math.PI * 2; b.position.set(Math.cos(a) * 3.2, 13.8, Math.sin(a) * 3.2); b.rotation.y = -a; b.castShadow = true; g.add(b); }
  if (type === 'king') { const v = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.2, 1.1), mat); v.position.y = 21.3; const h = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 1.1), mat); h.position.y = 21.8; v.castShadow = h.castShadow = true; g.add(v, h); }
  if (type === 'queen') for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), mat); const a = (i / 8) * Math.PI * 2; s.position.set(Math.cos(a) * 3.3, 18.1, Math.sin(a) * 3.3); g.add(s); }
  if (type === 'bishop') { const s = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3, 4), new THREE.MeshStandardMaterial({ color: 0x000000 })); s.position.set(0, 13.6, 1.2); s.rotation.x = 0.6; g.add(s); }
  return g;
}

// ---------- the man himself ----------
function cloth(color) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.85, sheen: 1, sheenColor: new THREE.Color(0x6dff9c), sheenRoughness: 0.5, side: THREE.DoubleSide });
}
function folds(geo, amt, freq) {
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = Math.atan2(v.z, v.x);
    const k = 1 + amt * (Math.sin(a * freq + v.y * 0.15) * 0.6 + Math.sin(a * freq * 2.3 - v.y * 0.3) * 0.4);
    p.setXYZ(i, v.x * k, v.y, v.z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildDoom(envMap) {
  const doom = new THREE.Group();
  const steel = new THREE.MeshPhysicalMaterial({ color: 0x9aa3a8, metalness: 1, roughness: 0.32, clearcoat: 0.4, envMap, envMapIntensity: 1.2 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1a1d1f, metalness: 0.9, roughness: 0.5 });
  const green = cloth(0x173d24), greenDark = cloth(0x050d08);
  const glowGreen = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 4.5, 1.2) });

  // body / cloak
  const body = new THREE.Mesh(folds(new THREE.LatheGeometry(P([[0, 52], [7, 51.5], [16, 48], [30, 42], [35, 32], [34, 12], [31, -24], [0, -24]]), 96, 0, Math.PI * 2), 0.035, 9), green);
  body.scale.set(1.2, 1, 0.62);
  body.castShadow = true;
  doom.add(body);
  // shoulder armour
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.55), steel);
    sh.scale.set(1.35, 0.8, 1.1); sh.position.set(s * 33, 41, 2); sh.rotation.z = s * -0.45; doom.add(sh);
    for (let k = 0; k < 3; k++) { const band = new THREE.Mesh(new THREE.TorusGeometry(8.5 - k * 2.2, 0.35, 8, 48, Math.PI), darkSteel); band.position.copy(sh.position); band.position.y += 1 + k * 1.6; band.rotation.set(0, Math.PI / 2, s * -0.45); doom.add(band); }
  }
  // medallion + chain
  const med = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.9, 48), new THREE.MeshPhysicalMaterial({ color: 0xd4a640, metalness: 1, roughness: 0.25, envMap }));
  med.rotation.x = Math.PI / 2; med.position.set(0, 34, 22.4); doom.add(med);
  for (let i = 0; i < 18; i++) { const l = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.3, 6, 12), med.material); const a = (i / 17) * Math.PI; l.position.set(Math.cos(a) * 14, 48 - Math.sin(a) * 12, 19 - Math.sin(a) * 2); l.rotation.y = i % 2 ? Math.PI / 2 : 0; doom.add(l); }

  // head
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.LatheGeometry(P([[0, -9.5], [4.5, -9.2], [6.6, -6.5], [7.6, -2], [7.8, 2], [7.2, 6], [5.4, 8.8], [2.5, 10.2], [0, 10.5]]), 64), steel);
  skull.scale.z = 1.05; head.add(skull);
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); head.add(m); return m; };
  for (const s of [-1, 1]) {
    add(new RoundedBoxGeometry(3.8, 1.8, 1.2, 2, 0.3), darkSteel, s * 2.9, 1.9, 7.0, 0, s * 0.25, s * 0.1);
    add(new THREE.BoxGeometry(2.8, 0.5, 0.4), glowGreen, s * 2.9, 1.9, 7.62, 0, s * 0.25, s * 0.1);
    add(new RoundedBoxGeometry(2.6, 5.4, 0.8, 2, 0.25), steel, s * 4.6, -2.6, 6.2, 0, s * 0.62, 0);
  }
  add(new RoundedBoxGeometry(10.5, 1.1, 1.6, 2, 0.4), steel, 0, 3.4, 6.9, -0.15);
  add(new RoundedBoxGeometry(1.7, 6.5, 1.8, 2, 0.5), steel, 0, -0.5, 7.5, -0.12);
  add(new RoundedBoxGeometry(5.4, 0.6, 0.8, 2, 0.2), darkSteel, 0, -4.9, 6.9);
  for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.25, 1.6, 0.6), steel, -2 + i, -4.9, 7.15);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; add(new THREE.SphereGeometry(0.28, 10, 8), steel, Math.cos(a) * 6.2, Math.sin(a) * 7.6 - 0.5, 5.2 + Math.cos(a * 2) * 0.4); }
  const eyeLight = new THREE.PointLight(0x55ff88, 90, 30, 1.6); eyeLight.position.set(0, 2, 10); head.add(eyeLight);
  // hood (open at the front)
  const hood = new THREE.Mesh(folds(new THREE.LatheGeometry(P([[11, -14], [12.8, -6], [12.6, 4], [11, 10], [8, 14], [4, 16], [0.5, 16.6]]), 64, Math.PI * 0.3, Math.PI * 1.4), 0.04, 7), green);
  head.add(hood);
  const hoodIn = new THREE.Mesh(new THREE.SphereGeometry(11.4, 32, 24), greenDark); hoodIn.scale.set(1, 1.25, 0.8); hoodIn.position.z = -2.5; head.add(hoodIn);
  head.position.set(0, 60, 3); head.rotation.x = 0.28;
  doom.add(head);

  // right arm reaching over the board to the king (world-space positions set later via setReach)
  const sleeveMat = green;
  const arm = { sleeve: null, hand: new THREE.Group(), mat: sleeveMat };
  // gauntlet
  const H = arm.hand;
  const palm = new THREE.Mesh(new RoundedBoxGeometry(7, 2.6, 6.6, 3, 0.9), steel); H.add(palm);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 6, 32), steel); cuff.rotation.x = Math.PI / 2; cuff.position.z = -6; H.add(cuff);
  for (let k = 0; k < 3; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(3.9 + k * 0.15, 0.25, 8, 40), darkSteel); r.position.z = -4 - k * 1.8; H.add(r); }
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    let parent = H; const base = new THREE.Group(); base.position.set(-2.5 + i * 1.7, -0.2, 3.1); H.add(base); parent = base;
    const segs = [];
    for (let k = 0; k < 3; k++) {
      const seg = new THREE.Group(); parent.add(seg);
      const len = [2.4, 2.0, 1.6][k] * (i === 0 || i === 3 ? 0.88 : 1);
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.72 - k * 0.08, len, 6, 12), steel); m.rotation.x = Math.PI / 2; m.position.z = len / 2; seg.add(m);
      const kn = new THREE.Mesh(new THREE.SphereGeometry(0.82 - k * 0.08, 12, 8), darkSteel); seg.add(kn);
      seg.userData.len = len; segs.push(seg);
      const next = new THREE.Group(); next.position.z = len + 0.3; seg.add(next); parent = next;
    }
    fingers.push(segs);
  }
  const thumbBase = new THREE.Group(); thumbBase.position.set(-3.6, -0.6, 0.6); thumbBase.rotation.set(0.3, -1.0, 0.6); H.add(thumbBase);
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.85, 3.2, 6, 12), steel); th.rotation.x = Math.PI / 2; th.position.z = 1.8; thumbBase.add(th);
  arm.fingers = fingers; arm.thumb = thumbBase;
  H.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  // left forearm resting on the board edge
  const lf = new THREE.Group();
  const lsl = new THREE.Mesh(new THREE.CylinderGeometry(5, 6.5, 30, 32), green); lsl.rotation.x = Math.PI / 2; lsl.position.z = -12; lf.add(lsl);
  const fist = new THREE.Mesh(new RoundedBoxGeometry(8, 6, 7, 3, 1.6), steel); fist.position.z = 5; lf.add(fist);
  const lc = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.8, 5, 32), steel); lc.rotation.x = Math.PI / 2; lc.position.z = 0; lf.add(lc);
  lf.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  return {
    doom, head, arm, leftArm: lf, steel, eyes: glowGreen, eyeLight,
    // curl: 0..1
    setGrip(curl) {
      fingers.forEach((segs, i) => segs.forEach((s, k) => (s.rotation.x = curl * [0.55, 0.85, 0.75][k] + 0.08 * i * curl)));
      thumbBase.rotation.y = -1.0 + curl * 0.5;
    },
    setReach(shoulderW, wristW, parentInv) {
      const s = shoulderW.clone().applyMatrix4(parentInv), w = wristW.clone().applyMatrix4(parentInv);
      const elbow = s.clone().lerp(w, 0.5); elbow.y += 6;
      const curve = new THREE.CatmullRomCurve3([s, s.clone().lerp(elbow, 0.5).add(new THREE.Vector3(0, 3, 0)), elbow, w.clone().lerp(elbow, 0.25), w]);
      if (arm.sleeve) { arm.sleeve.geometry.dispose(); doom.remove(arm.sleeve); }
      const geo = new THREE.TubeGeometry(curve, 60, 5.2, 24);
      // taper
      const p = geo.attributes.position, n = geo.attributes.normal;
      for (let i = 0; i < p.count; i++) { const k = Math.floor(i / 25) / 60; const shrink = -(1 - (1 - k * 0.42)) * 5.2; p.setXYZ(i, p.getX(i) + n.getX(i) * shrink, p.getY(i) + n.getY(i) * shrink, p.getZ(i) + n.getZ(i) * shrink); }
      geo.computeVertexNormals();
      arm.sleeve = new THREE.Mesh(geo, sleeveMat); arm.sleeve.castShadow = true; doom.add(arm.sleeve);
      return curve;
    },
  };
}
