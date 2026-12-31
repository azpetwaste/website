"""The crew app when the scooper comes back from Google Maps (audit, Dec 30, 2026; Juan: "a little buggy").

    npm run build && CHROME=/path/to/chrome python3 build/return.test.py

It starts build/serve.mjs itself. No keys and no database: the server is a small fake in this file. The page asks for
the route and marks the yard as reached in the same second, and the answers can land in the wrong order. The screen must
not jump back. Answers are held in the page (HOLD), so the server reads its state when the ask is sent, as in real life.
"""
import datetime
import json
import os
import subprocess
import sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('PORT', '8794'))
BASE = 'http://127.0.0.1:%d' % PORT
srv = subprocess.Popen(['node', os.path.join(ROOT, 'build/serve.mjs')], env=dict(os.environ, PORT=str(PORT)), stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
srv.stdout.readline()
passed = failed = 0
DAY = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=7)).strftime('%Y-%m-%d')
PIN = {'latitude': 33.4373, 'longitude': -112.5570, 'accuracy': 8}
AWAY = {'latitude': 33.6, 'longitude': -112.2, 'accuracy': 8}
W = {}


def ok(label, cond, extra=None):
    global passed, failed
    if cond:
        passed += 1
    else:
        failed += 1
    print(('  ok   ' if cond else '  FAIL ') + label + ('  ' + json.dumps(extra)[:300] if extra is not None else ''))


def fresh(first='on_the_way'):
    W['stops'] = [{'id': i + 1, 'position': i + 1, 'status': first if i == 0 else 'scheduled', 'code': 'AAAAA%d' % i, 'photo_path': None, 'no_photo': False, 'note': None,
                   'customer': {'id': 'c%d' % i, 'name': 'Test Yard %d' % (i + 1), 'phone': '6235550100', 'address': '%d W Main St' % (100 + i), 'zip': '85326', 'dogs': 2,
                                'gate_code': '1234', 'lat': PIN['latitude'] if i == 0 else 33.5, 'lng': PIN['longitude'] if i == 0 else -112.4, 'texts_visit': True, 'skip_spray': False}} for i in range(2)]
    W['got'] = []
    W['refuse'] = None
    W['times'], W['told'], W['from'] = {}, {}, {}


def today():
    return {'day': DAY, 'dayName': 'Today', 'route': {'id': 1, 'status': 'live', 'day': DAY}, 'stops': W['stops'], 'texts': [], 'times': W['times'], 'told': W['told'], 'from': W['from'], 'me': {'name': 'Juan', 'role': 'scooper'}}


def answer(route):
    req = route.request
    kind = req.url.split('?')[0].rsplit('/api/', 1)[1]
    b = json.loads(req.post_data or '{}') if req.method == 'POST' else {}
    W['got'].append(dict(b, kind=kind))
    j = lambda code, body: route.fulfill(status=code, content_type='application/json', body=json.dumps(body))
    if kind == 'staff/me':
        return j(200, {'staff': {'id': 'me', 'name': 'Juan', 'role': 'scooper'}})
    if kind == 'staff/refresh':
        return j(200, {'session': {'access_token': 'x2', 'refresh_token': 'y2', 'expires_at': 9999999999}})
    if kind in ('crew/ping', 'log'):
        return j(200, {'ok': True})
    if kind == 'crew/drive':
        return j(200, {'miles': 3, 'minutes': 9})
    st = next((x for x in W['stops'] if str(x['id']) == str(b.get('stopId'))), None)
    if kind == W['refuse']:
        st['status'] = 'cant'  # the office marked it in the meantime
        return j(400, {'error': 'That yard is closed.'})
    if kind == 'crew/onway' and st['status'] == 'scheduled':
        st['status'] = 'on_the_way'
    if kind == 'crew/arrive':
        st['status'] = 'here'
    return j(200, today())


# HOLD: { 'crew/today': [before, after] } holds the ask before it leaves, or the answer on its way back, in ms.
# HIDE / SHOW: the phone switches to the map and back.
INIT = """
window.HOLD = {};
const real = window.fetch;
window.fetch = async (u, o) => {
  const k = String(u).split('/api/')[1], h = window.HOLD[k] || [0, 0];
  if (h[0]) await new Promise(r => setTimeout(r, h[0]));
  const r = await real(u, o);
  if (h[1]) await new Promise(x => setTimeout(x, h[1]));
  return r;
};
let vis = 'visible';
Object.defineProperty(document, 'visibilityState', { get: () => vis });
window.VIS = (v) => { vis = v; document.dispatchEvent(new Event('visibilitychange')); };
// The phone's GPS: it sends nothing while the map is on screen, as on a real phone.
window.SPOT = null; window.GPS_OFF = false;
const gone = new Set(); let wid = 0;
const give = (yes, no) => window.GPS_OFF ? no && no({ code: 1 }) : vis === 'visible' && window.SPOT && yes({ coords: window.SPOT, timestamp: Date.now() });
Object.defineProperty(navigator, 'geolocation', { value: {
  watchPosition: (yes, no) => { const id = ++wid; const t = () => { if (gone.has(id)) return; give(yes, no); setTimeout(t, 400); }; setTimeout(t, 40); return id; },
  clearWatch: (id) => gone.add(id),
  getCurrentPosition: (yes, no) => setTimeout(() => give(yes, no), 60) } });
"""
SCREEN = "() => document.querySelector('[data-ck]') ? 'yard' : document.querySelector('[data-a=\"arrive\"]') ? 'drive' : 'other'"


def open_page(browser, geo=True, left=3600, where=None):
    ctx = browser.new_context(viewport={'width': 375, 'height': 812})
    page = ctx.new_page()
    page.on('pageerror', lambda e: ok('no crash', False, str(e)[:200]))
    page.add_init_script(INIT + 'window.SPOT = %s; window.GPS_OFF = %s;' % (json.dumps(where or AWAY), 'false' if geo else 'true'))
    ctx.route('**/api/**', answer)
    page.goto(BASE + '/crew/')
    page.wait_for_selector('input[type="email"]')  # signed out for sure: this page must not act on what the test saves next
    page.evaluate("(l) => { localStorage.setItem('apw.staff', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Math.floor(Date.now() / 1000) + l, role: 'scooper', name: 'Juan' })); localStorage.setItem('apw_newapp_dec30', '1'); }", left)
    return ctx, page


def watch(page, ms):
    seen = []
    for _ in range(ms // 60):
        s = page.evaluate(SCREEN)
        if not seen or seen[-1] != s:
            seen.append(s)
        page.wait_for_timeout(60)
    return seen


def count(kind):
    return len([g for g in W['got'] if g['kind'] == kind])


try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])

        for title, hold in [
            ('\nBack at the yard, the older route answer lands last', {'crew/today': [0, 1500]}),
            ('\nThe route was read before the arrival was saved, and lands after it', {'crew/today': [150, 1500], 'crew/arrive': [500, 0]}),
        ]:
            print(title)
            fresh()
            ctx, page = open_page(browser)
            page.goto(BASE + '/crew/')
            page.wait_for_selector('[data-a="arrive"]')
            page.evaluate("VIS('hidden')")
            W['got'] = []
            page.evaluate("([h, pin]) => { window.HOLD = h; window.SPOT = pin; VIS('visible'); }", [hold, PIN])
            seen = watch(page, 4000)
            ok('the screen goes from the drive to the yard once and stays', seen in (['drive', 'yard'], ['yard']), seen)
            ok('the yard is marked as reached one time', count('crew/arrive') == 1, count('crew/arrive'))
            ctx.close()

        print('\nThe server says no to a tap: the screen shows the route as it is now')
        fresh('scheduled')
        W['stops'][0]['status'] = 'on_the_way'
        ctx, page = open_page(browser)
        page.goto(BASE + '/crew/')
        page.wait_for_selector('[data-a="arrive"]')
        W['refuse'] = 'crew/arrive'
        page.click('[data-a="arrive"]')
        page.wait_for_timeout(700)
        ok('it moves on to the next yard', '101 W Main St' in page.inner_text('.rscreen'), page.inner_text('.rscreen')[:120])
        ctx.close()

        print('\nThe sign in pass is renewed early, one time, and never in front of Navigate')
        fresh('scheduled')
        ctx, page = open_page(browser, left=300)
        page.goto(BASE + '/crew/')
        page.wait_for_selector('[data-nav]')
        page.wait_for_timeout(600)
        ok('asks at the same moment share one renewal', count('staff/refresh') == 1, count('staff/refresh'))
        page.evaluate("() => { const s = JSON.parse(localStorage.getItem('apw.staff')); s.expires_at = Math.floor(Date.now() / 1000) + 120; localStorage.setItem('apw.staff', JSON.stringify(s)); }")
        W['got'] = []
        page.evaluate("() => { const a = document.querySelector('[data-nav]'); a.removeAttribute('target'); a.addEventListener('click', e => e.preventDefault()); a.click(); }")
        page.wait_for_timeout(500)
        ks = [g['kind'] for g in W['got'] if g['kind'] in ('staff/refresh', 'crew/onway')]
        ok('Navigate with 2 minutes left on the pass goes right out', ks[:1] == ['crew/onway'], ks)
        ctx.close()

        print('\nA Navigate tap that never got out, found when he is at the yard')
        fresh('scheduled')
        ctx, page = open_page(browser, where=PIN)
        tapped = page.evaluate("(d) => { const at = Date.now() - 4 * 60e3; localStorage.setItem('apw_nav_wait', JSON.stringify({ sid: 1, day: d, at })); return new Date(at).toISOString(); }", DAY)
        page.goto(BASE + '/crew/')
        page.wait_for_selector('[data-ck]', timeout=9000)
        go = [g for g in W['got'] if g['kind'] == 'crew/onway']
        ok('it goes with the time he tapped it', len(go) == 1 and go[0].get('at') == tapped, go)
        ok('and says the truck is there, so no late "on our way" text goes', bool(go) and go[0].get('there') is True, go)
        ctx.close()
        fresh('scheduled')
        ctx, page = open_page(browser)
        page.evaluate("(d) => localStorage.setItem('apw_nav_wait', JSON.stringify({ sid: 1, day: d, at: Date.now() - 4 * 60e3 }))", DAY)
        page.goto(BASE + '/crew/')
        page.wait_for_selector('[data-a="arrive"]')
        page.wait_for_timeout(1200)
        go = [g for g in W['got'] if g['kind'] == 'crew/onway']
        ok('still far away: the text can go', len(go) == 1 and not go[0].get('there'), go)
        ctx.close()

        print('\nThe spot of the truck')
        fresh()
        ctx, page = open_page(browser, geo=False)
        page.goto(BASE + '/crew/')
        page.wait_for_selector('.strip.bad')
        ok('location off: the app says so', 'Location is off' in page.inner_text('.strip.bad'), page.inner_text('.strip.bad'))
        ctx.close()
        fresh()
        ctx, page = open_page(browser)
        page.goto(BASE + '/crew/')
        page.wait_for_selector('[data-a="arrive"]')
        page.wait_for_timeout(600)
        W['got'] = []
        page.evaluate("VIS('hidden')")
        page.wait_for_timeout(300)
        ok('a spot sent a moment ago is not sent again as the map opens', count('crew/ping') == 0, count('crew/ping'))
        ok('no location line when it works', page.query_selector('.strip.bad') is None)
        ctx.close()

        print('\nA yard long before the time we promised')
        az = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=7)
        now = az.hour * 60 + az.minute
        for say, start, early in [('two hours early: call first', now + 120, True), ('20 minutes early is fine', now + 20, False), ('inside the time', now - 60, False)]:
            fresh('scheduled')
            W['times'], W['told'], W['from'] = {'1': '13:00'}, {'1': '1 PM to 4 PM'}, {'1': start}
            ctx, page = open_page(browser)
            page.goto(BASE + '/crew/')
            page.wait_for_selector('[data-nav]')
            txt = page.inner_text('#early') if page.query_selector('#early') else ''
            ok(say, (txt.startswith('You are early. We told') and '1 PM to 4 PM. Call first' in txt) if early else not txt, txt)
            ctx.close()
        fresh('on_the_way')
        W['times'], W['told'], W['from'] = {'1': '13:00'}, {'1': '1 PM to 4 PM'}, {'1': now + 120}
        ctx, page = open_page(browser)
        page.goto(BASE + '/crew/')
        page.wait_for_selector('[data-a="arrive"]')
        ok('already on the way: no such line', page.query_selector('#early') is None)
        ctx.close()
        browser.close()
finally:
    srv.terminate()

print('\n%d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
