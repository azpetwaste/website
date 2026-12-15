// The crew app opens with no signal (Dec 15, 2026). A phone can reload the page when the scooper comes back from Google
// Maps, and with no signal that used to be a blank "cannot open the page". This keeps one copy of the crew page: it is
// always fetched fresh when there is signal, and the kept copy is used only when the fetch fails or hangs for 10
// seconds. Nothing else is touched: every /api/ call and every other page goes to the network as before.
// To take it off the phones: delete this file. The next check finds no file and the browser removes the worker.
var KEEP = 'apw-crew-page-v1';
self.addEventListener('install', function () { self.skipWaiting(); });
// The copy is kept as soon as the worker starts, so even the first open of the day can be reloaded with no signal
// (before, it was kept only on the next open, and a phone that lost signal before that had no copy).
self.addEventListener('activate', function (e) {
  e.waitUntil(Promise.all([self.clients.claim(), caches.open(KEEP).then(function (c) { return c.add('/crew/'); }).catch(function () { })]));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || r.mode !== 'navigate' || u.origin !== self.location.origin || !/^\/crew\/?$/.test(u.pathname)) return;
  var kept = function () { return caches.open(KEEP).then(function (c) { return c.match('/crew/'); }); };
  var net = fetch(r).then(function (res) {
    if (res.ok) { var copy = res.clone(); caches.open(KEEP).then(function (c) { return c.put('/crew/', copy); }); }
    return res;
  });
  var slow = new Promise(function (ok) { setTimeout(ok, 10000); }).then(kept).then(function (m) { return m || net; });
  e.respondWith(Promise.race([net, slow]).catch(function () { return kept().then(function (m) { return m || Response.error(); }); }));
});
