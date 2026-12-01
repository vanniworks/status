// Draws the animated README panels from Upptime's data.
//   .github/readme/hero.svg      0/1 rain, glitch wordmark, ping ticker, heartbeat line
//   .github/readme/monitors.svg  one row per site: status, 30 days of uptime, latency, uptime %
// Run from the repo root: node scripts/readme.mjs  (no deps). Output is deterministic, so the
// workflow only commits when the data (or the date) actually changes.
//
// Phones: an animated SVG shown as <img> is repainted whole on every frame, so what it costs is
// everything it draws. The static heavy layers (the 0/1 rain strips, STATUS's digits) are drawn
// once to pictures by scripts/bake.mjs and embedded from scripts/baked; everything that moves
// still moves the same way. No masks or filters: the rain's fade is a black overlay (the panel is
// black under it), the ticker's fade the same, and the heartbeat's glow is wide soft strokes.
// After changing a baked layer: node scripts/readme.mjs --layers && node scripts/bake.mjs

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const OUT = '.github/readme';
const W = 1280;
const C = {
  bg: '#000000',
  line: '#1F1F1F',
  dim: '#5E5E5E',
  mid: '#9C9C9C',
  text: '#F5F3F1',
  cream: '#FFFFFF',
  y: '#D4553B', // light clay: binary, degraded
  o: '#BC442D', // clay: accent
  r: '#A33B26', // deep clay: outage
  up: '#C6F432',
};
// The vanniworks.com type: JetBrains Mono for the readouts, Archivo Expanded for names and numbers.
// Embedded as data URIs (an SVG shown as <img> can't load fonts from anywhere else).
const FONT = `'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace`;
const DISPLAY = `'Archivo Expanded',system-ui,sans-serif`;
const CH = 0.6; // monospace advance per px of font size; textLength pins it exactly
const FACES = (
  await Promise.all(
    [['JetBrains Mono', 'JetBrainsMono'], ['Archivo Expanded', 'ArchivoExpanded']].map(async ([fam, file]) => {
      const b64 = (await readFile(`scripts/fonts/${file}.woff2`)).toString('base64');
      return `@font-face{font-family:'${fam}';font-weight:100 900;src:url(data:font/woff2;base64,${b64}) format('woff2')}`;
    })
  )
).join('');

// ---------- baked layers ----------
const BAKED = 'scripts/baked';
const LAYERS = {}; // name -> { x, y, w, h, svg }, written by --layers for scripts/bake.mjs
// a static layer: the baked picture when there is one, else the live SVG (same look, slower)
function layer(name, x, y, w, h, body, defs = '') {
  LAYERS[name] = {
    x, y, w, h,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}"><style>${FACES}text{font-family:${FONT};white-space:pre}</style><defs>${defs}</defs>${body}</svg>`,
  };
  try {
    const b64 = readFileSync(`${BAKED}/${name}.webp`).toString('base64');
    return `<image x="${x}" y="${y}" width="${w}" height="${h}" href="data:image/webp;base64,${b64}"/>`;
  } catch {
    return null;
  }
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const host = (url) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');
const pad = (n) => String(n).padStart(2, '0');
const r2 = (n) => Math.round(n * 100) / 100;

// seeded random, so the rain is the same on every run and never causes a diff
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- data ----------

function firstDay(slug) {
  try {
    const out = execFileSync('git', ['log', '--diff-filter=A', '--format=%cs', '--', `history/${slug}.yml`], { encoding: 'utf8' });
    return out.trim().split('\n').pop() || null;
  } catch {
    return null;
  }
}

const today = new Date().toISOString().slice(0, 10);
const days = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - (29 - i));
  return d.toISOString().slice(0, 10);
});

const summary = JSON.parse(await readFile('history/summary.json', 'utf8'));
const sites = await Promise.all(
  summary.map(async (s) => {
    const yml = await readFile(`history/${s.slug}.yml`, 'utf8').catch(() => '');
    const get = (k) => (yml.match(new RegExp(`^${k}: (.*)$`, 'm')) || [])[1];
    const status = get('status') || s.status; // the history file is the freshest status
    const since = firstDay(s.slug) || today;
    const bars = days.map((d) => {
      if (d < since) return 'none';
      const down = (s.dailyMinutesDown || {})[d] || 0;
      if (down >= 60) return 'down';
      if (down > 0) return 'degraded';
      return 'up';
    });
    return {
      name: s.name,
      host: host(s.url),
      status,
      code: Number(get('code')) || (status === 'up' ? 200 : 0),
      ms: Number(s.time) || 0,
      uptime: s.uptimeMonth || s.uptime || '0%',
      bars,
    };
  })
);

const color = (st) => (st === 'up' ? C.up : st === 'degraded' ? C.y : C.r);
const msColor = (ms) => (ms < 600 ? C.up : ms < 1500 ? C.y : C.r);
const down = sites.filter((s) => s.status === 'down').length;
const degraded = sites.filter((s) => s.status === 'degraded').length;
const overall =
  down === sites.length && sites.length
    ? { label: 'major outage', c: C.r }
    : down
      ? { label: 'partial outage', c: C.r }
      : degraded
        ? { label: 'degraded performance', c: C.y }
        : { label: 'all systems operational', c: C.up };
const avgMs = sites.length ? Math.round(sites.reduce((a, s) => a + s.ms, 0) / sites.length) : 0;
const avgUp = sites.length ? (sites.reduce((a, s) => a + parseFloat(s.uptime), 0) / sites.length).toFixed(2) : '0.00';

const fire = `<linearGradient id="fire" x1="0" x2="1"><stop offset="0" stop-color="${C.y}"/><stop offset=".5" stop-color="${C.y}"/><stop offset="1" stop-color="${C.y}"/></linearGradient>`;
const brackets = (x, y, w, h, s = 28) =>
  `<g fill="none" stroke="${C.o}" stroke-width="2"><path d="M${x} ${y + s}V${y}h${s}"/><path d="M${x + w - s} ${y}h${s}v${s}"/><path d="M${x} ${y + h - s}v${s}h${s}"/><path d="M${x + w - s} ${y + h}h${s}v-${s}"/></g>`;

// ---------- hero ----------

// "STATUS" in Archivo Expanded ExtraBold (wdth 118), 126px, centred on x 640 with its baseline at y 240
// (outlines cut once with fontTools from Archivo, the vanniworks.com headline type). The wordmark is these
// letters filled with rows of 0/1, like the VANNI on the profile banner.
const STATUS_PATH = 'M383.5 241.5Q373.6 241.5 365 240.2Q356.4 238.9 349.9 235.7Q343.4 232.5 339.8 227Q336.1 221.4 336.1 213Q336.1 212.7 336.1 212.2Q336.1 211.8 336.2 211.4H360.3Q360.2 211.8 360.2 212.4Q360.2 212.9 360.2 213.5Q360.2 217.4 362.8 219.6Q365.5 221.9 370.4 222.9Q375.3 223.8 381.8 223.8Q384.7 223.8 387.6 223.6Q390.5 223.4 393.1 222.9Q395.7 222.4 397.7 221.5Q399.8 220.6 400.9 219.3Q402.1 217.9 402.1 216.1Q402.1 213.3 399.4 211.6Q396.7 210 392.2 209Q387.6 207.9 381.9 207.1Q376.2 206.2 370.1 205.1Q364 204 358.2 202.2Q352.5 200.3 348 197.4Q343.4 194.4 340.7 189.7Q338 185.1 338 178.5Q338 171.6 341.3 166.6Q344.6 161.7 350.5 158.5Q356.5 155.3 364.5 153.7Q372.5 152.2 381.9 152.2Q391.3 152.2 399.1 153.7Q407 155.3 412.7 158.5Q418.4 161.7 421.5 166.6Q424.6 171.4 424.6 178V179.7H400.7V178.7Q400.7 176 398.7 173.9Q396.6 171.8 392.6 170.6Q388.6 169.3 382.9 169.3Q376.2 169.3 371.9 170.3Q367.6 171.2 365.5 172.8Q363.4 174.4 363.4 176.4Q363.4 179 366.1 180.6Q368.8 182.1 373.3 183.1Q377.9 184.1 383.6 184.9Q389.3 185.7 395.4 186.8Q401.5 187.9 407.3 189.7Q413 191.4 417.5 194.4Q422.1 197.3 424.8 201.7Q427.5 206.2 427.5 212.6Q427.5 223 421.8 229.3Q416.1 235.7 406.2 238.6Q396.2 241.5 383.5 241.5ZM468.3 240V173.7H433.5V153.7H527.7V173.7H493V240ZM530 240 569.7 153.7H597.7L637.3 240H610.7L604.6 225.8H561.6L555.5 240ZM569.3 207.7H596.9L589.5 189.9Q589 188.7 588.1 186.6Q587.3 184.5 586.4 182Q585.6 179.6 584.8 177.4Q584 175.3 583.6 174H582.7Q581.8 176.3 580.7 179.4Q579.6 182.4 578.5 185.2Q577.4 188.1 576.6 190ZM674.3 240V173.7H639.5V153.7H733.8V173.7H699V240ZM791.9 241.5Q776.1 241.5 765.6 236.8Q755 232.2 749.7 223.2Q744.4 214.2 744.4 201.4V153.7H769.1V200.4Q769.1 211 775 217Q781 222.9 791.9 222.9Q802.9 222.9 808.9 217Q814.8 211 814.8 200.4V153.7H839.5V201.4Q839.5 214.2 834.2 223.2Q828.9 232.2 818.4 236.8Q807.8 241.5 791.9 241.5ZM900.5 241.5Q890.6 241.5 882 240.2Q873.5 238.9 867 235.7Q860.5 232.5 856.8 227Q853.1 221.4 853.1 213Q853.1 212.7 853.1 212.2Q853.2 211.8 853.3 211.4H877.4Q877.3 211.8 877.2 212.4Q877.2 212.9 877.2 213.5Q877.2 217.4 879.9 219.6Q882.6 221.9 887.5 222.9Q892.4 223.8 898.8 223.8Q901.7 223.8 904.6 223.6Q907.5 223.4 910.1 222.9Q912.7 222.4 914.8 221.5Q916.8 220.6 918 219.3Q919.2 217.9 919.2 216.1Q919.2 213.3 916.5 211.6Q913.8 210 909.2 209Q904.6 207.9 898.9 207.1Q893.2 206.2 887.1 205.1Q881 204 875.3 202.2Q869.6 200.3 865 197.4Q860.4 194.4 857.7 189.7Q855 185.1 855 178.5Q855 171.6 858.3 166.6Q861.6 161.7 867.6 158.5Q873.5 155.3 881.5 153.7Q889.5 152.2 898.9 152.2Q908.3 152.2 916.2 153.7Q924 155.3 929.7 158.5Q935.4 161.7 938.5 166.6Q941.6 171.4 941.7 178V179.7H917.8V178.7Q917.8 176 915.7 173.9Q913.6 171.8 909.6 170.6Q905.6 169.3 899.9 169.3Q893.3 169.3 888.9 170.3Q884.6 171.2 882.5 172.8Q880.4 174.4 880.4 176.4Q880.4 179 883.1 180.6Q885.8 182.1 890.4 183.1Q895 184.1 900.7 184.9Q906.4 185.7 912.5 186.8Q918.6 187.9 924.3 189.7Q930 191.4 934.6 194.4Q939.2 197.3 941.9 201.7Q944.5 206.2 944.5 212.6Q944.5 223 938.9 229.3Q933.2 235.7 923.2 238.6Q913.3 241.5 900.5 241.5Z';
const STATUS_BOX = { top: 152, bottom: 243, left: 336, right: 946 };

function hero() {
  const H = 480;
  const rand = rng(1990);

  // rain: a few strips of 0/1 reused across many columns at different speeds
  const ROWS = 22;
  const RAIN_GRAD = `<linearGradient id="rain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#150806" stop-opacity="0"/><stop offset=".75" stop-color="#2a120c"/><stop offset=".96" stop-color="#6a2a08"/><stop offset="1" stop-color="${C.o}"/></linearGradient>`;
  const strips = Array.from({ length: 6 }, (_, k) => {
    const chars = Array.from({ length: ROWS }, () => (rand() < 0.5 ? '0' : '1'));
    const text = (attrs) => `<text ${attrs}>${chars.map((c, i) => `<tspan x="0" y="${i * 16}">${c}</tspan>`).join('')}</text>`;
    const img = layer(`rain${k}`, -1, -12, 10, ROWS * 16, text('fill="url(#rain)" font-size="13"'), RAIN_GRAD);
    return img ? `<g id="s${k}">${img}</g>` : text(`id="s${k}"`);
  }).join('');
  const COLS = 52;
  const cols = Array.from({ length: COLS }, (_, i) => {
    const x = r2(14 + i * ((W - 28) / (COLS - 1)));
    const dur = r2(5 + rand() * 9);
    const delay = r2(-rand() * dur);
    const op = r2(0.35 + rand() * 0.65);
    return `<use href="#s${i % 6}" x="${x}" class="rn" style="animation-duration:${dur}s;animation-delay:${delay}s" opacity="${op}"/>`;
  }).join('');

  // ping lines, one per site, typed in turn
  const SLOT = 3.2;
  const T = r2(SLOT * Math.max(sites.length, 1));
  const FS = 17;
  let css = '';
  const pings = sites
    .map((s, i) => {
      const ok = s.status === 'up';
      const a = `> ping ${s.host}`;
      const b = `  ${s.code || '---'} ${ok ? 'ok' : s.status}  ${s.ms}ms`;
      const len = (a + b).length;
      const tw = r2(len * FS * CH);
      const p0 = r2((i / sites.length) * 100);
      const p1 = r2(((i + 1) / sites.length) * 100);
      const pt = r2(p0 + (p1 - p0) * 0.45);
      css += `@keyframes v${i}{0%,${p0 ? p0 - 0.01 : 0}%{opacity:0}${p0}%,${r2(p1 - 0.01)}%{opacity:1}${p1}%,100%{opacity:0}}`;
      css += `@keyframes t${i}{0%,${p0}%{transform:scaleX(0)}${pt}%,100%{transform:scaleX(1)}}`;
      css += `@keyframes c${i}{0%,${p0}%{transform:translateX(0)}${pt}%,100%{transform:translateX(${tw}px)}}`;
      const x = r2(640 - tw / 2);
      return `<g style="animation:v${i} ${T}s steps(1) infinite" opacity="0" class="${i ? '' : 'p0'}">
<clipPath id="pc${i}"><rect x="${x}" y="300" width="${tw}" height="26" class="tc" style="animation:t${i} ${T}s steps(${len}) infinite"/></clipPath>
<text x="${x}" y="318" font-size="${FS}" textLength="${tw}" clip-path="url(#pc${i})"><tspan fill="${C.o}" font-weight="700">&gt;</tspan><tspan fill="${C.text}">${esc(a.slice(1))}</tspan><tspan fill="${color(s.status)}">${esc(b)}</tspan></text>
<rect x="${x + 2}" y="303" width="10" height="20" fill="${C.o}" class="car" style="animation:c${i} ${T}s steps(${len}) infinite, k 1s steps(1) infinite"/>
</g>`;
    })
    .join('');

  // heartbeat: flat line with one spike per site, built from straight segments so its length is exact
  const Y = 370;
  const L = 60;
  const R = W - 60;
  const n = Math.max(sites.length, 1);
  const spike = [[8, 0], [6, -6], [6, 6], [10, 0], [5, 10], [7, -54], [7, 62], [6, -18], [14, 0], [8, -8], [8, 8]];
  const sw = spike.reduce((a, [dx]) => a + dx, 0);
  const pts = [[L, Y]];
  const peaks = [];
  for (let i = 0; i < n; i++) {
    const cx = L + ((i + 0.5) / n) * (R - L);
    pts.push([cx - sw / 2, Y]);
    let [x, y] = pts[pts.length - 1];
    spike.forEach(([dx, dy], j) => {
      x += dx;
      y += dy;
      pts.push([x, y]);
      if (j === 5) peaks.push({ x, y, i });
    });
  }
  pts.push([R, Y]);
  const d = 'M' + pts.map(([x, y]) => `${r2(x)} ${r2(y)}`).join('L');
  const segLen = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const total = pts.slice(1).reduce((acc, p, i) => acc + segLen(pts[i], p), 0);
  const lenAt = (px, py) => {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      acc += segLen(pts[i - 1], pts[i]);
      if (pts[i][0] === px && pts[i][1] === py) return acc;
    }
    return acc;
  };
  const BEAT = 4.8;
  const DASH = 110;
  const flashes = peaks
    .map((p) => {
      const s = sites[p.i];
      const f = r2(((lenAt(p.x, p.y) / total) * 1000 - DASH * 0.15) / 10);
      const a = Math.max(0, r2(f - 1));
      const b = Math.min(100, r2(f + 9));
      css += `@keyframes f${p.i}{0%,${a}%{opacity:.25;transform:scale(1)}${r2(f)}%{opacity:1;transform:scale(1.9)}${b}%,100%{opacity:.25;transform:scale(1)}}`;
      return `<rect x="${r2(p.x - 4)}" y="${r2(p.y - 4)}" width="8" height="8" fill="${color(s.status)}" class="pk" style="animation:f${p.i} ${BEAT}s linear infinite"/>
<text x="${r2(p.x)}" y="${Y + 34}" text-anchor="middle" font-size="12" fill="${C.dim}" letter-spacing="1">${esc(s.host)}</text>`;
    })
    .join('');

  // glitch wordmark
  const TS = 132;
  const word = 'STATUS';
  const wy = 236;
  // the letters' digits: rows of 0/1 in JetBrains Mono, clipped to the outline; a few rows flash white
  const DF = 8.6; // digit size
  const wcDef = `<clipPath id="wc"><path d="${STATUS_PATH}"/></clipPath>`;
  const rows = [];
  const flash = [];
  for (let y = STATUS_BOX.top, k = 0; y <= STATUS_BOX.bottom + DF; y += DF, k++) {
    const n = Math.ceil((STATUS_BOX.right - STATUS_BOX.left) / (DF * CH));
    const bits = Array.from({ length: n }, () => (rand() < 0.5 ? '0' : '1')).join('');
    const t = `<text x="${STATUS_BOX.left}" y="${r2(y)}" font-size="${DF}" font-weight="600" textLength="${r2(n * DF * CH)}">${bits}</text>`;
    rows.push(t);
    if (rand() < 0.22) {
      const delay = r2(rand() * 4);
      const img = layer(`flash${flash.length}`, STATUS_BOX.left - 2, r2(y - DF), STATUS_BOX.right - STATUS_BOX.left + 4, DF + 4,
        `<g clip-path="url(#wc)" fill="${C.cream}">${t}</g>`, wcDef);
      flash.push(img ? `<g class="hf" style="animation-delay:-${delay}s">${img}</g>` : `<g class="hf" style="animation-delay:-${delay}s" clip-path="url(#wc)" fill="${C.cream}">${t}</g>`);
    }
  }
  const digits = `<g id="wm" clip-path="url(#wc)">${rows.join('')}</g>`;
  // STATUS in a colour, cut to a band [y, h] if given: baked, or the live digits
  const wordText = (fill, name, band) => {
    const [y, h] = band || [STATUS_BOX.top - 4, STATUS_BOX.bottom - STATUS_BOX.top + 8];
    const img = layer(name, STATUS_BOX.left - 4, y, STATUS_BOX.right - STATUS_BOX.left + 8, h, `<g fill="${fill}">${digits}</g>`, wcDef);
    if (img) return img;
    liveDigits = true;
    return `<use href="#wm" fill="${fill}"/>`;
  };
  let liveDigits = false;

  const wordMain = wordText(C.y, 'word');
  const wordBand1 = wordText(C.cream, 'band1', [wy - 96, 30]);
  const wordBand2 = wordText(C.r, 'band2', [wy - 44, 22]);

  const stats = [
    ['monitors', pad(sites.length)],
    ['interval', '5 min'],
    ['uptime 30d', `${avgUp}%`],
    ['avg response', `${avgMs} ms`],
  ];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="VanniWorks status: ${esc(overall.label)}">
<title>VanniWorks status: ${esc(overall.label)}</title>
<style>
${FACES}
text{font-family:${FONT};white-space:pre}.d{font-family:${DISPLAY}}
.rn{fill:url(#rain);font-size:13px;animation:rn linear infinite}
@keyframes rn{from{transform:translateY(-360px)}to{transform:translateY(${H + 20}px)}}
.tc{transform-box:fill-box;transform-origin:0 50%}
@keyframes k{50%{opacity:0}}
.pk{transform-box:fill-box;transform-origin:50% 50%}
.beat{animation:beat ${BEAT}s linear infinite}
@keyframes beat{from{stroke-dashoffset:1000}to{stroke-dashoffset:0}}
.g1{animation:g1 3.7s steps(1) infinite}
.g2{animation:g2 3.7s steps(1) infinite}
@keyframes g1{0%,100%{opacity:0;transform:translate(0,0)}8%{opacity:.9;transform:translate(-7px,0)}10%{opacity:0}52%{opacity:.8;transform:translate(5px,0)}53%{opacity:0}77%{opacity:.9;transform:translate(-3px,0)}79%{opacity:0}}
@keyframes g2{0%,100%{opacity:0;transform:translate(0,0)}8%{opacity:.9;transform:translate(6px,0)}10%{opacity:0}52%{opacity:.8;transform:translate(-8px,0)}54%{opacity:0}78%{opacity:.7;transform:translate(4px,0)}79%{opacity:0}}
.flk{animation:flk 4s steps(1) infinite}
.hf{opacity:0;animation:hf 4s steps(1) infinite}
@keyframes hf{0%,100%{opacity:0}10%{opacity:1}14%{opacity:0}60%{opacity:1}62%{opacity:0}}
@keyframes flk{0%,100%{opacity:1}31%{opacity:.55}32%{opacity:1}64%{opacity:.75}65%{opacity:1}}
.live{animation:live 1.6s ease-out infinite;transform-box:fill-box;transform-origin:50% 50%}
@keyframes live{from{transform:scale(1);opacity:.9}to{transform:scale(3.2);opacity:0}}
.scan{animation:scan 6s cubic-bezier(.16,1,.3,1) infinite}
@keyframes scan{0%{transform:translateY(-60px);opacity:0}8%{opacity:1}75%{opacity:.8}100%{transform:translateY(${H + 20}px);opacity:0}}
.glow{animation:glow 3s ease-in-out infinite alternate}
@keyframes glow{from{opacity:.35}to{opacity:.75}}
${css}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.g1,.g2{opacity:0}.p0{opacity:1}}
</style>
<defs>
${fire}
${RAIN_GRAD}
<radialGradient id="holeov" cx=".5" cy=".5" r=".6"><stop offset=".22" stop-color="#000"/><stop offset=".72" stop-color="#000" stop-opacity=".16"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
<radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${C.o}" stop-opacity=".2"/><stop offset="1" stop-color="${C.o}" stop-opacity="0"/></radialGradient>
<linearGradient id="sl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.cream}" stop-opacity="0"/><stop offset="1" stop-color="${C.cream}" stop-opacity=".14"/></linearGradient>
<clipPath id="band1"><rect x="0" y="${wy - 96}" width="${W}" height="30"/></clipPath>
<clipPath id="band2"><rect x="0" y="${wy - 44}" width="${W}" height="22"/></clipPath>
<clipPath id="wc"><path d="${STATUS_PATH}"/></clipPath>
<clipPath id="frame"><rect x="19" y="19" width="${W - 38}" height="${H - 38}"/></clipPath>
${strips}
${liveDigits ? digits : ''}
</defs>
<rect width="${W}" height="${H}" fill="${C.bg}"/>
<g clip-path="url(#frame)">${cols}<rect width="${W}" height="${H}" fill="url(#holeov)"/></g>
<ellipse class="glow" cx="640" cy="${wy - 50}" rx="520" ry="200" fill="url(#halo)"/>
<rect x="18.5" y="18.5" width="${W - 37}" height="${H - 37}" fill="none" stroke="${C.line}"/>
${brackets(18, 18, W - 36, H - 36)}
<g font-size="12" letter-spacing="1.5" fill="${C.mid}">
<rect x="44" y="37" width="7" height="7" fill="${overall.c}" class="live"/><rect x="44" y="37" width="7" height="7" fill="${overall.c}"/>
<text x="60" y="45">live / vanniworks.com</text>
<text x="${W - 44}" y="45" text-anchor="end">[ uptime monitor ]</text>
</g>
<text x="640" y="${wy - 132}" text-anchor="middle" font-size="15" letter-spacing="9" fill="${C.o}">VANNIWORKS /</text>
<g class="flk">${wordMain}</g>
${flash.join('')}
<g clip-path="url(#band1)"><g class="g1">${wordBand1}</g></g>
<g clip-path="url(#band2)"><g class="g2">${wordBand2}</g></g>
<text x="640" y="${wy + 36}" text-anchor="middle" font-size="13" letter-spacing="4" fill="${overall.c}">[ ${esc(overall.label.toUpperCase())} ]</text>
${pings}
<path d="${d}" fill="none" stroke="${C.line}" stroke-width="2" stroke-linejoin="round"/>
<path d="${d}" pathLength="1000" fill="none" stroke="url(#fire)" stroke-width="16" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${DASH} ${1000 - DASH}" class="beat" opacity=".08"/>
<path d="${d}" pathLength="1000" fill="none" stroke="url(#fire)" stroke-width="9" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${DASH} ${1000 - DASH}" class="beat" opacity=".16"/>
<path d="${d}" pathLength="1000" fill="none" stroke="url(#fire)" stroke-width="2.5" stroke-linejoin="round" stroke-dasharray="${DASH} ${1000 - DASH}" class="beat"/>
${flashes}
<g font-size="11" letter-spacing="1.5">
${stats
  .map(([k, v], i) => {
    const x = 60 + i * 300;
    return `<text x="${x}" y="${H - 40}" fill="${C.dim}">${esc(k)} <tspan fill="${C.text}">${esc(v)}</tspan></text>`;
  })
  .join('\n')}
</g>
<rect class="scan" x="19" y="0" width="${W - 38}" height="56" fill="url(#sl)" clip-path="url(#frame)"/>
</svg>
`;
}

// ---------- monitors ----------

function monitors() {
  const HEAD = 104;
  const ROW = 108;
  const FOOT = 76;
  const H = HEAD + ROW * sites.length + FOOT;
  const BX = 468;
  const BW = 10;
  const BG = 4;
  const BH = 36;
  const LX = 930;
  const LW = 150;
  let css = '';

  const pill = overall.label.toUpperCase();
  const pillTw = r2(pill.length * 13 * CH * 1.25);
  const pillW = pillTw + 52;
  const pillX = W - 40 - pillW;

  const rows = sites
    .map((s, i) => {
      const y0 = HEAD + i * ROW;
      const cy = y0 + ROW / 2;
      const c = color(s.status);
      const bars = s.bars
        .map((b, j) => {
          const fill = b === 'none' ? '#141414' : b === 'up' ? C.up : b === 'degraded' ? C.y : C.r;
          const op = b === 'up' ? (j === 29 ? 1 : 0.82) : 1;
          return `<rect x="${BX + j * (BW + BG)}" y="${cy - 28}" width="${BW}" height="${BH}" fill="${fill}" opacity="${op}" class="bar" style="animation-delay:${r2(0.25 + i * 0.12 + j * 0.022)}s"/>`;
        })
        .join('');
      const barsEnd = BX + 30 * (BW + BG) - BG;
      const frac = Math.min(1, Math.max(0.04, Math.log10(Math.max(s.ms, 10)) / Math.log10(3000)));
      const lw = r2(LW * frac);
      return `<g>
<line x1="40" x2="${W - 40}" y1="${y0}" y2="${y0}" stroke="${C.line}"/>
<text x="40" y="${cy + 5}" font-size="13" fill="${C.dim}">${pad(i + 1)}</text>
<circle cx="96" cy="${cy}" r="5" fill="none" stroke="${c}" stroke-width="1.5" class="ring" style="animation-delay:${r2(i * 0.35)}s"/>
<circle cx="96" cy="${cy}" r="5" fill="none" stroke="${c}" stroke-width="1.5" class="ring" style="animation-delay:${r2(i * 0.35 + 1.1)}s"/>
<rect x="91" y="${cy - 5}" width="10" height="10" fill="${c}"/>
<text class="d" x="128" y="${cy - 3}" font-size="22" font-weight="600" fill="${C.text}">${esc(s.name)}</text>
<text x="128" y="${cy + 20}" font-size="13" fill="${C.mid}">${esc(s.host)} <tspan fill="${c}">${s.code || '---'} ${esc(s.status)}</tspan></text>
<g id="b${i}">${bars}</g>
<clipPath id="bc${i}">${s.bars.map((_, j) => `<rect x="${BX + j * (BW + BG)}" y="${cy - 28}" width="${BW}" height="${BH}"/>`).join('')}</clipPath>
<rect x="${BX - 80}" y="${cy - 28}" width="80" height="${BH}" fill="url(#sweep)" clip-path="url(#bc${i})" class="sw" style="animation-delay:${r2(1.4 + i * 0.45)}s"/>
<text x="${BX}" y="${cy + 26}" font-size="11" fill="${C.dim}" letter-spacing="1">30 days ago</text>
<text x="${barsEnd}" y="${cy + 26}" font-size="11" fill="${C.dim}" letter-spacing="1" text-anchor="end">today</text>
<text x="${LX}" y="${cy - 6}" fill="${C.text}"><tspan class="d" font-size="22" font-weight="600">${s.ms}</tspan><tspan font-size="13" font-weight="400" fill="${C.mid}"> ms</tspan></text>
<rect x="${LX}" y="${cy + 10}" width="${LW}" height="4" fill="${C.line}"/>
<rect x="${LX}" y="${cy + 10}" width="${lw}" height="4" fill="${msColor(s.ms)}" class="lat" style="animation-delay:${r2(0.6 + i * 0.12)}s"/>
<text x="${LX}" y="${cy + 30}" font-size="11" fill="${C.dim}" letter-spacing="1">response</text>
<text class="d" x="${W - 40}" y="${cy - 3}" font-size="22" font-weight="600" fill="${C.text}" text-anchor="end">${esc(s.uptime)}</text>
<text x="${W - 40}" y="${cy + 20}" font-size="11" fill="${C.dim}" letter-spacing="1" text-anchor="end">uptime 30d</text>
</g>`;
    })
    .join('\n');

  // ticker: two identical runs with pinned widths, slid by exactly one run for a seamless loop
  const run = sites.map((s) => `■ ${s.host} ${s.code || '---'} ${s.ms}ms`).join('   ///   ') + '   ///   ';
  const TF = 13;
  const runW = r2(run.length * TF * CH);
  const tickY = H - FOOT / 2 + 1;
  const tick = (x) =>
    `<text x="${x}" y="${tickY}" font-size="${TF}" textLength="${runW}" fill="${C.dim}">${sites
      .map((s) => `<tspan fill="${color(s.status)}">■</tspan> ${esc(s.host)} <tspan fill="${C.mid}">${s.code || '---'} ${s.ms}ms</tspan>`)
      .join('   ///   ')}   ///   </text>`;
  const copies = Math.ceil(W / runW) + 1;
  css += `@keyframes tk{from{transform:translateX(0)}to{transform:translateX(-${runW}px)}}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Monitors: ${esc(sites.map((s) => `${s.name} ${s.status} ${s.uptime}`).join(', '))}">
<title>Monitors</title>
<style>
${FACES}
text{font-family:${FONT};white-space:pre}.d{font-family:${DISPLAY}}
.bar{transform-box:fill-box;transform-origin:50% 100%;animation:grow .7s cubic-bezier(.16,1,.3,1) both}
@keyframes grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
.lat{transform-box:fill-box;transform-origin:0 50%;animation:fill 1.4s cubic-bezier(.16,1,.3,1) both}
@keyframes fill{from{transform:scaleX(0)}to{transform:scaleX(1)}}
.ring{transform-box:fill-box;transform-origin:50% 50%;animation:ring 2.2s cubic-bezier(.16,1,.3,1) infinite}
@keyframes ring{from{transform:scale(1);opacity:.9}to{transform:scale(4.4);opacity:0}}
.sw{animation:sw 4.2s cubic-bezier(.65,0,.35,1) infinite}
@keyframes sw{0%{transform:translateX(0)}60%,100%{transform:translateX(${30 * (BW + BG) + 80}px)}}
.pd{animation:pd 1.2s steps(1) infinite}
@keyframes pd{50%{opacity:.25}}
.tk{animation:tk ${r2(runW / 38)}s linear infinite}
.head{animation:head 5s steps(1) infinite}
@keyframes head{0%,100%{fill:${C.o}}46%{fill:${C.cream}}48%{fill:${C.o}}}
${css}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.ring{opacity:0}}
</style>
<defs>
${fire}
<linearGradient id="sweep" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="edgeov" x1="0" x2="1"><stop offset="0" stop-color="#000"/><stop offset=".06" stop-color="#000" stop-opacity="0"/><stop offset=".94" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000"/></linearGradient>
<clipPath id="foot"><rect x="40" y="${H - FOOT}" width="${W - 80}" height="${FOOT - 20}"/></clipPath>
</defs>
<rect width="${W}" height="${H}" fill="${C.bg}"/>
<rect x="18.5" y="18.5" width="${W - 37}" height="${H - 37}" fill="none" stroke="${C.line}"/>
${brackets(18, 18, W - 36, H - 36, 22)}
<text x="40" y="60" font-size="13" letter-spacing="3" class="head" fill="${C.o}">&gt; monitors</text>
<text x="40" y="82" font-size="12" letter-spacing="1" fill="${C.dim}">checked every 5 minutes by github actions / last 30 days</text>
<rect x="${r2(pillX)}" y="42" width="${r2(pillW)}" height="36" fill="none" stroke="${overall.c}"/>
<rect x="${r2(pillX + 16)}" y="56" width="8" height="8" fill="${overall.c}" class="pd"/>
<text x="${r2(pillX + 36)}" y="65" font-size="13" letter-spacing="2" fill="${overall.c}" textLength="${pillTw}">${esc(pill)}</text>
${rows}
<line x1="40" x2="${W - 40}" y1="${H - FOOT}" y2="${H - FOOT}" stroke="${C.line}"/>
<g clip-path="url(#foot)"><g class="tk">${Array.from({ length: copies }, (_, k) => tick(r2(40 + k * runW))).join('')}</g></g>
<rect x="40" y="${H - FOOT}" width="${W - 80}" height="${FOOT - 20}" fill="url(#edgeov)"/>
</svg>
`;
}

await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/hero.svg`, hero());
await writeFile(`${OUT}/monitors.svg`, monitors());
if (process.argv.includes('--layers')) {
  await mkdir(BAKED, { recursive: true });
  await writeFile(`${BAKED}/layers.json`, JSON.stringify(LAYERS));
  console.log(`${Object.keys(LAYERS).length} layers written to ${BAKED}/layers.json (now: node scripts/bake.mjs)`);
}
console.log(`readme panels drawn for ${sites.length} sites (${overall.label})`);
