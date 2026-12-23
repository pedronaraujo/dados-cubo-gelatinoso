// Gera os .glb dos dados (animados ou parados) e as prévias em docs/
// Uso: node build.mjs <caminho para module/engine do Dice So Nice> [--estatico] [--preview-only] [--video]
// Sem --estatico gera models/animado/*.glb; com --estatico gera models/*.glb (o mesmo dado, parado).
// O Dice So Nice (AGPL) não é copiado para cá: a geometria padrão dos dados é lida
// do código-fonte dele na hora do build, para que o modelo caia exatamente na
// mesma forma física e na mesma numeração dos dados normais.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const dsnEngine = process.argv[2];
if (!dsnEngine || !fs.existsSync(path.join(dsnEngine, 'DiceModels.js'))) {
  console.error('Informe a pasta module/engine do Dice So Nice (com DiceModels.js).');
  process.exit(1);
}
const previewOnly = process.argv.includes('--preview-only');
// --estatico: gera models/*.glb (dados parados) em vez de models/animado/*.glb
const estatico = process.argv.includes('--estatico');
const pasta = estatico ? '' : 'animado/';

const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.png': 'image/png' };
const mounts = [
  ['/dsn/', dsnEngine],
  ['/node_modules/', path.join(here, 'node_modules')],
  ['/models/', path.join(root, 'models')],
  ['/scripts/', path.join(root, 'scripts')],
  ['/', here],
];
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  for (const [prefix, dir] of mounts) {
    if (!url.startsWith(prefix)) continue;
    const file = path.join(dir, url.slice(prefix.length));
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) break;
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    return fs.createReadStream(file).pipe(res);
  }
  res.writeHead(404); res.end();
});
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
page.on('console', m => console.log('[page]', m.text()));
page.on('pageerror', e => console.error('[page error]', e));
await page.goto(`${base}/page.html`);
await page.waitForFunction(() => window.ready === true || window.failed, null, { timeout: 60000 });
await page.evaluate(p => { window.pasta = p; }, pasta);

if (!previewOnly) {
  const out = await page.evaluate(a => window.buildAll(a), !estatico);
  for (const [name, b64] of Object.entries(out.files)) {
    fs.mkdirSync(path.join(root, 'models', pasta), { recursive: true });
    fs.writeFileSync(path.join(root, 'models', pasta, name), Buffer.from(b64, 'base64'));
    // compacta os vértices (KHR_mesh_quantization, lido direto pelo GLTFLoader do three.js)
    const arq = path.join(root, 'models', pasta, name);
    execFileSync(path.join(here, 'node_modules', '.bin', 'gltf-transform'),
      ['quantize', arq, arq, '--quantize-position', '14', '--quantize-normal', '8'], { stdio: 'ignore' });
    console.log(`gravado models/${pasta}${name}`, Math.round(fs.statSync(arq).size / 1024) + ' KB');
  }
  console.log(JSON.stringify(out.stats, null, 1));
}

// prévia: recarrega os .glb gravados com o GLTFLoader (o mesmo caminho do Dice So Nice)
fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
for (const view of process.argv.includes('--video') ? [] : ['set', 'atlas', 'mesa', 'cores', 'perto']) {
  await page.evaluate(v => window.renderPreview(v), view);
  await page.waitForTimeout(500);
  await page.locator('#stage').screenshot({ path: path.join(root, 'docs', `preview-${view}.png`) });
  console.log('prévia docs/preview-' + view + '.png');
}
// vídeo da animação: um ciclo inteiro, quadro a quadro
if (process.argv.includes('--video')) {
  const dir = fs.mkdtempSync(path.join(here, 'quadros-'));
  const fps = 24, LOOP = 8;
  for (let i = 0; i < fps * LOOP; i++) {
    await page.evaluate(t => window.renderPreview('animacao', t), i / fps);
    await page.locator('#stage').screenshot({ path: path.join(dir, `q${String(i).padStart(4, '0')}.png`) });
  }
  const mp4 = path.join(root, 'docs', 'preview-animacao.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(dir, 'q%04d.png'),
    '-vf', 'scale=1050:-2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', mp4]);
  fs.rmSync(dir, { recursive: true });
  console.log('vídeo docs/preview-animacao.mp4');
}
await browser.close();
server.close();
