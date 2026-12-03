"""Takes every screen of the training video from the demo on this computer. No Google and no live site needed.

    npm run build && node build/serve.mjs &          (PORT=8788)
    python3 docs/video/shots.py OUT_DIR [FONT_DIR]

Writes OUT_DIR/s00.png ... one screen for each line of lines.json (the ones marked "old" in clips.json are not
taken: they come from the last video). The Google Maps script is answered with maps_shim.js, and the demo is told it
has a maps key, so the week map and the route maps draw. FONT_DIR is the "files" folder of the npm package
@fontsource-variable/schibsted-grotesk: with it the screens use the app's real font."""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]; FONTS = sys.argv[2] if len(sys.argv) > 2 else ''
BASE = os.environ.get('BASE', 'http://127.0.0.1:8788')
SHIM = open(os.path.join(HERE, 'maps_shim.js')).read()
DEBUG = os.environ.get('DEBUG')

async def page(ctx, url):
    pg = await ctx.new_page()
    async def maps(route): await route.fulfill(status=200, content_type='text/javascript', body=SHIM)
    async def week(route):
        r = await route.fetch(); d = await r.json(); d['mapsKey'] = 'video'
        await route.fulfill(status=200, content_type='application/json', body=json.dumps(d))
    async def css(route):
        await route.fulfill(status=200, content_type='text/css', body="@font-face{font-family:'Schibsted Grotesk';font-style:normal;font-weight:400 900;src:url(https://fonts.gstatic.com/sg.woff2) format('woff2')}" if FONTS else '')
    async def font(route):
        await route.fulfill(status=200, content_type='font/woff2', headers={'access-control-allow-origin': '*'}, body=open(os.path.join(FONTS, 'schibsted-grotesk-latin-wght-normal.woff2'), 'rb').read())
    await pg.route('https://maps.googleapis.com/**', maps)
    await pg.route('**/api/demo/week*', week)
    await pg.route('https://fonts.googleapis.com/**', css)
    await pg.route('https://fonts.gstatic.com/**', font)
    pg.on('pageerror', lambda e: print('PAGE ERROR', str(e)[:300]))
    await pg.goto(BASE + url); await pg.wait_for_timeout(3500)
    return pg

async def main():
    os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 375, 'height': 812}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = await page(ctx, '/crew/?demo')
        async def shot(n, wait=600):
            await pg.wait_for_timeout(wait)
            await pg.evaluate("document.querySelectorAll('.toast').forEach(t => t.remove())")
            await pg.screenshot(path=os.path.join(OUT, 's%02d.png' % n)); print('shot', n)
        async def dump(tag):
            if DEBUG: print('==', tag, await pg.evaluate("[...document.querySelectorAll('.sheet button, .sheet input, .sheet select, #app .dock button')].filter(e=>e.offsetParent).map(b=>(b.id?'#'+b.id:'')+JSON.stringify(b.dataset)+'|'+(b.innerText||b.type||'').trim().slice(0,34)).join('  ')"))
        async def into(sel, off=90):
            await pg.evaluate("([s,o]) => { var e = document.querySelector(s); if (e) window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - o); }", [sel, off])
        # 1 the Schedule
        await shot(1)
        # 2 the bar at the bottom and More
        await pg.click('#mo'); await shot(2); await pg.click('.sheet [data-k="x"]')
        # 3 Plan the week
        await pg.click('[data-plan="1"]'); await shot(3, 900)
        # 4 the plan: scoopers, biggest day, the table
        await pg.click('[data-wk="all"]'); await pg.wait_for_timeout(2500); await into('.stats', 70); await shot(4)
        # 5 the whole week on the map
        await into('#wkmap', 150); await shot(5, 1200)
        # 6 one day in driving order
        await pg.click('[data-slot="0"]'); await pg.wait_for_timeout(1200); await into('#wkmap', 150); await shot(6, 1200)
        # 7 pick a group of yards
        await pg.click('#bk'); await pg.wait_for_timeout(600)
        await pg.click('.rhead'); await pg.wait_for_timeout(500)
        await pg.click('[data-pick="r1"]'); await pg.wait_for_timeout(500)
        await pg.click('[data-pickn="10"]'); await pg.wait_for_timeout(400)
        await pg.evaluate("var c = [...document.querySelectorAll('[data-pickstop]')]; var e = c[c.length - 6]; window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 120)"); await shot(7)
        # 8 what the move costs, and are you sure
        await pg.click('[data-pickgo="r1"]'); await pg.wait_for_timeout(1200)
        await pg.click('.sheet [data-to]'); await pg.wait_for_timeout(700); await dump('move')
        await pg.evaluate("var p = document.querySelector('.sheet .pane'); p.scrollTo(0, p.scrollHeight)"); await shot(8)
        # 9 the yards land on the new day
        await pg.click('#mv'); await pg.wait_for_timeout(1500); await dump('moved')
        if await pg.query_selector('.sheet #qy'): await pg.click('#qy'); await pg.wait_for_timeout(1500)
        await pg.evaluate("window.scrollTo(0, 0)"); await pg.click('.wk button:nth-child(2)'); await shot(9, 1500)
        await pg.close()
        # 10 the scooper: Ready to roll, with the map
        pg = await page(ctx, '/crew/?demo')
        await pg.click('nav.tabs [data-tab="route"]'); await shot(10, 2500)
        # 11 drive, scoop, photo: the yard screen
        await pg.click('[data-a="start"]'); await pg.wait_for_timeout(800)
        if await pg.query_selector('.sheet #qy'): await pg.click('#qy'); await pg.wait_for_timeout(800)
        await pg.evaluate("window.scrollTo(0, 0)"); await shot(11)
        # 12 I'm here, the boxes
        await pg.click('[data-a="arrive"]'); await pg.wait_for_timeout(700)
        for k in await pg.evaluate("[...document.querySelectorAll('[data-ck]')].map(b => b.dataset.ck)"):
            await pg.click('[data-ck="%s"]' % k); await pg.wait_for_timeout(150)
        await into('.gatebox', 70); await shot(12)
        # 14 photo trouble (taken before the photo, shown after it)
        await pg.click('[data-a="help"]'); await dump('help'); await shot(14); await pg.keyboard.press('Escape'); await pg.wait_for_timeout(300)
        if await pg.query_selector('.sheet [data-k="x"]'): await pg.click('.sheet [data-k="x"]')
        # 13 the photo, with the date and time on it
        await pg.click('[data-a="photo"]')
        await pg.wait_for_timeout(350)   # the photo is on screen for about three seconds before the next house shows
        await pg.evaluate("var e = document.querySelector('.shot'); if (e) window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 330)"); await shot(13, 50)
        # 16 the next house, one button
        await pg.wait_for_timeout(3200); await pg.evaluate("window.scrollTo(0, 0)"); await shot(16)
        await pg.close()
        # 15 a photo that did not send
        pg = await page(ctx, '/crew/?demo&photofail=3')
        await pg.click('nav.tabs [data-tab="route"]'); await pg.wait_for_timeout(800)
        await pg.click('[data-a="start"]'); await pg.wait_for_timeout(800)
        if await pg.query_selector('.sheet #qy'): await pg.click('#qy'); await pg.wait_for_timeout(800)
        await pg.click('[data-a="arrive"]'); await pg.wait_for_timeout(700)
        for k in await pg.evaluate("[...document.querySelectorAll('[data-ck]')].map(b => b.dataset.ck)"):
            await pg.click('[data-ck="%s"]' % k); await pg.wait_for_timeout(150)
        await pg.click('[data-a="photo"]')
        await pg.wait_for_timeout(9000)   # three tries fail before the app says Photo not sent
        await pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); await shot(15, 100)
        await b.close()
asyncio.run(main())
