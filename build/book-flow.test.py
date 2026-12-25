"""Book now in a real browser, the way a new customer walks it (Joe, Dec 21, 2026: "make sure it's easy for people to book").
Run after npm run build:   python3 build/book-flow.test.py
The server and Stripe are pretend: nothing is sent, saved or charged. What it holds:
  the card form is on the screen when the card step opens, whatever the last cleanup answer (it used to start below it on a phone)
  the Back button of the phone goes one screen back, and never out of the form with things typed in
  the quote on the home page is not asked twice: the city, then on
  "My city is not here" shows the waitlist form, not the same city buttons again
  a ZIP code typed at the end of the street line taps its own button
Needs Python Playwright and Chrome (CHROME=/path/to/chrome for another one)."""
import functools
import http.server
import json
import os
import re
import sys
import threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, os.environ.get('OUT_DIR', 'dist'))
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
PRICES = json.load(open(os.path.join(ROOT, 'src', 'prices.json'), encoding='utf8'))['month']
SIZES = {'small phone': (320, 568, 150), 'phone': (390, 664, 250), 'big phone': (430, 790, 250), 'tablet': (820, 1100, 250), 'computer': (1366, 650, 250)}
CONFIG = {'live': True, 'supabaseUrl': 'https://x.supabase.co', 'supabaseAnonKey': 'x', 'stripeKey': 'pk_live_x', 'freeMonth': False, 'visit2': True, 'prices': PRICES, 'mail': True}
STRIPE = """window.Stripe=function(){return{createEmbeddedCheckoutPage:async function(o){window.__paid=o.onComplete;return{
mount:function(el){el.innerHTML='<div data-card style="background:#fff;height:560px">Card number</div>'},destroy:function(){}}}}}"""
passed = failed = 0


def ok(name, cond, extra=''):
    global passed, failed
    if cond:
        passed += 1
        print('  ok   ' + name)
    else:
        failed += 1
        print('  FAIL ' + name + (' ' + str(extra) if extra != '' else ''))


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=DIST))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d' % srv.server_port


def answer(route):
    u = route.request.url
    if '/api/config' in u:
        return route.fulfill(json=CONFIG)
    if '/api/checkout/done' in u:
        return route.fulfill(json={'ok': True})
    if '/api/checkout' in u:
        return route.fulfill(json={'clientSecret': 'cs_x', 'session': 'cs_live_x', 'free': True, 'line': '$0 today. Free initial cleanup. First bill on visit 2. Then $99 a month.'})
    return route.fulfill(json={'list': []})


def outside(route):
    if route.request.url.startswith('https://js.stripe.com/'):
        return route.fulfill(content_type='text/javascript', body=STRIPE)
    return route.abort()


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])

    def visit(path, w, h, first=None):
        ctx = browser.new_context(viewport={'width': w, 'height': h}, has_touch=w < 1024, reduced_motion='reduce')
        ctx.route(re.compile('^https://'), outside)
        ctx.route(BASE + '/api/**', answer)
        page = ctx.new_page()
        page.add_init_script("window.__fbq=[];window.fbq=function(){window.__fbq.push([].slice.call(arguments));}")
        page.set_default_timeout(8000)
        page.errs = []
        page.on('pageerror', lambda e: page.errs.append(str(e)))
        if first:
            page.goto(BASE + first)
        page.goto(BASE + path)
        page.wait_for_timeout(500)
        return page

    ROOTS = 'html.book-open #book-dock, #app[data-board="book"]'
    h1 = lambda page: page.evaluate("(r) => { var b = document.querySelector(r), h = b && b.querySelector('.bh1'); return h ? h.textContent : ''; }", ROOTS)

    def tap(page, sel, text=None):
        loc = page.locator(ROOTS).locator(sel)
        (loc.filter(has_text=text) if text else loc).first.click()
        page.wait_for_timeout(120)

    def about(page):
        for k, v in (('#b-name', 'Pat Tester'), ('#b-phone', '6235550123'), ('#b-email', 'pat@example.com')):
            page.locator(ROOTS).locator(k).fill(v)

    print('The card form is on the screen')
    for name, (w, h, need) in SIZES.items():
        for last in ('1 to 4 weeks', '3+ months'):  # no answer has a fee (Joe, Dec 21, 2026)
            page = visit('/book/?fbclid=x', w, h)
            tap(page, '.bk-cc', 'Goodyear')
            tap(page, '.bk-bar .btn')
            tap(page, '.bk-lc', last)
            about(page)
            page.fill('#b-addr', '123 W Test St')
            tap(page, '.bk-zip', '85338')
            tap(page, '.bk-bar .btn')
            page.wait_for_selector('[data-card]')
            seen = page.evaluate("() => { var c = document.querySelector('[data-card]').getBoundingClientRect(), b = document.querySelector('.bk-body').getBoundingClientRect(); return Math.round(Math.min(b.bottom, innerHeight) - c.top); }")
            words = page.inner_text('.bk-body')
            ok('%s, %s: %d px of the card form show, %d wanted' % (name, last, seen, need), seen >= need)
            if name == 'phone':
                top = words[:words.index('Card number')]
                ok('the price, how to cancel, the card rule and the terms come before the form', all(x in top for x in ('today', 'Cancel anytime. Call or text 623.309.6104.', 'No prepaid or gift cards.', 'Terms')) and '$0 today' in top and 'visit 2' in top and 'fee' not in top, top)
                ok('the plan and the free deodorizing are still on the card step', 'Weekly, 2 dogs' in words and 'Deodorizing treatment' in words)
            ok('%s: no script error' % name, not page.errs, page.errs)
            page.context.close()

    print('The Back button of the phone')
    page = visit('/book/?fbclid=x', 390, 664, first='/faq/')
    tap(page, '.bk-cc', 'Goodyear')
    tap(page, '.bk-bar .btn')
    tap(page, '.bk-lc', '1 to 4 weeks')
    about(page)
    page.fill('#b-addr', '123 W Test St, Goodyear 85338')
    page.wait_for_timeout(150)
    ok('a ZIP code typed with the street taps its button', page.get_attribute('.bk-zip:has-text("85338")', 'aria-checked') == 'true')
    tap(page, '.bk-bar .btn')
    page.wait_for_selector('[data-card]')
    page.go_back(); page.wait_for_timeout(250)
    ok('Back on the card step opens about you, with the name still there', h1(page) == 'Tell us about you.' and page.input_value('#b-name') == 'Pat Tester', h1(page))
    page.go_back(); page.wait_for_timeout(250)
    ok('Back again opens the last cleanup question', h1(page).startswith('How long has it been'), h1(page))
    tap(page, '.ibtn[aria-label="Go back"]')
    page.wait_for_timeout(250)
    ok('the arrow in the form goes one screen back too', 'How many dogs?' in page.inner_text('.bk-body'))
    page.go_back(); page.wait_for_timeout(400)
    ok('Back on the first screen leaves the page, one press', page.url.endswith('/faq/'), page.url)
    page.context.close()

    print('The quote on the home page')
    page = visit('/', 390, 664)
    before = page.evaluate('history.length')
    page.click('[data-qz-dogs="2"]'); page.wait_for_timeout(200)
    page.click('[data-qz-book]'); page.wait_for_timeout(300)
    body = page.inner_text('#book-dock .bk-body')
    ok('Book now asks only the city, and says what was picked', h1(page) == 'Where is your yard?' and 'Weekly, 2 dogs' in body and 'How many dogs?' not in body, body[:120])
    tap(page, '.bk-cc', 'Buckeye')
    ok('one tap on the city goes on', h1(page).startswith('How long has it been'), h1(page))
    page.go_back(); page.wait_for_timeout(250)
    ok('Back goes to the city, the sheet stays open', h1(page) == 'Where is your yard?', h1(page))
    page.go_back(); page.wait_for_timeout(250)
    ok('Back on the city closes the sheet and stays on the home page', page.evaluate("!document.documentElement.classList.contains('book-open')") and page.url == BASE + '/')
    page.click('[data-qz-book]'); page.wait_for_timeout(250)
    tap(page, '.bk-cc', 'Buckeye')
    tap(page, '.bk-lc', 'Within the last week')
    tap(page, '.bk-x')
    page.wait_for_timeout(300)
    ok('X closes the sheet from any screen', page.evaluate("!document.documentElement.classList.contains('book-open')") and page.url == BASE + '/')
    ok('and takes its history entries along: the page is where it was', page.evaluate("!(history.state && history.state.apwBook)"))
    page.click('[data-qz-book]'); page.wait_for_timeout(250)
    ok('Book now again comes back to about you', h1(page) == 'Tell us about you.', h1(page))
    about(page)
    page.locator('#book-dock #b-addr').fill('123 N Test St 85326')
    tap(page, '.bk-bar .btn')
    page.wait_for_selector('[data-card]')
    page.evaluate('window.__paid()'); page.wait_for_timeout(400)
    ok('paid: You are booked!', h1(page) == 'You are booked!', h1(page))
    fbq = page.evaluate('window.__fbq || []')
    start = [a for a in fbq if a and a[0] == 'track' and a[1] == 'StartTrial']
    sub = [a for a in fbq if a and a[0] == 'track' and a[1] == 'Subscribe']
    buy = [a for a in fbq if a and a[0] == 'track' and a[1] == 'Purchase']
    ok('the $0 today booking fires Meta StartTrial and Subscribe at once, same card form id, and no Purchase', len(start) == 1 and len(sub) == 1 and start[0][3].get('eventID') == 'bk_cs_live_x' and sub[0][3].get('eventID') == 'bk_cs_live_x' and start[0][2].get('value') == 99 and not buy, fbq)
    page.go_back(); page.wait_for_timeout(400)
    ok('Back after booking closes the sheet, never the card step again', page.evaluate("!document.documentElement.classList.contains('book-open')") and page.url == BASE + '/', h1(page))
    ok('no script error on the way', not page.errs, page.errs)
    page.context.close()

    print('My city is not here')
    page = visit('/book/?fbclid=x', 390, 664)
    tap(page, '.bk-other')
    r = page.evaluate("() => { var a = document.querySelector('.bk-box').getBoundingClientRect(), b = document.querySelector('.bk-body').getBoundingClientRect(); return [a.top - b.top, b.height]; }")
    ok('the waitlist form is at the top of the screen', 0 <= r[0] < 80, r)
    page.go_back(); page.wait_for_timeout(250)
    ok('Back goes to the city buttons', 'How many dogs?' in page.inner_text('.bk-body'))
    page.context.close()
    browser.close()

print('\n%d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
