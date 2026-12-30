"""Takes every screen of the training video from the demo on this computer. No Google and no live site needed.

    npm run build && node build/serve.mjs &          (PORT=8788)
    python3 docs/video/shots.py OUT_DIR

Writes OUT_DIR/s01.png ... one screen for each line of lines.json that shows a screen (clips.json names them). The
customer's truck link (s16) is the real page with a made up visit, since Dec 11, 2026. Since Dec 11, 2026 the video is "New app. Watch this first.": the
scooper's day first, then one screen for the office. The button to tap on each screen has a blue ring (`ring`), so a
scooper who does not read well can follow the taps. The Google Maps script is answered with maps_shim.js, and the
demo is told it has a maps key, so the route map draws. The pages load their font (Archivo) from this computer's
server, so the screens use the app's real font with nothing to download (since Yard sign, Dec 14, 2026)."""
import asyncio, json, os, sys, time
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
BASE = os.environ.get('BASE', 'http://127.0.0.1:8788')
SHIM = open(os.path.join(HERE, 'maps_shim.js')).read()
DEBUG = os.environ.get('DEBUG')
RING = '#1E6BFF'

async def page(ctx, url):
    pg = await ctx.new_page()
    async def maps(route): await route.fulfill(status=200, content_type='text/javascript', body=SHIM)
    async def withkey(route):
        r = await route.fetch(); d = await r.json(); d['mapsKey'] = 'video'
        await route.fulfill(status=200, content_type='application/json', body=json.dumps(d))
    await pg.route('https://maps.googleapis.com/**', maps)
    await pg.route('**/api/demo/week*', withkey)
    # The "New app. Watch this first." card is the video itself: it is not shown inside the video.
    await pg.add_init_script("try { localStorage.setItem('apw_newapp_dec11', '1') } catch (e) {}")
    pg.on('pageerror', lambda e: print('PAGE ERROR', str(e)[:300]))
    await pg.goto(BASE + url); await pg.wait_for_timeout(3500)
    return pg

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)  # CHROME: a browser of your own, as in build/nav.test.py
        ctx = await b.new_context(viewport={'width': 375, 'height': 812}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = await page(ctx, '/crew/?demo')

        async def shot(n, wait=600, toast=False, ring=None):
            await pg.wait_for_timeout(wait)
            if not toast: await pg.evaluate("document.querySelectorAll('.toast').forEach(t => t.remove())")
            # Texts send on their own on the live site (Twilio is on), so the "Send text" row of the demo is not shown.
            await pg.evaluate("document.querySelectorAll('.sendrow').forEach(t => t.remove())")
            await pg.evaluate("document.querySelectorAll('[data-vring]').forEach(e => { e.style.outline = ''; e.removeAttribute('data-vring'); })")
            if ring:
                found = await pg.evaluate("""([s, c]) => { var e = document.querySelector(s); if (!e) return false;
                  e.setAttribute('data-vring', '1'); e.style.outline = '5px solid ' + c; e.style.outlineOffset = '4px'; e.style.borderRadius = e.style.borderRadius || '14px'; return true; }""", [ring, RING])
                if not found: print('  no ring for', ring)
            await pg.screenshot(path=os.path.join(OUT, 's%02d.png' % n)); print('shot', n)
        async def dump(tag):
            if DEBUG: print('==', tag, await pg.evaluate("[...document.querySelectorAll('.sheet button, #app button, #app a')].filter(e=>e.offsetParent).map(b=>(b.id?'#'+b.id:'')+JSON.stringify(b.dataset)+'|'+(b.innerText||'').trim().slice(0,30)).join('  ')"))
        async def into(sel, off=90):
            await pg.evaluate("([s,o]) => { var e = document.querySelector(s); if (e) window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - o); }", [sel, off])
        async def top(): await pg.evaluate("window.scrollTo(0, 0)")
        async def consent():
            if await pg.query_selector('.sheet #qy'): await pg.click('.sheet #qy'); await pg.wait_for_timeout(800)

        # 17 the office: Today is home, and everyone who signed up is on top of it (Joe, Dec 30, 2026)
        await pg.wait_for_selector('.need'); await pg.wait_for_timeout(500); await top()
        await shot(17, 100, ring='#newp [data-setday]')
        # 25 Set the day: a tile for each day, then morning or afternoon
        await pg.click('#newp [data-setday]:not([data-setday^="j"])'); await pg.wait_for_selector('.sheet #fy')
        await pg.click('.sheet [data-part="am"]'); await shot(25, 300, ring='.sheet #fy')
        await pg.click('.sheet #fn'); await pg.wait_for_timeout(300)
        # 22 a one time cleanup in the same list: the day, the time, the hours, the price
        await pg.click('#newp [data-setday^="j"]'); await pg.wait_for_selector('.sheet #fy')
        await pg.click('.sheet [data-part="am"]'); await pg.evaluate("document.querySelector('.sheet .pane').scrollTop = 9999")
        await shot(22, 300, ring='.sheet #fy')
        await pg.click('.sheet #fn'); await pg.wait_for_timeout(300)
        # 27 Needs you, and 23 Charge it
        await into('.homegrid .sect:nth-of-type(2)', 80); await shot(27, 200)
        await shot(23, 100, ring='[data-once="charge"]')
        # 28 the Schedule: the week and one day
        await pg.click('nav.tabs [data-tab="schedule"]'); await pg.wait_for_timeout(900); await top()
        await shot(28, 300, ring='.wk')
        # 18 People: search, then tap a person
        await pg.click('nav.tabs [data-tab="customers"]'); await pg.wait_for_timeout(900); await top()
        await shot(18, 300, ring='.search')
        # 26 the people who stopped at the card
        await pg.click('[data-show="started"]'); await pg.wait_for_timeout(500); await top()
        await shot(26, 200, ring='[data-show="started"]')
        # 21 a customer's card did not work: Text them the link (Joe, Dec 21, 2026)
        await pg.click('nav.tabs [data-tab="money"]'); await pg.wait_for_timeout(700); await pg.click('.btn[data-cust]'); await pg.wait_for_selector('.drawer .hot')
        await shot(21, 500, ring='.drawer .hot .btn')
        await pg.click('#dx'); await pg.wait_for_timeout(300)
        # 19 Menu: My route, Texts, Team, System check
        await pg.click('#mo'); await pg.wait_for_timeout(500); await shot(19, 200)
        await pg.close()

        # The scooper's day, as a scooper sees it.
        pg = await page(ctx, '/crew/?demo&as=crew')
        # A note for the first yard, so the yard screen shows what a note looks like.
        await pg.click('.yrow .ytap[data-yard], .ytap[data-yard]'); await pg.click('.sheet #ya')
        await pg.fill('.sheet #na', 'Gray dog gets out. Close the gate fast.'); await pg.click('.sheet [data-k="every"]'); await pg.wait_for_timeout(700)
        # 1 the day before Start route
        await pg.wait_for_timeout(1500); await top(); await dump('ready'); await shot(1, 900)
        # 2 Change the order: the arrows and Do next
        await pg.click('[data-o="edit"]'); await pg.wait_for_timeout(500); await into('.ohead', 80)
        await shot(2, ring='.yrow [data-o="down"]')
        # 3 what it costs, and the way back to the app's order
        await pg.click('.yrow [data-o="down"]'); await pg.wait_for_timeout(900); await into('.ohead', 80)
        await shot(3, 300, toast=True, ring='[data-o="best"]')
        await pg.click('[data-o="best"]'); await pg.wait_for_timeout(900)
        if await pg.query_selector('[data-o="edit"]'): await pg.click('[data-o="edit"]'); await pg.wait_for_timeout(400)
        # 4 Start route
        await top(); await shot(4, ring='[data-a="start"]')
        # 5 Tap Navigate (yard 1 waits for it)
        await pg.click('[data-a="start"]'); await pg.wait_for_timeout(900); await consent(); await top(); await dump('drive')
        await shot(5, ring='.dock [data-nav]')
        # 6 back from the map: the customer can see the truck, tap I'm here
        async with ctx.expect_page() as pop:
            await pg.click('.dock [data-nav]')
        mp = await pop.value; await mp.close(); await pg.bring_to_front(); await pg.wait_for_timeout(1200); await top()
        await shot(6, ring='[data-a="arrive"]')
        # 7 the yard: gate code and notes
        await pg.click('[data-a="arrive"]'); await pg.wait_for_timeout(800); await top(); await dump('yard')
        await shot(7, ring='.gband')
        # 20 a note: for today, or for every visit
        await pg.click('.dock [data-a="note"]'); await pg.wait_for_selector('.sheet #na'); await pg.fill('.sheet #na', 'New puppy. Look before you open the gate.')
        await pg.evaluate("document.activeElement.blur()"); await shot(20, 200, ring='.sheet [data-k="every"]')
        await pg.click('.sheet [data-k="x"]'); await pg.wait_for_timeout(200)
        # 13 camera trouble
        await pg.click('.dock [data-a="help"]'); await pg.wait_for_timeout(400); await shot(13, ring='.sheet #hu')
        await pg.click('.sheet #hb'); await pg.wait_for_timeout(300)
        # 8 the boxes, then Take gate photo
        for k in await pg.evaluate("[...document.querySelectorAll('[data-ck]')].map(b => b.dataset.ck)"):
            await pg.click('[data-ck="%s"]' % k); await pg.wait_for_timeout(150)
        await top(); await shot(8, ring='.dock [data-a="photo"]')
        # 10 the photo, with the date and time on it, on its way
        await pg.click('.dock [data-a="photo"]'); await pg.wait_for_selector('img.shot'); await top(); await shot(10, 50, ring='img.shot')
        # 11 yard done, and the next yard is open
        await pg.wait_for_selector('.dband'); await pg.wait_for_timeout(600); await top(); await dump('done')
        await shot(11, ring='.dock [data-nav]')
        # 14 do another yard first: All my yards, the yard, Do this yard next
        await pg.click('[data-a="yards"]'); await pg.wait_for_timeout(400)
        rows = await pg.query_selector_all('.yrow .ytap[data-yard]')
        await rows[3].click(); await pg.wait_for_timeout(500); await dump('sheet')
        await shot(14, ring='.sheet #yg')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        # 15 Can't do it: pick why, Tell the office
        await top(); await pg.click('.dock [data-a="cant"]'); await pg.wait_for_timeout(500)
        await pg.click('.rtile'); await pg.wait_for_timeout(400); await dump('cant')
        await shot(15, ring='[data-a="cantgo"]')
        await pg.close()
        # 24 too early for the time we promised: call first (audit, Dec 30, 2026)
        pg = await page(ctx, '/crew/?demo&as=crew&early')
        await pg.click('[data-a="start"]'); await pg.wait_for_timeout(800); await consent(); await top()
        await shot(24, 300, ring='#early')
        await pg.close()
        # 12 no signal (Dec 15, 2026): the taps and the gate photo wait on the phone, the yellow bar counts them
        pg = await page(ctx, '/crew/?demo&as=crew&nosignal=99')
        await pg.click('[data-a="start"]'); await pg.wait_for_timeout(800); await consent()
        await pg.click('[data-a="onway"]'); await pg.wait_for_timeout(600)
        await pg.click('[data-a="arrive"]'); await pg.wait_for_timeout(900)
        for k in await pg.evaluate("[...document.querySelectorAll('[data-ck]')].map(b => b.dataset.ck)"):
            await pg.click('[data-ck="%s"]' % k); await pg.wait_for_timeout(150)
        await pg.click('.dock [data-a="photo"]')
        await pg.wait_for_selector('.dband'); await pg.wait_for_function("() => /No signal/.test((document.querySelector('.obar') || {}).textContent || '')")
        await top(); await shot(12, 100, ring='.obar')
        await pg.close()
        # 16 what the customer sees: the truck link on the way, with a made up visit (the page is the real one; only its
        # answer from /api/track is made up, so the truck and the home are not anyone's).
        pg = await ctx.new_page()
        now = time.time()
        iso = lambda s: time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(now + s))
        visit = {'status': 'on_the_way', 'signal': 'live', 'day': time.strftime('%Y-%m-%d'), 'dayName': 'Tuesday', 'scooper': 'Juan', 'routeLive': True,
                 'stopsAway': 1, 'miles': 2.4, 'eta': iso(7 * 60 + 20), 'seen': iso(-12), 'progress': 0.4, 'mapsKey': 'video',
                 'truck': {'lat': 33.6347, 'lng': -112.3631, 'heading': 250}, 'home': {'lat': 33.6292, 'lng': -112.3955}}
        async def maps(route): await route.fulfill(status=200, content_type='text/javascript', body=SHIM)
        async def track(route): await route.fulfill(status=200, content_type='application/json', body=json.dumps(visit))
        await pg.route('https://maps.googleapis.com/**', maps)
        await pg.route('**/api/track/**', track)
        await pg.goto(BASE + '/t/ABC123'); await pg.wait_for_timeout(2500)
        await shot(16, 100)
        await b.close()
asyncio.run(main())
