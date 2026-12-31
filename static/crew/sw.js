// The crew app opens with no signal (Dec 15, 2026). A phone can reload the page when the scooper comes back from Google
// Maps, and with no signal that used to be a blank "cannot open the page". This keeps one copy of the crew page: it is
// always fetched fresh when there is signal, and the kept copy is used only when the fetch fails or hangs for 10
// seconds. Every other page goes to the network as before.
// To take it off the phones: delete this file. The next check finds no file and the browser removes the worker.
var KEEP = 'apw-crew-page-v2', OLD = 'apw-crew-page-v1', healed = 0;
self.addEventListener('install', function () { self.skipWaiting(); });
// The copy is kept as soon as the worker starts, so even the first open of the day can be reloaded with no signal
// (before, it was kept only on the next open, and a phone that lost signal before that had no copy).
// The copy from the worker before this one stays until the new copy is in.
self.addEventListener('activate', function (e) {
  e.waitUntil(Promise.all([self.clients.claim(), fetch('/crew/', { cache: 'no-cache' }).then(function (res) {
    if (res.ok) return caches.open(KEEP).then(function (c) { return c.put('/crew/', res); }).then(function () { return caches.delete(OLD); });
  }).catch(function () { })]));
});
function copyIn(name) { return caches.open(name).then(function (c) { return c.match('/crew/'); }); }
function kept() { return copyIn(KEEP).then(function (m) { return m || copyIn(OLD); }); }
// A phone that brings a closed app back asks for the page "from memory if you can", and got the page of days ago with
// good signal (Dec 30, 2026). So the page is always asked for as new, however the phone asks.
function fresh(r) { try { return fetch(new Request(r, { cache: 'no-cache' })); } catch (e) { return fetch(r); } }
// A page from before Dec 30, 2026 cannot update itself. It is known by its calls: they carry no version. It is moved to
// the new page from here, and only on the call the open Schedule makes by itself every 30 seconds: then the app is on
// the screen and no customer, box or yard is open, so nothing can be lost. Newer pages look after themselves.
function heal(e, u) {
  if (u.pathname !== '/api/office/day' || u.searchParams.has('build') || e.request.headers.get('x-apw-app') || !e.clientId) return;
  e.waitUntil(copyIn(KEEP).then(function (m) { return m && self.clients.get(e.clientId); }).then(function (c) {
    if (!c || Date.now() - healed < 600000) return; // no new copy yet: the next call, 30 seconds later, tries again
    healed = Date.now();
    return c.navigate('/crew/');
  }).catch(function () { }));
}
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin) return;
  if (r.mode !== 'navigate') return heal(e, u);
  if (!/^\/crew\/?$/.test(u.pathname)) return;
  var net = fresh(r).then(function (res) {
    if (res.ok) { var copy = res.clone(); caches.open(KEEP).then(function (c) { return c.put('/crew/', copy); }); }
    return res;
  });
  var slow = new Promise(function (ok) { setTimeout(ok, 10000); }).then(kept).then(function (m) { return m || net; });
  e.respondWith(Promise.race([net, slow]).catch(function () { return kept().then(function (m) { return m || Response.error(); }); }));
});
