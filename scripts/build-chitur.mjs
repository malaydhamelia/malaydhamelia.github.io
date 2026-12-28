// Works out where every Chitur Pitur word and picture sits, once, for a few screen shapes, and writes it to
// content/chitur-pitur.json. The page only reads that file. A GitHub Action runs this on each push that touches
// content/chitur-pitur/; the arrangement changes only when a word or picture is added, removed or changed
// (editing the text under a title moves nothing).
//   node scripts/build-chitur.mjs [--force]      needs playwright-core and Google Chrome
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const folder = 'content/chitur-pitur';
const output = path.join(root, 'content/chitur-pitur.json');
// width / height of the area below the ribbon: phone, tablet, landscape tablet, laptop, phone on its side
const SHAPES = [0.65, 0.95, 1.5, 1.85, 2.9];
const TRIES = 5000;    // random cuts tried for each shape
const BORDER = 5;      // the white border of a picture, in pixels

const sha = (data) => createHash('sha1').update(data).digest('hex').slice(0, 12);
function hash(s) {
  let h = 0;
  for (let c = 0; c < s.length; c++) h = (h * 31 + s.charCodeAt(c)) >>> 0;
  return h;
}
function frontMatter(src) {
  const meta = {};
  const m = src.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/);
  for (const line of m ? m[1].split(/\r?\n/) : []) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return meta;
}

// one item per Markdown file; its look comes from the file name, so a word always looks the same
const items = readdirSync(path.join(root, folder)).filter((f) => /\.md$/i.test(f)).sort().map((file, n) => {
  const meta = frontMatter(readFileSync(path.join(root, folder, file), 'utf8'));
  const id = file.replace(/\.md$/i, '');
  const h = hash(id);
  const item = { file, text: meta.title || id };
  if (meta.image) {
    item.src = path.posix.join(meta.image.startsWith('/') ? '' : folder, meta.image).replace(/^\//, '');
    item.alt = meta.alt || meta.title || id;
  } else {
    item.tone = n % 6;                      // which of the six greys
    item.weight = 400 + (h % 401);          // regular to extra-bold
    item.width = 90 + ((h >>> 7) % 21);     // 90% to 110% (Latin only)
  }
  return { item, size: 0.55 + ((h >>> 13) % 101) / 100 * 1.1 };   // how much room it gets, 0.55x to 1.65x
});

// what the arrangement depends on
const key = sha(JSON.stringify([SHAPES, TRIES, items.map(({ item }) =>
  [item.file, item.src ? sha(readFileSync(path.join(root, item.src))) : item.text])]));

const old = existsSync(output) ? JSON.parse(readFileSync(output, 'utf8')) : null;
let layouts;
if (old && old.key === key && !process.argv.includes('--force')) {
  // same words and pictures: keep their places and sizes
  for (const { item } of items) {
    const was = old.items.find((o) => o.file === item.file);
    for (const k of ['em', 'nw', 'nh']) if (was[k] !== undefined) item[k] = was[k];
  }
  layouts = old.layouts;
} else {
  await measure();
  layouts = SHAPES.map((aspect, i) => ({ aspect, boxes: arrange(aspect, hash(key + i)) }));
}

const lines = (list) => list.map((x) => '  ' + JSON.stringify(x)).join(',\n');
const json = `{\n"key": "${key}",\n"items": [\n${lines(items.map((i) => i.item))}\n],\n"layouts": [\n${lines(layouts)}\n]\n}\n`;
if (existsSync(output) && readFileSync(output, 'utf8') === json) console.log('Nothing to change.');
else {
  writeFileSync(output, json);
  console.log(`Wrote ${items.length} items${old && old.key === key ? ', same arrangement' : ', newly arranged'}.`);
}

// The size of each word at 100px, and of each picture, as the browser sets them with the site's own fonts.
async function measure() {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  try {
    const page = await browser.newPage();
    const types = { '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
    await page.route('http://site.test/**', (route) => {
      const name = decodeURIComponent(new URL(route.request().url()).pathname).slice(1);
      if (!name) {
        return route.fulfill({ contentType: 'text/html; charset=utf-8',
          body: '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="assets/css/style.css"><main class="chitur"></main>' });
      }
      const file = path.join(root, name);
      if (!existsSync(file)) return route.fulfill({ status: 404, body: '' });
      route.fulfill({ contentType: types[path.extname(file)] || 'application/octet-stream', body: readFileSync(file) });
    });
    await page.goto('http://site.test/');
    const sizes = await page.evaluate(async (list) => {
      const box = document.querySelector('main');
      const family = getComputedStyle(document.documentElement).getPropertyValue('--font-anek');
      await document.fonts.load('650 100px ' + family, list.map((i) => (i.src ? '' : i.text)).join(''));
      await document.fonts.ready;
      const faces = [...document.fonts];
      if (faces.some((f) => f.status === 'error') || !faces.some((f) => f.status === 'loaded' && /Anek/.test(f.family))) {
        throw new Error('the Anek fonts did not load, so the words cannot be measured');
      }
      return Promise.all(list.map(async (item) => {
        if (item.src) {
          const img = new Image();
          img.src = item.src;
          await img.decode();
          return { nw: img.naturalWidth, nh: img.naturalHeight };
        }
        const node = document.createElement('button');
        node.className = 'chitur-item chitur-word';
        node.textContent = item.text;
        node.style.cssText = `font-size:100px;font-weight:${item.weight};font-stretch:${item.width}%`;
        box.appendChild(node);
        // letters fill about 70% of the line's height
        return { em: [node.offsetWidth / 100, Math.round(node.offsetHeight * 0.7) / 100] };
      }));
    }, items.map((i) => i.item));
    sizes.forEach((size, i) => Object.assign(items[i].item, size));
  } finally {
    await browser.close();
  }
}

// Cut the area into one rectangle per item (the bigger its size factor, the bigger its rectangle), try many
// random cuts and keep the one in which the items fill their rectangles best.
function arrange(aspect, seed) {
  const H = 800, W = H * aspect;
  const shapes = items.map(({ item, size }, i) => (item.src
    ? { i, size, ratio: item.nw / item.nh }
    : { i, size, w: item.em[0] * 100, h: item.em[1] * 100 }));
  function prng(s) {
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function covered(s, w, h) {
    if (s.ratio) {
      const ih = Math.max(1, Math.min(h - 2 * BORDER, (w - 2 * BORDER) / s.ratio));
      return ih * ih * s.ratio;
    }
    const k = Math.min(w / s.w, h / s.h);
    return k * k * s.w * s.h;
  }
  function cut(list, x, y, w, h, rnd, out) {
    if (list.length === 1) { out.push({ s: list[0], x, y, w, h }); return; }
    const sum = list.reduce((n, s) => n + s.size * s.size, 0);
    const target = sum * (0.25 + rnd() * 0.5);
    let run = 0, at = 1;
    for (let i = 0; i < list.length - 1; i++) { run += list[i].size * list[i].size; at = i + 1; if (run >= target) break; }
    const first = list.slice(0, at), rest = list.slice(at);
    const share = first.reduce((n, s) => n + s.size * s.size, 0) / sum;
    if (w / h * (0.7 + rnd() * 0.6) > 1) {   // cut the longer side, usually
      cut(first, x, y, w * share, h, rnd, out);
      cut(rest, x + w * share, y, w * (1 - share), h, rnd, out);
    } else {
      cut(first, x, y, w, h * share, rnd, out);
      cut(rest, x, y + h * share, w, h * (1 - share), rnd, out);
    }
  }
  let best = null, bestScore = -1;
  for (let t = 0; t < TRIES; t++) {
    const rnd = prng((seed + t * 2654435761) >>> 0);
    const list = shapes.slice(), out = [];
    for (let q = list.length - 1; q > 0; q--) { const z = Math.floor(rnd() * (q + 1)); [list[q], list[z]] = [list[z], list[q]]; }
    cut(list, 0, 0, W, H, rnd, out);
    // square root, so no item is left tiny for the others' sake
    const score = out.reduce((n, c) => n + Math.sqrt(covered(c.s, c.w, c.h)), 0);
    if (score > bestScore) { bestScore = score; best = out; }
  }
  const round = (n) => Math.round(n * 10000) / 10000;
  return best.sort((a, b) => a.s.i - b.s.i).map((c) => [round(c.x / W), round(c.y / H), round(c.w / W), round(c.h / H)]);
}
