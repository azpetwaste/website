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
        wide: document.documentElement.scrollWidth > window.innerWidth + 1,
        toast: ([...document.querySelectorAll('.toast')].pop() || {}).textContent || '', url: location.pathname + location.search + location.hash })""")


def tab(page, name):
    # On a phone four screens are on the bar at the bottom and the rest are one tap away under Menu.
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


def open_demo(ctx, more=''):
    page = ctx.new_page()
    page.goto(BASE + '/crew/?demo' + more)
    page.wait_for_selector('.need')
    page.wait_for_timeout(400)
    return page


def go_nav(ctx, page):
    # Navigate opens the map in a new tab. Close it and come back, as the scooper does.
    with ctx.expect_page() as pop:
        page.click('.dock [data-nav]')
    pop.value.close()
    page.wait_for_timeout(700)


def boxes(page):
    for k in page.evaluate("() => [...document.querySelectorAll('[data-ck]')].map(b => b.dataset.ck)"):
        page.click('[data-ck="%s"]' % k)
        page.wait_for_timeout(80)


def second_day(page):
    # Twice a week: the sheet asks for the second day too, and Save waits for it.
    if 'second day' in page.inner_text('.sheet #fy'):
        page.query_selector_all('.sheet [data-set^="day2"]')[3].click()


# PART=phone, computer, short, look or crew runs one part, so they can run side by side. With no PART everything runs.
PART = os.environ.get('PART', '')


def part(name):
    return not PART or PART == name


try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for size, w, hgt in (('phone', 375, 812), ('computer', 1280, 800)):
            if not part(size):
                continue
            print('\nOffice, %s size' % size)
            ctx = browser.new_context(viewport={'width': w, 'height': hgt})
            page = ctx.new_page()
            watch(page, size)
            page.goto(BASE + '/crew/?demo')
            page.wait_for_selector('.need')
            page.wait_for_timeout(500)
            s = state(page)
            ok('opens on Today with no Back button, since it is the home screen', s['tab'].startswith('Today') and not s['back'], s)
            for name in ('Schedule', 'People', 'Money', 'Texts', 'Team', 'System check'):
                tab(page, name)
                s = state(page)
                shown = s['tab'].startswith(name) and s['back'] and not s['wide']
                page.click('#bk')
                page.wait_for_timeout(350)
                s2 = state(page)
                ok('%s shows Back, and Back lands on Today' % name, shown and s2['tab'].startswith('Today') and not s2['back'], [s['tab'], s['back'], s['wide'], s2['tab']])
            tab(page, 'Schedule'); tab(page, 'People'); tab(page, 'Money')
            page.go_back(); page.wait_for_timeout(350)
            s = state(page)
            ok('after three tabs in a row, one press of the phone or browser back button is Today', s['tab'].startswith('Today') and not s['back'], s['tab'])
            page.go_forward(); page.wait_for_timeout(350)
            ok('the forward button goes back to the tab that was open', state(page)['tab'].startswith('Money'))
            page.click('#hm'); page.wait_for_timeout(350)
            ok('the logo is a home button', state(page)['tab'].startswith('Today'))

            # People, one customer, one part at a time.
            tab(page, 'People')
            page.wait_for_selector('.row[data-cust]')
            page.click('.row[data-cust]'); page.wait_for_selector('.drawer')
            page.go_back(); page.wait_for_timeout(350)
            s = state(page)
            ok('with a customer open, the back button closes the customer and stays on People', not s['drawer'] and s['tab'].startswith('People'), s)
            page.click('.row[data-cust]'); page.wait_for_selector('.drawer')
            page.click('#dx'); page.wait_for_timeout(200)
            ok('the customer page has its own Back button, top left', not state(page)['drawer'])
            page.click('.row[data-cust]'); page.wait_for_selector('.drawer')
            page.keyboard.press('Escape'); page.wait_for_timeout(200)
            ok('the Esc key closes it too', not state(page)['drawer'])
            page.click('.row[data-cust]'); page.wait_for_selector('.drawer')
            ok('a customer opens to read, with no box to type in', page.query_selector('.drawer input, .drawer textarea, .drawer select') is None)
            page.click('.drawer [data-c="yard"]'); page.wait_for_selector('.sheet [data-k2="gate_code"]')
            page.fill('.sheet [data-k2="gate_code"]', '9911')
            page.go_back(); page.wait_for_timeout(250)
            s = state(page)
            ok('Back in Gate and yard closes only that box, and nothing changed', not s['sheet'] and s['drawer'] and '9911' not in page.inner_text('.drawer'))
            page.click('.drawer [data-c="yard"]'); page.fill('.sheet [data-k2="gate_code"]', '9911'); page.click('.sheet #fy'); page.wait_for_timeout(600)
            ok('Save changes the gate code on the page', '9911' in page.inner_text('.drawer') and not state(page)['sheet'], state(page)['toast'])
            page.click('.drawer [data-c="note"]'); page.fill('.sheet #na', 'Blue gate only.'); page.click('.sheet [data-k="every"]'); page.wait_for_timeout(600)
            ok('a note for the crew at every visit lands in Yard notes', 'Blue gate only.' in page.inner_text('.drawer'))
            page.click('.drawer [data-c="day"]'); page.wait_for_selector('.sheet .dpick')
            was = page.inner_text('.sheet [data-to][aria-pressed="true"] b')
            page.click('.sheet [data-to][aria-pressed="false"]'); page.click('.sheet [data-part="pm"]')
            now = page.inner_text('.sheet [data-to][aria-pressed="true"] b')
            second_day(page)
            page.click('.sheet #fy'); page.wait_for_timeout(700)
            ok('a new day and time: two tiles and Save', now != was and page.inner_text('.drawer .cbig').startswith(now + ', afternoon'), [was, now, page.inner_text('.drawer .cbig')])
            page.click('.drawer #pause'); page.wait_for_selector('.sheet'); page.wait_for_timeout(150)
            page.go_back(); page.wait_for_timeout(200)
            ok('Back closes the pause question', not state(page)['sheet'] and state(page)['drawer'])
            page.click('#dx'); page.wait_for_timeout(150)
            page.fill('#q', 'zzzz'); page.wait_for_timeout(500)
            ok('a search with no match says so', 'Nobody matches' in page.inner_text('#app'))
            page.fill('#q', ''); page.wait_for_timeout(500)
            for k, words in (('leads', 'Call these first'), ('started', 'stopped at the card'), ('canceled', 'Canceled')):
                page.click('[data-show="%s"]' % k); page.wait_for_timeout(350)
                ok('People has %s in the same place' % k, words in page.inner_text('#app') and page.query_selector('.row') is not None)
            page.click('[data-show="leads"]'); page.wait_for_timeout(300)
            page.click('.row[data-nlead]'); page.wait_for_selector('.sheet [data-lstat]')
            page.click('.sheet [data-lstat="contacted"]'); page.wait_for_timeout(500)
            ok('a lead: one tap says it was reached', page.get_attribute('.sheet [data-lstat="contacted"]', 'class').endswith('on'))
            page.go_back(); page.wait_for_timeout(250)
            page.go_back(); page.wait_for_timeout(350)
            ok('and the next back press is Today', state(page)['tab'].startswith('Today'))

            # The Schedule and the week plan.
            tab(page, 'Schedule'); page.wait_for_selector('.wk')
            home_day = state(page)['h2']
            page.click('.wk [data-goto]:not(.on)'); page.wait_for_timeout(450)
            other = state(page)['h2']
            ok('a tap on another day in the strip opens that day', other and other != home_day, [home_day, other])
            tab(page, 'Money'); tab(page, 'Schedule'); page.wait_for_timeout(300)
            ok('the Schedule opens on today again', state(page)['h2'] == home_day, state(page)['h2'])
            page.click('[data-plan="1"]'); page.wait_for_timeout(500)
            s = state(page)
            ok('Plan the week shows Back', s['back'] and not page.query_selector('.wk'), s)
            page.click('#bk'); page.wait_for_timeout(400)
            ok('Back from Plan the week is the Schedule', page.query_selector('.wk') is not None and state(page)['tab'].startswith('Schedule'))
            page.click('[data-plan="1"]'); page.wait_for_timeout(400)
            page.go_back(); page.wait_for_timeout(400)
            ok('so is the phone back button', page.query_selector('.wk') is not None)
            page.click('[data-plan="1"]'); page.wait_for_timeout(400)
            tab(page, 'People')
            page.go_back(); page.wait_for_timeout(400)
            ok('Plan the week, then People, then back: Today, not the planner', page.query_selector('.hero') is not None and state(page)['tab'].startswith('Today'))

            # New sign ups (Joe, Dec 30, 2026: "Whenever someone signs up, we need to put them in the app so Juan can schedule them")
            def waits():
                return page.evaluate("() => ({ n: +(document.querySelector('#newp h2 .cnt') || {}).textContent || 0, rows: document.querySelectorAll('#newp [data-setday]').length, badge: +((document.querySelector('.tab[data-tab=\"today\"] .n') || {}).textContent || 0), first: (document.querySelector('.homegrid .sect') || {}).id || '', need: +((document.querySelectorAll('.homegrid .sect')[1] || document.createElement('i')).querySelector('.cnt') || {}).textContent || 0 })")
            w0 = waits()
            ok('everyone who signed up and has no day is first on Today, each with Set the day, and the tab counts them', w0['first'] == 'newp' and w0['n'] >= 3 and w0['rows'] == w0['n'] and w0['badge'] == w0['n'] + w0['need'], w0)
            page.click('#newp [data-setday^="j"]'); page.wait_for_selector('.sheet #fy')
            ok('a one time cleanup: the day their city is served is picked already, and no day before today is offered', page.evaluate("() => { var t = [...document.querySelectorAll('.sheet [data-to]')].map(b => b.dataset.to), d = new Date(Date.now() - 7 * 3600e3).toISOString().slice(0, 10); return t.every(x => x >= d) && !!document.querySelector('.sheet [data-to].on .city'); }"))
            ok('and it says how many hours and what it costs', page.query_selector('.sheet [data-set^="hours"].on') is not None and '$' in page.inner_text('.sheet .say'))
            page.go_back(); page.wait_for_timeout(300)
            ok('Back closes it and nobody moved', waits()['n'] == w0['n'] and not state(page)['sheet'])
            page.click('#newp [data-setday^="j"]'); page.wait_for_selector('.sheet #fy')
            page.click('.sheet [data-part="am"]'); page.click('.sheet #fy'); page.wait_for_timeout(800)
            w2 = waits()
            ok('Save takes the cleanup off the list, and the number on the tab goes down', w2['n'] == w0['n'] - 1 and w2['badge'] < w0['badge'], [w0, w2, state(page)['toast']])
            page.click('#newp [data-setday]:not([data-setday^="j"])'); page.wait_for_selector('.sheet #fy')
            ok('a plan asks for the time before it can be saved', page.inner_text('.sheet #fy') == 'Pick a time' and (page.click('.sheet #fy') or page.wait_for_timeout(500) or page.query_selector('.sheet #fy') is not None), page.inner_text('.sheet #fy'))
            page.click('.sheet [data-part="am"]')
            second_day(page)
            page.click('.sheet #fy'); page.wait_for_timeout(800)
            ok('Save takes that yard off the list too', waits()['n'] == w0['n'] - 2, [waits(), state(page)['toast']])
            page.click('[data-stopped]'); page.wait_for_timeout(400)
            ok('people who stopped at the card are one line on Today, and it opens the No card list', state(page)['tab'].startswith('People') and page.get_attribute('[data-show="started"]', 'aria-pressed') == 'true')
            page.click('.row[data-cust]'); page.wait_for_selector('.drawer')
            ok('one of them has Text them the link and no day to set', page.query_selector('.drawer .ccard.hot a[href^="sms:"]') is not None and page.query_selector('.drawer [data-c="day"]') is None)
            page.click('.drawer #rch'); page.wait_for_timeout(700)
            ok('I talked to them takes them off', not state(page)['drawer'], state(page)['toast'])
            tab(page, 'Today')

            # A customer who wrote back.
            page.click('[data-nreply]'); page.wait_for_selector('.sheet')
            ok('a reply opens with what they said and a way to answer', page.query_selector('.sheet a[href^="sms:"]') is not None and page.query_selector('.sheet a[href^="tel:"]') is not None)
            page.click('.sheet [data-k="ok"]'); page.wait_for_timeout(600)
            ok('I answered takes it off the list', page.query_selector('[data-nreply]') is None, state(page)['toast'])

            # One yard from today: move it to another day, then skip one.
            n0 = page.inner_text('.hero .hn')
            page.click('.homegrid [data-menu]'); page.wait_for_selector('.sheet [data-k="day"]'); page.click('.sheet [data-k="day"]'); page.wait_for_selector('.sheet [data-to]')
            page.click('.sheet [data-to]'); page.click('.sheet #mv')
            page.wait_for_timeout(800)
            n1 = page.inner_text('.hero .hn')
            ok('a yard moves to another day: today counts one less, and the yard says where it went', n1 != n0 and 'Moved to' in page.inner_text('.homegrid') and not state(page)['sheet'], [n0, n1, state(page)['toast']])

            sign_out(page); page.wait_for_selector('.sheet #qy')
            page.go_back(); page.wait_for_timeout(300)
            s = state(page)
            ok('with a pop up open, back closes the pop up and nothing else', not s['sheet'] and s['tab'].startswith('Today'), s)
            page.go_back(); page.wait_for_timeout(300)
            s = state(page)
            ok('back on the home screen does not drop out of the app: it says to tap again', '/crew/' in s['url'] and 'back again' in s['toast'].lower() and s['tab'].startswith('Today'), s)
            page.wait_for_timeout(3000)
            tab(page, 'People'); page.go_back(); page.wait_for_timeout(350)
            ok('and after that the back button works as before', state(page)['tab'].startswith('Today') and '/crew/' in state(page)['url'])
            ok('the address stays clean: no # is added', state(page)['url'] == '/crew/?demo', state(page)['url'])

            tab(page, 'System check'); page.reload(); page.wait_for_selector('.tab.on', state='attached'); page.wait_for_timeout(600)
            s = state(page)
            ok('a reload on System check comes back there with Back showing', s['tab'].startswith('System check') and s['back'], s)
            page.click('#bk'); page.wait_for_timeout(400)
            ok('and Back still lands on Today', state(page)['tab'].startswith('Today'))
            if size == 'phone':
                vis = page.evaluate("""() => { var m = document.getElementById('mo'), r = m.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth && r.height >= 44 && [...document.querySelectorAll('nav.tabs .tab')].filter(b => b.offsetParent).map(b => b.dataset.tab).join() === 'today,schedule,customers,money'; }""")
                ok('on a phone the bar at the bottom shows four buttons, and Menu is at the top', vis)
                page.click('#mo'); page.wait_for_selector('.sheet .more'); page.go_back(); page.wait_for_timeout(300)
                s = state(page)
                ok('with Menu open, back closes it and stays on the screen', not s['sheet'] and s['tab'].startswith('Today'), s)

            # My route, from the big button on Today. One full yard, tap by tap.
            page.click('.hero [data-tab="route"]'); page.wait_for_timeout(700)
            ok('My route uses the Daylight look, with Office at the top to go back', page.evaluate("() => document.body.classList.contains('sun')") and page.query_selector('#bk') is not None)
            page.click('[data-a="start"]'); page.wait_for_timeout(600)
            if page.query_selector('.sheet #qy'):
                page.click('#qy'); page.wait_for_timeout(500)
            ok('Start route starts the day, not the first yard: the first yard waits for Navigate', page.query_selector('.dock [data-nav]') is not None and page.query_selector('[data-a="arrive"]') is None)
            go_nav(ctx, page)
            ok('Navigate opens the map and starts that yard: the customer got the text, and the button is now I\'m here', 'We texted' in page.inner_text('#app') and page.query_selector('.dock [data-a="arrive"]') is not None, page.inner_text('#app')[:200])
            page.click('[data-a="arrive"]'); page.wait_for_timeout(500)
            ok('the photo button waits for the boxes', page.query_selector('.dock [data-a="photo"]') is None and page.query_selector('[data-a="boxes"]') is not None)
            boxes(page)
            # Yard notes (Joe, Dec 14, 2026): one note per yard for the team, there at every visit.
            page.click('.dock [data-a="note"]'); page.wait_for_selector('.sheet textarea')
            ok('the note box says the customer never sees it', 'never sees' in page.inner_text('.sheet'), page.inner_text('.sheet')[:200])
            page.fill('.sheet textarea', 'Gate sticks. Lift it a little.'); page.click('.sheet [data-k="every"]'); page.wait_for_timeout(500)
            ok('a yard note saves on the yard, and the boxes he tapped stay tapped', 'Gate sticks' in page.inner_text('.ynotes') and page.query_selector('.dock [data-a="photo"]') is not None, page.inner_text('.ynotes'))
            page.click('[data-a="photo"]'); page.wait_for_timeout(2200)
            txt = page.inner_text('#app')
            ok('the photo finishes the yard: Yard 1 done is on the screen and yard 2 is already open', 'Yard 1 done' in page.inner_text('.dband') and 'Yard 2 of' in txt and page.query_selector('.dock [data-nav]') is not None, txt[:260])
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
            page.click('[data-a="cant"]'); page.wait_for_timeout(300)
            page.click('[data-r="gate_locked"]'); page.click('[data-a="cantgo"]'); page.wait_for_timeout(700)
            ok('Can\'t do it marks the yard, says so, and opens the next one', 'Yard 2 not done' in page.inner_text('.dband') and 'Yard 3 of' in page.inner_text('#app'), page.inner_text('#app')[:240])
            back = page.query_selector('#app [data-back]')
            ok('and there is a way back to it', back is not None)
            page.go_back(); page.wait_for_timeout(350)
            ok('back from My route is Today, and the route is not lost', state(page)['tab'].startswith('Today'))
            ok('Today shows the yard that was not done, with Move it', page.query_selector('[data-nmove]') is not None)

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
        # ?demo&hold keeps the texts waiting for Send text, the way test mode does.
        for w, hgt in ((466, 678), (375, 667), (844, 390)) if part('short') else ():
            sz = '%dx%d' % (w, hgt)
            print('\nRoute screens at %s' % sz)
            ctx = browser.new_context(viewport={'width': w, 'height': hgt}, is_mobile=w < 800, has_touch=True)
            page = ctx.new_page()
            watch(page, sz)
            page.add_init_script("localStorage.setItem('apw_newapp_dec30', '1')")
            page.goto(BASE + '/crew/?demo&hold')
            page.wait_for_selector('.need')
            ok('%s: the words on the bar at the bottom are 13 px or more' % sz, page.evaluate("() => [...document.querySelectorAll('nav.tabs .tab span')].filter(e => e.offsetParent).every(e => parseFloat(getComputedStyle(e).fontSize) >= 13)"))
            page.click('.hero [data-tab="route"]'); page.wait_for_timeout(700)
            page.click('[data-a="start"]'); page.wait_for_timeout(600)
            if page.query_selector('.sheet #qy'):
                page.click('#qy'); page.wait_for_timeout(500)
            go_nav(ctx, page)
            say = page.inner_text('.dock')
            ok('%s: with the text still waiting, the Drive screen does not say we texted' % sz, 'We texted' not in say and 'Send text' in say, say)
            if hgt < 500:
                page.evaluate('window.scrollTo(0, 0)')
                ok('%s: the address shows under the top bar, nothing stuck covers it' % sz, page.evaluate("() => { var a = document.querySelector('.addr').getBoundingClientRect(); return a.top >= 0 && a.bottom <= innerHeight && getComputedStyle(document.querySelector('.dock')).position === 'static' && getComputedStyle(document.querySelector('header.bar')).position === 'static'; }"))
            page.click('[data-a="arrive"]'); page.wait_for_timeout(600)
            ok('%s: in the yard there is no "on the way" Send text row' % sz, page.query_selector('.sendrow') is None)
            page.evaluate('window.scrollTo(0, 0)')
            page.click('[data-a="boxes"]'); page.wait_for_timeout(900)
            seen = page.evaluate("() => { var b = document.querySelector('[data-ck]:not(.on)').getBoundingClientRect(), d = document.querySelector('.dock'), lim = getComputedStyle(d).position === 'sticky' ? d.getBoundingClientRect().top : innerHeight; return b.top >= 0 && b.bottom <= lim; }")
            ok('%s: a tap on "Tap the boxes first" brings the first box into view, above the foot' % sz, seen)
            boxes(page)
            page.click('[data-a="photo"]'); page.wait_for_timeout(2600)
            done = page.inner_text('.dband')
            ok('%s: with the done text still waiting, the green band does not say the photo went' % sz, 'got the photo' not in done and 'Send text' in done, done[:160])
            ok('%s: no crash' % sz, not problems, problems[:3])
            ctx.close()

        # What each screen must hold to be easy (redesign, Dec 30, 2026).
        if part('look'):
            print('\nEasy to read and to tap')
            ctx = browser.new_context(viewport={'width': 375, 'height': 667}, is_mobile=True, has_touch=True)
            page = ctx.new_page()
            watch(page, 'look')
            page.goto(BASE + '/crew/?demo')
            page.wait_for_selector('.need'); page.wait_for_timeout(400)
            orange = "() => { var r = [...document.querySelectorAll('.sheet,.drawer')].pop() || document; return [...r.querySelectorAll('.btn:not(.ghost):not(.wait)')].filter(b => b.offsetParent).length; }"
            ok('Today has one orange button', page.evaluate(orange) == 1, page.evaluate(orange))
            ok('Today has no texts button on a normal day', page.query_selector('[data-o="night"]') is None and 'did not go out' not in page.inner_text('#app').lower())
            page.click('[data-menu]'); page.wait_for_selector('.sheet'); page.wait_for_timeout(200)
            menu = page.evaluate("() => { var p = document.querySelector('.sheet .pane') || document.querySelector('.sheet'); return { h: p.scrollHeight, small: [...p.querySelectorAll('button,a')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 44).map(b => b.textContent) } }")
            ok('the yard menu is under 900 px tall, with nothing under 44 px to tap', menu['h'] < 900 and not menu['small'], menu)
            page.keyboard.press('Escape'); page.wait_for_timeout(200)
            for name in ('Schedule', 'People', 'Money'):
                tab(page, name)
                ok('%s has one orange button or none' % name, page.evaluate(orange) <= 1, page.evaluate(orange))
            tab(page, 'People'); page.click('.row[data-cust]'); page.wait_for_selector('.drawer'); page.wait_for_timeout(200)
            ok('a customer who is fine has no orange button', page.evaluate(orange) == 0, page.evaluate(orange))
            ctx.close()
            # What a scooper sees when the app opens.
            ctx = browser.new_context(viewport={'width': 375, 'height': 667}, is_mobile=True, has_touch=True)
            page = ctx.new_page()
            watch(page, 'scooper demo')
            page.goto(BASE + '/crew/?demo&as=crew'); page.wait_for_selector('[data-a="start"]'); page.wait_for_timeout(300)
            taps = 0
            page.click('[data-a="start"]'); page.wait_for_timeout(600)
            if page.query_selector('.sheet #qy'):
                page.click('#qy'); page.wait_for_timeout(500)
            ok('driving: one orange button', page.evaluate(orange) == 1, page.evaluate(orange))
            go_nav(ctx, page); taps += 1
            page.evaluate('window.scrollTo(0, 9999)')
            page.click('[data-a="arrive"]'); page.wait_for_timeout(500); taps += 1
            ok('I\'m here opens the yard at its top, not half way down', page.evaluate('window.scrollY') == 0, page.evaluate('window.scrollY'))
            ok('the yard has a Call button', page.query_selector('.dock a[href^="tel:"]') is not None)
            taps += page.evaluate("() => document.querySelectorAll('[data-ck]').length"); boxes(page)
            ok('in the yard: one orange button', page.evaluate(orange) == 1, page.evaluate(orange))
            page.click('[data-a="photo"]'); page.wait_for_timeout(2200); taps += 1
            ok('one whole yard is six taps and the camera, and the next yard is open', taps <= 6 and 'Yard 2 of' in page.inner_text('#app'), taps)
            page.click('[data-a="cant"]'); page.wait_for_timeout(400)
            ok('Can\'t do it has Call too', page.query_selector('#app a[href^="tel:"]') is not None)
            page.click('#so'); page.wait_for_selector('.sheet #qy'); page.go_back(); page.wait_for_timeout(200)
            ok('and nothing on the way crashed', not problems, problems[:3])
            ctx.close()

        if part('crew'):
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
            page.goto(BASE + '/crew/'); page.wait_for_selector('.hero'); page.wait_for_timeout(700)
            ok('when the evening texts did not run, Today says so with one button', 'did not go out' in page.inner_text('#app') and len(page.query_selector_all('[data-o="night"]')) == 1)
            page.click('[data-o="night"]'); page.wait_for_timeout(300)
            ok('that button asks before it texts anyone', state(page)['sheet'] and not sent, sent)
            page.click('.sheet [data-k="go"]'); page.wait_for_timeout(400)
            ok('a yes sends them, once', sent == ['POST'], sent)
            page.keyboard.press('Escape'); page.wait_for_timeout(150)
            tab(page, 'People')
            ok('People shows how many new leads wait', '23' in page.inner_text('[data-show="leads"]'), page.inner_text('[data-show="leads"]'))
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
