import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { canvasTex } from '../core/util.js';

// Stylised hero line-up built on a free rigged base mesh (three.js "Xbot", Mixamo rig).
// Swap any hero for a proper GLB by adding `model: '/models/<file>.glb'` to its entry.
export const ROSTER = [
  { id: 'cap', name: 'CAPTAIN AMERICA', sub: 'SAM WILSON', at: [0, 0], suit: 0x1f3f86, joint: 0xd8d8d8, props: ['shield', 'wings'] },
  { id: 'thor', name: 'THOR', sub: 'GOD OF THUNDER', at: [-1.45, -0.5], suit: 0x2a2e36, joint: 0xa8b0b8, props: ['capeRed', 'hammer'] },
  { id: 'loki', name: 'LOKI', sub: 'GOD OF STORIES', at: [1.45, -0.55], suit: 0x163d22, joint: 0xc9a227, props: ['horns', 'capeGreen', 'thread'] },
  { id: 'bp', name: 'BLACK PANTHER', sub: 'SHURI', at: [-2.85, -1.1], suit: 0x0d0d10, joint: 0x7a4cff, glowJ: true, props: ['ears'] },
  { id: 'shang', name: 'SHANG-CHI', sub: 'MASTER OF THE TEN RINGS', at: [2.85, -1.15], suit: 0x161616, joint: 0xb0302a, props: ['rings'] },
  { id: 'thing', name: 'THE THING', sub: 'BEN GRIMM', at: [-4.35, -1.75], suit: 0xa4552a, joint: 0x5a2a12, rock: true, scale: [1.3, 1.12, 1.3], props: [] },
  { id: 'reed', name: 'MISTER FANTASTIC', sub: 'REED RICHARDS', at: [4.3, -1.8], suit: 0x2f62b0, joint: 0x101820, props: ['four'] },
  { id: 'antman', name: 'ANT-MAN', sub: 'SCOTT LANG', at: [-5.8, -2.5], suit: 0x7a1414, joint: 0x1a1a1a, props: ['helmet'] },
  { id: 'gambit', name: 'GAMBIT', sub: 'REMY LEBEAU', at: [5.8, -2.55], suit: 0x3a2618, joint: 0x6a2a6a, props: ['coat', 'cards'] },
];

function capeGeo(w, h) {
  const g = new THREE.PlaneGeometry(w, h, 10, 18);
  g.translate(0, -h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = -y / h; p.setX(i, p.getX(i) * (1 + k * 0.6)); p.setZ(i, -0.06 - k * k * 0.25); }
  g.computeVertexNormals();
  g.userData.base = Float32Array.from(p.array);
  return g;
}

export function buildHero(src, def, anims) {
  const root = new THREE.Group();
  const model = skClone(src);
  root.add(model);
  model.updateMatrixWorld(true);
  const bones = {};
  model.traverse((o) => { if (o.isBone) bones[o.name.replace('mixamorig', '')] = o; });
  const suit = new THREE.MeshPhysicalMaterial({ color: def.suit, roughness: def.rock ? 0.95 : 0.42, metalness: def.rock ? 0 : 0.35, clearcoat: def.rock ? 0 : 0.5, flatShading: !!def.rock, sheen: 0.4, sheenColor: new THREE.Color(0x88ffaa) });
  const joint = new THREE.MeshStandardMaterial({ color: def.joint, roughness: 0.35, metalness: 0.8, emissive: def.glowJ ? def.joint : 0x000000, emissiveIntensity: def.glowJ ? 1.6 : 0 });
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.material = /Joints/i.test(o.material.name) ? joint : suit;
    o.castShadow = true; o.receiveShadow = true;
    o.frustumCulled = false;
  });
  const attach = (boneName, obj) => {
    const b = bones[boneName]; if (!b) return;
    const ws = b.getWorldScale(new THREE.Vector3()).x;
    obj.scale.multiplyScalar(1 / ws);
    obj.position.multiplyScalar(1 / ws);
    b.add(obj);
    obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  };
  const capes = [];
  const extras = { spin: [], flicker: [] };
  const metal = (c, r = 0.25) => new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: r });
  for (const p of def.props) {
    if (p === 'shield') {
      const tex = canvasTex(256, 256, (ctx) => {
        const rings = ['#b01e24', '#e8e8e8', '#b01e24', '#1d3f8a'];
        rings.forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(128, 128, 128 - i * 28, 0, 7); ctx.fill(); });
        ctx.fillStyle = '#f2f2f2'; ctx.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 18 : 42; ctx.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); }
        ctx.fill();
      }).tex;
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.035, 48), [new THREE.MeshStandardMaterial({ color: 0x777777, metalness: 1, roughness: 0.3 }), new THREE.MeshStandardMaterial({ map: tex, metalness: 0.7, roughness: 0.25 }), new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 1 })]);
      sh.rotation.z = Math.PI / 2; sh.position.set(-0.08, 0.15, 0);
      attach('LeftForeArm', sh);
    }
    if (p === 'wings') {
      for (const s of [-1, 1]) {
        const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(s * 0.18, 0.2); shape.lineTo(s * 0.32, -0.1); shape.lineTo(s * 0.26, -0.55); shape.lineTo(s * 0.08, -0.35); shape.lineTo(0, 0);
        const w = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false }), metal(0x8a9098, 0.35));
        w.position.set(s * 0.06, 0.1, -0.14); attach('Spine2', w);
      }
    }
    if (p === 'capeRed' || p === 'capeGreen' || p === 'coat') {
      const isCoat = p === 'coat';
      const geo = capeGeo(isCoat ? 0.5 : 0.56, isCoat ? 1.15 : 1.25);
      const mat = new THREE.MeshPhysicalMaterial({ color: p === 'capeRed' ? 0x8a0f12 : p === 'capeGreen' ? 0x0f4a22 : 0x4a3020, roughness: 0.75, sheen: 1, sheenColor: new THREE.Color(p === 'capeRed' ? 0xff5050 : 0x88ffaa), side: THREE.DoubleSide });
      const c = new THREE.Mesh(geo, mat); c.position.set(0, 0.18, -0.11);
      attach('Spine2', c); capes.push(c);
    }
    if (p === 'hammer') {
      const h = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.4, 12), new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.7 }));
      handle.position.y = 0.16;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.12), metal(0xb8c0c8, 0.3)); head.position.y = 0.38;
      h.add(handle, head); h.position.set(0, 0.05, 0.02);
      attach('RightHand', h);
      const bolt = new THREE.PointLight(0x9fd0ff, 0, 3, 1.5); bolt.position.y = 0.4; h.add(bolt); extras.flicker.push(bolt);
    }
    if (p === 'horns') {
      const mat = new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 1, roughness: 0.25, emissive: 0x2a2000 });
      for (const s of [-1, 1]) {
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.05, 0.12, 0.1), new THREE.Vector3(s * 0.08, 0.22, 0.12), new THREE.Vector3(s * 0.1, 0.36, 0.04), new THREE.Vector3(s * 0.09, 0.5, -0.1)]);
        const geo = new THREE.TubeGeometry(curve, 24, 0.022, 8);
        const pa = geo.attributes.position; // taper
        for (let i = 0; i < pa.count; i++) { const k = Math.floor(i / 9) / 24; const c = curve.getPoint(k); pa.setXYZ(i, c.x + (pa.getX(i) - c.x) * (1 - k * 0.8), c.y + (pa.getY(i) - c.y) * (1 - k * 0.8), c.z + (pa.getZ(i) - c.z) * (1 - k * 0.8)); }
        geo.computeVertexNormals();
        attach('Head', new THREE.Mesh(geo, mat));
      }
    }
    if (p === 'thread') {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.1, 0.4, 0.2), new THREE.Vector3(-0.1, 0.9, 0.1), new THREE.Vector3(0.05, 1.6, -0.1)]);
      const t = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.012, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.8, 0.6) }));
      t.position.set(0, 0.05, 0); attach('LeftHand', t);
    }
    if (p === 'ears') for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 8), joint); e.position.set(s * 0.07, 0.17, 0.0); e.rotation.z = -s * 0.3; attach('Head', e); }
    if (p === 'rings') {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.1, 2.2) });
      for (const side of ['LeftForeArm', 'RightForeArm']) for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.007, 8, 32), mat); r.rotation.x = Math.PI / 2; r.position.y = 0.05 + i * 0.04; attach(side, r); extras.spin.push(r); }
    }
    if (p === 'four') {
      const tex = canvasTex(128, 128, (ctx) => { ctx.strokeStyle = '#fff'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(64, 64, 52, 0, 7); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = 'bold 80px Anton'; ctx.textAlign = 'center'; ctx.fillText('4', 64, 92); }).tex;
      const e = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshStandardMaterial({ map: tex, transparent: true, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.8 }));
      e.position.set(0, 0.1, 0.13); attach('Spine2', e);
    }
    if (p === 'helmet') {
      const hm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0x7a1414, metalness: 0.6, roughness: 0.3, clearcoat: 1 }));
      hm.position.set(0, 0.1, 0.01); attach('Head', hm);
      const vis = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 0.4, 0.3) }));
      vis.rotation.x = Math.PI / 2; vis.position.set(0, 0.09, 0.07); attach('Head', vis);
    }
    if (p === 'cards') {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.4, 1.7), side: THREE.DoubleSide });
      const holder = new THREE.Group(); holder.position.set(0, 0.12, 0.05); attach('RightHand', holder);
      for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.09), mat); c.userData.i = i; holder.add(c); }
      extras.cards = holder;
    }
  }
  if (def.scale) root.scale.set(...def.scale);
  const mixer = new THREE.AnimationMixer(model);
  const idle = anims.find((a) => a.name === 'idle');
  const act = mixer.clipAction(idle); act.play(); act.time = Math.random() * idle.duration; act.timeScale = 0.85 + Math.random() * 0.3;
  const head = bones.Head;
  return {
    root, mixer, head, capes, extras,
    update(t, dt) {
      mixer.update(dt);
      for (const c of capes) {
        const p = c.geometry.attributes.position, b = c.geometry.userData.base;
        for (let i = 0; i < p.count; i++) { const y = b[i * 3 + 1], k = Math.min(1, -y / 1.2); p.setZ(i, b[i * 3 + 2] - Math.sin(t * 2.2 + b[i * 3] * 6 + y * 3) * 0.05 * k - k * k * 0.05 * (1 + Math.sin(t * 0.7))); }
        p.needsUpdate = true; c.geometry.computeVertexNormals();
      }
      extras.spin.forEach((r, i) => (r.rotation.z = t * (2 + i * 0.3)));
      extras.flicker.forEach((l) => (l.intensity = Math.random() > 0.92 ? 30 : l.intensity * 0.8));
      if (extras.cards) extras.cards.children.forEach((c) => { const a = t * 3 + c.userData.i * 1.57; c.position.set(Math.cos(a) * 0.12, Math.sin(t * 2 + c.userData.i) * 0.03, Math.sin(a) * 0.12); c.rotation.y = -a; });
    },
  };
}
