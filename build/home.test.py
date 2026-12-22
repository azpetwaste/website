"""The home page in a real browser: the instant quote, the phone, the truck, the yard slider, the gate, the videos, the Christmas pieces, and all of it by thumb.

    npm run build && python3 build/home.test.py

It starts build/serve.mjs itself (dist/ with _headers, _redirects and the server). No keys and no database are needed.
"""
import json
import os
import re
import subprocess
import sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PORT = int(os.environ.get('PORT', '8793'))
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
    print(('  ok   ' if cond else '  FAIL ') + label + ('  ' + json.dumps(extra)[:240] if extra is not None and not cond else ''))


def open_home(browser, w, h, **kw):
    """A fresh visit. page.videos lists every video file asked for, and whether the page had finished loading by then."""
    ctx = browser.new_context(viewport={'width': w, 'height': h}, **kw)
    page = ctx.new_page()
    page.videos = []
    page.add_init_script("window.__loaded = 0; addEventListener('load', () => { window.__loaded = performance.now(); });")
    page.on('request', lambda r: page.videos.append(r.url.split('/')[-1]) if '.mp4' in r.url else None)
    page.on('pageerror', lambda e: problems.append('%d crash: %s' % (w, str(e)[:200])))
    page.on('console', lambda m: problems.append('%d: %s' % (w, m.text[:200])) if m.type == 'error' and ('Content Security Policy' in m.text or 'Refused to' in m.text) else None)
    page.goto(BASE + '/', wait_until='load')
    page.wait_for_timeout(500)
    return ctx, page


def show(page, sel):
    page.evaluate("s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); scrollTo(0, r.top + scrollY - Math.max(80, (innerHeight - r.height) / 2)); }", sel)
    page.wait_for_timeout(350)


def drag(page, sel, a, b):
    r = page.query_selector(sel).bounding_box()
    y = r['y'] + min(r['height'] / 2, 200)
    page.mouse.move(r['x'] + r['width'] * a, y)
    page.mouse.down()
    page.mouse.move(r['x'] + r['width'] * b, y, steps=10)
    page.mouse.up()


def text(page, sel):
    return (page.text_content(sel) or '').strip()


# how many Christmas pieces a person can see
XM = "() => [...document.querySelectorAll('.pg .xm')].filter((e) => getComputedStyle(e).display !== 'none' && !e.parentElement.closest('.xm')).length"

try:
    prices = json.load(open(os.path.join(ROOT, 'src/prices.json')))
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])

        print('Phone, 390 by 844')
        ctx, page = open_home(browser, 390, 844, has_touch=True)
        first = page.evaluate("() => performance.getEntriesByType('resource').filter((r) => r.name.includes('.mp4')).map((r) => r.startTime > window.__loaded)")
        ok('no video file is asked for before the page has loaded', all(first), first)
        page.wait_for_timeout(1500)
        ok('then one film file comes, the small one for a phone', page.videos and set(page.videos) == {'header-tall-v1.mp4'}, page.videos)
        ok('one h1', page.evaluate("() => document.querySelectorAll('h1').length") == 1)
        ok('the quote is on the first screen, with the four dog buttons', page.evaluate("() => { const r = document.querySelector('.qz-dogs').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }"))
        ok('no price shows before a tap', '$' not in page.inner_text('.qz'), page.inner_text('.qz'))
        ok('the first screen says licensed, bonded and insured, no contract, cancel anytime', all(t in page.inner_text('.hm-hero') for t in ('Licensed, bonded and insured.', 'No contract', 'Cancel anytime')))
        page.click('[data-qz-dogs="2"]')
        page.wait_for_timeout(700)
        ok('two dogs: a price and Book now are on the screen', '$' in page.inner_text('.qz-tot') and page.evaluate("() => { const r = document.querySelector('.qz-go').getBoundingClientRect(); return r.top > 0 && r.bottom <= innerHeight; }"), page.inner_text('.qz-tot'))
        ok('the price is the one in src/prices.json', re.search(r'\$(\d+)', page.inner_text('.qz-tot')).group(1) in json.dumps(prices))

        show(page, '.hm-stage')
        page.click('.hm-tabs [data-go="2"]')
        page.wait_for_timeout(400)
        ok('step 2 shows the truck, 8 minutes away', page.get_attribute('[data-visit]', 'data-s') == '2' and text(page, '[data-tk-min]') == '8', text(page, '[data-tk-min]'))
        drag(page, '[data-drag="truck"]', .08, .6)
        half = int(text(page, '[data-tk-min]'))
        ok('drag the slider and the minutes go down', 0 < half < 8, half)
        page.focus('[data-drag="truck"] .hm-rng')
        page.keyboard.press('End')
        ok('the End key brings the truck to the house', text(page, '[data-tk-who]') == 'Juan is here' and text(page, '[data-tk-min]') == '0', text(page, '[data-tk-who]'))
        page.keyboard.press('Home')
        t = page.query_selector('[data-tk-truck]').bounding_box()
        page.mouse.move(t['x'] + t['width'] / 2, t['y'] + t['height'] / 2)
        page.mouse.down()
        page.mouse.move(t['x'] - 70, t['y'] + 90, steps=8)
        page.mouse.up()
        ok('the truck itself can be pulled down the road', int(text(page, '[data-tk-min]')) < 8, text(page, '[data-tk-min]'))
        page.wait_for_timeout(1500)
        ok('nothing moves on by itself after a touch', page.get_attribute('[data-visit]', 'data-s') == '2')
        ok('the clip in the phone was not asked for yet', 'visit-loop-v1.mp4' not in page.videos, page.videos)
        page.click('.hm-tabs [data-go="3"]')
        page.wait_for_timeout(1200)
        ok('step 3 plays the real clip', 'visit-loop-v1.mp4' in page.videos and page.evaluate("() => { const v = document.querySelector('[data-loop] video'); return !!v && !v.paused && v.muted; }"))
        page.click('.hm-tabs [data-go="4"]')
        page.wait_for_timeout(400)
        ok('step 4 stops the clip and shows the done page', page.get_attribute('[data-visit]', 'data-s') == '4' and page.evaluate("() => document.querySelector('[data-loop] video').paused"))

        show(page, '[data-drag="yard"]')
        v0 = page.input_value('[data-drag="yard"] .hm-rng')
        drag(page, '[data-drag="yard"]', .3, .9)
        v1 = page.input_value('[data-drag="yard"] .hm-rng')
        page.focus('[data-drag="yard"] .hm-rng')
        page.keyboard.press('Home')
        ok('the yard slider follows the finger and the keys', int(v1) > 80 and int(v1) > int(v0) and page.input_value('[data-drag="yard"] .hm-rng') == '0', [v0, v1])

        show(page, '[data-gate]')
        shut = "() => document.querySelector('[data-gate]').classList.contains('is-shut')"
        drag(page, '[data-drag="gate"]', .1, .35)
        page.wait_for_timeout(700)
        ok('let go early and the gate swings back open', not page.evaluate(shut) and int(page.input_value('[data-drag="gate"] .hm-rng')) == 0)
        drag(page, '[data-drag="gate"]', .1, .85)
        page.wait_for_timeout(900)
        ok('slide it most of the way and it shuts, and the gate photo drops in', page.evaluate(shut) and page.is_visible('[data-gate] .print'))
        page.click('[data-gate-open]')
        page.wait_for_timeout(1000)
        ok('"Open it and try again" opens it', not page.evaluate(shut))
        page.focus('[data-drag="gate"] .hm-rng')
        page.keyboard.press('End')
        page.wait_for_timeout(200)
        ok('the End key shuts it too', page.evaluate(shut))

        show(page, '[data-clips]')
        page.wait_for_timeout(1500)
        playing = "() => [...document.querySelectorAll('.hm-clip video')].filter((v) => !v.paused).length"
        ok('one of the three videos plays, not all of them', page.evaluate(playing) == 1, page.evaluate(playing))
        page.evaluate('() => scrollTo(0, 0)')
        page.wait_for_timeout(600)
        ok('it stops when it is off the screen', page.evaluate(playing) == 0)

        on = page.evaluate(XM)
        lights = page.evaluate("() => !!document.querySelector('.xl') && !document.documentElement.classList.contains('xl-over')")
        ok('the Christmas pieces are there while the lights are up, and gone when they are not', (on > 5) if lights else on == 0, [lights, on])
        page.evaluate("() => document.documentElement.classList.add('xl-over')")
        ok('they all go away with the lights', page.evaluate(XM) == 0, page.evaluate(XM))
        ctx.close()

        print('A thumb on a phone, 390 by 664 (an iPhone with the browser bars up)')
        ctx, page = open_home(browser, 390, 664, has_touch=True, is_mobile=True)
        cd = ctx.new_cdp_session(page)

        def thumb(x1, y1, x2, y2, n=10):
            """A real touch, so the browser may take it over to scroll the page, the way a phone does."""
            cd.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x1, 'y': y1}]})
            for i in range(1, n + 1):
                cd.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x1 + (x2 - x1) * i / n, 'y': y1 + (y2 - y1) * i / n}]})
                page.wait_for_timeout(16)
            cd.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
            page.wait_for_timeout(400)

        where = lambda sel: page.query_selector(sel).bounding_box()
        at = lambda name: int(page.input_value('[data-drag="%s"] .hm-rng' % name))
        top = lambda: page.evaluate('() => scrollY')
        ok('the first screen has no greeting on it', 'Merry Christmas' not in page.inner_text('.hm-hero'))
        for name in ('yard', 'gate'):
            show(page, '[data-drag="%s"]' % name)
            r, v, y = where('[data-drag="%s"]' % name), at(name), top()
            thumb(r['x'] + r['width'] * .6, r['y'] + r['height'] * .6, r['x'] + r['width'] * .62, r['y'] + r['height'] * .6 - 160)
            ok('a scroll that starts on the %s slider scrolls the page and leaves the slider alone' % name, at(name) == v and top() > y + 60, [v, at(name), top() - y])
        show(page, '[data-drag="yard"]')
        r = where('[data-drag="yard"]')
        page.touchscreen.tap(r['x'] + r['width'] * .8, r['y'] + r['height'] / 2)
        page.wait_for_timeout(700)
        ok('a tap on the yard brings the line to the finger', abs(at('yard') - 80) < 8, at('yard'))
        show(page, '[data-drag="gate"]')
        r = where('[data-drag="gate"]')
        page.touchscreen.tap(r['x'] + r['width'] * .6, r['y'] + r['height'] / 2)
        page.wait_for_timeout(1500)
        ok('a tap on "Slide to shut the gate" shuts it too', page.evaluate(shut))
        show(page, '.hm-tabs')
        page.tap('.hm-tabs [data-go="2"]')
        page.wait_for_timeout(900)
        fits = page.evaluate("() => [document.querySelector('.hm-tabs').getBoundingClientRect().top - document.querySelector('.hdr').getBoundingClientRect().bottom, innerHeight - document.querySelector('.hm-stage').getBoundingClientRect().bottom]")
        ok('after a tap on a step, the four buttons and the whole phone are on the screen', min(fits) >= -1, fits)
        r = where('[data-drag="truck"]')
        page.touchscreen.tap(r['x'] + 22, r['y'] + r['height'] / 2)
        page.wait_for_timeout(3200)
        ok('a tap on the truck button drives it to the house', text(page, '[data-tk-who]') == 'Juan is here', text(page, '[data-tk-who]'))
        r = where('.hm-stage')
        steps = []
        for a, b in ((.7, .3), (.7, .3), (.3, .7)):
            thumb(r['x'] + r['width'] * a, r['y'] + r['height'] * .25, r['x'] + r['width'] * b, r['y'] + r['height'] * .26)
            steps.append(page.get_attribute('[data-visit]', 'data-s'))
        ok('a swipe on the phone goes to the next step and back', steps == ['3', '4', '3'], steps)
        ctx.close()

        print('Less motion')
        ctx, page = open_home(browser, 1440, 900, reduced_motion='reduce')
        page.wait_for_timeout(1500)
        for s in ('.hm-stage', '[data-clips]'):
            show(page, s)
            page.wait_for_timeout(700)
        ok('no video is asked for and no step moves by itself', page.videos == [] and page.get_attribute('[data-visit]', 'data-s') == '1', page.videos)
        page.click('.hm-clip')
        page.wait_for_timeout(1000)
        ok('a tap still plays a video', len(page.videos) >= 1, page.videos)
        ctx.close()

        print('Every width')
        for w, h in ((320, 568), (360, 640), (600, 900), (768, 1024), (1024, 768), (1240, 800), (1920, 1080)):
            ctx, page = open_home(browser, w, h)
            page.click('[data-qz-dogs="2"]')
            page.wait_for_timeout(500)
            r = page.evaluate("() => [document.documentElement.scrollWidth - innerWidth, Math.round(document.querySelector('.qz-go').getBoundingClientRect().bottom - innerHeight)]")
            ok('%d by %d: no sideways scroll%s' % (w, h, '' if h < 600 else ', and Book now is on the screen after the tap'), r[0] <= 0 and (h < 600 or r[1] <= 0), r)
            ctx.close()
        ok('no script error and no broken security rule', not problems, problems[:3])
        browser.close()
finally:
    srv.terminate()

print('\n%d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
