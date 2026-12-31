"""An open crew app gets the new version on its own (Dec 30, 2026).

    npm run build && CHROME=/path/to/chrome python3 build/update.test.py

Joe sent a recording of a phone that still ran the page it had opened that morning, 11 hours after the new one was live.
No keys and no database: this file is the web server. It hands out dist/crew, and "a release" is the same page with
another version in it. PORT= picks the port.
"""
import datetime
import http.server
import json
import os
import re
import sys
import threading
import urllib.parse
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('PORT', '8796'))
BASE = 'http://127.0.0.1:%d' % PORT
DAY = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=7)).strftime('%Y-%m-%d')
PAGE = open(os.path.join(ROOT, 'dist/crew/index.html'), encoding='utf8').read()
WORKER = open(os.path.join(ROOT, 'dist/crew/sw.js'), encoding='utf8').read()
BUILT = json.load(open(os.path.join(ROOT, 'dist/crew/version.json')))['v']
CSP = next(l.split(': ', 1)[1].strip() for l in open(os.path.join(ROOT, 'dist/_headers'), encoding='utf8') if 'Content-Security-Policy: default-src' in l)
passed = failed = 0
problems = []
# A page from before that day, cut down to what matters: the old worker, and the Schedule asking every so often with no version.
OLD_PAGE = """<!doctype html><title>old</title><p id="old">Old page</p><script>
navigator.serviceWorker.register('/crew/sw.js', { scope: '/crew/' });
window.look = function (q) { return fetch('/api/office/day?' + q).then(function (r) { return r.status; }); };
</script>"""
OLD_WORKER = """self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) { e.waitUntil(Promise.all([self.clients.claim(), caches.open('apw-crew-page-v1').then(function (c) { return c.add('/crew/'); })])); });
self.addEventListener('fetch', function (e) { if (e.request.mode === 'navigate') e.respondWith(fetch(e.request)); });"""
W = {'page': 'new', 'v': BUILT, 'told': None, 'yard': 'scheduled', 'live': False, 'pages': 0, 'asks': [], 'posts': 0}


def ok(label, cond, extra=None):
    global passed, failed
    if cond:
        passed += 1
    else:
        failed += 1
    print(('  ok   ' if cond else '  FAIL ') + label + ('  ' + json.dumps(extra)[:300] if extra is not None else ''))


def cust(i):
    return {'id': 'c%d' % i, 'name': 'Test Yard %d' % i, 'phone': '6235550100', 'email': 'a@example.com', 'address': '%d W Main St' % (100 + i), 'zip': '85326', 'dogs': 2, 'status': 'active', 'plan': 'week',
            'service_day': 2, 'service_time': '08:00', 'gate_code': '1234', 'lat': 33.4, 'lng': -112.5, 'texts_visit': True, 'skip_spray': False}


def api(path):
    stop = {'id': 1, 'route_id': 1, 'day': DAY, 'position': 1, 'status': W['yard'], 'code': 'AAAAA1', 'photo_path': None, 'no_photo': False, 'note': None, 'customer': cust(1)}
    route = {'id': 1, 'status': 'live' if W['live'] else 'planned', 'day': DAY, 'staff': {'id': 'me', 'name': 'Juan'}}
    if path == '/api/staff/me':
        return {'staff': {'id': 'me', 'name': 'Juan', 'role': 'owner', 'scoops': W['live']}}
    if path == '/api/crew/today':
        return {'day': DAY, 'dayName': 'Today', 'route': route, 'stops': [stop], 'texts': [], 'times': {}, 'told': {}, 'from': {}, 'me': {'name': 'Juan', 'role': 'owner'}}
    if path == '/api/office/day':
        return {'day': DAY, 'today': DAY, 'cap': 30, 'times': {}, 'told': {}, 'exactOn': True, 'timesOn': True, 'stops': [stop], 'routes': [route], 'pings': {}, 'needDay': [], 'queuedTexts': 0, 'signups': [], 'cleanups': [], 'onceRate': 30}
    if path == '/api/office/customers':
        return {'customers': [cust(1)], 'timesOn': True}
    if path == '/api/office/customer':
        return {'customer': cust(1), 'once': None, 'cardLink': '', 'visits': [], 'texts': [], 'monthly': 8900, 'yard': None, 'twilio': True, 'textsTest': None, 'timesOn': True, 'exactOn': True}
    if path == '/api/office/team':
        return {'team': [{'id': 'me', 'name': 'Juan', 'role': 'owner', 'scoops': True, 'active': True}]}
    return {'ok': True}


class Server(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def send(self, body, kind, more=None):
        data = body.encode()
        self.send_response(200)
        for k, v in dict({'content-type': kind, 'content-length': str(len(data)), 'cache-control': 'no-cache'}, **(more or {})).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path.startswith('/api/'):
            W['asks'].append([path, self.headers.get('x-apw-app')])
            return self.send(json.dumps(api(path)), 'application/json')
        if path == '/crew/sw.js':
            return self.send(OLD_WORKER if W['page'] == 'old' else WORKER, 'text/javascript')
        if path == '/crew/version.json':
            return self.send(json.dumps({'v': W['told'] or W['v']}), 'application/json')
        if path == '/crew/':
            W['pages'] += 1
            if W['page'] == 'old':
                return self.send(OLD_PAGE, 'text/html; charset=utf-8')
            return self.send(PAGE.replace('content="%s"' % BUILT, 'content="%s"' % W['v']), 'text/html; charset=utf-8', {'content-security-policy': CSP})
        return self.send('<!doctype html><title>other</title>', 'text/html')

    def do_POST(self):
        self.rfile.read(int(self.headers.get('content-length') or 0))
        W['posts'] += 1
        self.send('{"ok":true}', 'application/json')


web = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Server)
web.handle_error = lambda *a: None  # a page that loads again hangs up on what it was asking for
threading.Thread(target=web.serve_forever, daemon=True).start()
# The phone puts the app away and brings it back. `mins`: how long it was away. The clock of the page moves with it.
AWAY = """(mins) => { const put = (v) => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
  put('hidden'); const t = Date.now; const skip = mins * 60e3; Date.now = () => t() + skip; put('visible'); }"""


def back(page, mins=1):
    page.evaluate(AWAY, mins)


def version(page):
    return page.evaluate("() => (document.querySelector('meta[name=\"apw-version\"]') || {}).content || 'old'")


def moved(page, to, ms=5000):
    try:
        page.wait_for_function("(v) => (document.querySelector('meta[name=\"apw-version\"]') || {}).content === v && document.querySelector('.hero,.phead,.rscreen')", arg=to, timeout=ms)
        return True
    except Exception:
        return False


def stays(page, v):
    page.wait_for_timeout(900)
    return version(page) == v


def release(v):
    W['v'] = v


try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])

        def phone(ctx=None):
            ctx = ctx or browser.new_context(viewport={'width': 402, 'height': 874}, timezone_id='America/Phoenix')
            ctx.add_init_script("if (location.pathname === '/crew/') localStorage.setItem('apw.staff', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: 9999999999, role: 'owner', name: 'Juan' }))")
            page = ctx.new_page()
            page.on('pageerror', lambda e: problems.append(str(e)[:200]))
            page.on('console', lambda m: problems.append(m.text[:200]) if m.type == 'error' and ('Content Security Policy' in m.text or 'Refused to' in m.text) else None)
            page.on('dialog', lambda d: (problems.append('a dialog opened'), d.dismiss()))
            return page

        print('\nThe build')
        ok('the page carries the version the build wrote', re.search(r'<meta name="apw-version" content="([0-9a-f]{12})">', PAGE).group(1) == BUILT, BUILT)
        ok('the source has no version of its own', 'content="dev"' in open(os.path.join(ROOT, 'static/crew/index.html'), encoding='utf8').read())

        print('\nThe app comes back on the screen after a release')
        page = phone()
        page.goto(BASE + '/crew/')
        ok('it opens', moved(page, BUILT), version(page))
        ok('every call says which version it is', W['asks'] and all(a[1] == BUILT for a in W['asks']), W['asks'][:4])
        n = W['pages']
        page.wait_for_timeout(3500)
        back(page, 1)
        ok('nothing new: it does not load again', stays(page, BUILT) and W['pages'] <= n + 1, [n, W['pages']])
        page.evaluate("() => { document.querySelector('[data-tab=\"customers\"]').click(); }")
        page.wait_for_selector('[data-cust="c1"]')
        release('2222aaaa2222')
        back(page, 3)
        ok('a new version is out: it is there when the app comes back', moved(page, '2222aaaa2222'), version(page))
        ok('on the same tab, still signed in', page.query_selector('[data-cust="c1"]') is not None or page.wait_for_selector('[data-cust="c1"]', timeout=3000) is not None)

        print('\nNothing is lost: it waits while something is open')
        release('3333aaaa3333')
        page.click('[data-cust="c1"]')
        page.wait_for_selector('.drawer')
        back(page, 3)
        ok('a customer card is open and the app was away for 3 minutes: it waits', stays(page, '2222aaaa2222'))
        page.click('.drawer [data-c="yard"]')
        page.fill('.sheet [data-k2="gate_code"]', '9999')
        back(page, 30)
        ok('a change that is not saved: it waits, also after 30 minutes', stays(page, '2222aaaa2222') and page.input_value('.sheet [data-k2="gate_code"]') == '9999')
        page.click('.sheet #fn')
        page.wait_for_selector('.sheet', state='detached')
        back(page, 30)
        ok('the card with nothing changed, after 30 minutes away: the new one opens', moved(page, '3333aaaa3333'), version(page))
        page.wait_for_selector('#q')
        release('4444aaaa4444')
        page.evaluate("() => { document.querySelector('#q').value = 'Dan'; }")
        back(page, 30)
        ok('words in a box: it waits', stays(page, '3333aaaa3333'))
        page.evaluate("() => { document.querySelector('#q').value = ''; const f = document.createElement('input'); f.type = 'file'; f.hidden = true; f.id = 'pick'; document.body.appendChild(f); f.addEventListener('click', (e) => e.preventDefault()); f.click(); }")
        back(page, 1)
        ok('the camera or the photo picker was opened: it waits for the photo', stays(page, '3333aaaa3333'))
        page.evaluate("() => { document.querySelector('#pick').dispatchEvent(new Event('change', { bubbles: true })); }")
        back(page, 1)
        ok('the photo is in: the new one opens', moved(page, '4444aaaa4444'), version(page))

        print('\nOn a route')
        W['live'] = True
        W['yard'] = 'on_the_way'
        page.evaluate("() => { history.replaceState(null, ''); }")
        page.goto(BASE + '/crew/')
        page.wait_for_selector('.rscreen')  # a yard is waiting, so the app opens on it
        release('5555aaaa5555')
        back(page, 12)
        ok('driving to a yard, back from the map: it waits', stays(page, '4444aaaa4444'))
        W['yard'] = 'scheduled'
        page.reload()
        try:
            page.wait_for_selector('[data-a="cant"]', timeout=5000)
        except Exception:
            pass
        ok('the phone loaded the page again on My route: the yard is there, not only "Loading"', page.query_selector('[data-a="cant"]') is not None, page.inner_text('#app')[:80])
        page.click('[data-a="cant"]')
        page.wait_for_selector('#cn')
        release('5656aaaa5656')
        back(page, 12)
        ok('he is saying why he cannot do a yard: it waits', stays(page, '5555aaaa5555'))
        W['yard'] = 'done'
        page.click('[data-a="cantx"]')
        back(page, 1)
        page.wait_for_timeout(600)
        back(page, 1)
        ok('the yard is done: the new one opens', moved(page, '5656aaaa5656'), version(page))
        W['yard'] = 'scheduled'
        page.click('#bk')
        page.wait_for_selector('.hero')
        release('5757aaaa5757')
        back(page, 1)
        ok('he looks at the office screens with yards left: the new one opens there, not on the route', moved(page, '5757aaaa5757') and page.wait_for_timeout(900) is None and page.query_selector('.rscreen') is None, version(page))
        W['live'], W['yard'] = False, 'scheduled'

        print('\nNo loop')
        W['told'] = '6666aaaa6666'  # the version file is ahead of the page for a moment, as in the seconds of a release
        n = W['pages']
        for _ in range(4):
            page.wait_for_timeout(500)
            if page.evaluate("() => document.visibilityState") == 'visible':
                back(page, 1)
        page.wait_for_timeout(800)
        ok('the old page comes back once: it tries once, not again and again', W['pages'] - n <= 1, [n, W['pages']])
        W['told'] = None

        print('\nSomebody is using it')
        page = phone()
        release(BUILT)
        page.goto(BASE + '/crew/')
        moved(page, BUILT)
        release('7777aaaa7777')
        page.evaluate("() => { document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); }")
        page.wait_for_timeout(3500)  # the look that every page does 3 seconds after it opens
        ok('a tap a moment ago: the page is not pulled away', version(page) == BUILT)
        back(page, 1)
        ok('it is there the next time the app comes back', moved(page, '7777aaaa7777'), version(page))

        print('\nA page from before Dec 30, 2026, which cannot update itself')
        W['page'] = 'old'
        page = phone()
        page.goto(BASE + '/crew/')
        page.wait_for_selector('#old')
        page.wait_for_function("() => navigator.serviceWorker.controller")
        W['page'] = 'new'
        page.evaluate("() => navigator.serviceWorker.getRegistration('/crew/').then(r => r.update())")  # the phone does this on its own, once a day at the latest
        keep = []
        for _ in range(40):
            keep = page.evaluate("async () => { const m = await caches.match('/crew/', { cacheName: 'apw-crew-page-v2' }); return [!!m && (await m.text()).includes('7777aaaa7777'), (await caches.keys()).includes('apw-crew-page-v1')]; }")
            if keep == [True, False]:
                break
            page.wait_for_timeout(200)
        ok('the new worker keeps the new page and lets go of the old copy', keep == [True, False], keep)
        page.evaluate("() => look('build=1&date=')")
        ok('opening a screen moves nothing', page.wait_for_timeout(700) is None and page.query_selector('#old') is not None)
        page.evaluate("() => { look('date='); }")
        ok('the look the open Schedule does every 30 seconds brings the new page', moved(page, '7777aaaa7777', 8000), version(page))
        n = W['pages']
        page.wait_for_timeout(1500)
        ok('and it stays there', W['pages'] - n <= 1 and version(page) == '7777aaaa7777', [n, W['pages']])

        print('\nThe phone brings a closed app back from its own memory')
        page.goto(BASE + '/other')
        release('8888aaaa8888')
        n = W['pages']
        page.go_back(wait_until='commit')  # Back and a tab that the phone brings back ask for the page "from memory if you can"
        page.wait_for_selector('meta[name="apw-version"]', state='attached')
        ok('it is the new page right away, not the one from memory', version(page) == '8888aaaa8888' and W['pages'] == n + 1, [version(page), W['pages'] - n])
        ok('no script error and nothing blocked', not problems, problems)
        browser.close()
finally:
    web.shutdown()
print('\n%d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
