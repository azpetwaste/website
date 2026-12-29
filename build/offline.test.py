"""Weak signal in the crew app: taps wait on the phone and go in order when signal comes back (Dec 15, 2026).

    npm run build && CHROME=/path/to/chrome python3 build/offline.test.py

It starts build/serve.mjs itself. No keys and no database: the scooper's server is a small fake in this file that
keeps one route of three yards and acts like crewOnWay, crewArrive, crewPhoto, crewDone, crewCant and crewYardNote. The phone goes
without signal with Playwright's offline switch, so the page, IndexedDB and /crew/sw.js run as on a real phone.
"""
import base64
import json
import os
import subprocess
import sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('PORT', '8792'))
BASE = 'http://127.0.0.1:%d' % PORT
srv = subprocess.Popen(['node', os.path.join(ROOT, 'build/serve.mjs')], env=dict(os.environ, PORT=str(PORT)), stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
srv.stdout.readline()
passed = failed = 0
problems = []
JPEG = 'data:image/jpeg;base64,' + base64.b64encode(open(os.path.join(ROOT, 'static/assets/img/gate-photo.jpg'), 'rb').read()).decode()


def ok(label, cond, extra=None):
    global passed, failed
    if cond:
        passed += 1
    else:
        failed += 1
    print(('  ok   ' if cond else '  FAIL ') + label + ('  ' + json.dumps(extra)[:300] if extra is not None else ''))


# The fake server. AZ day from the browser's clock, so the saved taps count as today's.
import datetime
DAY = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=7)).strftime('%Y-%m-%d')
W = {'got': [], 'refuse_photo': False, 'off': False}


def fresh():
    W['stops'] = [{'id': i + 1, 'position': i + 1, 'status': 'scheduled', 'code': 'AAAAA%d' % i, 'photo_path': None, 'no_photo': False, 'note': None,
                   'customer': {'id': 'c%d' % i, 'name': 'Test Yard %d' % (i + 1), 'phone': '6235550100', 'address': '%d W Main St' % (100 + i), 'zip': '85326',
                                'dogs': 2, 'gate_code': '1234', 'lat': None, 'lng': None, 'texts_visit': True, 'skip_spray': False}} for i in range(3)]
    # Yard 3 pays cash and this month is due (Joe, Dec 28, 2026).
    W['stops'][2]['customer']['cash'] = [{'id': 9, 'label': 'January', 'cents': 8900, 'status': 'due', 'late': False, 'at': None, 'by': None, 'mine': False}]
    W['route'] = {'id': 1, 'status': 'planned', 'day': DAY}
    W['got'] = []


def today():
    return {'day': DAY, 'dayName': 'Today', 'route': W['route'], 'stops': W['stops'], 'texts': [], 'times': {}, 'told': {}, 'me': {'name': 'Juan', 'role': 'scooper'}}


def answer(route):
    req = route.request
    u = req.url.split('?')[0]
    if W['off']:  # a route answered by Playwright ignores the offline switch, so no signal is said here too
        return route.abort('internetdisconnected')
    j = lambda code, body: route.fulfill(status=code, content_type='application/json', body=json.dumps(body))
    if u.endswith('/api/staff/me'):
        return j(200, {'staff': {'id': 'me', 'name': 'Juan', 'role': 'scooper'}})
    if u.endswith('/api/staff/refresh'):
        return j(200, {'session': {'access_token': 'x2', 'refresh_token': 'y2', 'expires_at': 9999999999}})
    if u.endswith('/api/crew/today'):
        return j(200, today())
    if u.endswith('/api/crew/drive'):
        return j(200, {'miles': 3, 'minutes': 9})
    if u.endswith('/api/log') or u.endswith('/api/crew/ping'):
        return j(200, {'ok': True})
    if '/api/crew/' in u and req.method == 'POST':
        kind = u.rsplit('/', 1)[1]
        b = json.loads(req.post_data or '{}')
        W['got'].append({'kind': kind, 'stop': b.get('stopId'), 'at': b.get('at'), 'big': len(req.post_data or '')})
        st = next((x for x in W['stops'] if str(x['id']) == str(b.get('stopId'))), None)
        if kind == 'start':
            W['route']['status'] = 'live'
        elif kind == 'end':
            W['route']['status'] = 'done'
        elif kind == 'onway' and st['status'] == 'scheduled':
            st['status'] = 'on_the_way'
        elif kind == 'arrive':
            st['status'] = 'here'
        elif kind == 'photo':
            if W['refuse_photo']:
                return j(400, {'error': 'That file is not a photo. Take it again.'})
            st['photo_path'] = 'x.jpg'
            return j(200, {'ok': True})
        elif kind == 'done':
            if not st['photo_path']:
                return j(400, {'error': 'Take the gate photo first.'})
            st['status'] = 'done'
        elif kind == 'cant':
            st['status'] = 'cant'
            st['reason'] = b.get('reason')
        elif kind == 'note':
            st['note'] = b.get('note') or None
        elif kind == 'yardnote':
            st['customer']['office_notes'] = b.get('note') or None
        elif kind == 'cash':
            k = next(x for x in st['customer']['cash'] if x['id'] == b.get('cashId'))
            k.update({'status': 'due', 'at': None, 'by': None, 'mine': False} if b.get('undo') else {'status': 'paid', 'at': b.get('at') or '2027-01-26T18:00:00Z', 'by': 'Juan', 'mine': True})
        return j(200, today())
    return route.continue_()


def net(ctx, off):
    W['off'] = off
    ctx.set_offline(off)


def strip(page):
    el = page.query_selector('.obar')
    return el.inner_text() if el else ''


def photo(page):
    # The camera: hand the file input a real picture, as the phone's camera would.
    with page.expect_file_chooser() as fc:
        page.click('[data-a="photo"]')
    fc.value.set_files(os.path.join(ROOT, 'static/assets/img/gate-photo.jpg'))


try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        ctx = browser.new_context(viewport={'width': 375, 'height': 812})
        page = ctx.new_page()
        page.on('pageerror', lambda e: problems.append('crash: ' + str(e)[:200]))
        page.on('console', lambda m: problems.append(m.text[:200]) if m.type == 'error' and ('Content Security Policy' in m.text or 'Refused to' in m.text) else None)
        fresh()
        ctx.route('**/api/**', answer)
        page.goto(BASE + '/crew/')
        page.evaluate("() => localStorage.setItem('apw.staff', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Math.floor(Date.now() / 1000) + 3600, role: 'scooper', name: 'Juan' }))")
        page.goto(BASE + '/crew/')
        page.wait_for_selector('[data-a="start"]')
        page.evaluate("() => localStorage.setItem('apw_newapp_dec11', '1')")
        print('\nWith signal, nothing changes')
        page.click('[data-a="start"]')
        page.wait_for_selector('[data-a="arrive"]')
        ok('Start route goes straight to the server', [g['kind'] for g in W['got']] == ['start'] and not W['got'][0]['at'], W['got'])
        ok('no waiting strip with signal', strip(page) == '')

        print('\nNo signal: Navigate, I\'m here, the boxes, the gate photo, Done')
        net(ctx, True)
        page.click('[data-a="onway"]')  # "Know the way? Start this yard without the map": the same tap as Navigate
        page.wait_for_timeout(400)
        ok('the start tap is saved, not lost', '1 tap saved on this phone' in strip(page), strip(page))
        page.click('[data-a="arrive"]')
        page.wait_for_selector('[data-ck="scoop"]')
        ok('I\'m here moves on to the yard with no signal', page.query_selector('[data-ck="scoop"]') is not None)
        ok('the strip counts 2 taps', '2 taps saved' in strip(page), strip(page))
        for k in ['scoop', 'spray', 'latch']:
            page.click('[data-ck="%s"]' % k)
        page.click('[data-a="tophoto"]')
        page.wait_for_selector('[data-a="photo"]')
        photo(page)
        page.wait_for_selector('.donep', timeout=8000)
        done_text = page.inner_text('.donep')
        ok('the yard is done on screen', 'Yard 1 done' in done_text, done_text)
        ok('the done screen says the photo is saved on this phone', 'saved on this phone' in done_text and 'when it sends' in done_text, done_text)
        ok('the strip counts 3 taps and 1 gate photo', '3 taps and 1 gate photo saved' in strip(page), strip(page))
        ok('the server got nothing while there was no signal', [g['kind'] for g in W['got']] == ['start'], W['got'])
        saved = page.evaluate("""() => new Promise(ok => { const q = indexedDB.open('apw_crew'); q.onsuccess = () => { const g = q.result.transaction('outbox').objectStore('outbox').getAll(); g.onsuccess = () => ok(g.result.map(x => x.kind)); }; })""")
        ok('the taps are kept in IndexedDB in order', saved == ['onway', 'arrive', 'photo', 'done'], saved)

        print('\nThe page reloads with no signal (back from Google Maps)')
        page.reload()
        page.wait_for_selector('.obar', timeout=8000)
        ok('the page opens with no signal (kept copy from /crew/sw.js)', page.query_selector('.rscreen') is not None)
        ok('the saved taps are still there after the reload', '3 taps and 1 gate photo saved' in strip(page), strip(page))
        ok('the route shows yard 2 next, not yard 1 again', '101 W Main St' in page.inner_text('.rscreen'), page.inner_text('.rscreen')[:200])
        ok('he is not signed out', page.query_selector('#em') is None)

        print('\nSignal comes back')
        net(ctx, False)
        page.evaluate("() => window.dispatchEvent(new Event('online'))")
        page.wait_for_function("() => !document.querySelector('.obar')", timeout=15000)
        kinds = [g['kind'] for g in W['got']]
        ok('the saved taps reach the server in the order they were tapped', kinds == ['start', 'onway', 'arrive', 'photo', 'done'], kinds)
        ok('each saved tap carries the time it was tapped', all(g['at'] for g in W['got'][1:]), W['got'])
        ok('the gate photo went whole', W['got'][3]['big'] > 20000, W['got'][3]['big'])
        ok('yard 1 is done on the server', W['stops'][0]['status'] == 'done' and W['stops'][0]['photo_path'], W['stops'][0]['status'])
        ok('the strip is gone', strip(page) == '')

        print('\nYard notes with no signal wait on the phone too')
        net(ctx, True)
        page.click('[data-a="yards"]')
        page.wait_for_selector('.ytap[data-yard="1"]')
        page.click('.ytap[data-yard="1"]')
        page.wait_for_selector('.sheet #yy')
        page.click('.sheet #yy')
        page.wait_for_selector('.sheet textarea')
        page.fill('.sheet textarea', 'Gray dog gets out.')
        page.click('.sheet #fy')
        page.wait_for_timeout(500)
        ok('the yard note is saved on the phone', '1 tap saved' in strip(page), strip(page))
        ok('the server got nothing yet', W['got'][-1]['kind'] == 'done', W['got'][-1])
        net(ctx, False)
        page.evaluate("() => window.dispatchEvent(new Event('online'))")
        page.wait_for_function("() => !document.querySelector('.obar')", timeout=15000)
        ok('signal back sends the yard note', W['got'][-1]['kind'] == 'yardnote' and W['stops'][0]['customer'].get('office_notes') == 'Gray dog gets out.', W['got'][-1])
        page.click('[data-a="yards"]')

        print('\nA tap with no signal while others wait goes behind them; an expired sign in is not a sign out')
        page.evaluate("() => { const s = JSON.parse(localStorage.getItem('apw.staff')); s.expires_at = 1; localStorage.setItem('apw.staff', JSON.stringify(s)); }")
        net(ctx, True)
        page.click('[data-a="nexthouse"]') if page.query_selector('[data-a="nexthouse"]') else None
        page.wait_for_selector('[data-a="arrive"]')
        page.click('[data-a="cant"]')
        page.click('[data-r="gate_locked"]')
        page.click('[data-a="cantgo"]')
        page.wait_for_timeout(500)
        ok('I can\'t do this yard is saved with no signal', '1 tap saved' in strip(page), strip(page))
        ok('still signed in with an old sign in and no signal', page.query_selector('#em') is None)
        net(ctx, False)
        page.click('[data-ob="go"]') if page.query_selector('[data-ob="go"]') else None
        page.wait_for_function("() => !document.querySelector('.obar')", timeout=15000)
        ok('signal back sends it', W['stops'][1]['status'] == 'cant' and W['got'][-1]['kind'] == 'cant', W['got'][-1])

        print('\nA gate photo the server will not take is never thrown away')
        W['refuse_photo'] = True
        net(ctx, True)
        page.click('[data-a="nexthouse"]') if page.query_selector('[data-a="nexthouse"]') else None
        page.wait_for_selector('[data-a="arrive"]')
        page.click('[data-a="arrive"]')
        page.wait_for_selector('[data-ck="scoop"]')
        for k in ['scoop', 'spray', 'latch']:
            page.click('[data-ck="%s"]' % k)
        # The cash button at the yard, still with no signal.
        ok('the yard of a cash customer says what to collect', 'Collect $89 cash' in page.inner_text('.cash') and 'January' in page.inner_text('.cash'), page.inner_text('.cash'))
        page.click('[data-cash="got"]')
        page.wait_for_selector('[data-cash="undo"]')
        ok('Got the cash with no signal: saved on the phone, the screen says it is collected', 'Got $89 cash for January' in page.inner_text('#app') and '2 taps saved' in strip(page), strip(page))
        ok('the boxes he ticked before it stay ticked', page.query_selector('[data-a="tophoto"]') is not None)
        page.click('[data-cash="undo"]')
        page.wait_for_selector('[data-cash="got"]')
        page.click('[data-cash="got"]')
        page.wait_for_selector('[data-cash="undo"]')
        ok('the server got none of it yet', not [g for g in W['got'] if g['kind'] == 'cash'])
        page.click('[data-a="tophoto"]')
        page.wait_for_selector('[data-a="photo"]')
        photo(page)
        page.wait_for_selector('.donep', timeout=8000)
        net(ctx, False)
        page.click('[data-ob="go"]') if page.query_selector('[data-ob="go"]') else None
        page.wait_for_selector('[data-ob="see"]', timeout=15000)
        ok('a refused photo shows "A gate photo did not send" with See photo', page.query_selector('[data-ob="see"]') is not None)
        page.click('[data-ob="see"]')
        page.wait_for_selector('.sheet img.shot')
        ok('See photo shows the picture and a way to save it', page.query_selector('.sheet a[download]') is not None)
        cash = [g for g in W['got'] if g['kind'] == 'cash']
        ok('signal back sends the cash taps in order, each with its own time, and the last one counts', len(cash) == 3 and all(g['at'] for g in cash) and W['stops'][2]['customer']['cash'][0]['status'] == 'paid', cash)
        left = page.evaluate("""() => new Promise(ok => { const q = indexedDB.open('apw_crew'); q.onsuccess = () => { const g = q.result.transaction('outbox').objectStore('outbox').getAll(); g.onsuccess = () => ok(g.result.map(x => x.kind + (x.stuck ? ' stuck' : ''))); }; })""")
        ok('the photo is still on the phone; the done tap the server refused after it is not', left == ['photo stuck'], left)
        ok('no crash and no security rule broken', not problems, problems[:3])
        ctx.close()

        print('\nThe demo (for the training video): ?demo&nosignal=2')
        ctx = browser.new_context(viewport={'width': 375, 'height': 812})
        page = ctx.new_page()
        page.on('pageerror', lambda e: problems.append('demo crash: ' + str(e)[:200]))
        page.goto(BASE + '/crew/?demo&nosignal=2')
        page.wait_for_selector('.tab')
        ok('the demo has no service worker', page.evaluate("() => navigator.serviceWorker.getRegistrations().then(r => r.length)") == 0)
        ctx.close()
        browser.close()
finally:
    srv.terminate()

print('\n%d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
