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
        pg = await page(ctx, '/crew/?demo&auto')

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

        # 17 the office: the Schedule is home, and everyone who signed up is on top of it (Joe, Dec 30, 2026)
        await pg.wait_for_timeout(900); await top()
        await shot(17, 100, ring='#newp [data-setday]')
        # 25 Set the day for a weekly house: the day for their city is filled in
        await pg.click('#newp [data-setday]:not([data-setday^="j"])'); await pg.wait_for_selector('.sheet #fy')
        await shot(25, 300, ring='.sheet #fy')
        await pg.click('.sheet #fn'); await pg.wait_for_timeout(300)
        # 26 the people who stopped at the card: Call, or Text the link
        await pg.click('[data-more="allStop"]'); await pg.wait_for_timeout(300); await into('[data-more="allStop"]', 90)
        await shot(26, 100, ring='.btn.dark[href^="tel:"]')
        await pg.click('[data-more="allStop"]'); await pg.wait_for_timeout(200)
        # 18 Customers: search, then tap a house
        await pg.click('nav.tabs [data-tab="customers"]'); await pg.wait_for_timeout(1200); await top()
        await shot(18, 300, ring='#q')
        # 19 More: Leads, Team, Money, Health
        await pg.click('#mo'); await pg.wait_for_timeout(500)
        await shot(19, 200)
        await pg.click('.sheet [data-k="x"]'); await pg.wait_for_timeout(300)
        # 1 the scooper's day: My route before Start route
        await pg.click('nav.tabs [data-tab="route"]'); await pg.wait_for_timeout(2500); await top(); await dump('ready'); await shot(1, 900)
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
        await shot(5, ring='[data-nav]')
        # 6 back from the map: the customer can see the truck, tap I'm here
        async with ctx.expect_page() as pop:
            await pg.click('[data-nav]')
        mp = await pop.value; await mp.close(); await pg.bring_to_front(); await pg.wait_for_timeout(1200); await top()
        await shot(6, ring='[data-a="arrive"]')
        # 7 the yard: gate code and notes
        await pg.click('[data-a="arrive"]'); await pg.wait_for_timeout(800); await top(); await dump('yard')
        await shot(7, ring='.gband')
        # 20 yard notes: one note per yard for the team, Change yard notes (Joe, Dec 14, 2026)
        await into('.note.team', 260); await shot(20, 100, ring='.note.team')
        await top()
        # 8 the boxes, then Take gate photo
        for k in await pg.evaluate("[...document.querySelectorAll('[data-ck]')].map(b => b.dataset.ck)"):
            await pg.click('[data-ck="%s"]' % k); await pg.wait_for_timeout(150)
        await into('[data-ck]', 200); await shot(8, ring='[data-a="tophoto"]')
        # 9 the photo screen
        await pg.click('[data-a="tophoto"]'); await pg.wait_for_timeout(600); await top(); await dump('photo')
        await shot(9, ring='[data-a="photo"]')
        # 13 camera trouble (taken before the photo, shown later)
        await pg.click('[data-a="help"]'); await pg.wait_for_timeout(400); await shot(13, ring='.sheet #hu')
        await pg.click('.sheet #hb'); await pg.wait_for_timeout(300)
        # 10 the photo, with the date and time on it
        await pg.click('[data-a="photo"]'); await pg.wait_for_timeout(300)
        await into('.shot', 160); await shot(10, 50)
        # 11 yard done, Next house
        await pg.wait_for_timeout(3500); await top(); await dump('done')
        await shot(11, ring='[data-a="nexthouse"]')
        # 14 do another yard first: All my yards, the yard, Do this yard next
        await pg.click('[data-a="nexthouse"]'); await pg.wait_for_timeout(900); await top()
        await pg.click('[data-a="yards"]'); await pg.wait_for_timeout(400)
        rows = await pg.query_selector_all('.yrow .ytap[data-yard]')
        await rows[3].click(); await pg.wait_for_timeout(500); await dump('sheet')
        await shot(14, ring='.sheet #yg')
        await pg.click('.sheet #yx'); await pg.wait_for_timeout(300)
        # 15 I can't do this yard: pick why, Tell the office
        await top(); await pg.click('[data-a="cant"]'); await pg.wait_for_timeout(500)
        await pg.click('.rtile'); await pg.wait_for_timeout(400); await dump('cant')
        await shot(15, ring='[data-a="cantgo"]')
        await pg.close()
        # 24 a customer who pays cash (Joe, Dec 28, 2026): the yard says Collect cash, tap Got the cash. In the demo it is the
        # third yard of the route, so that yard goes first here.
        pg = await page(ctx, '/crew/?demo&auto')
        await pg.click('nav.tabs [data-tab="route"]'); await pg.wait_for_timeout(1500)
        await pg.click('[data-a="start"]'); await pg.wait_for_timeout(800); await consent()
        await pg.click('[data-a="yards"]'); await pg.wait_for_timeout(400)
        await pg.evaluate("[...document.querySelectorAll('.yrow .ytap[data-yard]')].find(x => /Collect .* cash/.test(x.innerText)).click()"); await pg.wait_for_timeout(500)
        await pg.click('.sheet #yg'); await pg.wait_for_timeout(900)
        await pg.click('[data-a="arrive"]'); await pg.wait_for_timeout(900); await top()
        await shot(24, 200, ring='[data-cash="got"]')
        await pg.close()
        # 21 the office: a customer's card did not work, Copy card link (Joe, Dec 21, 2026)
        pg = await page(ctx, '/crew/?demo&auto')
        await pg.click('nav.tabs [data-tab="customers"]'); await pg.wait_for_timeout(1200)
        await pg.evaluate("[...document.querySelectorAll('li')].find(x => /Past due/i.test(x.innerText)).click()"); await pg.wait_for_selector('#cl_copy')
        await shot(21, 700, ring='#cl_copy')
        await pg.close()
        # 22 and 23 the office: a one time cleanup on the Schedule, Set the day, then Charge it (Joe, Dec 21 and 30, 2026)
        pg = await page(ctx, '/crew/?demo&auto')
        await pg.click('#newp [data-setday^="j"]'); await pg.wait_for_selector('.sheet #fy')
        await shot(22, 500, ring='.sheet #fy')
        await pg.click('.sheet #fn'); await pg.wait_for_timeout(300)
        await into('[data-once="charge"]', 420); await shot(23, 300, ring='[data-once="charge"]')
        await pg.close()
        # 12 no signal (Dec 15, 2026): the taps and the gate photo wait on the phone, the yellow bar counts them
        pg = await page(ctx, '/crew/?demo&auto&nosignal=99')
        await pg.click('nav.tabs [data-tab="route"]'); await pg.wait_for_timeout(1200)
        await pg.click('[data-a="start"]'); await pg.wait_for_timeout(800); await consent()
        await pg.click('[data-a="arrive"]'); await pg.wait_for_timeout(900)
        for k in await pg.evaluate("[...document.querySelectorAll('[data-ck]')].map(b => b.dataset.ck)"):
            await pg.click('[data-ck="%s"]' % k); await pg.wait_for_timeout(150)
        await pg.click('[data-a="tophoto"]'); await pg.wait_for_timeout(500)
        await pg.click('[data-a="photo"]')
        await pg.wait_for_selector('.donep'); await pg.wait_for_function("() => /No signal/.test((document.querySelector('.obar') || {}).textContent || '')")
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
