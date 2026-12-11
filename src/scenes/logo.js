import * as THREE from 'three';
import { TTFLoader } from 'three/addons/loaders/TTFLoader.js';
import { Font } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';

const fontCache = {};
export function loadFont(url) {
  if (!fontCache[url]) fontCache[url] = new Promise((res, rej) => new TTFLoader().load(url, (json) => res(new Font(json)), undefined, rej));
  return fontCache[url];
}

export function logoMaterials() {
  return {
    chrome: new THREE.MeshPhysicalMaterial({ color: 0xd4ddd8, metalness: 1, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 }),
    edge: new THREE.MeshPhysicalMaterial({ color: 0x2f5a45, metalness: 1, roughness: 0.28, emissive: 0x0a3a1e, emissiveIntensity: 0.6 }),
    green: new THREE.MeshPhysicalMaterial({ color: 0x7dffa8, metalness: 1, roughness: 0.2, clearcoat: 1, emissive: 0x1a8a44, emissiveIntensity: 0.55 }),
    greenEdge: new THREE.MeshPhysicalMaterial({ color: 0x1b4a30, metalness: 1, roughness: 0.3, emissive: 0x0d4d26, emissiveIntensity: 0.8 }),
  };
}

// Bevelled text can produce degenerate (NaN) normals, which bloom smears into huge white blocks.
export function sanitize(geo) {
  for (const name of ['normal', 'position']) {
    const a = geo.attributes[name]; if (!a) continue;
    for (let i = 0; i < a.array.length; i++) if (!Number.isFinite(a.array[i])) a.array[i] = name === 'normal' && i % 3 === 2 ? 1 : 0;
  }
  const n = geo.attributes.normal.array;
  for (let i = 0; i < n.length; i += 3) if (n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2] < 1e-8) { n[i] = 0; n[i + 1] = 0; n[i + 2] = 1; }
  return geo;
}
const ext = (shapes, depth, bevel = 0.03) =>
  sanitize(new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 5, curveSegments: 64 }));

// The circled "A" emblem with the arrow cross-bar
function emblem(m) {
  const g = new THREE.Group();
  const R = 0.66, T = 0.115;
  const ring = new THREE.Shape(); ring.absarc(0, 0, R, 0, Math.PI * 2, false);
  const hole = new THREE.Path(); hole.absarc(0, 0, R - T, 0, Math.PI * 2, true); ring.holes.push(hole);
  const ringMesh = new THREE.Mesh(ext(ring, 0.14, 0.025), [m.chrome, m.edge]);
  ringMesh.position.z = -0.07;

  const A = new THREE.Shape([
    new THREE.Vector2(-0.64, -0.88), new THREE.Vector2(-0.39, -0.88), new THREE.Vector2(-0.165, -0.3),
    new THREE.Vector2(0.14, -0.3), new THREE.Vector2(0.14, -0.64), new THREE.Vector2(0.37, -0.64),
    new THREE.Vector2(0.37, 0.88), new THREE.Vector2(0.06, 0.88),
  ]);
  A.holes.push(new THREE.Path([new THREE.Vector2(-0.085, -0.1), new THREE.Vector2(0.14, 0.46), new THREE.Vector2(0.14, -0.1)]));
  const aMesh = new THREE.Mesh(ext(A, 0.22, 0.03), [m.chrome, m.edge]);
  aMesh.position.z = -0.03;

  const arrow = new THREE.Shape([
    new THREE.Vector2(0.3, -0.3), new THREE.Vector2(0.6, -0.3), new THREE.Vector2(0.6, -0.39), new THREE.Vector2(0.9, -0.2),
    new THREE.Vector2(0.6, -0.01), new THREE.Vector2(0.6, -0.1), new THREE.Vector2(0.3, -0.1),
  ]);
  const arMesh = new THREE.Mesh(ext(arrow, 0.2, 0.025), [m.chrome, m.edge]);
  arMesh.position.z = -0.02;
  g.add(ringMesh, aMesh, arMesh);
  return g;
}

function textMesh(font, str, size, depth, mats, sx = 1.3) {
  const geo = new TextGeometry(str, { font, size, depth, height: depth, curveSegments: 10, bevelEnabled: true, bevelThickness: depth * 0.18, bevelSize: size * 0.018, bevelSegments: 4 });
  sanitize(geo);
  geo.computeBoundingBox();
  const mesh = new THREE.Mesh(geo, mats);
  mesh.scale.x = sx;
  return mesh;
}

// Builds "AVENGERS / DOOMSDAY" as real extruded geometry. Returns { group, parts }
export function buildLogo(font) {
  const m = logoMaterials();
  const group = new THREE.Group();
  const parts = [];

  const em = emblem(m);
  em.scale.setScalar(1.08);
  group.add(em); parts.push(em);

  // calibrate cap height
  const probe = new TextGeometry('E', { font, size: 1, depth: 0.01, height: 0.01, curveSegments: 2 });
  probe.computeBoundingBox();
  const cap = probe.boundingBox.max.y - probe.boundingBox.min.y;
  const size = 1.12 / cap; // cap height ~1.12
  let x = 0.98;
  for (const ch of 'VENGERS') {
    const mesh = textMesh(font, ch, size, 0.2, [m.chrome, m.edge]);
    const bb = mesh.geometry.boundingBox;
    mesh.position.set(x - bb.min.x * mesh.scale.x, -0.56, -0.1);
    x += (bb.max.x - bb.min.x) * mesh.scale.x + 0.07;
    const holder = new THREE.Group(); holder.add(mesh);
    group.add(holder); parts.push(holder);
  }
  const totalW = x - 0.07 + 0.7;

  // DOOMSDAY
  const dd = new THREE.Group();
  const dsize = 0.36 / cap;
  let dx = 0;
  const letters = [];
  for (const ch of 'DOOMSDAY') {
    const mesh = textMesh(font, ch, dsize, 0.09, [m.green, m.greenEdge], 1.25);
    const bb = mesh.geometry.boundingBox;
    mesh.position.set(dx - bb.min.x * mesh.scale.x, 0, 0);
    dx += (bb.max.x - bb.min.x) * mesh.scale.x + 0.2;
    dd.add(mesh); letters.push(mesh);
  }
  dx -= 0.2;
  letters.forEach((l) => (l.position.x -= dx / 2));
  const barGeo = new THREE.BoxGeometry(1, 0.022, 0.04);
  const lineW = (totalW - dx) / 2 - 0.35;
  for (const s of [-1, 1]) {
    const bar = new THREE.Mesh(barGeo, m.green);
    bar.scale.x = Math.max(0.2, lineW);
    bar.position.set(s * (dx / 2 + 0.2 + lineW / 2), 0.18, 0.02);
    dd.add(bar);
  }
  dd.position.set(totalW / 2 - 0.7, -1.32, 0);
  group.add(dd); parts.push(dd);

  // center
  const box = new THREE.Box3().setFromObject(group);
  const c = box.getCenter(new THREE.Vector3());
  group.children.forEach((ch) => ch.position.sub(new THREE.Vector3(c.x, c.y, 0)));
  parts.forEach((p) => (p.userData.home = p.position.clone()));
  const width = box.max.x - box.min.x;
  return { group, parts, width, materials: m };
}
