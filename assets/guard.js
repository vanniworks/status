// GitHub allows 60 anonymous requests an hour, and the page used to give up when they ran out.
// Now answers are kept for a few minutes, and when the limit is hit the last good one is used.
(function () {
  if (/rate-limit-exceeded|\/error$/.test(location.pathname)) return location.replace('/status/');
  var real = window.fetch, FRESH = 5 * 60 * 1000;
  var read = function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  var answer = function (body) { return new Response(body, { status: 200, headers: { 'content-type': 'application/json; charset=utf-8' } }); };
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : input.url || String(input);
    if (url.indexOf('https://api.github.com/') !== 0 || (init && init.method && init.method !== 'GET')) return real.apply(this, arguments);
    var key = 'gh:' + url, kept = read(key);
    if (kept && Date.now() - kept.at < FRESH) return Promise.resolve(answer(kept.body));
    return real.apply(this, arguments).then(function (r) {
      if (r.ok) { r.clone().text().then(function (body) { try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), body: body })); } catch (e) {} }); return r; }
      return r.status === 403 || r.status === 429 ? answer(kept ? kept.body : '[]') : r;
    }, function (e) { if (kept) return answer(kept.body); throw e; });
  };
})();
