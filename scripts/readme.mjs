// Draws the README panels and the data file the status website reads, from Upptime's history.
//   .github/readme/data.json                 every check of every site (the website's lake)
//   .github/readme/status.svg, status-m.svg  the board: one row per site (computer, phone)
//   .github/readme/beat.svg, beat-m.svg      the heartbeat strip above it
// Run from the repo root with the full git history: node scripts/readme.mjs (no deps).
// The board moves once and then rests, so it costs nothing while it is only being read.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';

const OUT = '.github/readme', HI = '#f1eadf', CLAY = '#bc442d', LIT = '#e0775c', INK = '#171412', LINE = '#332d28', WARN = '#ffd0a8', EASE = 'cubic-bezier(.2,.8,.2,1)';
const face = (await Promise.all([450, 620].map(async (w) => `@font-face{font-family:I;font-weight:${w};src:url(data:font/woff2;base64,${(await readFile(`scripts/fonts/inter-${w}.woff2`)).toString('base64')}) format('woff2')}`))).join('');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const text = (s, x, y, size, k = '', end = false, more = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${HI}" class="${k}"${end ? ' text-anchor="end"' : ''} ${more}>${esc(s)}</text>`;
const svg = (w, h, css, body, defs = '', more = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" ${more}><style>${face}text{font-family:I,system-ui,sans-serif;font-weight:450;letter-spacing:-.012em}.b{font-weight:620;letter-spacing:-.035em}.n{font-feature-settings:"tnum"}${css}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style><defs>${defs}</defs>${body}</svg>`;

const history = (slug) => {
  const out = execFileSync('git', ['log', '-p', '--reverse', '--format=@%aI', '--', `history/${slug}.yml`], { encoding: 'utf8', maxBuffer: 1 << 28 }), checks = [];
  for (const part of out.split(/^@/m).slice(1)) { const ms = part.match(/^\+responseTime: (\d+)/m); if (ms) checks.push({ at: (part.match(/^\+lastUpdated: (\S+)/m) || [, part.split('\n')[0]])[1], ms: +ms[1] }); }
  return checks.slice(-30);
};
const summary = JSON.parse(await readFile('history/summary.json', 'utf8'));
const sites = await Promise.all(summary.map(async (s) => {
  const now = ((await readFile(`history/${s.slug}.yml`, 'utf8').catch(() => '')).match(/^status: (.*)$/m) || [, s.status])[1];
  return { name: s.name, url: s.url, slug: s.slug, up: now === 'up', checks: history(s.slug), down: s.dailyMinutesDown || {}, ...Object.fromEntries(['time', 'timeDay', 'timeWeek', 'timeMonth', 'uptime', 'uptimeDay', 'uptimeWeek', 'uptimeMonth'].map((k) => [k, s[k]])) };
}));
const watched = Math.max(1, Math.round((Date.now() - Math.min(...sites.flatMap((s) => s.checks.map((c) => +new Date(c.at))))) / 864e5));

function beat(phone) {
  const w = phone ? 640 : 1280; let d = 'M0 62';
  for (let x = 90; x < w; x += 300) d += `L${x} 62l14 0l10 -10l10 10l12 0l8 12l12 -50l14 74l10 -36l12 0l14 -12l14 12`;
  d += `L${w} 62`;
  return svg(w, 112, '.h{stroke-dasharray:150 850;animation:h 3.6s linear infinite}@keyframes h{from{stroke-dashoffset:1150}to{stroke-dashoffset:150}}', `<path fill="${INK}" d="M0 0H${w}V112H0z"/><path d="${d}" fill="none" stroke="${LINE}" stroke-width="3"/><path class="h" pathLength="1000" d="${d}" fill="none" stroke="${LIT}" stroke-width="4" stroke-linejoin="round"/>`, '', 'preserveAspectRatio="none"');
}

function board(phone) {
  const w = phone ? 640 : 1280, rh = phone ? 196 : 132, z = phone ? 74 : 118, y0 = phone ? 252 : 302, h = y0 + rh * sites.length + (phone ? 24 : 34), down = sites.filter((s) => !s.up);
  let b = `<path fill="${INK}" d="M0 0H${w}V${h}H0z"/><g class="t">${text(down.length ? (down.length === 1 && !phone ? `${down[0].name} is down.` : 'Something is down.') : 'Everything is up.', 40, 40 + z, phone && down.length ? 66 : z, 'b')}</g>`, defs = '';
  [[sites.length, 'sites'], [`${Math.round(sites.reduce((a, s) => a + s.time, 0) / sites.length)} ms`, 'average answer'], [watched, 'days watched']].forEach(([a, q], i) => { const x = 44 + i * (phone ? 190 : 230); b += text(a, x, 40 + z + (phone ? 66 : 70), phone ? 36 : 38, 'b n') + text(q, x, 40 + z + (phone ? 98 : 102), phone ? 23 : 22, '', false, 'opacity=".65"'); });
  sites.forEach((s, i) => {
    const y = y0 + i * rh, hot = s.up ? LIT : WARN, v = s.checks.length > 1 ? s.checks.map((c) => c.ms) : [s.time, s.time], lo = Math.min(...v), hi = Math.max(...v), [sw, sh] = phone ? [552, 54] : [262, 58], [sx, sy] = phone ? [44, y + 122] : [690, y + 38];
    const p = v.map((q, k) => [(sx + (k * sw) / (v.length - 1)).toFixed(1), (sy + sh - ((q - lo) / Math.max(1, hi - lo)) * sh).toFixed(1)]), line = 'M' + p.map((q) => q.join(',')).join(' '), end = p.at(-1);
    defs += `<linearGradient id="a${i}" x1="0" x2="0" y1="0" y2="1"><stop stop-color="${LIT}" stop-opacity=".34"/><stop offset="1" stop-color="${LIT}" stop-opacity="0"/></linearGradient>`;
    let e = `<path fill="${LINE}" d="M44 ${y}H${w - 44}v2H44z"/><path class="p" style="transform-origin:54px ${y + 52}px;animation-delay:${(i * 0.35).toFixed(2)}s" fill="${hot}" d="M45 ${y + 43}h18v18h-18z"/><path fill="${hot}" d="M45 ${y + 43}h18v18h-18z"/>` + text(s.name, 88, y + 65, 38, 'b')
      + `<path fill="url(#a${i})" d="${line} L${sx + sw} ${sy + sh + 14}L${sx} ${sy + sh + 14}z"/><path class="g" style="animation-delay:${(0.2 + i * 0.15).toFixed(2)}s" pathLength="1" d="${line}" fill="none" stroke="${LIT}" stroke-width="3.5" stroke-linejoin="round"/><path fill="${HI}" d="M${end[0] - 6} ${end[1] - 6}h12v12h-12z"/>`;
    const up = s.uptime.replace('.00', '');
    if (phone) e += text(up, w - 44, y + 65, 36, 'b n', true) + text(`${s.time} ms`, w - 172, y + 64, 27, 'n', true, 'opacity=".7"');
    else {
      e += text(s.url.replace(/^https?:\/\//, ''), 88, y + 100, 24, '', false, 'opacity=".6"');
      for (let k = 0; k < 25; k++) { // the last 25 days, today at the end
        const day = new Date(Date.now() - (24 - k) * 864e5).toISOString().slice(0, 10), seen = day >= (s.checks[0]?.at || '').slice(0, 10), bad = s.down[day] > 0;
        e += `<path class="z" style="transform-origin:0 ${y + 92}px;animation-delay:${(i * 0.1 + k * 0.02).toFixed(2)}s" fill="${!seen ? LINE : bad ? WARN : k === 24 ? HI : LIT}" d="M${(392 + k * 10.6).toFixed(1)} ${y + 44}h6.4v48h-6.4z"/>`;
      }
      e += text(`${s.time} ms`, 1100, y + 66, 30, 'n', true, 'opacity=".75"') + text(up, w - 44, y + 66, 38, 'b n', true);
    }
    b += `<g class="r" style="animation-delay:${(0.15 + i * 0.1).toFixed(2)}s">${e}</g>`;
  });
  return svg(w, h, `.t{animation:t 1s ${EASE} both}@keyframes t{from{transform:translateX(-60px);opacity:0}}.p{animation:p 1.4s ease-out 2 both}@keyframes p{from{transform:scale(1);opacity:.7}70%,to{transform:scale(3.4);opacity:0}}.z{animation:z .6s ${EASE} both}@keyframes z{from{transform:scaleY(0)}}.g{stroke-dasharray:1;animation:g 1.8s ${EASE} both}@keyframes g{from{stroke-dashoffset:1}}.r{animation:r 1s ${EASE} both}@keyframes r{from{transform:translateY(24px);opacity:0}}`, b, defs);
}

await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/data.json`, JSON.stringify({ sites }));
for (const p of [false, true]) { await writeFile(`${OUT}/status${p ? '-m' : ''}.svg`, board(p)); await writeFile(`${OUT}/beat${p ? '-m' : ''}.svg`, beat(p)); }
console.log(sites.map((s) => `${s.name}: ${s.checks.length} checks, ${s.up ? 'up' : 'down'}`).join('\n'));
