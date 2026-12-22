// NOT ON THE SITE SINCE Dec 22, 2026 (the phone on the home page is drawn in design/generator/home.py). Kept to retake the picture.
// The picture of the truck link that was on the home page (How it works, step 2): static/assets/img/truck-link-sample-*.webp.
// It is the real page, static/t/index.html, with a made up visit (the same made up scooper as /t/DEMO01), and the map
// drawn by maps_shim.js, because a cloud session cannot reach Google. Retake it when the truck link changes its look:
//   npm run build && node build/serve.mjs &
//   node docs/video/truck_still.mjs /tmp/truck.png
//   then cut it to the sizes with the three lines at the bottom of this file.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.argv[2] || '/tmp/truck.png';
const BASE = process.env.BASE || 'http://127.0.0.1:8788';
const SHIM = fs.readFileSync(path.join(HERE, 'maps_shim.js'), 'utf8');
// A Tuesday morning, Arizona time, so the picture never shows a night visit.
const NOW = new Date('2026-12-15T17:04:00Z');
const iso = (s) => new Date(NOW.getTime() + s * 1000).toISOString();
const visit = { status: 'on_the_way', signal: 'live', day: '2026-12-15', dayName: 'Tuesday', scooper: 'Sam', routeLive: true, demo: true,
  stopsAway: 1, miles: 2.4, eta: iso(7 * 60 + 20), seen: iso(-12), progress: 0.4, mapsKey: 'video',
  truck: { lat: 33.6347, lng: -112.3631, heading: 250 }, home: { lat: 33.6292, lng: -112.3955 } };
const b = await chromium.launch();
const c = await b.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'America/Phoenix' });
const pg = await c.newPage();
await pg.clock.setFixedTime(NOW);
await pg.route('https://maps.googleapis.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: SHIM }));
await pg.route('**/api/track/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(visit) }));
pg.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 200)));
await pg.goto(BASE + '/t/DEMO01');
await pg.waitForTimeout(3000);
await pg.screenshot({ path: OUT, clip: { x: 0, y: 0, width: 390, height: 610 } });
await b.close();
console.log('wrote', OUT);
// python3 -c "from PIL import Image; im = Image.open('/tmp/truck.png').convert('RGB'); [im.resize((w, round(w * im.height / im.width)), Image.LANCZOS).save('static/assets/img/truck-link-sample-%d.webp' % w, quality=82, method=6) for w in (260, 520, 780)]"
