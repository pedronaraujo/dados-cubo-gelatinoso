// Gera os dados de cubo gelatinoso como .glb para o Dice So Nice.
// Cada dado tem: casca translúcida (transmissão + volume azul), números brancos
// opacos colados nas faces e objetos opacos lá dentro (caveira, espada, ossos...).
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DICE_MODELS } from '/dsn/DiceModels.js';
import { ajustarMaterial } from '/scripts/materiais.js';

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
  d8: { shape: 'd8', perLine: 4, canvas: 1024, labels: range(1, 8), fill: 0.88 },
  d10: { shape: 'd10', perLine: 4, canvas: 1024, labels: [...range(1, 9), '0'], fill: 0.88 },
  d100: { shape: 'd10', perLine: 4, canvas: 1024, labels: [...range(10, 90, 10), '00'], fill: 0.88 },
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
};

function jelly(inradius) {
  return new THREE.MeshPhysicalMaterial({
    name: 'gelatina',
    color: '#4fb0f4',
    metalness: 0,
    roughness: 0.06,
    transmission: 1,
    ior: 1.4,
    thickness: inradius * 0.5,
    attenuationColor: new THREE.Color('#1a7fd9'),
    attenuationDistance: inradius * 2,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    // só a face externa: com DoubleSide a luz atravessa duas camadas tingidas e o recheio fica azul demais
    side: THREE.FrontSide,
  });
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
  for (const x of [-0.16, 0.16]) g.add(mesh(new THREE.SphereGeometry(0.12, 14, 10), M.dark, [x, -0.04, 0.38], [0, 0, 0], [1, 0.9, 0.7]));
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

const CONTENTS = {
  d4: () => [place(skull(), [0, 0, 0], [-0.2, 0.4, 0]), place(coin(), [0.35, -0.3, 0.1], [1.1, 0, 0.4], 0.8)],
  d6: () => [place(skull(), [-0.05, -0.1, 0.05], [-0.15, 0.25, 0]), place(arrow(), [0.05, 0.1, -0.25], [0.3, 0.2, -0.85], 1.1),
    place(sword(0.85), [0.15, 0.05, -0.1], [0.2, -0.6, 0.6]), place(cloud(1, 0.22), [-0.35, -0.35, -0.3]), place(cloud(2, 0.18), [0.4, -0.4, 0.2])],
  d8: () => [place(skull(), [0, 0.05, 0], [-0.2, -0.3, 0]), place(key(), [0.25, -0.2, -0.25], [0.4, 0.5, 0.9], 0.9), place(cloud(3, 0.2), [-0.3, -0.35, -0.2])],
  d10: () => [place(skull(), [0, 0.1, 0.05], [-0.1, 0.3, 0], 0.85), place(bone(0.75), [0, -0.05, -0.2], [0.2, 0, 0.9]),
    place(bone(0.75), [0, -0.05, -0.22], [0.2, 0, -0.9]), place(cloud(4, 0.2), [0.3, -0.35, 0.1])],
  d100: () => [place(potion(), [-0.12, 0.05, 0], [0.1, 0, 0.25]), place(coin(), [0.25, -0.2, 0.1], [1.2, 0.3, 0.2]),
    place(coin(), [0.2, -0.12, -0.15], [0.9, 0.1, -0.3]), place(coin(), [-0.05, -0.3, 0.2], [1.4, 0, 0]), place(key(), [0.25, 0.15, -0.1], [0.3, 0.2, -0.6], 0.8)],
  d12: () => [place(skull(), [0, -0.05, 0.05], [-0.15, 0.3, 0]), place(crown(), [0.02, 0.42, -0.02], [-0.25, 0, 0.18], 0.95),
    place(bone(0.85), [0, -0.15, -0.3], [0.3, 0.4, 1.2]), place(cloud(5, 0.2), [-0.4, -0.35, 0.1])],
  d20: () => [place(skull(), [-0.05, -0.05, 0.08], [-0.15, 0.35, 0.05]), place(sword(1.1), [0.2, 0.0, 0.3], [0.1, 0.3, -0.75]),
    place(coin(), [-0.4, -0.3, -0.15], [1.2, 0, 0.3]), place(cloud(6, 0.22), [-0.35, 0.3, -0.3]), place(cloud(7, 0.18), [0.35, -0.4, 0.15])],
};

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
        ctx.fillText(String(triplet[k]), ts / 2 * wShift + tx, (ts / 2 - ts * 0.3) * hShift + ty);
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
    ctx.fillText(label, cx, cy + fs * 0.04);
    if (label === '6' || label === '9') {
      const lw = ctx.measureText(label).width;
      ctx.beginPath(); ctx.arc(cx + lw / 2 + fs * 0.1, cy + fs * 0.32, fs * 0.07, 0, Math.PI * 2); ctx.fill();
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
  const lift = info.inradius * 0.006;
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
function interior(type, info) {
  const g = new THREE.Group();
  CONTENTS[type]().forEach(o => g.add(o));
  g.updateMatrixWorld(true);
  const byMat = new Map();
  g.traverse(o => {
    if (!o.isMesh) return;
    const geo = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(geo);
  });
  const merged = [...byMat].map(([mat, geos]) => new THREE.Mesh(mergeGeometries(geos), mat));
  // centraliza
  const box = new THREE.Box3();
  merged.forEach(m => box.expandByObject(m));
  const center = box.getCenter(new THREE.Vector3());
  merged.forEach(m => m.geometry.translate(-center.x, -center.y, -center.z));
  // maior escala em que todos os vértices ficam dentro da casca (com folga)
  let worst = 0;
  const v = new THREE.Vector3();
  for (const m of merged) {
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      for (const pl of info.planes) worst = Math.max(worst, pl.n.dot(v) / pl.d);
    }
  }
  const s = info.cfg.fill / worst;
  const out = new THREE.Group();
  out.name = 'recheio';
  merged.forEach((m, i) => {
    m.geometry.scale(s, s, s);
    m.name = 'recheio_' + m.material.name;
    m.userData.castShadow = false;
    out.add(m);
  });
  return out;
}

function buildDie(type) {
  const info = analyse(type);
  const root = new THREE.Group();
  root.name = 'cubo_gelatinoso_' + type;
  const shell = new THREE.Mesh(info.geo, jelly(info.inradius));
  shell.name = 'casca';
  root.add(shell);
  root.add(numbersMesh(info, drawAtlas(info)));
  root.add(interior(type, info));
  root.userData.glow = 'casca';
  let tris = 0;
  root.traverse(o => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  return { root, tris, inradius: info.inradius };
}

const b64 = buf => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

window.buildAll = async () => {
  await document.fonts.load(FONT.replace('{px}', 40));
  const exporter = new GLTFExporter();
  const files = {}, stats = {};
  for (const type of Object.keys(DICE)) {
    const { root, tris, inradius } = buildDie(type);
    const buf = await exporter.parseAsync(root, { binary: true, maxTextureSize: ATLAS });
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

window.renderPreview = async (view) => {
  const scene = new THREE.Scene();
  // fundo transparente sobre uma imagem, como o canvas do Dice So Nice por cima do mapa
  scene.background = null;
  stage.style.background = view === 'mesa' ? "url('/mesa.png') center/cover" : '#ffffff';
  scene.environment = env;
  const sun = new THREE.DirectionalLight('#ffffff', 1.6); sun.position.set(2, 5, 4); scene.add(sun);
  const loader = new GLTFLoader();
  const load = t => new Promise((res, rej) => loader.load(`/models/${t}.glb?${Date.now()}`, g => { const d = g.scene.children[0]; d.traverse(o => o.isMesh && ajustarMaterial(o.material)); res(d); }, undefined, rej));
  const camera = new THREE.PerspectiveCamera(30, 1400 / 900, 1, 5000);
  if (view === 'set' || view === 'mesa') {
    const layout = [['d20', -330, 130], ['d12', -40, 140], ['d10', 230, 140], ['d100', 450, 130], ['d8', -250, -140], ['d6', 30, -140], ['d4', 290, -150]];
    for (const [t, x, y] of layout) {
      const d = await load(t);
      d.position.set(x, y, 0);
      d.rotation.set(0.35, -0.45, 0.1);
      scene.add(d);
    }
    camera.position.set(0, 0, 1550);
  } else {
    const a = await load('d20'); a.position.set(-130, 0, 0); a.rotation.set(0.5, -0.6, 0.2); a.scale.setScalar(1.35);
    const b = await load('d12'); b.position.set(160, 0, 0); b.rotation.set(0.3, 0.5, -0.1); b.scale.setScalar(1.35);
    scene.add(a, b);
    camera.position.set(0, 0, 900);
  }
  renderer.render(scene, camera);
};

window.ready = true;
