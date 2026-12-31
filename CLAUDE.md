# Arizona Pet Waste: website and Field App

One repo holds two of Joe's projects. Both go live together: Cloudflare Pages builds `main` and puts it on arizonapetwaste.com in about 80 seconds, in front of real customers.

- **Website**: the public site, Book now and My Yard. Pages are built from `content/`, `design/generator/` and `src/boards/` (boards are generated, do not hand edit them). Images and video in `static/assets/`. How the site is built: `README.md`. Account setup: `GO_LIVE.md`.
- **Field App** (Joe's name for the field desk): `static/crew/index.html` (staff app at `/crew`), `static/t/index.html` (customer truck link), `supabase/crm.sql` plus the dated patch files (tables). Start with `docs/FIELD_APP.md`. Staff training page: `static/staff-73d752e4/` (not indexed, not in the sitemap, not linked, and keep it out of `robots.txt`).
- **The server** both use: `src/worker/worker.js`. It answers `/api/*` only: sign up, Stripe, My Yard, the field desk, Twilio, the crons.
- Demo, no sign in: `/crew/?demo` (the office, made up yards, lives in the browser tab only), `/crew/?demo&as=crew` (what a scooper sees) and `/t/DEMO01` (a made up visit that loops every 3 minutes, served by `trackDemo`).
- One Supabase database for everything. The Stripe webhook keeps `customers` in sync.

## Joe's rules for each area
Joe's decisions, with the date and his own words, are in `.claude/rules/`. A file loads on its own when you open a file in its area. Before you change an area, read its file in full, and never undo a rule there without Joe:
- `.claude/rules/schedule-and-texts.md`: the visit day and time, every customer text and email, the test list, what the truck link may show, route order inside each city.
- `.claude/rules/field-app.md`: directions, the truck map, the driving order, the week plan, the scooper and office screens, gate photos.
- `.claude/rules/signup-billing.md`: prices (one file, `src/prices.json`), Stripe, bill days, prepaid cards, the waitlist, Book now, My Yard, sign in security, Facebook lead forms.
- `.claude/rules/public-site.md`: look, copy, home page, top bar, footer, trust marks, tracking, speed.

Open items waiting on Joe or Atlas: `docs/OPEN_ITEMS.md`. What the other project changed lately: `docs/HANDOFF.md`.

## How to work here
- Work on a branch and finish with a pull request that says what changed and what was tested. Before you open it, fetch `main` and rebase, since the other project may have merged first. Merge when Joe says to (he may say so up front, like "push it live").
- Anything a customer gets (a text, an email, a charge): Joe tests it on himself first. `SMS_TEST_ALLOWLIST` stays until he says.
- When your change touches the server, the database or anything the other project uses, add a short note at the bottom of `docs/HANDOFF.md`.
- When Joe decides something new, add it to the right file in `.claude/rules/` with the date and his words.
- Before you act on any ask, run the `sharpen` and `reframe` skills in `.claude/skills/` quietly. Never show Joe the rewording (Joe, Dec 14: "use them quietly on every ask").
- Do everything for Joe. Hand him a task only when you truly cannot do it. Atlas, his other agent, does sign ins, billing and secret keys.
- Talk to Joe in direct, plain words with no dashes. Customer copy at a third grade reading level, SEO pages at seventh grade. Design: SpaceX simple, phone first.
- Never call something tested until it has run. Say what passed, what failed and what was not run.
- Never paste or commit a key, token or password. Keys live in Cloudflare and Supabase settings only.
- Keep `623.309.6104` as the call and text line on the site.
- Copy rules: no dashes in copy, short plain words, one h1 per page. `npm run check` enforces this.

## The training video is part of every change
Joe's standing rule (Nov 9, 2026): scoopers watch the video before they use the app, so it must always match the app. Any change a scooper or the office can see is not finished until the video is rebuilt and pushed. The video lives in two places with the same file: `static/crew/how-it-works.mp4` (the sign in screen) and `static/staff-73d752e4/training.mp4` (the training page, update its written steps too). How to rebuild it is in `docs/video/README.md`: three commands (`say.py`, `shots.py`, `build.py`) that run in a cloud session too, because `maps_shim.js` draws the maps Google cannot be reached for. "The video could not be rebuilt here" is no longer a reason to leave it old.

## Checks
GitHub runs these on its own for every pull request and every push to `main` (`.github/workflows/checks.yml`, Joe, Dec 15, 2026): the build, `npm run check`, the prices, the worker, week, Book now and booking event tests, `desk`, `signup10` and `signup50` on a Postgres made for the run, and `nav.test.py`, `offline.test.py`, `return.test.py`, `update.test.py`, `book-flow.test.py` and `home.test.py` in Chrome. No keys, nothing is sent. Do not merge a pull request while its checks are red. `sweep.py` is not in it (ten minutes): run it by hand for a public page change.
```
npm install
npm run build
npm run check
node build/prices.mjs --check   # the server has the prices in src/prices.json (npm run build writes them, this only looks)
node build/worker.test.mjs   # prices (the one file, the Stripe price for each plan and dog count, a plan from before that keeps its price), sign up, billing dates, Stripe webhook, failed and fixed payments, pauses, Facebook lead forms, late and repeated Stripe events, My Yard, a Stripe customer that was deleted, a sign up that was left and picked up again. No database needed. STRIPE_SPEC=/path/to/spec3.json also checks every Stripe request against Stripe's field list. MAIL_OUT=/path/mails.json writes every email the tests sent, to look at the branded ones in a browser
node build/week.test.mjs   # week planner: town days, the daily limit, 300 random weeks. No database needed
python3 build/nav.test.py   # after npm run build. Back buttons and the script rule in a real browser (needs Python Playwright and Chrome). No database needed
node build/book-again.test.mjs   # after npm run build. The booking link opened again, a sign up that was not finished, and a one time cleanup with a card. No database needed
python3 build/book-flow.test.py   # after npm run build. Book now in a real browser: the card form is on the screen at five sizes, the Back button, the home page quote. Pretend server and Stripe. No database needed
python3 build/home.test.py   # after npm run build. The home page in a real browser: the quote, the phone and the truck, the yard slider, the gate, the videos, less motion, seven sizes. No database needed
python3 build/offline.test.py   # after npm run build. The crew app with no signal in a real browser: taps wait on the phone, go in order, the page opens offline. No database needed
python3 build/return.test.py   # after npm run build. The scooper comes back from Google Maps: the screen does not jump back, a late Navigate, location off, too early. No database needed
python3 build/update.test.py   # after npm run build. An open crew app gets the new version on its own, and waits while something is open. No database needed
python3 build/sweep.py   # after npm run build. Every page in the sitemap at five screen sizes: fails on sideways scroll or a script error, lists words under 15 px and tap targets under 44 px. About ten minutes. SIZES=all for fifteen sizes
node build/serve.mjs   # dist/ on this computer with the live headers and the server. Restart it after every build
DATABASE_URL=postgres://... node build/desk.test.mjs   # needs a local Postgres and the pg package
DATABASE_URL=postgres://... node build/once.test.mjs   # one time cleanups from the booking to the money: card saved, the hold the day before, declines, bills. STRIPE_SPEC works here too
DATABASE_URL=postgres://... node build/signup10.test.mjs   # ten sign ups, the CRM list, the route order and the crew app
DATABASE_URL=postgres://... node build/signup50.test.mjs   # fifty sign ups at once (COUNT=500 for five hundred), theft and break in attempts, money rules, routes per service day
```
