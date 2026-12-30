"""Back buttons and the script rule in the crew app, in a real browser, under the same headers the live site sends.

    npm run build && python3 build/nav.test.py

It starts build/serve.mjs itself (dist/ with _headers, _redirects and the server). No keys and no database are needed:
the office is walked in /crew/?demo, and the scooper screen is walked with a made up sign in answered by this test.
"""
import json
import os
import subprocess
import sys
import time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('PORT', '8791'))
BASE = 'http://127.0.0.1:%d' % PORT
srv = subprocess.Popen(['node', os.path.join(ROOT, 'build/serve.mjs')], env=dict(os.environ, PORT=str(PORT)), stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
srv.stdout.readline()
passed = failed = 0
problems = []


def ok(label, cond, extra=None):
    global passed, failed
    if cond:
        passed += 1
    else:
        failed += 1
    print(('  ok   ' if cond else '  FAIL ') + label + ('  ' + json.dumps(extra)[:200] if extra is not None else ''))


def watch(page, label):
    def on_console(m):
        t = m.text
        if m.type == 'error' and ('Content Security Policy' in t or 'Refused to' in t):
            problems.append(label + ': ' + t[:200])
    page.on('console', on_console)
    page.on('pageerror', lambda e: problems.append(label + ' crash: ' + str(e)[:200]))


def state(page):
    return page.evaluate("""() => ({
        h2: (document.querySelector('.wk button.on') || {}).getAttribute ? document.querySelector('.wk button.on').getAttribute('data-goto') : '',
        tab: (document.querySelector('.tab.on') || {}).textContent || '',
        back: !!document.getElementById('bk'),
        drawer: !!document.querySelector('.drawer'), sheet: !!document.querySelector('.sheet'),
        plan: /Plan the week|Back to the schedule/i.test((document.querySelector('.wrap') || document.body).innerText) && !document.querySelector('.wk'),
        wide: document.documentElement.scrollWidth > window.innerWidth + 1,
        toast: ([...document.querySelectorAll('.toast')].pop() || {}).textContent || '', url: location.pathname + location.search + location.hash })""")


def tab(page, name):
    # Version 2: on a phone four screens are on the bar at the bottom and the rest are one tap away under More.
    if page.is_visible('nav.tabs .tab:has-text("%s")' % name):
        page.click('nav.tabs .tab:has-text("%s")' % name)
    else:
        page.click('#mo')
        page.wait_for_selector('.sheet .more')
        page.click('.more [data-tab]:has-text("%s")' % name)
    page.wait_for_timeout(350)


def sign_out(page):
    if page.is_visible('#so'):
        page.click('#so')
    else:
        page.click('#mo')
        page.wait_for_selector('.sheet .more')
        page.click('.more [data-so]')


try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for size, w, hgt in (('phone', 375, 812), ('computer', 1280, 800)):
            print('\nOffice, %s size' % size)
            ctx = browser.new_context(viewport={'width': w, 'height': hgt})
            page = ctx.new_page()
            watch(page, size)
            page.goto(BASE + '/crew/?demo')
            page.wait_for_selector('.wk')
            page.wait_for_timeout(500)
            s = state(page)
            ok('opens on the Schedule with no Back button, since it is the home screen', s['tab'].startswith('Schedule') and not s['back'], s)
            home_day = s['h2']
            for name in ('Customers', 'Leads', 'Texts', 'Team', 'Money', 'Health'):
                tab(page, name)
                s = state(page)
                shown = s['tab'].startswith(name) and s['back'] and not s['wide']
                page.click('#bk')
                page.wait_for_timeout(350)
                s2 = state(page)
                ok('%s shows Back, and Back lands on the Schedule' % name, shown and s2['tab'].startswith('Schedule') and not s2['back'] and s2['h2'] == home_day, [s['tab'], s['back'], s['wide'], s2['tab']])
            tab(page, 'Leads'); tab(page, 'Customers'); tab(page, 'Money')
            page.go_back(); page.wait_for_timeout(350)
            s = state(page)
            ok('after three tabs in a row, one press of the phone or browser back button is the Schedule', s['tab'].startswith('Schedule') and not s['back'], s['tab'])
            page.go_forward(); page.wait_for_timeout(350)
            ok('the forward button goes back to the tab that was open', state(page)['tab'].startswith('Money'))
            page.click('#hm'); page.wait_for_timeout(350)
            ok('the logo is a home button', state(page)['tab'].startswith('Schedule'))

            tab(page, 'Customers')
            page.wait_for_selector('[data-cust]')
            page.click('[data-cust]'); page.wait_for_selector('.drawer')
            page.go_back(); page.wait_for_timeout(350)
            s = state(page)
            ok('with a customer open, the back button closes the customer and stays on Customers', not s['drawer'] and s['tab'].startswith('Customers'), s)
            page.click('[data-cust]'); page.wait_for_selector('.drawer')
            page.click('#dx'); page.wait_for_timeout(200)
            ok('the customer panel has its own Back button, top left', not state(page)['drawer'])
            page.click('[data-cust]'); page.wait_for_selector('.drawer')
            page.keyboard.press('Escape'); page.wait_for_timeout(200)
            ok('the Esc key closes it too', not state(page)['drawer'])
            page.go_back(); page.wait_for_timeout(350)
            ok('and the next back press is the Schedule', state(page)['tab'].startswith('Schedule'))

            page.click('[data-plan="1"]'); page.wait_for_timeout(500)
            s = state(page)
            ok('Plan the week shows Back', s['back'] and not page.query_selector('.wk'), s)
            page.click('#bk'); page.wait_for_timeout(400)
            ok('Back from Plan the week is the Schedule', page.query_selector('.wk') is not None and not state(page)['back'])
            page.click('[data-plan="1"]'); page.wait_for_timeout(400)
            page.go_back(); page.wait_for_timeout(400)
            ok('so is the phone back button', page.query_selector('.wk') is not None)
            page.click('[data-plan="1"]'); page.wait_for_timeout(400)
            tab(page, 'Leads')
            page.go_back(); page.wait_for_timeout(400)
            ok('Plan the week, then Leads, then back: the Schedule, not the planner', page.query_selector('.wk') is not None and state(page)['tab'].startswith('Schedule'))

            # New sign ups (Joe, Dec 30, 2026: "Whenever someone signs up, we need to put them in the app so Juan can schedule them")
            def waits():
                return page.evaluate("() => ({ n: +(document.querySelector('#newp h3 .tag') || {}).textContent || 0, badge: +([...document.querySelectorAll('.tab .n')].map(e => e.textContent)[0] || 0), names: [...document.querySelectorAll('#newp .tcard b')].map(e => e.textContent), day: document.querySelectorAll('#newp [data-setday]').length, first: (document.querySelector('.wrap .panel') || {}).id })")
            w0 = waits()
            ok('everyone who signed up and has no day is the first box on the Schedule, with the number on the tab', w0['first'] == 'newp' and w0['n'] > 3 and w0['n'] == w0['badge'], w0)
            page.click('[data-more="allNew"]'); page.wait_for_timeout(200)
            w1 = waits()
            ok('Show all opens the whole list, and each one has Set the day', w1['day'] == w1['n'] == w0['n'], w1)
            page.click('#newp [data-setday^="j"]'); page.wait_for_selector('.sheet #fy')
            ok('a one time cleanup: the day is filled in and never in the past', page.evaluate("() => { var i = document.querySelector('.sheet [data-f=\"day\"]'); return !!i.value && i.value >= i.min; }"))
            page.go_back(); page.wait_for_timeout(300)
            ok('Back closes it and nobody moved', waits()['n'] == w0['n'] and not state(page)['sheet'])
            page.click('#newp [data-setday^="j"]'); page.wait_for_selector('.sheet #fy'); page.click('.sheet #fy'); page.wait_for_timeout(700)
            w2 = waits()
            ok('Save takes the cleanup off the list, and the number on the tab goes down', w2['n'] == w0['n'] - 1 and w2['badge'] == w2['n'], w2)
            page.click('#newp [data-setday]:not([data-setday^="j"])'); page.wait_for_selector('.sheet #fy')
            ok('a plan asks for the first visit and the time', page.query_selector('.sheet [data-f="day"][type="date"]') is not None and page.query_selector('.sheet [data-f="time"]') is not None)
            page.click('.sheet #fy'); page.wait_for_timeout(700)
            ok('Save takes that house off the list too', waits()['n'] == w0['n'] - 2, waits())
            ok('people who stopped at the card are one closed line with no Set the day', page.query_selector('[data-more="allStop"][aria-expanded="false"]') is not None and page.query_selector('[data-reached]') is None)
            page.click('[data-more="allStop"]'); page.wait_for_timeout(200)
            ok('open, each one has Call, Text the link and I reached them', page.evaluate("() => { var p = document.querySelector('[data-more=\"allStop\"]').parentNode, a = [...p.querySelectorAll('.lacts a')].map(e => e.getAttribute('href')); return a.length === 2 && /^tel:/.test(a[0]) && /^sms:/.test(a[1]) && !p.querySelector('[data-setday]'); }"))
            page.click('[data-reached]'); page.wait_for_timeout(700)
            ok('I reached them takes them off', page.query_selector('[data-more="allStop"]') is None)

            sign_out(page); page.wait_for_selector('.sheet #qy')
            page.go_back(); page.wait_for_timeout(300)
            s = state(page)
            ok('with a pop up open, back closes the pop up and nothing else', not s['sheet'] and s['tab'].startswith('Schedule'), s)

            page.click('.arrow[data-day="7"]'); page.wait_for_timeout(400)
            other = state(page)['h2']
            tab(page, 'Money'); page.click('#bk'); page.wait_for_timeout(400)
            ok('Back keeps the day that was open on the Schedule', state(page)['h2'] == other and other != home_day, [other, home_day])
            tab(page, 'Money'); page.click('#hm'); page.wait_for_timeout(500)
            ok('the logo goes to today', state(page)['h2'] == home_day, state(page)['h2'])

            page.go_back(); page.wait_for_timeout(300)
            s = state(page)
            ok('back on the home screen does not drop out of the app: it says to tap again', '/crew/' in s['url'] and 'back again' in s['toast'].lower() and s['tab'].startswith('Schedule'), s)
            page.wait_for_timeout(3000)
            tab(page, 'Leads'); page.go_back(); page.wait_for_timeout(350)
            ok('and after that the back button works as before', state(page)['tab'].startswith('Schedule') and '/crew/' in state(page)['url'])
            ok('the address stays clean: no # is added', state(page)['url'] == '/crew/?demo', state(page)['url'])

            tab(page, 'Health'); page.reload(); page.wait_for_selector('.tab.on', state='attached'); page.wait_for_timeout(600)
            s = state(page)
            ok('a reload on Health comes back on Health with Back showing', s['tab'].startswith('Health') and s['back'], s)
            page.click('#bk'); page.wait_for_timeout(400)
            ok('and Back still lands on the Schedule', state(page)['tab'].startswith('Schedule'))
            if size == 'phone':
                tab(page, 'Health')
                vis = page.evaluate("""() => { var m = document.getElementById('mo'), r = m.getBoundingClientRect(); return m.classList.contains('on') && r.left >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight + 1 && [...document.querySelectorAll('nav.tabs .tab')].filter(b => b.offsetParent).length === 5; }""")
                ok('on a phone the bar at the bottom shows five buttons and More is lit for a screen that lives under it', vis)
                page.click('#mo'); page.wait_for_selector('.sheet .more'); page.go_back(); page.wait_for_timeout(300)
                s = state(page)
                ok('with More open, back closes it and stays on the screen', not s['sheet'] and s['tab'].startswith('Health'), s)
                page.click('#bk'); page.wait_for_timeout(300)

            # My route inside the office: a full yard still works with the new header.
            tab(page, 'My route'); page.wait_for_timeout(500)
            ok('My route uses the Daylight look, with Office at the top to go back', page.evaluate("() => document.body.classList.contains('sun')") and page.query_selector('#bk') is not None)
            page.click('[data-a="start"]'); page.wait_for_timeout(700)
            if page.query_selector('.sheet #qy'):
                page.click('#qy'); page.wait_for_timeout(600)
            ok('Start route starts the day, not the first house: the first yard waits for Navigate', page.query_selector('[data-nav]') is not None and 'Kai can see' not in page.inner_text('#app'))
            with ctx.expect_page() as pop:
                page.click('[data-nav]')
            pop.value.close(); page.wait_for_timeout(900)
            ok('Navigate opens the map and starts that house (the customer can see the truck)', 'can see your truck' in page.inner_text('#app'), page.inner_text('#app')[:200])
            page.click('[data-a="arrive"]'); page.wait_for_timeout(500)
            ok('the photo button waits for the boxes', page.query_selector('[data-a="tophoto"]') is None)
            for k in page.evaluate("() => [...document.querySelectorAll('[data-ck]')].map(b => b.dataset.ck)"):
                page.click('[data-ck="%s"]' % k); page.wait_for_timeout(120)
            # Yard notes (Joe, Dec 14, 2026): one note per yard for the team, there at every visit.
            ok('the yard shows Yard notes for the team, with a button to add or change them', page.query_selector('.note.team [data-a="ynote"]') is not None, page.inner_text('#app')[:300])
            page.click('[data-a="ynote"]'); page.wait_for_selector('.sheet textarea')
            ok('the yard notes box says the customer never sees it', 'never sees' in page.inner_text('.sheet'), page.inner_text('.sheet')[:200])
            page.fill('.sheet textarea', 'Gate sticks. Lift it a little.'); page.click('.sheet #fy'); page.wait_for_timeout(500)
            ok('a yard note saves on the yard, and the boxes he tapped stay tapped', 'Gate sticks' in page.inner_text('.note.team') and page.query_selector('[data-a="tophoto"]') is not None, page.inner_text('.note.team'))
            ok('it says who changed it and when', 'Changed by' in page.inner_text('.note.team'), page.inner_text('.note.team'))
            page.click('[data-a="tophoto"]'); page.wait_for_timeout(400)
            page.click('[data-a="photo"]'); page.wait_for_timeout(1800)
            page.wait_for_timeout(1500)
            txt = page.inner_text('#app')
            ok('a finished yard shows Yard 1 done and the next yard', 'YARD 1 DONE' in txt.upper() and page.query_selector('[data-a="nexthouse"]') is not None, txt[:260])
            page.click('[data-a="nexthouse"]'); page.wait_for_timeout(700)
            txt = page.inner_text('#app')
            ok('Next yard goes to yard 2', 'YARD 2 OF' in txt.upper(), txt[100:260])
            page.click('[data-a="yards"]'); page.wait_for_timeout(300)
            page.click('[data-o="edit"]'); page.wait_for_timeout(300)
            before = page.evaluate("() => [...document.querySelectorAll('.yrow .ytap .a')].map(b => b.textContent)")
            dn = page.query_selector('[data-o="down"]')
            ok('Change the order shows arrows on the yards that wait', dn is not None)
            if dn:
                dn.click(); page.wait_for_timeout(700)
                after = page.evaluate("() => [...document.querySelectorAll('.yrow .ytap .a')].map(b => b.textContent)")
                ok('an arrow moves a yard', after != before and state(page)['toast'].startswith('Moved.'), state(page)['toast'])
                # The demo's yards change with the day of the week. A move that costs less than half a minute only says
                # "Moved." (the first one does on a Wednesday), so go down the list to a move that changes the drive.
                said = [state(page)['toast']]
                while 'driving' not in said[-1].lower() and len(said) < 8:
                    more = page.query_selector_all('[data-o="down"]')
                    if len(more) <= len(said):
                        break
                    more[len(said)].click(); page.wait_for_timeout(700)
                    said.append(state(page)['toast'])
                ok('a move that changes the drive says what it costs in driving', 'min of driving' in said[-1], said)
                page.click('[data-o="best"]'); page.wait_for_timeout(700)
                ok('Use the app\'s best order puts it back', 'best order' in state(page)['toast'].lower(), state(page)['toast'])
            page.go_back(); page.wait_for_timeout(350)
            ok('back from My route is the Schedule, and the route is not lost', state(page)['tab'].startswith('Schedule'))

            real = list(problems)
            ok('the app itself breaks no security rule and has no crash', not real, real[:3])
            # The script rule. A script slipped into the page must not run. (The app's own script just ran all of the above.)
            hacked = page.evaluate("""async () => {
              document.body.insertAdjacentHTML('beforeend', '<img src="/nope.png" onerror="window.__in1 = 1">');
              document.body.insertAdjacentHTML('beforeend', '<svg onload="window.__in2 = 1"></svg><iframe srcdoc="<script>parent.__in2 = 1<\\/script>" style="display:none"></iframe>');
              var a = document.createElement('a'); a.href = 'javascript:window.__in3=1'; document.body.appendChild(a); a.click();
              await new Promise(r => setTimeout(r, 500));
              return [window.__in1 || 0, window.__in2 || 0, window.__in3 || 0]; }""")
            ok('a script slipped into the page (image, picture, frame and link tricks) does not run', hacked == [0, 0, 0], hacked)
            ok('and the browser says it blocked them', len(problems) >= 3, len(problems))
            del problems[:]
            ctx.close()

        # Short phones and a phone on its side (Dec 15, 2026). iPhone Duo cover 466x678, iPhone SE 375x667, a phone on its side
        # 844x390. On a short phone the yard's boxes sit under the foot; on a phone on its side the stuck bar and foot hid the yard.
        for w, hgt in ((466, 678), (375, 667), (844, 390)):
            sz = '%dx%d' % (w, hgt)
            print('\nRoute screens at %s' % sz)
            ctx = browser.new_context(viewport={'width': w, 'height': hgt}, is_mobile=w < 800, has_touch=True)
            page = ctx.new_page()
            watch(page, sz)
            page.add_init_script("localStorage.setItem('apw_newapp_dec11', '1')")
            page.goto(BASE + '/crew/?demo')
            page.wait_for_selector('.wk')
            ok('%s: the words on the bar at the bottom are 13 px or more' % sz, page.evaluate("() => [...document.querySelectorAll('nav.tabs .tab span')].filter(e => e.offsetParent).every(e => parseFloat(getComputedStyle(e).fontSize) >= 13)"))
            page.click('nav.tabs [data-tab="route"]'); page.wait_for_timeout(1200)
            page.click('[data-a="start"]'); page.wait_for_timeout(800)
            if page.query_selector('.sheet #qy'):
                page.click('#qy'); page.wait_for_timeout(600)
            with ctx.expect_page() as pop:
                page.click('[data-nav]')
            pop.value.close(); page.wait_for_timeout(900)
            strip = page.inner_text('.strip')
            ok('%s: with the text still waiting, the Drive screen does not say we texted' % sz, 'We texted' not in strip and 'Send text' in strip, strip)
            if hgt < 500:
                page.evaluate('window.scrollTo(0, 0)')
                ok('%s: the address shows under the top bar, nothing stuck covers it' % sz, page.evaluate("() => { var a = document.querySelector('.addr').getBoundingClientRect(); return a.top >= 0 && a.bottom <= innerHeight && getComputedStyle(document.querySelector('.dock')).position === 'static' && getComputedStyle(document.querySelector('header.bar')).position === 'static'; }"))
            page.click('[data-a="arrive"]'); page.wait_for_timeout(700)
            ok('%s: in the yard there is no "on the way" Send text row' % sz, page.query_selector('.sendrow') is None)
            page.evaluate('window.scrollTo(0, 0)')
            page.click('[data-a="boxes"]'); page.wait_for_timeout(900)
            seen = page.evaluate("() => { var b = document.querySelector('.check:not(.on)').getBoundingClientRect(), d = document.querySelector('.dock'), lim = getComputedStyle(d).position === 'sticky' ? d.getBoundingClientRect().top : innerHeight; return b.top >= 0 && b.bottom <= lim; }")
            ok('%s: a tap on "Tap the boxes first" brings the first box into view, above the foot' % sz, seen)
            for k in page.evaluate("() => [...document.querySelectorAll('[data-ck]')].map(b => b.dataset.ck)"):
                page.click('[data-ck="%s"]' % k); page.wait_for_timeout(120)
            page.click('[data-a="tophoto"]'); page.wait_for_timeout(400)
            page.click('[data-a="photo"]'); page.wait_for_timeout(3800)
            done = page.inner_text('.donep')
            ok('%s: with the done text still waiting, the done screen does not say the photo went' % sz, 'gets the photo' not in done and 'Send text' in done, done[:160])
            ctx.close()
        ctx = browser.new_context(viewport={'width': 375, 'height': 812})
        page = ctx.new_page()
        page.add_init_script("localStorage.setItem('apw_newapp_dec11', '1')")
        page.goto(BASE + '/crew/?demo&auto')
        page.wait_for_selector('.wk')
        page.click('nav.tabs [data-tab="route"]'); page.wait_for_timeout(1200)
        page.click('[data-a="start"]'); page.wait_for_timeout(800)
        if page.query_selector('.sheet #qy'):
            page.click('#qy'); page.wait_for_timeout(600)
        with ctx.expect_page() as pop:
            page.click('[data-nav]')
        pop.value.close(); page.wait_for_timeout(900)
        ok('?demo&auto (texts on, as the training video shows): no Send text row, and the screen says we texted', page.query_selector('.sendrow') is None and 'We texted' in page.inner_text('.strip'))
        ctx.close()

        # The full audit (Dec 21, 2026): the yard opens at its top with a Call button, the yard menu is short and in groups,
        # the customer card has one Save, and the Schedule only talks about the night before texts when they did not run.
        print('\nThe audit of Dec 21, 2026')
        ctx = browser.new_context(viewport={'width': 375, 'height': 667}, is_mobile=True, has_touch=True)
        page = ctx.new_page()
        watch(page, 'audit')
        page.add_init_script("localStorage.setItem('apw_newapp_dec11', '1')")
        page.goto(BASE + '/crew/?demo&auto')
        page.wait_for_selector('.wk'); page.wait_for_timeout(400)
        ok('the Schedule has no texts button on a normal day', page.query_selector('[data-o="night"]') is None and 'night before texts' not in page.inner_text('#app').lower())
        if not page.query_selector('[data-menu]'):
            page.click('[data-open]'); page.wait_for_timeout(300)
        page.click('[data-menu]'); page.wait_for_selector('.sheet .mg'); page.wait_for_timeout(200)
        menu = page.evaluate("() => { var p = document.querySelector('.sheet .pane') || document.querySelector('.sheet'); return { h: p.scrollHeight, small: [...p.querySelectorAll('button,a')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 44).map(b => b.textContent), keys: [...p.querySelectorAll('[data-k]')].map(b => b.dataset.k) } }")
        ok('the yard menu is in groups, under 900 px tall, with nothing under 44 px to tap', menu['h'] < 900 and not menu['small'], menu)
        page.keyboard.press('Escape'); page.wait_for_timeout(200)
        tab(page, 'Customers'); page.wait_for_selector('[data-cust]')
        page.click('[data-cust]'); page.wait_for_selector('.drawer'); page.wait_for_timeout(200)
        ok('the customer card shows no Save until something changes', not page.is_visible('.savebar'))
        page.fill('.drawer #f_gc', '9911'); page.wait_for_timeout(150)
        bar = page.evaluate("() => { var r = document.querySelector('.savebar').getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 1 && document.querySelectorAll('.drawer #fsave').length === 1 }")
        ok('one change brings up one Save, on the screen, at the foot', bar)
        page.click('#dx'); page.wait_for_timeout(250)
        s = state(page)
        ok('Back with a change not saved asks first', s['sheet'] and s['drawer'] and 'without saving' in page.inner_text('.sheet').lower(), page.inner_text('.sheet')[:120] if s['sheet'] else s)
        page.keyboard.press('Escape'); page.wait_for_timeout(200)
        ok('and the change is still there', page.query_selector('.drawer #f_gc') is not None and page.input_value('.drawer #f_gc') == '9911')
        page.click('.drawer #fsave'); page.wait_for_timeout(700)
        ok('Save saves it and the Save bar goes away', page.input_value('.drawer #f_gc') == '9911' and not page.is_visible('.savebar'), state(page)['toast'])
        page.click('#dx'); page.wait_for_timeout(250)
        ok('Back then closes the card with no question', not state(page)['drawer'] and not state(page)['sheet'])
        page.click('#bk'); page.wait_for_timeout(300)
        tab(page, 'Leads'); page.wait_for_selector('[data-once]')
        orange = page.evaluate("() => Math.max(...[...document.querySelectorAll('.tcard')].map(c => c.querySelectorAll('.btn:not(.ghost)').length))")
        ok('a lead card has one orange button, with a one time cleanup on it too', orange == 1, orange)
        page.click('#bk'); page.wait_for_timeout(300)
        page.click('nav.tabs [data-tab="route"]'); page.wait_for_timeout(900)
        page.click('[data-a="start"]'); page.wait_for_timeout(700)
        if page.query_selector('.sheet #qy'):
            page.click('#qy'); page.wait_for_timeout(500)
        with ctx.expect_page() as pop:
            page.click('[data-nav]')
        pop.value.close(); page.wait_for_timeout(700)
        page.evaluate('window.scrollTo(0, 9999)')
        page.click('[data-a="arrive"]'); page.wait_for_timeout(600)
        ok('I am here opens the yard at its top, not half way down', page.evaluate('window.scrollY') == 0, page.evaluate('window.scrollY'))
        ok('the yard has a Call button', page.query_selector('.whorow a[href^="tel:"]') is not None)
        page.click('[data-a="cant"]'); page.wait_for_timeout(400)
        ok('so does Can\'t do this yard', page.query_selector('#app a[href^="tel:"]') is not None)
        ok('and nothing on the way crashed', not problems, problems[:3])
        ctx.close()

        # An office answer made up here: the evening run did not go, and 23 people wait in Leads.
        ctx = browser.new_context(viewport={'width': 375, 'height': 812}, is_mobile=True, has_touch=True)
        page = ctx.new_page()
        watch(page, 'late')
        sent = []

        def office(route):
            u = route.request.url
            if u.endswith('/api/staff/me'):
                return route.fulfill(status=200, content_type='application/json', body=json.dumps({'staff': {'name': 'Joe', 'role': 'owner', 'email': 'j@example.com'}}))
            if '/api/office/day' in u:
                return route.fulfill(status=200, content_type='application/json', body=json.dumps({'day': '2026-12-21', 'today': '2026-12-21', 'dayName': 'Monday', 'routes': [], 'stops': [], 'times': {}, 'told': {}, 'needDay': [], 'queuedTexts': 0, 'pings': {}, 'cap': 20, 'timesOn': True, 'exactOn': True, 'newLeads': 23, 'nightLate': True}))
            if '/api/office/night' in u:
                sent.append(route.request.method)
            return route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'made': 0, 'sent': 0, 'day': '2026-12-22'}))
        page.route('**/api/**', office)
        page.goto(BASE + '/crew/')
        page.evaluate("() => localStorage.setItem('apw.staff', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Math.floor(Date.now() / 1000) + 3600, role: 'owner', name: 'Joe' }))")
        page.goto(BASE + '/crew/'); page.wait_for_selector('.wk'); page.wait_for_timeout(500)
        ok('when the evening texts did not run, the Schedule says so with one button', 'did not run' in page.inner_text('#app') and len(page.query_selector_all('[data-o="night"]')) == 1)
        page.click('[data-o="night"]'); page.wait_for_timeout(300)
        ok('that button asks before it texts anyone', state(page)['sheet'] and not sent, sent)
        page.click('.sheet [data-k="go"]'); page.wait_for_timeout(400)
        ok('a yes sends them, once', sent == ['POST'], sent)
        page.keyboard.press('Escape'); page.wait_for_timeout(150)
        ok('More shows how many new leads wait', '23' in page.inner_text('#mo'), page.inner_text('#mo'))
        ok('no crash there either', not problems, problems[:3])
        ctx.close()

        print('\nScooper screen (made up sign in, answered by this test)')
        ctx = browser.new_context(viewport={'width': 375, 'height': 812})
        page = ctx.new_page()
        watch(page, 'scooper')
        stops = [{'id': i + 1, 'position': i + 1, 'status': 'scheduled', 'code': 'AAAAA%d' % i, 'photo_path': None, 'no_photo': False,
                  'customer': {'id': 'c%d' % i, 'name': 'Test Yard %d' % (i + 1), 'phone': '6235550100', 'address': '%d W Main St' % (100 + i), 'zip': '85326', 'dogs': 2, 'gate_code': '1234', 'lat': None, 'lng': None}} for i in range(3)]
        today = {'day': '2026-11-20', 'dayName': 'Friday', 'route': {'id': 1, 'status': 'planned'}, 'stops': stops, 'texts': [], 'me': {'name': 'Juan', 'role': 'scooper'}}

        def answer(route):
            u = route.request.url
            if u.endswith('/api/staff/me'):
                return route.fulfill(status=200, content_type='application/json', body=json.dumps({'staff': {'name': 'Juan', 'role': 'scooper', 'email': 'j@example.com'}}))
            if '/api/crew/' in u:
                return route.fulfill(status=200, content_type='application/json', body=json.dumps(today))
            if u.endswith('/api/staff/code'):
                return route.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'message': 'If that email is on the team, a 6 digit code is on its way.'}))
            return route.continue_()
        page.route('**/api/**', answer)
        page.goto(BASE + '/crew/')
        page.wait_for_selector('#em')
        page.fill('#em', 'j@example.com'); page.click('#go'); page.wait_for_selector('#cd')
        page.go_back(); page.wait_for_timeout(300)
        ok('sign in: back from the code step is the email step, with the email still there', page.query_selector('#em') is not None and page.input_value('#em') == 'j@example.com')
        page.click('#go'); page.wait_for_selector('#cd'); page.click('#back'); page.wait_for_timeout(300)
        ok('"Use a different email" does the same', page.query_selector('#em') is not None)
        page.evaluate("() => localStorage.setItem('apw.staff', JSON.stringify({ access_token: 'x', refresh_token: 'y', expires_at: Math.floor(Date.now() / 1000) + 3600, role: 'scooper', name: 'Juan' }))")
        page.goto(BASE + '/crew/')
        page.wait_for_selector('[data-a="start"]')
        page.go_back(); page.wait_for_timeout(300)
        s = state(page)
        ok('scooper: a back press by mistake does not leave the route', '/crew/' in s['url'] and page.query_selector('[data-a="start"]') is not None and 'back again' in s['toast'].lower(), s)
        ok('scooper: the route screen has no office tabs and no Back button to get lost with', page.query_selector('.tab') is None and not s['back'])
        ok('scooper screen breaks no security rule and has no crash', not problems, problems[:3])
        ctx.close()
        browser.close()
finally:
    srv.terminate()

print('\n%d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
