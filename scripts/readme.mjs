// Draws the animated README panels from Upptime's data.
//   .github/readme/hero.svg      0/1 rain, glitch wordmark, ping ticker, heartbeat line
//   .github/readme/monitors.svg  one row per site: status, 30 days of uptime, latency, uptime %
// Run from the repo root: node scripts/readme.mjs  (no deps). Output is deterministic, so the
// workflow only commits when the data (or the date) actually changes.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const OUT = '.github/readme';
const W = 1280;
const C = {
  bg: '#000000',
  line: '#1F1F1F',
  dim: '#5E5E5E',
  mid: '#9C9C9C',
  text: '#F5F3F1',
  cream: '#FFF1C2',
  y: '#FFD23A',
  o: '#FF8A1F',
  r: '#F0402A',
  up: '#C6F432',
};
// SterlingHydro's type: Geist Mono for the readouts, Plus Jakarta Sans for names and numbers.
// Embedded as data URIs (an SVG shown as <img> can't load fonts from anywhere else).
const FONT = `'Geist Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace`;
const DISPLAY = `'Plus Jakarta Sans',system-ui,sans-serif`;
const CH = 0.6; // monospace advance per px of font size; textLength pins it exactly
const FACES = (
  await Promise.all(
    [['Geist Mono', 'GeistMono'], ['Plus Jakarta Sans', 'PlusJakartaSans']].map(async ([fam, file]) => {
      const b64 = (await readFile(`scripts/fonts/${file}.woff2`)).toString('base64');
      return `@font-face{font-family:'${fam}';font-weight:100 900;src:url(data:font/woff2;base64,${b64}) format('woff2')}`;
    })
  )
).join('');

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

const fire = `<linearGradient id="fire" x1="0" x2="1"><stop offset="0" stop-color="${C.y}"/><stop offset=".5" stop-color="${C.o}"/><stop offset="1" stop-color="${C.r}"/></linearGradient>`;
const brackets = (x, y, w, h, s = 28) =>
  `<g fill="none" stroke="${C.o}" stroke-width="2"><path d="M${x} ${y + s}V${y}h${s}"/><path d="M${x + w - s} ${y}h${s}v${s}"/><path d="M${x} ${y + h - s}v${s}h${s}"/><path d="M${x + w - s} ${y + h}h${s}v-${s}"/></g>`;

// ---------- hero ----------

// "STATUS" in Plus Jakarta Sans ExtraBold, 150px, centred on x 640 with its baseline at y 240
// (outlines cut once with fontTools from fonts/PlusJakartaSans-800). The wordmark is these
// letters filled with rows of 0/1, like the VANNI on the profile banner.
const STATUS_PATH = 'M406.5 241.8Q396 241.8 386.8 238Q377.6 234.2 370.9 227.1Q364.2 220.1 360.9 210.4L379.9 201.9Q384.1 211.1 391.6 216.3Q399 221.6 408 221.6Q412.8 221.6 416.2 220.1Q419.7 218.6 421.6 215.9Q423.6 213.3 423.6 209.7Q423.6 205.8 421.2 203Q418.8 200.2 413.7 198.6L391.8 191.4Q378.4 187.1 371.7 179Q364.9 171 364.9 159.8Q364.9 149.9 369.8 142.4Q374.7 134.9 383.5 130.7Q392.2 126.5 403.6 126.5Q413.7 126.5 422.2 129.9Q430.8 133.4 437 139.7Q443.2 145.9 446.4 154.8L427.5 163.4Q424.3 155.6 418 151.1Q411.8 146.7 403.6 146.7Q399 146.7 395.4 148.2Q391.8 149.7 389.9 152.5Q387.9 155.2 387.9 158.9Q387.9 162.8 390.4 165.7Q393 168.6 398.1 170.2L419.5 177.2Q433 181.5 439.7 189.3Q446.4 197.1 446.4 208.3Q446.4 218.1 441.3 225.7Q436.2 233.2 427.3 237.5Q418.3 241.8 406.5 241.8ZM481 240V148.5H452.6V128.2H532.1V148.5H504.2V240ZM533.4 240 571.2 128.2H602.1L639.9 240H614.6L607.1 217.2H566.1L558.6 240ZM572.6 196.9H600.6L583.5 144.2H589.8ZM669.6 240V148.5H641.2V128.2H720.7V148.5H692.8V240ZM774.7 241.8Q761.5 241.8 751.1 236.2Q740.8 230.7 734.9 221Q728.9 211.3 728.9 199.1V128.2H752.2V197.6Q752.2 204.2 755.1 209.5Q758 214.8 763.1 217.8Q768.2 220.8 774.7 220.8Q781.3 220.8 786.3 217.8Q791.3 214.8 794.3 209.5Q797.2 204.2 797.2 197.6V128.2H820.4V199.1Q820.4 211.3 814.5 221Q808.6 230.7 798.2 236.2Q787.9 241.8 774.7 241.8ZM877.5 241.8Q867 241.8 857.8 238Q848.6 234.2 841.9 227.1Q835.2 220.1 831.9 210.4L851 201.9Q855.2 211.1 862.6 216.3Q870 221.6 879 221.6Q883.8 221.6 887.3 220.1Q890.7 218.6 892.7 215.9Q894.6 213.3 894.6 209.7Q894.6 205.8 892.2 203Q889.8 200.2 884.7 198.6L862.8 191.4Q849.5 187.1 842.7 179Q836 171 836 159.8Q836 149.9 840.9 142.4Q845.7 134.9 854.5 130.7Q863.3 126.5 874.7 126.5Q884.7 126.5 893.3 129.9Q901.8 133.4 908.1 139.7Q914.3 145.9 917.4 154.8L898.5 163.4Q895.4 155.6 889.1 151.1Q882.8 146.7 874.7 146.7Q870 146.7 866.4 148.2Q862.8 149.7 860.9 152.5Q858.9 155.2 858.9 158.9Q858.9 162.8 861.5 165.7Q864 168.6 869.1 170.2L890.6 177.2Q904.1 181.5 910.8 189.3Q917.4 197.1 917.4 208.3Q917.4 218.1 912.3 225.7Q907.2 233.2 898.3 237.5Q889.4 241.8 877.5 241.8Z';
const STATUS_BOX = { top: 126, bottom: 242, left: 352, right: 928 };

function hero() {
  const H = 480;
  const rand = rng(1990);

  // rain: a few strips of 0/1 reused across many columns at different speeds
  const ROWS = 22;
  const strips = Array.from({ length: 6 }, (_, k) => {
    const chars = Array.from({ length: ROWS }, () => (rand() < 0.5 ? '0' : '1'));
    return `<text id="s${k}">${chars.map((c, i) => `<tspan x="0" y="${i * 16}">${c}</tspan>`).join('')}</text>`;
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
  // the letters' digits: rows of 0/1 in Geist Mono, clipped to the outline; a few rows flash cream
  const DF = 8.6; // digit size
  const rows = [];
  const flash = [];
  for (let y = STATUS_BOX.top, k = 0; y <= STATUS_BOX.bottom + DF; y += DF, k++) {
    const n = Math.ceil((STATUS_BOX.right - STATUS_BOX.left) / (DF * CH));
    const bits = Array.from({ length: n }, () => (rand() < 0.5 ? '0' : '1')).join('');
    const t = `<text x="${STATUS_BOX.left}" y="${r2(y)}" font-size="${DF}" font-weight="600" textLength="${r2(n * DF * CH)}">${bits}</text>`;
    rows.push(t);
    if (rand() < 0.22) flash.push(`<g class="hf" style="animation-delay:-${r2(rand() * 4)}s">${t}</g>`);
  }
  const digits = `<g id="wm" clip-path="url(#wc)">${rows.join('')}</g>`;
  const wordText = (fill, extra = '') => `<use href="#wm" fill="${fill}" ${extra}/>`;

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
<linearGradient id="rain" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140904" stop-opacity="0"/><stop offset=".75" stop-color="#2a1206"/><stop offset=".96" stop-color="#6a2a08"/><stop offset="1" stop-color="${C.o}"/></linearGradient>
<radialGradient id="hole" cx=".5" cy=".5" r=".6"><stop offset=".22" stop-color="#000"/><stop offset=".72" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff"/></radialGradient>
<mask id="rm"><rect width="${W}" height="${H}" fill="url(#hole)"/></mask>
<radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${C.o}" stop-opacity=".2"/><stop offset="1" stop-color="${C.o}" stop-opacity="0"/></radialGradient>
<linearGradient id="sl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.cream}" stop-opacity="0"/><stop offset="1" stop-color="${C.cream}" stop-opacity=".14"/></linearGradient>
<filter id="blur" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
<clipPath id="band1"><rect x="0" y="${wy - 96}" width="${W}" height="30"/></clipPath>
<clipPath id="band2"><rect x="0" y="${wy - 44}" width="${W}" height="22"/></clipPath>
<clipPath id="wc"><path d="${STATUS_PATH}"/></clipPath>
<linearGradient id="wg" x1="${STATUS_BOX.left}" x2="${STATUS_BOX.right}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${C.y}"/><stop offset=".5" stop-color="${C.o}"/><stop offset="1" stop-color="${C.r}"/></linearGradient>
<clipPath id="frame"><rect x="19" y="19" width="${W - 38}" height="${H - 38}"/></clipPath>
${strips}
${digits}
</defs>
<rect width="${W}" height="${H}" fill="${C.bg}"/>
<g mask="url(#rm)" clip-path="url(#frame)">${cols}</g>
<ellipse class="glow" cx="640" cy="${wy - 50}" rx="520" ry="200" fill="url(#halo)"/>
<rect x="18.5" y="18.5" width="${W - 37}" height="${H - 37}" fill="none" stroke="${C.line}"/>
${brackets(18, 18, W - 36, H - 36)}
<g font-size="12" letter-spacing="1.5" fill="${C.mid}">
<rect x="44" y="37" width="7" height="7" fill="${overall.c}" class="live"/><rect x="44" y="37" width="7" height="7" fill="${overall.c}"/>
<text x="60" y="45">live / vanniworks.com</text>
<text x="${W - 44}" y="45" text-anchor="end">[ uptime monitor ]</text>
</g>
<text x="640" y="${wy - 132}" text-anchor="middle" font-size="15" letter-spacing="9" fill="${C.o}">VANNIWORKS /</text>
<g class="flk">${wordText('url(#wg)')}</g>
<g clip-path="url(#wc)" fill="${C.cream}">${flash.join('')}</g>
<g clip-path="url(#band1)"><g class="g1">${wordText(C.cream)}</g></g>
<g clip-path="url(#band2)"><g class="g2">${wordText(C.r)}</g></g>
<text x="640" y="${wy + 36}" text-anchor="middle" font-size="13" letter-spacing="4" fill="${overall.c}">[ ${esc(overall.label.toUpperCase())} ]</text>
${pings}
<path d="${d}" fill="none" stroke="${C.line}" stroke-width="2" stroke-linejoin="round"/>
<path d="${d}" pathLength="1000" fill="none" stroke="url(#fire)" stroke-width="6" stroke-dasharray="${DASH} ${1000 - DASH}" class="beat" filter="url(#blur)" opacity=".7"/>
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
<linearGradient id="edge" x1="0" x2="1"><stop offset="0" stop-color="#000"/><stop offset=".06" stop-color="#fff"/><stop offset=".94" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
<mask id="foot"><rect x="40" y="${H - FOOT}" width="${W - 80}" height="${FOOT - 20}" fill="url(#edge)"/></mask>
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
<g mask="url(#foot)"><g class="tk">${Array.from({ length: copies }, (_, k) => tick(r2(40 + k * runW))).join('')}</g></g>
</svg>
`;
}

await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/hero.svg`, hero());
await writeFile(`${OUT}/monitors.svg`, monitors());
console.log(`readme panels drawn for ${sites.length} sites (${overall.label})`);
