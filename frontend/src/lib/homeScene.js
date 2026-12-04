/**
 * "From one chore to the whole home": a scroll-driven three.js scene for the landing page.
 *
 * The page sets a scroll progress from 0 to 1 and the camera moves through the stages in
 * STAGES: one chore, the thinking behind it, the room, the exploded house, who carries what,
 * and a balanced home. The whole scene is built from simple shapes, so there are no model
 * files to download. This module is loaded with import() only when the section is near the
 * screen, so three.js stays out of the main bundle.
 */
import * as THREE from 'three';

export { STAGES } from './journeyStages';

// Camera and scene state at each stage (plus a final resting frame).
// az/el are degrees: the camera sits at +x/+z, where the house is cut open.
const KEYS = [
  { at: 0, t: [-4.0, 0.85, 2.6], dist: 6.4, az: 54, el: 18, explode: 0, thoughts: 0, people: 0, tint: 0, balance: 0 },
  { at: 0.16, t: [-3.7, 1.45, 2.6], dist: 8.2, az: 40, el: 20, explode: 0, thoughts: 1, people: 0, tint: 0, balance: 0 },
  { at: 0.33, t: [-2.6, 1.3, 1.4], dist: 15, az: 46, el: 30, explode: 0.45, thoughts: 0, people: 0, tint: 0, balance: 0 },
  { at: 0.5, t: [0, 6.2, 0], dist: 33, az: 40, el: 24, explode: 1, thoughts: 0, people: 0, tint: 0, balance: 0 },
  { at: 0.68, t: [0, 4.6, 2.4], dist: 33, az: 26, el: 20, explode: 1, thoughts: 0, people: 1, tint: 1, balance: 0 },
  { at: 0.86, t: [0, 3.4, 1.6], dist: 34, az: 50, el: 24, explode: 0, thoughts: 0, people: 1, tint: 1, balance: 1 },
  { at: 1, t: [0, 3.4, 1.6], dist: 33, az: 60, el: 25, explode: 0, thoughts: 0, people: 1, tint: 1, balance: 1 },
];

const COLORS = {
  wall: '#ffffff',
  wallBack: '#f3f1ea',
  floor: '#ece5d6',
  ground: '#e4e9cf',
  roof: '#d9d2c3',
  ink: '#292929',
  white: '#fbfbf9',
  glass: '#cfd8ea',
  wood: '#d7c7ac',
  skin: '#f3ece3',
};

// Deeper versions of the HomeSync palette, so tints read clearly on white.
const PEOPLE = [
  { id: 'nika', name: 'Nika', color: '#8a83cc', x: -2.4, before: '58%', after: '35%' },
  { id: 'anna', name: 'Anna', color: '#a3bb5c', x: 0, before: '24%', after: '33%' },
  { id: 'ivan', name: 'Ivan', color: '#d29b6c', x: 2.4, before: '18%', after: '32%' },
];

const H = 3; // storey height
const ROOMS = [
  { id: 'utility', name: 'Utility room', note: 'Do the laundry · weekly', floor: 0, x: [-5, -1.6], z: [0.4, 4], before: 'nika', after: 'nika' },
  { id: 'kitchen', name: 'Kitchen', note: 'Prepare dinner · daily', floor: 0, x: [-5, 0], z: [-4, 0.4], before: 'nika', after: 'anna' },
  { id: 'living', name: 'Living room', note: 'Vacuum · 30 min', floor: 0, x: [0, 5], z: [-4, 4], before: 'anna', after: 'ivan' },
  { id: 'hall', name: null, floor: 0, x: [-1.6, 0], z: [0.4, 4] },
  { id: 'bath', name: 'Bathroom', note: 'Clean the bathroom · 45 min', floor: 1, x: [-5, 0], z: [-4, 0], before: 'nika', after: 'ivan' },
  { id: 'kids', name: 'Kids’ room', note: 'Pack school bags · nightly', floor: 1, x: [-5, 0], z: [0, 4], before: 'nika', after: 'nika' },
  { id: 'bed', name: 'Bedroom', note: 'Change the sheets · weekly', floor: 1, x: [0, 5], z: [-4, 4], before: 'ivan', after: 'anna' },
];

const THOUGHTS = [
  { text: 'Planning', small: 'When is laundry day?', color: '#9d97d6' },
  { text: 'Remembering', small: 'We’re out of detergent', color: '#a3bb5c' },
  { text: 'Organizing', small: 'Whites and darks apart', color: '#c4b98f' },
  { text: 'Coordinating', small: 'Who folds tonight?', color: '#8d98cb' },
];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const DEG = Math.PI / 180;

/** Scene parameters for a scroll progress, with a short hold at every stage. */
function sample(p) {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1].at) i += 1;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const local = clamp01((p - a.at) / (b.at - a.at));
  const t = ease(clamp01((local - 0.18) / 0.64));
  const out = { t: a.t.map((v, k) => lerp(v, b.t[k], t)) };
  for (const key of ['dist', 'az', 'el', 'explode', 'thoughts', 'people', 'tint', 'balance']) {
    out[key] = lerp(a[key], b[key], t);
  }
  return out;
}

/** 1 inside [from, to], fading over `fade` at both ends. */
function windowAlpha(p, from, to, fade = 0.035) {
  return clamp01(Math.min((p - from) / fade + 1, (to - p) / fade + 1));
}

export function createHomeScene({ host, labelsLayer, linesLayer, reducedMotion = false, onFrame }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'journey-canvas';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);

  // ---- Light ------------------------------------------------------------------------
  scene.add(new THREE.HemisphereLight('#ffffff', '#e3ddcd', 1.35));
  const sun = new THREE.DirectionalLight('#fff6ea', 2.1);
  sun.position.set(12, 22, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 70 });
  sun.shadow.bias = -0.0004;
  sun.shadow.intensity = 0.6;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  // ---- Helpers ----------------------------------------------------------------------
  const materials = new Map();
  const mat = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra }));
    return materials.get(key);
  };
  const box = (parent, w, h, d, x, y, z, color, opts = {}) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), opts.material || mat(color));
    m.position.set(x, y, z);
    m.castShadow = opts.cast !== false;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const cyl = (parent, rt, rb, h, x, y, z, color, seg = 24) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const anchor = (parent, x, y, z) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };

  // ---- Ground, garden ---------------------------------------------------------------
  const world = new THREE.Group();
  scene.add(world);
  const ground = cyl(world, 15, 15, 0.4, 0, -0.2, 1, COLORS.ground, 64);
  ground.castShadow = false;
  for (let i = 0; i < 5; i += 1) box(world, 1.1, 0.04, 0.7, 2.4, 0.02, 5 + i * 1.1, '#efeadf', { cast: false });
  const tree = (x, z, s = 1) => {
    cyl(world, 0.12 * s, 0.16 * s, 1.2 * s, x, 0.6 * s, z, '#b9a888', 8);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95 * s, 0), mat('#b6c97d', { flatShading: true }));
    crown.position.set(x, 1.75 * s, z);
    crown.castShadow = true;
    world.add(crown);
  };
  tree(-8.5, 5, 1.1);
  tree(8.2, -4.5, 1.3);
  tree(9, 4.5, 0.9);
  tree(-9, -5, 1);

  // ---- House ------------------------------------------------------------------------
  const floors = [new THREE.Group(), new THREE.Group()];
  floors.forEach((g) => world.add(g));
  const roof = new THREE.Group();
  world.add(roof);

  const rooms = ROOMS.map((r) => {
    const g = floors[r.floor];
    const y0 = r.floor * H;
    const w = r.x[1] - r.x[0];
    const d = r.z[1] - r.z[0];
    const cx = (r.x[0] + r.x[1]) / 2;
    const cz = (r.z[0] + r.z[1]) / 2;
    const material = new THREE.MeshStandardMaterial({ color: COLORS.floor, roughness: 0.9 });
    box(g, w, 0.2, d, cx, y0 + 0.1, cz, null, { material, cast: false });
    return { ...r, material, anchor: anchor(g, cx, y0 + 0.25, cz), labelAnchor: anchor(g, cx + w * 0.18, y0 + 0.9, cz + d * 0.15) };
  });

  // Back walls only: the +x and +z sides stay open like a doll's house.
  for (let f = 0; f < 2; f += 1) {
    const g = floors[f];
    const y = f * H + 0.2 + 1.4;
    box(g, 0.2, 2.8, 8.2, -5.1, y, 0, COLORS.wallBack);
    box(g, 10.4, 2.8, 0.2, 0, y, -4.1, COLORS.wallBack);
    // windows
    box(g, 0.06, 1.1, 1.4, -4.98, y + 0.2, f ? 2 : -2.2, COLORS.glass, { cast: false });
    box(g, 1.6, 1.1, 0.06, 2.6, y + 0.2, -3.98, COLORS.glass, { cast: false });
  }
  // partitions (with door gaps)
  box(floors[0], 3.4, 2.8, 0.14, -3.3, 1.6, 0.4, COLORS.wall);
  box(floors[0], 0.14, 2.8, 2.6, 0, 1.6, -2.7, COLORS.wall);
  box(floors[1], 3.8, 2.8, 0.14, -3.1, H + 1.6, 0, COLORS.wall);
  box(floors[1], 0.14, 2.8, 2.6, 0, H + 1.6, -2.7, COLORS.wall);
  box(floors[1], 0.14, 2.8, 2.4, 0, H + 1.6, 2.8, COLORS.wall);

  // roof: a gable prism, plus a chimney
  const shape = new THREE.Shape([new THREE.Vector2(-4.7, 0), new THREE.Vector2(4.7, 0), new THREE.Vector2(0, 2.8)]);
  const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: 10.8, bevelEnabled: false });
  roofGeo.translate(0, 0, -5.4);
  const roofMesh = new THREE.Mesh(roofGeo, mat(COLORS.roof, { flatShading: true }));
  roofMesh.rotation.y = Math.PI / 2;
  roofMesh.position.y = 2 * H + 0.2;
  roofMesh.castShadow = true;
  roof.add(roofMesh);
  box(roof, 0.7, 1.6, 0.7, -2.6, 2 * H + 2.2, -1.5, '#cfc6b4');
  const roofAnchor = anchor(roof, 0, 2 * H + 3.4, 0);

  // ---- Furniture ----------------------------------------------------------------------
  const f0 = floors[0];
  const f1 = floors[1];
  // utility room: washing machine with a spinning drum, dryer, laundry basket
  box(f0, 0.8, 0.85, 0.75, -4.5, 0.62, 2.5, COLORS.white);
  box(f0, 0.8, 0.85, 0.75, -4.5, 0.62, 1.6, COLORS.white);
  box(f0, 0.8, 0.85, 0.75, -4.5, 1.47, 1.6, '#f0efea');
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.035, 12, 32), mat('#bfc3cc', { metalness: 0.3 }));
  ring.rotation.y = Math.PI / 2;
  ring.position.set(-4.09, 0.6, 2.5);
  f0.add(ring);
  const drum = new THREE.Group();
  drum.position.set(-4.1, 0.6, 2.5);
  drum.rotation.y = Math.PI / 2;
  f0.add(drum);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.23, 32), mat('#9fb0cc', { roughness: 0.3 }));
  drum.add(glass);
  for (let i = 0; i < 3; i += 1) {
    const sock = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(['#c9da99', '#b9b5df', '#ffffff'][i]));
    sock.position.set(Math.cos(i * 2.1) * 0.12, Math.sin(i * 2.1) * 0.12, 0.01);
    sock.scale.z = 0.3;
    drum.add(sock);
  }
  box(f0, 0.2, 0.08, 0.5, -4.1, 0.95, 2.5, '#e6e6e2', { cast: false }); // control panel strip
  cyl(f0, 0.34, 0.28, 0.5, -3.3, 0.45, 3.2, '#d7c7ac', 20);
  [['#c9da99', 0.1, 0.05], ['#e0e3ed', -0.12, 0.02], ['#b9b5df', 0.02, -0.12]].forEach(([c, dx, dz]) => {
    const cloth = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mat(c));
    cloth.position.set(-3.3 + dx, 0.72, 3.2 + dz);
    cloth.scale.y = 0.55;
    f0.add(cloth);
  });
  box(f0, 0.35, 0.06, 1.8, -4.85, 2.1, 2.4, COLORS.wood); // shelf
  box(f0, 0.22, 0.32, 0.22, -4.82, 2.3, 2.9, '#a3bb5c'); // detergent
  const chore = anchor(f0, -4.3, 1.05, 2.5);
  const basket = anchor(f0, -3.3, 0.75, 3.2);
  const thoughtCenter = anchor(f0, -3.5, 1.75, 2.7);
  // kitchen
  box(f0, 0.75, 0.9, 3.4, -4.6, 0.65, -2.1, COLORS.white);
  box(f0, 0.8, 0.06, 3.5, -4.6, 1.13, -2.1, '#cfc6b4');
  box(f0, 0.85, 2.1, 0.8, -4.55, 1.25, -0.25, '#f0efea');
  cyl(f0, 0.75, 0.75, 0.06, -2, 1.0, -2, COLORS.wood, 32);
  cyl(f0, 0.1, 0.18, 0.8, -2, 0.6, -2, COLORS.wood, 12);
  [[-2, -3.05], [-2, -0.95], [-3.05, -2], [-0.95, -2]].forEach(([x, z]) => box(f0, 0.42, 0.5, 0.42, x, 0.45, z, '#e0e3ed'));
  // living room
  box(f0, 2.8, 0.45, 0.95, 2.6, 0.43, -3.4, '#b9b5df');
  box(f0, 2.8, 0.6, 0.25, 2.6, 0.8, -3.8, '#b9b5df');
  cyl(f0, 1.5, 1.5, 0.03, 2.6, 0.22, -0.8, '#e0e3ed', 40);
  box(f0, 1.2, 0.35, 0.7, 2.6, 0.38, -1.2, COLORS.wood);
  cyl(f0, 0.25, 0.2, 0.45, 4.4, 0.43, 3.4, '#d7c7ac', 14);
  const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), mat('#b6c97d', { flatShading: true }));
  plant.position.set(4.4, 1.0, 3.4);
  plant.castShadow = true;
  f0.add(plant);
  // stairs in the hall
  for (let i = 0; i < 6; i += 1) box(f0, 0.9, 0.16 + i * 0.34, 0.42, -0.8, 0.2 + (0.16 + i * 0.34) / 2, 3.7 - i * 0.42, '#e6dfd0');
  // bathroom
  box(f1, 0.85, 0.6, 1.9, -4.5, H + 0.5, -2.8, COLORS.white);
  box(f1, 0.65, 0.1, 1.7, -4.5, H + 0.76, -2.8, '#cfd8ea', { cast: false });
  box(f1, 0.7, 0.85, 0.5, -2.2, H + 0.62, -3.65, COLORS.white);
  box(f1, 0.7, 0.8, 0.05, -2.2, H + 1.75, -3.97, COLORS.glass, { cast: false });
  // kids' room
  box(f1, 1.0, 0.4, 1.9, -4.4, H + 0.4, 2.8, COLORS.white);
  box(f1, 1.02, 0.12, 1.3, -4.4, H + 0.64, 3.1, '#c9da99');
  [['#b9b5df', -2.4, 2.6], ['#c9da99', -2.0, 2.9], ['#e0e3ed', -2.2, 2.75]].forEach(([c, x, z], i) =>
    box(f1, 0.3, 0.3, 0.3, x, H + 0.35 + (i === 2 ? 0.3 : 0), z, c));
  box(f1, 1.2, 0.75, 0.6, -2.5, H + 0.57, 0.5, COLORS.wood);
  // bedroom
  box(f1, 1.9, 0.45, 2.2, 2.6, H + 0.43, -2.8, COLORS.white);
  box(f1, 1.92, 0.12, 1.4, 2.6, H + 0.7, -2.3, '#b9b5df');
  box(f1, 1.9, 0.9, 0.15, 2.6, H + 0.65, -3.9, COLORS.wood);
  box(f1, 1.4, 2.2, 0.6, 0.9, H + 1.3, -3.65, '#e6dfd0');
  box(f1, 0.45, 0.5, 0.45, 4.1, H + 0.45, -3.6, COLORS.wood);

  // ---- Thoughts: the mental load behind the laundry ------------------------------------
  const thoughts = THOUGHTS.map((t, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), mat(t.color, { roughness: 0.5 }));
    m.castShadow = true;
    f0.add(m);
    return { ...t, mesh: m, phase: (i / THOUGHTS.length) * Math.PI * 2 };
  });

  // ---- People and the lines that show who carries which room --------------------------
  const people = PEOPLE.map((p) => {
    const g = new THREE.Group();
    g.position.set(p.x, 0, 7);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.7, 6, 16), mat(p.color));
    body.position.y = 0.72;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 16), mat(COLORS.skin));
    head.position.y = 1.62;
    head.castShadow = true;
    g.add(body, head);
    world.add(g);
    return { ...p, group: g, head: anchor(g, 0, 1.62, 0), label: anchor(g, 0, 1.95, 0) };
  });
  const personById = Object.fromEntries(people.map((p) => [p.id, p]));

  const SEG = 28;
  const flows = [];
  for (const room of rooms.filter((r) => r.before)) {
    for (const phase of ['before', 'after']) {
      const person = personById[room[phase]];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((SEG + 1) * 3), 3));
      const lineMat = new THREE.LineBasicMaterial({ color: person.color, transparent: true, opacity: 0 });
      const line = new THREE.Line(geo, lineMat);
      line.frustumCulled = false;
      world.add(line);
      const dotMat = new THREE.MeshBasicMaterial({ color: person.color, transparent: true, opacity: 0 });
      const dots = [0, 1].map(() => {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), dotMat);
        world.add(dot);
        return dot;
      });
      flows.push({ room, person, phase, geo, line, lineMat, dotMat, dots, curve: new THREE.QuadraticBezierCurve3() });
    }
  }

  // ---- Labels (HTML) with leader lines (SVG) ----------------------------------------------
  const labelDefs = [
    { obj: chore, text: 'Do the laundry', small: '60 min · high priority', from: -1, to: 0.1, dx: 70, dy: -70 },
    { obj: basket, text: 'Sort, dry, fold', small: '3 steps · Nika', from: -1, to: 0.1, dx: 60, dy: 50 },
    ...thoughts.map((t, i) => ({
      obj: t.mesh,
      text: t.text,
      small: t.small,
      from: 0.12,
      to: 0.26,
      dx: [80, 70, -80, -70][i],
      dy: [-60, 40, -50, 50][i],
    })),
    { obj: rooms[0].labelAnchor, text: 'Utility room', small: '2 chores · 4 things to think about', from: 0.28, to: 0.41, dx: 90, dy: -80 },
    ...rooms
      .filter((r) => r.name)
      .map((r, i) => ({
        obj: r.labelAnchor,
        text: r.name,
        small: r.note,
        from: 0.45,
        to: 0.59,
        dx: i % 2 ? 90 : -90,
        dy: r.floor ? -40 : 40,
      })),
    ...people.map((p, i) => ({ obj: p.label, text: p.name, small: `${p.before} of the effort`, from: 0.63, to: 0.77, dx: [-60, 0, 60][i], dy: -70 })),
    ...people.map((p, i) => ({ obj: p.label, text: p.name, small: `${p.after} of the effort`, from: 0.81, to: 2, dx: [-60, 0, 60][i], dy: -70 })),
    { obj: roofAnchor, text: 'Balance score 94', small: 'up from 61', from: 0.83, to: 2, dx: 90, dy: -60 },
  ];
  const SVG = 'http://www.w3.org/2000/svg';
  const labels = labelDefs.map((d) => {
    const el = document.createElement('div');
    el.className = 'journey-label';
    el.innerHTML = '<span></span><small></small>';
    el.firstChild.textContent = d.text;
    el.lastChild.textContent = d.small;
    labelsLayer.appendChild(el);
    const line = document.createElementNS(SVG, 'line');
    line.setAttribute('class', 'journey-leader');
    const dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('class', 'journey-leader-dot');
    dot.setAttribute('r', '3.5');
    linesLayer.append(line, dot);
    return { ...d, el, line, dot };
  });

  // ---- Frame loop ---------------------------------------------------------------------
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const base = new THREE.Color(COLORS.floor);
  const owner = new THREE.Color();
  const ownerAfter = new THREE.Color();
  let width = 1;
  let height = 1;
  let target = 0;
  let current = 0;
  let active = false;
  let raf = 0;
  let last = performance.now();
  let time = 0;

  function resize() {
    width = host.clientWidth || 1;
    height = host.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    linesLayer.setAttribute('viewBox', `0 0 ${width} ${height}`);
    labels.forEach((l) => { l.w = 0; });
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!reducedMotion) time += dt;
    current = reducedMotion ? target : current + (target - current) * (1 - Math.exp(-dt * 7));
    if (Math.abs(target - current) < 0.0004) current = target;
    const s = sample(current);

    // camera: wider frames on narrow screens so the house still fits
    const fit = Math.max(1, 1.3 / camera.aspect);
    const dist = s.dist * fit ** (s.dist > 20 ? 0.72 : 0.4);
    const az = s.az * DEG;
    const el = s.el * DEG;
    camera.position.set(
      s.t[0] + Math.sin(az) * Math.cos(el) * dist,
      s.t[1] + Math.sin(el) * dist,
      s.t[2] + Math.cos(az) * Math.cos(el) * dist
    );
    camera.lookAt(s.t[0], s.t[1], s.t[2]);

    // exploded view
    floors[1].position.y = s.explode * 3.4;
    roof.position.y = s.explode * 7.2;
    roof.rotation.z = s.explode * 0.06;

    // spinning drum, floating thoughts
    drum.rotation.z -= dt * (2 + 10 * (1 - clamp01(current * 4)));
    const c = thoughtCenter.position;
    thoughts.forEach((t, i) => {
      const a = t.phase + time * 0.5;
      const r = 1.25 * s.thoughts;
      t.mesh.position.set(c.x + Math.cos(a) * r, c.y + Math.sin(time * 1.3 + i) * 0.12 + (i % 2) * 0.35, c.z + Math.sin(a) * r);
      t.mesh.scale.setScalar(Math.max(0.001, s.thoughts));
    });

    // room tints: owner colour before, then after rebalancing
    for (const r of rooms) {
      if (!r.before) continue;
      owner.set(personById[r.before].color);
      ownerAfter.set(personById[r.after].color);
      owner.lerp(ownerAfter, s.balance);
      r.material.color.copy(base).lerp(owner, s.tint * 0.7);
    }

    // people pop up, with a gentle bob
    people.forEach((p, i) => {
      const k = clamp01(s.people * 1.4 - i * 0.2);
      p.group.scale.setScalar(Math.max(0.001, k));
      p.group.position.y = Math.sin(time * 2 + i) * 0.04 * k;
    });

    // flows from each room to the person who carries it
    for (const f of flows) {
      const alpha = s.people * (f.phase === 'before' ? 1 - s.balance : s.balance);
      f.lineMat.opacity = alpha * 0.85;
      f.dotMat.opacity = alpha;
      f.line.visible = alpha > 0.01;
      f.dots.forEach((d) => (d.visible = alpha > 0.01));
      if (alpha <= 0.01) continue;
      f.room.anchor.getWorldPosition(tmp);
      f.person.head.getWorldPosition(tmp2);
      f.curve.v0.copy(tmp);
      f.curve.v2.copy(tmp2);
      f.curve.v1.set((tmp.x + tmp2.x) / 2, Math.max(tmp.y, tmp2.y) + 3, (tmp.z + tmp2.z) / 2 + 1.5);
      const pos = f.geo.attributes.position;
      for (let i = 0; i <= SEG; i += 1) {
        f.curve.getPoint(i / SEG, tmp);
        pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
      }
      pos.needsUpdate = true;
      f.dots.forEach((d, k) => f.curve.getPoint((time * 0.35 + k / 2) % 1, d.position));
    }

    renderer.render(scene, camera);

    // labels follow their 3D anchors
    for (const l of labels) {
      let alpha = windowAlpha(current, l.from, l.to);
      if (alpha > 0.001) {
        l.obj.getWorldPosition(tmp);
        tmp.project(camera);
        if (tmp.z > 1 || Math.abs(tmp.x) > 1.1 || Math.abs(tmp.y) > 1.1) alpha = 0;
      }
      if (alpha <= 0.001) {
        l.el.style.opacity = '0';
        l.line.style.opacity = '0';
        l.dot.style.opacity = '0';
        continue;
      }
      const x = (tmp.x * 0.5 + 0.5) * width;
      const y = (-tmp.y * 0.5 + 0.5) * height;
      const narrow = width < 640;
      const scale = narrow ? 0.55 : 1;
      const alignRight = narrow ? x > width / 2 : l.dx < 0;
      const dx = Math.abs(l.dx) * scale * (alignRight ? -1 : 1);
      if (!l.w) l.w = l.el.offsetWidth + 8;
      const lx = alignRight ? Math.max(l.w + 10, x + dx) : Math.min(width - l.w - 10, x + dx);
      const ly = Math.min(height - 24, Math.max(24, y + l.dy * scale));
      l.line.setAttribute('x1', x);
      l.line.setAttribute('y1', y);
      l.line.setAttribute('x2', lx);
      l.line.setAttribute('y2', ly);
      l.dot.setAttribute('cx', x);
      l.dot.setAttribute('cy', y);
      l.line.style.opacity = String(alpha);
      l.dot.style.opacity = String(alpha);
      l.el.style.opacity = String(alpha);
      l.el.style.transform = `translate(${lx}px, ${ly}px) translate(${alignRight ? '-100%' : '0'}, -50%) translateX(${alignRight ? -8 : 8}px)`;
      l.el.style.textAlign = alignRight ? 'right' : 'left';
    }

    if (onFrame) onFrame(current);
    raf = active && (current !== target || !reducedMotion) ? requestAnimationFrame(frame) : 0;
  }

  function kick() {
    if (!raf && active) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  const ro = new ResizeObserver(() => {
    resize();
    if (!raf) frame(performance.now());
  });
  ro.observe(host);
  resize();
  frame(performance.now());

  return {
    setProgress(p) {
      target = clamp01(p);
      kick();
    },
    setActive(on) {
      active = on;
      if (on) kick();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    dispose() {
      active = false;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      materials.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      labelsLayer.replaceChildren();
      linesLayer.replaceChildren();
    },
  };
}
