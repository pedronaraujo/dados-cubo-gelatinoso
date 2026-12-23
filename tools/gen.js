// Gera os dados de cubo gelatinoso como .glb para o Dice So Nice.
// Cada dado tem: casca translúcida (transmissão + volume azul), números brancos
// opacos colados nas faces e objetos opacos lá dentro (caveira, espada, ossos...).
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { DICE_MODELS } from '/dsn/DiceModels.js';
import { ajustarMaterial, ajustarShader } from '/scripts/materiais.js';
import { CORES } from '/scripts/cores.js';

const ATLAS = 1024; // tamanho do atlas gravado no .glb
const TILE = 256;   // quadro do Dice So Nice
const FONT = '700 {px}px Fredoka';
const D4_TRIPLET_VALUES = [[2, 4, 3], [1, 3, 4], [2, 1, 4], [1, 2, 3]]; // igual ao Dice So Nice

const range = (a, b, s = 1) => { const r = []; for (let i = a; i <= b; i += s) r.push(String(i)); return r; };
// perLine: quantos quadros (de 256 px) por linha o Dice So Nice põe no atlas de cada forma;
// canvas: tamanho do atlas dele (potência de 2), que define a escala do mapa UV
const DICE = {
  d4: { shape: 'd4', perLine: 3, canvas: 1024, labels: range(1, 4), fill: 0.9 },
  d6: { shape: 'd6', perLine: 3, canvas: 1024, labels: range(1, 6), fill: 0.9 },
  d8: { shape: 'd8', perLine: 4, canvas: 1024, labels: range(1, 8), fill: 0.9 },
  d10: { shape: 'd10', perLine: 4, canvas: 1024, labels: [...range(1, 9), '0'], fill: 0.9 },
  d100: { shape: 'd10', perLine: 4, canvas: 1024, labels: [...range(10, 90, 10), '00'], fill: 0.9 },
  d12: { shape: 'd12', perLine: 4, canvas: 1024, labels: range(1, 12), fill: 0.9 },
  d20: { shape: 'd20', perLine: 5, canvas: 2048, labels: range(1, 20), fill: 0.9 },
};

// ---------- materiais ----------
const M = {
  bone: new THREE.MeshStandardMaterial({ name: 'osso', color: '#fffaf0', roughness: 0.5 }),
  dark: new THREE.MeshStandardMaterial({ name: 'sombra', color: '#3a3430', roughness: 0.9 }),
  steel: new THREE.MeshStandardMaterial({ name: 'aco', color: '#b9c6cf', metalness: 0.7, roughness: 0.25 }),
  wood: new THREE.MeshStandardMaterial({ name: 'madeira', color: '#9a6634', roughness: 0.7 }),
  bronze: new THREE.MeshStandardMaterial({ name: 'bronze', color: '#d39a52', metalness: 0.4, roughness: 0.4 }),
  gold: new THREE.MeshStandardMaterial({ name: 'ouro', color: '#ffcf55', metalness: 0.45, roughness: 0.3 }),
  red: new THREE.MeshStandardMaterial({ name: 'rubi', color: '#d23b3b', roughness: 0.25 }),
  cloud: new THREE.MeshStandardMaterial({ name: 'nevoa', color: '#ffffff', roughness: 0.95 }),
  eye: new THREE.MeshStandardMaterial({ name: 'olho', color: '#fff6c8', emissive: new THREE.Color('#ffd95a'), emissiveIntensity: 4, roughness: 0.4 }),
};

function jelly(inradius) {
  // resina/gelatina límpida e brilhante, azul saturado; a "textura" vem dos redemoinhos internos
  return new THREE.MeshPhysicalMaterial({
    name: 'gelatina',
    color: '#55bdff',
    metalness: 0,
    roughness: 0.05,
    transmission: 1,
    ior: 1.45,
    thickness: inradius * 0.8,
    attenuationColor: new THREE.Color('#1aa0f2'),
    attenuationDistance: inradius * 0.85, // cor mais funda, como resina tingida
    clearcoat: 0.7,
    clearcoatRoughness: 0.05,
    // prisma: a luz que atravessa se separa em cores e a superfície ganha um furta-cor suave
    dispersion: 4,
    iridescence: 0.55,
    iridescenceIOR: 1.35,
    iridescenceThicknessRange: [180, 520],
    // só a face externa: com DoubleSide a luz atravessa duas camadas tingidas e o recheio fica azul demais
    side: THREE.FrontSide,
  });
}

// ---------- redemoinhos leitosos (as nuvens brancas da resina) ----------
function hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = t => t * t * (3 - 2 * t);
  const xf = f(x - xi), yf = f(y - yi), zf = f(z - zi);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf),
    l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf), zf);
}
function fbm(x, y, z) {
  let s = 0, a = 0.5;
  for (let o = 0; o < 5; o++) { s += a * vnoise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; }
  return s;
}
// textura equiretangular de fumaça branca, com distorção de domínio para formar redemoinhos
function swirlTexture(seed, density) {
  const W = 512, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'), img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const th = (x / W) * Math.PI * 2, ph = (y / H) * Math.PI;
    const px = Math.sin(ph) * Math.cos(th), py = Math.cos(ph), pz = Math.sin(ph) * Math.sin(th);
    const s = seed * 17.3;
    const qx = fbm(px * 1.6 + s, py * 1.6, pz * 1.6), qy = fbm(px * 1.6, py * 1.6 + s + 5.2, pz * 1.6), qz = fbm(px * 1.6 + 1.7, py * 1.6, pz * 1.6 + s);
    const n = fbm(px * 2.2 + qx * 3, py * 2.2 + qy * 3, pz * 2.2 + qz * 3);
    const veins = 1 - Math.abs(Math.sin((n * 9 + qx * 4) * Math.PI)); // filetes finos dentro da nuvem
    let a = Math.min(1, Math.max(0, (n - (0.62 - density)) / 0.18));
    a = a * (0.55 + 0.45 * veins);
    const i = (y * W + x) * 4;
    const tint = 0.85 + 0.15 * veins;
    img.data[i] = 235 * tint + 20; img.data[i + 1] = 245 * tint + 10; img.data[i + 2] = 255; img.data[i + 3] = Math.round(a * 235);
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  return tex;
}
function swirlLayer(info, seed, fit, density) {
  const geo = new THREE.SphereGeometry(1, 48, 24);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + 0.55 * (fbm(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3) - 0.5));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.rotateX(seed * 1.3); geo.rotateY(seed * 2.1);
  // escala para caber dentro da casca
  let worst = 0;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const pl of info.planes) worst = Math.max(worst, pl.n.dot(v) / pl.d); }
  geo.scale(fit / worst, fit / worst, fit / worst);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    name: 'redemoinho', color: '#ffffff', map: swirlTexture(seed, density), transparent: true, depthWrite: false,
    side: THREE.DoubleSide, roughness: 1, emissive: new THREE.Color('#9fd4ff'), emissiveIntensity: 0.35,
  });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'redemoinho_' + seed;
  m.userData.castShadow = false;
  return m;
}

// brilho interno: uma névoa clara somada à cor (o ajuste de material troca para mistura aditiva),
// como luz rebatendo dentro da resina
function glowLayer(info, seed, fit = 0.7, density = 0.2) {
  // usa a própria forma do dado (encolhida) para o brilho chegar até as pontas e arestas
  const src = info.flat.attributes.position;
  const P = [], U = [];
  const v = new THREE.Vector3();
  for (let t = 0; t < src.count; t += 3) {
    const uv = [];
    for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(src, t + k).multiplyScalar(fit);
      P.push(v.x, v.y, v.z);
      const d = v.clone().normalize();
      uv.push([0.5 + Math.atan2(d.z, d.x) / (2 * Math.PI), Math.acos(THREE.MathUtils.clamp(d.y, -1, 1)) / Math.PI]);
    }
    // costura da textura: não deixa um triângulo dar a volta inteira no u
    const us = uv.map(a => a[0]);
    if (Math.max(...us) - Math.min(...us) > 0.5) uv.forEach(a => { if (a[0] < 0.5) a[0] += 1; });
    uv.forEach(a => U.push(a[0], a[1]));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  geo.computeVertexNormals();
  const map = swirlTexture(seed, density);
  map.wrapS = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({
    name: 'brilho', color: '#2f9dff', map, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    roughness: 1, emissive: new THREE.Color('#3fb2ff'), emissiveIntensity: 0.35,
  });
  const m = new THREE.Mesh(geo, mat);
  m.name = 'brilho_' + seed;
  m.userData.castShadow = false;
  return m;
}

// purpurina: centenas de lascas minúsculas que piscam quando pegam luz
function glitter(info, seed, { count = 380, min = 0.008, var: vary = 0.012, mat = null, name = 'purpurina' } = {}) {
  let r = seed * 7919 + 13;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const flake = new THREE.TetrahedronGeometry(1, 0);
  const geos = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const R = info.inradius;
  for (let i = 0; i < count; i++) {
    // ponto aleatório dentro da casca (rejeita o que sai pelos planos)
    let ok = false;
    for (let t = 0; t < 20 && !ok; t++) {
      p.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).multiplyScalar(R * 1.4);
      ok = info.planes.every(pl => pl.n.dot(p) < pl.d * 0.82); // folga para o balanço da animação
    }
    if (!ok) continue;
    e.set(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3); q.setFromEuler(e);
    const s = R * (min + rnd() * vary);
    sc.set(s, s * 0.25, s);
    geos.push(flake.clone().applyMatrix4(m4.compose(p, q, sc)));
  }
  mat ??= new THREE.MeshStandardMaterial({ name: 'purpurina', color: '#ffe9a8', metalness: 1, roughness: 0.1, emissive: new THREE.Color('#ffe39a'), emissiveIntensity: 0.7 });
  const mesh = new THREE.Mesh(mergeGeometries(geos.map(g => g.toNonIndexed())), mat);
  mesh.name = name;
  mesh.userData.castShadow = false;
  return mesh;
}

// normais meio suavizadas: as faces continuam planas, mas a luz escorre pelas arestas como numa gelatina
// ---------- superfície de gelatina ----------
// A casca deixa de ser um poliedro duro: cantos arredondados, faces estufadas, ondulações
// irregulares e duas "ondas" (morph targets) que percorrem a superfície na animação.
// A física do Dice So Nice continua usando a forma padrão; isto é só o visual.
function tessellate(geo, N) {
  const src = geo.index ? geo.toNonIndexed() : geo;
  const names = Object.keys(src.attributes);
  const out = Object.fromEntries(names.map(n => [n, []]));
  const pt = (t, a, b, c) => {
    for (const n of names) {
      const at = src.attributes[n], k = at.itemSize;
      for (let j = 0; j < k; j++) out[n].push(at.getComponent(t * 3, j) * a + at.getComponent(t * 3 + 1, j) * b + at.getComponent(t * 3 + 2, j) * c);
    }
  };
  for (let t = 0; t < src.attributes.position.count / 3; t++) {
    for (let i = 0; i < N; i++) for (let j = 0; j < N - i; j++) {
      const b = (i, j) => [i / N, j / N, 1 - (i + j) / N];
      pt(t, ...b(i, j)); pt(t, ...b(i + 1, j)); pt(t, ...b(i, j + 1));
      if (i + j < N - 1) { pt(t, ...b(i + 1, j)); pt(t, ...b(i + 1, j + 1)); pt(t, ...b(i, j + 1)); }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const n of names) g.setAttribute(n, new THREE.Float32BufferAttribute(out[n], src.attributes[n].itemSize));
  return g;
}
function gelForms(info, seed) {
  const R = info.inradius, BETA = { d4: 5, d6: 7, d8: 7 }[info.cfg.shape] ?? 8;
  const rnd = seeded(seed * 97 + 5);
  const dir = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(2.6 / R);
  const off = rnd() * 100;
  const base = p => {
    const u = p.clone().normalize();
    // poliedro arredondado: "mínimo suave" das distâncias até os planos das faces,
    // então arestas e pontas ficam moles e o meio das faces quase não muda
    let acc = 0;
    for (const pl of info.planes) { const c = pl.n.dot(u); if (c > 1e-4) acc += Math.exp(-BETA * (pl.d / c) / R); }
    const r = -Math.log(acc) * R / BETA;
    const q = u.clone().multiplyScalar(r * 1.015);
    const f = 2.4 / R;
    const n = fbm(q.x * f + off, q.y * f + off, q.z * f + off) - 0.47; // calombos irregulares
    return { q: q.addScaledVector(u, n * R * 0.07), u };
  };
  return {
    base: p => base(p).q,
    // duas formas em quadratura: misturadas com cos/sen, viram uma onda que anda pela gelatina
    a: p => { const { q, u } = base(p); return q.addScaledVector(u, Math.sin(dir.dot(p)) * R * 0.028); },
    b: p => { const { q, u } = base(p); return q.addScaledVector(u, Math.cos(dir.dot(p)) * R * 0.028); },
  };
}
function gelify(geo, forms) {
  const g = mergeVertices(geo, 1e-4);
  const P = g.attributes.position, v = new THREE.Vector3();
  const make = fn => { const a = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { fn(v.fromBufferAttribute(P, i)).toArray(a, i * 3); } return a; };
  const normalsOf = arr => { const t = g.clone(); t.setAttribute('position', new THREE.BufferAttribute(arr, 3)); t.computeVertexNormals(); return t.attributes.normal; };
  const pa = make(forms.a), pb = make(forms.b);
  g.setAttribute('position', new THREE.BufferAttribute(make(forms.base), 3));
  g.computeVertexNormals();
  g.morphAttributes.position = [new THREE.BufferAttribute(pa, 3), new THREE.BufferAttribute(pb, 3)];
  g.morphAttributes.normal = [normalsOf(pa), normalsOf(pb)];
  g.morphTargetsRelative = false;
  return g;
}

function softenNormals(geo, amount) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const key = i => `${pos.getX(i).toFixed(2)},${pos.getY(i).toFixed(2)},${pos.getZ(i).toFixed(2)}`;
  const acc = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = key(i);
    const v = acc.get(k) || new THREE.Vector3();
    v.x += nor.getX(i); v.y += nor.getY(i); v.z += nor.getZ(i);
    acc.set(k, v);
  }
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const sm = acc.get(key(i)).clone().normalize();
    n.fromBufferAttribute(nor, i).lerp(sm, amount).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  nor.needsUpdate = true;
  return geo;
}

// ---------- peças internas (unidade ~1) ----------
const mesh = (g, m, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => {
  const o = new THREE.Mesh(g, m); o.position.set(...p); o.rotation.set(...r); o.scale.set(...s); return o;
};
function skull() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.5, 24, 16), M.bone, [0, 0.12, 0], [0, 0, 0], [0.9, 0.85, 1]));
  g.add(mesh(new THREE.SphereGeometry(0.38, 20, 14), M.bone, [0, -0.12, 0.16], [0, 0, 0], [0.88, 0.78, 0.85]));
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.16, 0.3), M.bone, [0, -0.37, 0.14]));
  for (const x of [-0.16, 0.16]) {
    g.add(mesh(new THREE.SphereGeometry(0.12, 14, 10), M.dark, [x, -0.04, 0.38], [0, 0, 0], [1, 0.9, 0.7]));
    // brasinha no fundo da órbita: a caveira "olha" de dentro da gelatina
    g.add(mesh(new THREE.SphereGeometry(0.06, 10, 8), M.eye, [x, -0.04, 0.455]));
  }
  g.add(mesh(new THREE.ConeGeometry(0.055, 0.12, 3), M.dark, [0, -0.19, 0.45], [Math.PI, 0, 0]));
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.07, 0.06), M.dark, [0, -0.32, 0.29]));
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.BoxGeometry(0.045, 0.06, 0.04), M.bone, [-0.11 + i * 0.055, -0.31, 0.32]));
  return g;
}
function sword(len = 1) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-0.055, 0); s.lineTo(0.055, 0); s.lineTo(0.055, 0.6); s.lineTo(0, 0.72); s.lineTo(-0.055, 0.6); s.closePath();
  const blade = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 1 });
  blade.translate(0, 0, -0.006);
  g.add(mesh(blade, M.steel));
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.05, 0.07), M.bronze, [0, -0.01, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.2, 10), M.wood, [0, -0.13, 0]));
  g.add(mesh(new THREE.SphereGeometry(0.05, 12, 8), M.bronze, [0, -0.25, 0]));
  g.scale.setScalar(len);
  return g;
}
function bone(len = 0.7) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 10), M.bone));
  for (const y of [-len / 2, len / 2]) for (const x of [-0.045, 0.045]) g.add(mesh(new THREE.SphereGeometry(0.07, 12, 8), M.bone, [x, y, 0]));
  return g;
}
function crown() {
  const g = new THREE.Group();
  const band = new THREE.CylinderGeometry(0.3, 0.28, 0.14, 24, 1, true);
  g.add(mesh(band, M.gold));
  g.add(mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 24), M.gold, [0, -0.06, 0]));
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    g.add(mesh(new THREE.ConeGeometry(0.06, 0.15, 4), M.gold, [Math.cos(a) * 0.29, 0.14, Math.sin(a) * 0.29]));
    g.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), M.red, [Math.cos(a + 0.52) * 0.305, 0, Math.sin(a + 0.52) * 0.305]));
  }
  M.gold.side = THREE.DoubleSide;
  return g;
}
function coin() { return mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.035, 24), M.gold); }
function arrow() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.9, 8), M.wood));
  g.add(mesh(new THREE.ConeGeometry(0.05, 0.14, 4), M.steel, [0, 0.51, 0]));
  for (let i = 0; i < 3; i++) {
    const f = mesh(new THREE.BoxGeometry(0.006, 0.14, 0.07), M.red, [0, -0.36, 0], [0, i * Math.PI * 2 / 3, 0]);
    f.geometry.translate(0, 0, 0.04);
    g.add(f);
  }
  return g;
}
function key() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 20), M.bronze, [0, 0.27, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 8), M.bronze, [0, 0, 0]));
  g.add(mesh(new THREE.BoxGeometry(0.1, 0.04, 0.03), M.bronze, [0.06, -0.18, 0]));
  g.add(mesh(new THREE.BoxGeometry(0.07, 0.04, 0.03), M.bronze, [0.045, -0.1, 0]));
  return g;
}
function potion() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.SphereGeometry(0.18, 18, 12), M.red));
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.14, 12), M.red, [0, 0.21, 0]));
  g.add(mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.07, 10), M.wood, [0, 0.3, 0]));
  return g;
}
// pedaço de "névoa" leitosa: icosfera deformada
function cloud(seed, r = 0.3) {
  const geo = new THREE.IcosahedronGeometry(r, 3);
  const p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = 1 + 0.22 * Math.sin(v.x * 5 + seed) * Math.sin(v.y * 4 + seed * 2) + 0.12 * Math.sin(v.z * 7 + seed * 3);
    v.multiplyScalar(r * n);
    p.setXYZ(i, v.x, v.y * 0.7, v.z);
  }
  geo.computeVertexNormals();
  return mesh(geo, M.cloud);
}
const place = (o, p, r = [0, 0, 0], s = 1) => { o.position.set(...p); o.rotation.set(...r); o.scale.multiplyScalar(s); return o; };

function axe(len = 1) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.9 * len, 10), M.wood, [0, -0.1 * len, 0]));
  const s = new THREE.Shape();
  s.moveTo(0, -0.1); s.quadraticCurveTo(0.18, -0.16, 0.3, -0.24); s.quadraticCurveTo(0.26, 0, 0.3, 0.24);
  s.quadraticCurveTo(0.18, 0.16, 0, 0.1); s.closePath();
  const head = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 });
  head.translate(0.02, 0.28 * len, -0.015);
  g.add(mesh(head, M.steel));
  g.add(mesh(new THREE.BoxGeometry(0.09, 0.2, 0.08), M.steel, [0, 0.28 * len, 0]));
  return g;
}
function shield() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.05, 28), M.wood, [0, 0, 0], [Math.PI / 2, 0, 0]));
  g.add(mesh(new THREE.TorusGeometry(0.34, 0.03, 8, 28), M.bronze));
  g.add(mesh(new THREE.SphereGeometry(0.09, 14, 10), M.bronze, [0, 0, 0.03], [0, 0, 0], [1, 1, 0.6]));
  for (const a of [0, Math.PI / 2]) g.add(mesh(new THREE.BoxGeometry(0.62, 0.05, 0.02), M.bronze, [0, 0, 0.03], [0, 0, a]));
  return g;
}
function mace() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 8), M.wood, [0, -0.15, 0]));
  g.add(mesh(new THREE.SphereGeometry(0.12, 14, 10), M.steel, [0, 0.2, 0]));
  for (let i = 0; i < 8; i++) {
    const v = new THREE.Vector3().setFromSphericalCoords(0.13, Math.acos(1 - 2 * (i + 0.5) / 8), i * 2.4);
    const c = mesh(new THREE.ConeGeometry(0.035, 0.09, 6), M.steel, [v.x, v.y + 0.2, v.z]);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize());
    g.add(c);
  }
  return g;
}
const dagger = () => sword(0.6);

// O cubo derrete o que é vivo: sobram armas, tesouro e alguns ossos. Caveira só em poucos dados.
const CONTENTS = {
  d4: () => [place(dagger(), [-0.1, 0, 0], [0.3, 0.2, 0.7]), place(coin(), [0.3, -0.25, 0.1], [1.1, 0, 0.4], 0.8), place(bone(0.5), [0.1, 0.25, -0.1], [0.4, 0.3, -1.1])],
  d6: () => [place(shield(), [-0.1, 0, -0.2], [0.2, 0.5, 0.1], 0.9), place(sword(0.9), [0.15, 0.05, 0.2], [0.2, -0.6, 0.6]),
    place(coin(), [-0.35, -0.35, 0.25], [1.2, 0, 0.3]), place(coin(), [0.35, -0.3, -0.1], [0.8, 0.4, 0])],
  d8: () => [place(axe(0.9), [0, 0, 0], [0.2, 0.4, -0.5]), place(key(), [0.25, -0.2, 0.25], [0.4, 0.5, 0.9], 0.9), place(bone(0.6), [-0.25, -0.25, -0.15], [0.2, 0, 1.2])],
  d10: () => [place(mace(), [-0.1, 0.05, 0], [0.2, 0.3, 0.6]), place(arrow(), [0.15, 0, 0.1], [0.3, 0.2, -0.85], 0.9), place(potion(), [0.25, -0.3, -0.15], [0.2, 0, -0.3], 0.8)],
  d100: () => [place(potion(), [-0.12, 0.05, 0], [0.1, 0, 0.25]), place(coin(), [0.25, -0.2, 0.1], [1.2, 0.3, 0.2]),
    place(coin(), [0.2, -0.12, -0.15], [0.9, 0.1, -0.3]), place(coin(), [-0.05, -0.3, 0.2], [1.4, 0, 0]), place(key(), [0.25, 0.15, -0.1], [0.3, 0.2, -0.6], 0.8)],
  d12: () => [place(skull(), [-0.1, -0.05, 0.05], [-0.15, 0.3, 0], 0.75), place(crown(), [-0.08, 0.36, -0.02], [-0.25, 0, 0.18], 0.75),
    place(dagger(), [0.3, 0, -0.1], [0.2, 0.3, -0.5]), place(bone(0.7), [0, -0.2, -0.3], [0.3, 0.4, 1.2]), place(coin(), [0.3, -0.35, 0.2], [1.1, 0, 0.2])],
  d20: () => [place(sword(1.1), [0.05, 0, 0.1], [0.1, 0.3, -0.75]), place(axe(0.85), [-0.15, 0, -0.15], [0.3, -0.5, 0.7]),
    place(shield(), [0.1, 0.05, -0.35], [0.3, -0.3, 0.2], 0.7), place(coin(), [-0.4, -0.3, 0.2], [1.2, 0, 0.3]), place(bone(0.55), [0.3, -0.35, 0.25], [0.5, 0.2, 0.6])],
};

// névoa leitosa espalhada (como as nuvens brancas da resina da referência)
function wisps(seed, n = 7) {
  let r = seed * 9301 + 49297;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, b = Math.acos(2 * rnd() - 1), d = 0.35 + rnd() * 0.25;
    out.push(place(cloud(seed * 10 + i, 0.15 + rnd() * 0.14),
      [Math.sin(b) * Math.cos(a) * d, Math.cos(b) * d * 0.8, Math.sin(b) * Math.sin(a) * d], [rnd() * 3, rnd() * 3, rnd() * 3]));
  }
  return out;
}

// ---------- geometria do Dice So Nice ----------
function analyse(type) {
  const cfg = DICE[type];
  const geo = new THREE.BufferGeometryLoader().parse(DICE_MODELS[cfg.shape]);
  geo.deleteAttribute('color');
  const flat = geo.index ? geo.toNonIndexed() : geo;
  const pos = flat.attributes.position, uv = flat.attributes.uv;
  const tiles = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let t = 0; t < pos.count / 3; t++) {
    let u = 0, v = 0;
    for (let k = 0; k < 3; k++) { u += uv.getX(t * 3 + k) / 3; v += uv.getY(t * 3 + k) / 3; }
    const tile = Math.floor(u * cfg.canvas / TILE) + Math.floor(v * cfg.canvas / TILE) * cfg.perLine;
    if (!tiles.has(tile)) tiles.set(tile, []);
    tiles.get(tile).push(t);
  }
  const labelTiles = [...tiles.keys()].filter(t => t >= 1).sort((x, y) => x - y);
  if (labelTiles.length !== cfg.labels.length) throw new Error(`${type}: ${labelTiles.length} quadros de face, esperado ${cfg.labels.length} (quadros ${[...tiles.keys()]})`);
  // planos das faces (para caber o conteúdo) e raio inscrito
  const planes = [];
  for (const tile of labelTiles) for (const t of tiles.get(tile)) {
    a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2);
    n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize();
    const d = n.dot(a);
    planes.push({ n: n.clone(), d });
  }
  const inradius = Math.min(...planes.map(p => p.d));
  return { cfg, geo, flat, tiles, labelTiles, planes, inradius };
}

// ---------- atlas de números ----------
function drawAtlas(info) {
  const { cfg, flat, tiles, labelTiles } = info;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS;
  const ctx = canvas.getContext('2d');
  const k = ATLAS / cfg.canvas; // trabalha no espaço de pixels do Dice So Nice
  ctx.scale(k, k);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#000000'; // contorno preto no atlas; a cor real vem da paleta (scripts/cores.js)
  ctx.lineJoin = 'round';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const ts = TILE;
  const uv = flat.attributes.uv;

  labelTiles.forEach((tile, i) => {
    const tx = (tile % cfg.perLine) * ts, ty = Math.floor(tile / cfg.perLine) * ts;
    if (cfg.shape === 'd4') {
      // mesmo desenho do Dice So Nice: 3 números por face, girando 120° em volta do centro do quadro
      const triplet = D4_TRIPLET_VALUES[i];
      const fs = ts / 128 * 24 * 1.05;
      ctx.font = FONT.replace('{px}', fs);
      ctx.save();
      let wShift = 1, hShift = 1;
      for (let k = 0; k < 3; k++) {
        if (k === 0) hShift = 1.13; else if (k === 1) { hShift = 0.87; wShift = 1.13; } else wShift = 0.87;
        const px = ts / 2 * wShift + tx, py = (ts / 2 - ts * 0.3) * hShift + ty;
        ctx.lineWidth = fs * 0.3; ctx.strokeText(String(triplet[k]), px, py);
        ctx.fillText(String(triplet[k]), px, py);
        ctx.translate(ts / 2 + tx, ts / 2 + ty); ctx.rotate(Math.PI * 2 / 3); ctx.translate(-ts / 2 - tx, -ts / 2 - ty);
      }
      ctx.restore();
      return;
    }
    // centroide e área da face no UV, em pixels do atlas do Dice So Nice
    let cx = 0, cy = 0, area = 0;
    for (const t of tiles.get(tile)) {
      const p = [0, 1, 2].map(j => [uv.getX(t * 3 + j) * cfg.canvas, uv.getY(t * 3 + j) * cfg.canvas]);
      const ar = Math.abs((p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[2][0] - p[0][0]) * (p[1][1] - p[0][1])) / 2;
      cx += ar * (p[0][0] + p[1][0] + p[2][0]) / 3; cy += ar * (p[0][1] + p[1][1] + p[2][1]) / 3; area += ar;
    }
    cx /= area; cy /= area;
    const label = cfg.labels[i];
    const side = Math.sqrt(area);
    const shapeK = { d6: 0.62, d8: 0.62, d10: 0.6, d12: 0.62, d20: 0.6 }[cfg.shape];
    let fs = side * shapeK;
    ctx.font = FONT.replace('{px}', fs);
    const maxW = side * 0.78;
    const w = ctx.measureText(label).width;
    if (w > maxW) { fs *= maxW / w; ctx.font = FONT.replace('{px}', fs); }
    // d10 em pipa: o centro visual fica um pouco acima do centroide
    if (cfg.shape === 'd10') cy -= side * 0.04;
    // contorno azul-escuro: o número continua legível mesmo com a caveira branca por trás
    ctx.lineWidth = fs * 0.27;
    ctx.strokeText(label, cx, cy + fs * 0.04);
    ctx.fillText(label, cx, cy + fs * 0.04);
    if (label === '6' || label === '9') {
      const lw = ctx.measureText(label).width;
      ctx.beginPath(); ctx.arc(cx + lw / 2 + fs * 0.12, cy + fs * 0.32, fs * 0.07, 0, Math.PI * 2); ctx.lineWidth = fs * 0.12; ctx.stroke(); ctx.fill();
    }
  });
  return canvas;
}

function numbersMesh(info, canvas) {
  const { flat, tiles, labelTiles } = info;
  const src = flat.attributes;
  const keep = labelTiles.flatMap(t => tiles.get(t));
  const P = [], N = [], U = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  const lift = info.inradius * 0.014;
  for (const t of keep) {
    a.fromBufferAttribute(src.position, t * 3); b.fromBufferAttribute(src.position, t * 3 + 1); c.fromBufferAttribute(src.position, t * 3 + 2);
    n.subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize();
    for (const [k, p] of [a, b, c].entries()) {
      P.push(p.x + n.x * lift, p.y + n.y * lift, p.z + n.z * lift);
      N.push(n.x, n.y, n.z);
      U.push(src.uv.getX(t * 3 + k), src.uv.getY(t * 3 + k));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false; // UV do Dice So Nice: v cresce para baixo, como no glTF
  const mat = new THREE.MeshStandardMaterial({ name: 'numeros', color: '#ffffff', map: tex, alphaTest: 0.5, roughness: 0.35 });
  const m = new THREE.Mesh(g, mat);
  m.name = 'numeros';
  m.userData.castShadow = false;
  return m;
}

// junta as peças internas por material (menos draw calls) e encaixa dentro da casca
// ---------- movimento "líquido" ----------
// Tudo o que está dentro do dado flutua devagar, como suspenso num líquido.
// O ciclo dura LOOP segundos e usa só frequências inteiras, então emenda sem pulo.
// O Dice So Nice toca em loop a primeira animação do .glb.
const LOOP = 8;
const FRAMES = 48;
const TIMES = Array.from({ length: FRAMES + 1 }, (_, i) => (i / FRAMES) * LOOP);

function seeded(seed) {
  let r = (seed * 7919 + 101) % 233280;
  return () => ((r = (r * 9301 + 49297) % 233280) / 233280);
}

// curva suave e periódica: soma de duas senoides com frequências inteiras (1 e 2 ciclos por LOOP)
function wave(rnd) {
  const p1 = rnd() * Math.PI * 2, p2 = rnd() * Math.PI * 2, w2 = 0.25 + rnd() * 0.25;
  return t => (Math.sin(2 * Math.PI * t / LOOP + p1) + w2 * Math.sin(4 * Math.PI * t / LOOP + p2)) / (1 + w2);
}

// cria uma função de pose: deriva de posição + balanço de rotação em torno da pose de base
function drift(seed, base, { pos = 0, rot = 0, pulse = 0 } = {}) {
  const rnd = seeded(seed);
  const px = wave(rnd), py = wave(rnd), pz = wave(rnd);
  const rx = wave(rnd), ry = wave(rnd), rz = wave(rnd), sc = wave(rnd);
  const q0 = base.quaternion.clone(), p0 = base.position.clone(), s0 = base.scale.clone();
  const e = new THREE.Euler(), dq = new THREE.Quaternion();
  return t => {
    const position = p0.clone().add(new THREE.Vector3(px(t), py(t) * 1.3, pz(t)).multiplyScalar(pos));
    e.set(rx(t) * rot, ry(t) * rot * 1.4, rz(t) * rot);
    const quaternion = q0.clone().multiply(dq.setFromEuler(e));
    const scale = s0.clone().multiplyScalar(1 + sc(t) * pulse);
    return { position, quaternion, scale };
  };
}

function tracksFor(name, pose, withScale = false) {
  const P = [], Q = [], S = [];
  for (const t of TIMES) {
    const { position, quaternion, scale } = pose(t);
    P.push(...position.toArray()); Q.push(...quaternion.toArray()); S.push(...scale.toArray());
  }
  // último quadro = primeiro (fecha o loop exatamente)
  P.splice(-3, 3, ...P.slice(0, 3)); Q.splice(-4, 4, ...Q.slice(0, 4)); S.splice(-3, 3, ...S.slice(0, 3));
  const tr = [new THREE.VectorKeyframeTrack(`${name}.position`, TIMES, P), new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, TIMES, Q)];
  if (withScale) tr.push(new THREE.VectorKeyframeTrack(`${name}.scale`, TIMES, S));
  return tr;
}

// cada objeto vira um grupo próprio (malhas juntas por material), com o pivô no centro dele
function interior(type, info) {
  const seed = Object.keys(DICE).indexOf(type) + 1;
  const objs = CONTENTS[type]().filter(o => !(o.isMesh && o.material === M.cloud)); // sem bolotas de névoa: liam como neve
  const pieces = objs.map((o, i) => {
    o.updateMatrixWorld(true);
    const byMat = new Map();
    o.traverse(c => {
      if (!c.isMesh) return;
      const geo = (c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone()).applyMatrix4(c.matrixWorld);
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      if (!byMat.has(c.material)) byMat.set(c.material, []);
      byMat.get(c.material).push(geo);
    });
    const meshes = [...byMat].map(([mat, geos]) => new THREE.Mesh(mergeGeometries(geos), mat));
    const box = new THREE.Box3(); meshes.forEach(m => box.expandByObject(m));
    const c = box.getCenter(new THREE.Vector3());
    const g = new THREE.Group();
    g.name = `peca_${i}`;
    meshes.forEach(m => { m.geometry.translate(-c.x, -c.y, -c.z); m.name = `${g.name}_${m.material.name}`; m.userData.castShadow = false; g.add(m); });
    g.position.copy(c);
    return g;
  });
  // centraliza o conjunto
  const box = new THREE.Box3(); pieces.forEach(p => { p.updateMatrixWorld(true); box.expandByObject(p); });
  const center = box.getCenter(new THREE.Vector3());
  pieces.forEach(p => p.position.sub(center));
  // objetos grandes (caveira) se movem menos que os pequenos (moedas, névoa)
  const poses = pieces.map((p, i) => {
    const size = new THREE.Box3().setFromObject(p).getSize(new THREE.Vector3()).length();
    // armas compridas balançam devagar (se girassem, teriam de encolher para caber); moedas e chaves rodopiam
    return size > 0.55
      ? drift(seed * 31 + i, p, { pos: 0.05, rot: 0.3 })
      : drift(seed * 31 + i, p, { pos: 0.09, rot: 1.1 });
  });
  // escala em que tudo fica dentro da casca durante o ciclo inteiro
  let worst = 0;
  const v = new THREE.Vector3(), m4 = new THREE.Matrix4();
  for (const t of TIMES.filter((_, i) => i % 2 === 0)) pieces.forEach((p, i) => {
    const { position, quaternion, scale } = poses[i](t);
    m4.compose(position, quaternion, scale);
    p.traverse(c => {
      if (!c.isMesh) return;
      const a = c.geometry.attributes.position;
      for (let j = 0; j < a.count; j += 2) {
        v.fromBufferAttribute(a, j).applyMatrix4(m4);
        for (const pl of info.planes) worst = Math.max(worst, pl.n.dot(v) / pl.d);
      }
    });
  });
  const out = new THREE.Group();
  out.name = 'recheio';
  out.scale.setScalar(info.cfg.fill / worst);
  pieces.forEach(p => out.add(p));
  const tracks = pieces.flatMap((p, i) => tracksFor(p.name, poses[i]));
  return { group: out, tracks };
}

function glowParticles(info, seed) {
  const rnd = seeded(seed * 577 + 3);
  const R = info.inradius;
  const mat = new THREE.MeshStandardMaterial({
    name: 'brilho_particula', color: '#2f9dff', emissive: new THREE.Color('#3fb2ff'), emissiveIntensity: 0.4,
    roughness: 1, transparent: true, depthWrite: false,
  });
  const grao = new THREE.IcosahedronGeometry(1, 0); // grãos pequenos: 20 faces bastam
  grao.deleteAttribute('uv');
  const bola = new THREE.IcosahedronGeometry(1, 1); // partículas grandes, mais redondas
  bola.deleteAttribute('uv');
  // 12 correntes no miolo (giram mais) + 10 rente às paredes (balançam pouco, para caber nas bordas)
  const GRUPOS = 22, POR_GRUPO = 80;
  const nodes = [], tracks = [];
  const v = new THREE.Vector3(), m4 = new THREE.Matrix4();
  // distância máxima do centro, numa direção, em que uma partícula de raio r ainda cabe
  const alcance = (d, r) => Math.min(...info.planes.filter(pl => pl.n.dot(d) > 1e-6).map(pl => (pl.d * 0.95 - r) / pl.n.dot(d)));
  for (let gi = 0; gi < GRUPOS; gi++) {
    const borda = gi >= 12;
    const node = new THREE.Group();
    node.name = `luz_${gi}`;
    const pose = drift(seed * 101 + gi, node, borda ? { pos: R * 0.015, rot: 0.035 } : { pos: R * 0.04, rot: 0.22 });
    const frames = TIMES.filter((_, i) => i % 3 === 0).map(t => { const p = pose(t); return m4.clone().compose(p.position, p.quaternion, p.scale); });
    const geos = [];
    let tries = 0;
    while (geos.length < POR_GRUPO && tries++ < POR_GRUPO * 40) {
      // tamanhos variados: muitas pequenas, algumas maiores
      // mistura de tamanhos: muito grão fino (glitter), partículas médias e algumas grandes e suaves
      const sorteio = rnd();
      const r = R * (sorteio < 0.68 ? 0.007 + rnd() * 0.012 : sorteio < 0.94 ? 0.02 + rnd() * 0.02 : 0.045 + rnd() * 0.035);
      const ball = r > R * 0.03 ? bola : grao;
      let c;
      if (borda) {
        const d = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
        c = d.multiplyScalar(alcance(d, r) * (0.8 + rnd() * 0.2));
      } else c = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).multiplyScalar(R * 1.5);
      // a partícula inteira precisa ficar dentro da casca em todos os quadros do movimento
      const dentro = frames.every(f => { v.copy(c).applyMatrix4(f); return info.planes.every(pl => pl.n.dot(v) + r < pl.d * 0.95); });
      if (!dentro) continue;
      geos.push(ball.clone().scale(r, r * (0.8 + rnd() * 0.4), r).translate(c.x, c.y, c.z));
    }
    const mesh = new THREE.Mesh(mergeVertices(mergeGeometries(geos)), mat);
    mesh.name = `${node.name}_brilho`;
    mesh.userData.castShadow = false;
    node.add(mesh);
    nodes.push(node);
    tracks.push(...tracksFor(node.name, pose));
  }
  return { nodes, tracks };
}

// bolhas de ar que sobem, crescem e estouram no alto (o cubo "digerindo")
function bubbles(info, seed, n = 12) {
  const rnd = seeded(seed * 211 + 9);
  const R = info.inradius;
  const mat = new THREE.MeshStandardMaterial({ name: 'bolha', color: '#ffffff', emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.6,
    roughness: 0.1, transparent: true, depthWrite: false });
  const geo = new THREE.IcosahedronGeometry(1, 2); geo.deleteAttribute('uv');
  const inside = (p, r) => info.planes.every(pl => pl.n.dot(p) + r < pl.d * 0.97);
  const nodes = [], tracks = [];
  for (let i = 0; i < n; i++) {
    const r = R * (0.06 + Math.pow(rnd(), 1.6) * 0.09);
    let x, z, lo, hi, tries = 0;
    do {
      x = (rnd() * 2 - 1) * R * 0.6; z = (rnd() * 2 - 1) * R * 0.6;
      const ys = []; for (let y = -R * 1.6; y <= R * 1.6; y += R * 0.02) if (inside(new THREE.Vector3(x, y, z), r * 1.2)) ys.push(y);
      lo = ys[0]; hi = ys[ys.length - 1];
    } while ((lo === undefined || hi - lo < R * 0.6) && tries++ < 50);
    if (lo === undefined) continue;
    const ciclos = rnd() < 0.6 ? 1 : 2, fase = rnd(), wob = rnd() * Math.PI * 2;
    const m = new THREE.Mesh(geo, mat);
    m.name = `bolha_${i}`;
    m.userData.castShadow = false;
    nodes.push(m);
    const P = [], S = [];
    for (const t of TIMES) {
      const f = ((ciclos * t / LOOP + fase) % 1 + 1) % 1;
      // some perto do começo e do fim do trajeto (a volta para baixo acontece invisível)
      const e = Math.max(0, Math.min(1, (f - 0.08) / 0.15, (0.9 - f) / 0.06));
      const sw = Math.sin(f * Math.PI * 4 + wob) * r * 0.5;
      P.push(x + sw, lo + (hi - lo) * f, z + Math.cos(f * Math.PI * 3 + wob) * r * 0.4);
      const k = r * e * (0.7 + 0.3 * f);
      S.push(k, k, k);
    }
    P.splice(-3, 3, ...P.slice(0, 3)); S.splice(-3, 3, ...S.slice(0, 3));
    tracks.push(new THREE.VectorKeyframeTrack(`${m.name}.position`, TIMES, P), new THREE.VectorKeyframeTrack(`${m.name}.scale`, TIMES, S));
  }
  return { nodes, tracks };
}

function buildDie(type) {
  const info = analyse(type);
  const root = new THREE.Group();
  root.name = 'cubo_gelatinoso_' + type;
  const sdG = Object.keys(DICE).indexOf(type) + 1;
  const forms = gelForms(info, sdG);
  const shellGeo = info.flat.clone(); shellGeo.deleteAttribute('uv'); shellGeo.deleteAttribute('normal');
  const shell = new THREE.Mesh(gelify(tessellate(shellGeo, info.cfg.shape === 'd20' ? 7 : 10), forms), jelly(info.inradius));
  shell.name = 'casca';
  // película de gelatina: a borda acende, como o contorno mole de um cubo gelatinoso
  const pele = new THREE.Mesh(shell.geometry, new THREE.MeshStandardMaterial({ name: 'pele', color: '#ffffff', emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.5, roughness: 0.3, transparent: true, depthWrite: false }));
  pele.name = 'pele';
  pele.userData.castShadow = false;
  const nums = numbersMesh(info, drawAtlas(info));
  const ng = nums.geometry; ng.deleteAttribute('normal');
  nums.geometry = gelify(tessellate(ng, 8), forms);
  for (const m of [shell, pele, nums]) m.updateMorphTargets();
  root.add(shell, pele, nums);
  const dentro = interior(type, info);
  root.add(dentro.group);
  const sd = Object.keys(DICE).indexOf(type) + 1;
  // brilho em partículas: bolinhas de luz suaves espalhadas por todo o volume,
  // em grupos que giram e derivam devagar em volta do centro, como correntes num líquido
  const luz = glowParticles(info, sd);
  // pouca purpurina dourada + muita mica furta-cor fininha (o cintilar da resina)
  const brilho = glitter(info, sd, { count: 160 });
  const mica = glitter(info, sd + 7, {
    count: 900, min: 0.004, var: 0.007, name: 'mica',
    mat: new THREE.MeshPhysicalMaterial({ name: 'mica', color: '#ffffff', metalness: 1, roughness: 0.18,
      iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [250, 750] }),
  });
  // reflexo interno: uma segunda casca, um pouco menor e virada para dentro, espelhada.
  // Imita a luz que bate nas facetas por dentro e volta (os "raios" claros da resina).
  const reflexo = new THREE.Mesh(info.flat.clone().scale(0.95, 0.95, 0.95), new THREE.MeshStandardMaterial({
    name: 'reflexo', color: '#ffffff', metalness: 1, roughness: 0.04, side: THREE.BackSide, transparent: true, opacity: 0.2, depthWrite: false,
  }));
  reflexo.name = 'reflexo';
  reflexo.userData.castShadow = false;
  const bolhas = bubbles(info, sd);
  root.add(...luz.nodes, brilho, mica, reflexo, ...bolhas.nodes);
  // tudo dentro de um "corpo" que balança como gelatina (3 vezes por ciclo, volume quase constante)
  const corpo = new THREE.Group();
  corpo.name = 'corpo';
  corpo.add(...root.children);
  root.add(corpo);
  const balanco = [], A = 0.03;
  for (const t of TIMES) {
    const w = 2 * Math.PI * 3 * t / LOOP;
    balanco.push(1 + A * Math.sin(w), 1 + A * Math.sin(w + 2.1), 1 + A * Math.sin(w + 4.2));
  }
  const tracks = [
    ...dentro.tracks,
    ...luz.tracks,
    ...tracksFor(brilho.name, drift(sd * 13 + 4, brilho, { pos: info.inradius * 0.03, rot: 0.12 })),
    ...tracksFor(mica.name, drift(sd * 13 + 5, mica, { pos: info.inradius * 0.03, rot: 0.15 })),
    ...bolhas.tracks,
    new THREE.VectorKeyframeTrack('corpo.scale', TIMES, balanco),
    ...['casca', 'pele', 'numeros'].map(n => new THREE.NumberKeyframeTrack(`${n}.morphTargetInfluences`, TIMES,
      TIMES.flatMap(t => { const w = 2 * Math.PI * 2 * t / LOOP; return [Math.cos(w), Math.sin(w)]; }))),
  ];
  root.animations = [new THREE.AnimationClip('liquido', LOOP, tracks)];
  root.userData.glow = 'casca';
  let tris = 0;
  root.traverse(o => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return { root, tris, inradius: info.inradius, clip: root.animations[0] };
}

const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

// animado = false: mesmo dado, congelado num instante do ciclo, sem animação
window.buildAll = async (animado = true) => {
  await document.fonts.load(FONT.replace('{px}', 40));
  const exporter = new GLTFExporter();
  const files = {}, stats = {};
  for (const type of Object.keys(DICE)) {
    const { root, tris, inradius, clip } = buildDie(type);
    if (!animado) {
      const mx = new THREE.AnimationMixer(root);
      mx.clipAction(clip).play();
      mx.setTime(1.3);
      mx.stopAllAction(); // stop não desfaz a pose aplicada
      root.animations = [];
    }
    const buf = await exporter.parseAsync(root, { binary: true, maxTextureSize: ATLAS, animations: animado ? [clip] : [] });
    files[type + '.glb'] = b64(buf);
    stats[type] = { triangulos: Math.round(tris), raioInscrito: +inradius.toFixed(1) };
  }
  return { files, stats };
};

// ---------- prévia (carrega os .glb gravados, como o Dice So Nice faz) ----------
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(1400, 900);
renderer.toneMapping = THREE.NeutralToneMapping;
stage.appendChild(renderer.domElement);
const pmrem = new THREE.PMREMGenerator(renderer);
const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

let cena = null;
// t: segundo da animação a mostrar (a prévia em vídeo chama de novo só mudando t)
window.renderPreview = async (view, t = 0) => {
  if (cena && cena.view === view) {
    cena.mixers.forEach(m => m.setTime(t));
    renderer.render(cena.scene, cena.camera);
    return;
  }
  const scene = new THREE.Scene();
  const mixers = [];
  // fundo transparente sobre uma imagem, como o canvas do Dice So Nice por cima do mapa
  scene.background = null;
  stage.style.background = view === 'mesa' ? "url('/mesa.png') center/cover" : '#ffffff';
  scene.environment = env;
  const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(2, 5, 4); scene.add(sun);
  const loader = new GLTFLoader();
  const load = (t, cor = 'azul') => new Promise((res, rej) => loader.load(`/models/${window.pasta ?? 'animado/'}${t}.glb?${Date.now()}`, g => {
    const d = g.scene.children[0];
    d.traverse(o => {
      if (!o.isMesh) return;
      ajustarMaterial(o.material, CORES[cor]);
      o.material.onBeforeCompile = sh => ajustarShader(sh, o.material);
    });
    if (g.animations.length) { const mx = new THREE.AnimationMixer(d); mx.clipAction(g.animations[0]).play(); mixers.push(mx); }
    res(d);
  }, undefined, rej));
  const camera = new THREE.PerspectiveCamera(30, 1400 / 900, 1, 5000);
  if (view === 'cores') {
    stage.style.background = "url('/mesa.png') center/cover";
    const cores = Object.keys(CORES);
    for (const [i, cor] of cores.entries()) {
      const x = (i - (cores.length - 1) / 2) * 190;
      for (const [t, y, rot] of [['d20', 150, [0.35, -0.45, 0.1]], ['d12', -40, [0.3, 0.5, -0.1]], ['d6', -210, [0.45, 0.6, 0.15]]]) {
        const d = await load(t, cor);
        d.position.set(x, y, 0); d.rotation.set(...rot); d.scale.setScalar(t === 'd6' ? 0.95 : 0.8);
        scene.add(d);
      }
    }
    camera.position.set(0, -20, 2050);
  } else if (view === 'set' || view === 'mesa') {
    const layout = [['d20', -330, 130], ['d12', -40, 140], ['d10', 230, 140], ['d100', 450, 130], ['d8', -250, -140], ['d6', 30, -140], ['d4', 290, -150]];
    for (const [t, x, y] of layout) {
      const d = await load(t);
      d.position.set(x, y, 0);
      d.rotation.set(0.35, -0.45, 0.1);
      scene.add(d);
    }
    camera.position.set(0, 0, 1550);
  } else if (view === 'perto') {
    stage.style.background = "url('/mesa.png') center/cover";
    for (const [i, [t, cor]] of [['d20', 'verde'], ['d6', 'rosa'], ['d8', 'amarelo'], ['d4', 'lilas']].entries()) {
      const d = await load(t, cor); d.position.set(-480 + i * 320, 0, 0); d.rotation.set(0.45, -0.5, 0.15); d.scale.setScalar(t === 'd20' ? 1.25 : 1.45);
      scene.add(d);
    }
    camera.position.set(0, 0, 1650);
  } else if (view === 'animacao') {
    stage.style.background = "url('/mesa.png') center/cover";
    const a = await load('d20', 'verde'); a.position.set(-150, 0, 0); a.rotation.set(0.5, -0.6, 0.2); a.scale.setScalar(1.45);
    const b = await load('d6', 'rosa'); b.position.set(175, 0, 0); b.rotation.set(0.3, 0.5, -0.1); b.scale.setScalar(1.45);
    scene.add(a, b);
    camera.position.set(0, 0, 900);
  } else {
    const a = await load('d20'); a.position.set(-130, 0, 0); a.rotation.set(0.5, -0.6, 0.2); a.scale.setScalar(1.35);
    const b = await load('d12'); b.position.set(160, 0, 0); b.rotation.set(0.3, 0.5, -0.1); b.scale.setScalar(1.35);
    scene.add(a, b);
    camera.position.set(0, 0, 900);
  }
  cena = { view, scene, camera, mixers };
  mixers.forEach(m => m.setTime(t));
  renderer.render(scene, camera);
};

window.ready = true;
