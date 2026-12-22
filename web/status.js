// The status page, brought to life. Without WebGL or data, or with reduced motion, the plain cards stay.
const DATA = 'https://raw.githubusercontent.com/vanniworks/status/master/.github/readme/data.json';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const found = (s) => new Promise((ok) => { const n = $(s); if (n) return ok(n); const o = new MutationObserver(() => { const n = $(s); if (n) { o.disconnect(); ok(n); } }); o.observe(document.documentElement, { childList: true, subtree: true }); });
const when = (at) => new Date(at).toLocaleDateString('en', { day: 'numeric', month: 'long' });
const ago = (at) => { const h = Math.round((Date.now() - new Date(at)) / 36e5); return h < 1 ? 'just now' : h < 36 ? `${h} hour${h > 1 ? 's' : ''} ago` : `${Math.round(h / 24)} days ago`; };
const pct = (s) => String(s).replace('.00', '');

// blocks of clay and bone, thrown from a point
function burst(x, y, n = 26) {
  if (calm) return;
  for (let i = 0; i < n; i++) {
    const b = document.createElement('i'), a = Math.random() * 6.283, d = 90 + Math.random() * 260, s = 8 + Math.random() * 20; b.className = 'v-block';
    b.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${s}px;background:${['#f1eadf', '#e0775c', '#bc442d', '#a9b0b3'][i % 4]}`; document.body.append(b);
    b.animate([{ transform: 'translate(-50%,-50%) scale(.2)' }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d - 120}px) rotate(${a * 60}deg) scale(1)`, opacity: 1, offset: 0.55, easing: 'cubic-bezier(.5,0,1,.6)' }, { transform: `translate(${Math.cos(a) * d * 1.25}px,${Math.sin(a) * d + 420}px) rotate(${a * 160}deg) scale(.8)`, opacity: 0 }], { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => b.remove();
  }
}

// the verdict: a heartbeat runs through it, faster under the pointer
function verdict() {
  const bar = $('main > article'); if (!bar || bar.dataset.v) return; bar.dataset.v = 1;
  const beat = (x) => `L${x} 40l14 0l10 -9l10 9l12 0l7 10l11 -44l13 64l9 -30l12 0l13 -10l13 10`; let d = 'M0 40'; for (let x = 60; x < 1000; x += 235) d += beat(x); d += 'L1000 40';
  bar.append(el(`<svg class="v-beat" viewBox="0 0 1000 80" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/><path pathLength="1000" d="${d}"/></svg>`));
  const run = calm ? null : bar.lastChild.lastChild.animate([{ strokeDashoffset: 1140 }, { strokeDashoffset: 140 }], { duration: 4200, iterations: Infinity });
  bar.addEventListener('pointerenter', () => run?.updatePlaybackRate(3)); bar.addEventListener('pointerleave', () => run?.updatePlaybackRate(1));
  bar.addEventListener('pointermove', (e) => { const b = bar.getBoundingClientRect(); bar.style.setProperty('--x', e.clientX - b.left + 'px'); bar.style.setProperty('--y', e.clientY - b.top + 'px'); });
  bar.addEventListener('click', (e) => burst(e.clientX, e.clientY));
}

function build(sites) {
  const n = sites.length;
  return el(`<section class="v-lake" style="--n:${n}" aria-label="Live status"><div class="v-stage"><canvas></canvas><div class="v-shade"></div>
    <div class="v-in">
      <div class="v-range" role="group" aria-label="Period">${[['Day', '24h', 1.1], ['Week', '7d', 7.1], ['Month', '30d', 1e4]].map(([k, l, d], i) => `<button type="button" data-k="${k}" data-d="${d}" aria-pressed="${i === 2}">${l}</button>`).join('')}</div>
      <div class="v-sites">${sites.map((s, i) => `<div class="v-site${i ? '' : ' is-on'}"><h2><a target="_self" href="/status/history/${esc(s.slug)}"><span>${esc(s.name).split(' ').map((w) => `<b><i>${w}</i></b>`).join(' ')}</span></a></h2>
        <p class="v-state"><b><i>${s.up ? 'Up' : 'Down'}, last measured ${ago(s.checks.at(-1).at)}</i></b></p>
        <dl><div><dt>average answer</dt><dd><span data-n="time"></span> ms</dd></div><div><dt>uptime</dt><dd data-n="uptime"></dd></div></dl>
        <p class="v-go"><a target="_self" href="/status/history/${esc(s.slug)}"><span>History</span></a><a href="${esc(s.url)}" target="_blank" rel="noopener"><span>${esc(s.url.replace(/^https?:\/\//, ''))}</span></a></p></div>`).join('')}</div>
      <div class="v-nav">${sites.map((s, i) => `<button type="button" data-i="${i}"><i></i>${esc(s.name)}</button>`).join('')}</div>
    </div><div class="v-tag" aria-hidden="true"><p></p></div></div></section>`);
}

async function start() {
  const cards = await found('.live-status article').then((n) => n.parentElement); verdict();
  new MutationObserver(verdict).observe($('main'), { childList: true }); // the page draws the verdict again when its data lands
  if (calm || !document.createElement('canvas').getContext('webgl2')) return;
  let sites; try { sites = (await (await fetch(window.__statusData || DATA, { cache: 'no-cache' })).json()).sites.filter((s) => s.checks.length > 1); } catch { return; } if (!sites.length) return;
  const honest = () => { const v = $('main > article'); if (v && v.classList.contains('up') !== sites.every((s) => s.up)) v.classList.toggle('up'); }; honest(); new MutationObserver(honest).observe($('main'), { childList: true }); // the verdict follows the sites, whatever the page thinks
  const root = build(sites), stage = $('.v-stage', root), canvas = $('canvas', root), tag = $('.v-tag', root), n = sites.length, S = [...root.querySelectorAll('.v-site')], N = [...root.querySelectorAll('.v-nav button')], B = [...root.querySelectorAll('.v-range button')];
  const bar = cards.previousElementSibling; let L, period = 'Month', on = 0;
  const { lake } = await import('./lake.js');
  bar.before(root); try { L = lake({ canvas, sites, onHover: label, onReady: () => root.classList.add('is-ready') }); } catch (e) { root.remove(); return; }
  document.documentElement.classList.add('has-lake'); window.__lake = L;

  let shown = null, tagW = 0;
  function label(h) {
    tag.classList.toggle('is-on', !!h); if (!h) return;
    if (shown !== h.check) { shown = h.check; tag.firstChild.innerHTML = `<b>${h.check.ms} ms</b> ${h.last ? 'latest check' : when(h.check.at)}`; tagW = tag.firstChild.offsetWidth; }
    tag.classList.toggle('is-left', h.x + tagW > stage.clientWidth - 14);
    tag.style.transform = `translate3d(${h.x.toFixed(1)}px,${h.y.toFixed(1)}px,0)`;
  }
  // numbers roll to the chosen period
  const show = (i, from) => { const s = sites[i], t = $('[data-n=time]', S[i]), to = s['time' + period], a = from ?? (+t.textContent || 0), t0 = performance.now(); $('[data-n=uptime]', S[i]).textContent = pct(s['uptime' + period]);
    const f = (now) => { const k = Math.min(1, (now - t0) / 700); t.textContent = Math.round(a + (to - a) * (1 - Math.pow(1 - k, 4))); if (k < 1) requestAnimationFrame(f); }; f(t0); };
  sites.forEach((_, i) => show(i));
  B.forEach((b) => b.addEventListener('click', () => { period = b.dataset.k; B.forEach((q) => q.setAttribute('aria-pressed', q === b)); L.range(+b.dataset.d); sites.forEach((_, i) => show(i)); }));

  let top = 0, span = 1; const measure = () => { L.size(); top = root.getBoundingClientRect().top + scrollY; span = root.offsetHeight - stage.offsetHeight; scroll(); };
  const scroll = () => {
    const u = ((scrollY - top) / span) * n; L.go(Math.max(-0.95, Math.min(n - 0.001, u))); const i = Math.max(0, Math.min(n - 1, Math.floor(u)));
    N.forEach((b, k) => b.style.setProperty('--p', Math.max(0, Math.min(1, u - k)).toFixed(3)));
    if (i !== on) { S[on].classList.remove('is-on'); S[i].classList.add('is-on'); on = i; show(i, 0); } N.forEach((b, k) => b.toggleAttribute('aria-current', k === i));
  };
  N.forEach((b, i) => b.addEventListener('click', () => scrollTo({ top: top + (span * (i + 0.5)) / n, behavior: 'smooth' })));
  addEventListener('scroll', scroll, { passive: true }); new ResizeObserver(measure).observe(stage); new ResizeObserver(measure).observe($('main')); measure();
  let near = false; const run = () => (near && !document.hidden ? L.wake() : L.sleep());
  new IntersectionObserver(([e]) => { near = e.isIntersecting; run(); }, { rootMargin: '20% 0px' }).observe(stage); document.addEventListener('visibilitychange', run);

  let x = 0, y = 0;
  canvas.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && L.over(e)); canvas.addEventListener('pointerleave', () => L.leave());
  canvas.addEventListener('pointerdown', (e) => { x = e.clientX; y = e.clientY; }); canvas.addEventListener('click', (e) => Math.hypot(e.clientX - x, e.clientY - y) < 8 && L.tap(e));
  // what sleeps under the lake
  const summon = () => { const b = stage.getBoundingClientRect(); if (Math.abs(b.top) < 2) return L.logo(); scrollTo({ top: top + span * 0.5 / n, behavior: 'smooth' }); setTimeout(L.logo, 1100); };
  let word = ''; addEventListener('keydown', (e) => { word = (word + e.key.toLowerCase()).slice(-5); if (word === 'vanni') summon(); });
  let taps = 0, last = 0; $('.v-mark')?.addEventListener('click', () => { const t = Date.now(); taps = t - last < 700 ? taps + 1 : 1; last = t; if (taps === 3) { taps = 0; summon(); } });
}

(async () => {
  const bar = await found('#sapper nav .container'); if (!$('.v-mark')) bar.prepend(el('<button class="v-mark" type="button" aria-label="vanniworks"></button>')); start();
})();
