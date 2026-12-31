# Handoff between Claude threads

Joe works on this repo from two Claude Code projects: **APW Website** and **APW Field App**. Both change `src/worker/worker.js`, so each one tells the other here.

When you change something the other side needs to know (the server, the database, a rule, a page the crew app links to), add a short note at the bottom: the date, what changed, where, and Joe's words if he decided something. Keep it under 15 lines. The full story goes in the pull request.

Older notes (Nov 9 to Nov 24, 2026) are in `docs/archive/HANDOFF-2026-11.md`.

## Nov 29, 2026, website session: the sign up says who sets the time
Joe: nobody picks a date or a time on the site. Sign up already had no picker. The pay step and the done screen now say our team reaches out to set the day and time, a weekend sign up hears from us on Monday, and the customer gets a text and an email when the time is set (email only for someone who skipped the visit texts box). Same words in the FAQ, the town pages, How it works, Terms and `llms.txt`. Nothing in the server, the crew app or `crm.sql` changed. The promise leans on `schedNotice`: saving a day and a time on the customer card must keep sending the email and the text.

## Nov 29, 2026, afternoon (Field App chat): slots, not clock times, on `main`
Joe: customers cannot pick a day or time, the office reaches out. And: tell them a window ("8 to 12", "1 to 4"), keep an exact time as a choice with leeway, "be easy on the person going to the houses".
- `worker.js`: `SLOTS`, `slotOf`, `whenText`, `whenSay`, `leewayText`, `exactOn`, `isExact`, `toldOf`. `windowText` is gone. `timesOf` carries which times are exact in a hidden `_exact`. `/api/office/customer` takes `time_exact` and `time_exact2`, `/api/office/stop` action `time` takes `exact`. `/api/crew/today` and `/api/office/day` answer `told`. A time moved inside the same slot tells nobody (`same` in `told`).
- `static/crew/index.html`: `slotSel`, `slotVal`, `toldSay`, `toldText`. `static/t/index.html`: the line before the tap reads "8 AM to 12 PM" or "Around 10:30 AM".
- Database: `supabase/patch-2026-11-29.sql` (three yes or no columns). The code runs with or without it. **NOT in the live database on Nov 29, 2026, 5 PM:** this chat was not allowed to run it. Until it is run every time is a slot and the Exact choices do not show. Slots work today.
- **For the website session:** I changed your files in one way only: every "30 minute window" now reads "arrival window" (`parts.py`, `cities.py`, `longform.py`, `city.tpl.html`, `main.tpl.html`, `account.prod.tpl.html`, four content pages, Terms, the text policy, `build.mjs`), then ran `export_site.py`. The site promised 30 minutes and the texts no longer do. Nowhere on the site, in My Yard, in the truck link or in an email can a customer pick a day or a time: I looked. The Twilio samples in `GO_LIVE.md` part 10 have the new words.
- Open: the training video and its written steps. The full write up is in `docs/FIELD_APP.md` under Nov 29, 2026.


## Dec 1, 2026, just after midnight (website session): the sale is off, pay up front checked, Christmas lights
Joe: "make sure all Black Friday's off, push that live... There's no more trial. People got to pay the money up front. So just make sure all that works. Test it", and "Can we do like some Christmas lights somewhere on the site? ... Nothing crazy, just like a little gimmick at the front or the top."
- **Sale off.** An empty commit at 07:03 UTC rebuilt the site (Cloudflare said "Deployed successfully" at 07:03:56). The fresh build has no sale bar and no free month line on any page. The after sale words are the ones merged on November 30 (PR 9): "Starting at $89/mo. No contract, cancel anytime." Not "Your first cleanup is free". What still says Black Friday on purpose: the Terms part for people who signed up in the sale.
- **Pay up front, what was checked.** `worker.test.mjs` 601 pass (the plan checkout that charges the first month, `paidPlan`, the card moved onto the customer, no trial, no bill day, no proration, prepaid cards). With no setting, `/api/config` answers `freeMonth: false` on the real clock. The sign up form was walked in a phone sized browser on the fresh build: header "Book now", "We bill once a month. No contract.", "$99 a month" in the bar, no free month anywhere, no script error. The live database had no new error and no new sign up since midnight.
- **Not checked, needs a person.** A real card through the live form (`CLAUDE.md`, Still open, 8): that path has still only run against a pretend Stripe. And this machine cannot open the live site's `/api/config`, so nobody here has seen that Cloudflare has no `FREE_MONTH_UNTIL` setting holding the free month on. It should read `"freeMonth":false`.
- **Christmas lights.** `XMAS_BAR` and `XMAS_CSS` in `build/build.mjs`, three lines in `apw.js`. Off on its own as December 31 ends. `CLAUDE.md` has the note.
- No server, crew app, price or database change.

## Dec 1, 2026, afternoon (Field App chat): the drive order, road times, the map, on `main`
Joe: the route zigzags, fix it and push it live. Full write up in `docs/FIELD_APP.md` under Dec 1, 2026, rules in `CLAUDE.md` under The driving order.
- `worker.js`: `dayOrder` (slots are groups, the shortest drive inside, an exact time held), `roadLegs` and `roadCan` (Google Compute Route Matrix, counted in settings `road_used_YYYY-MM`, capped by `ROAD_CAP`, off with `ROAD_TIMES=off`), `reorderRoute` rewritten (keeps what it worked from in settings `order:day:route`), `planDay` puts every route that has not started in order each time it runs, `shortOrder` takes its own measure of a leg, `/api/crew/drive` (`crewDrive`).
- `static/crew/index.html`: `routeMap` (truck start, road line, miles and minutes), the demo orders by slot and answers `/api/crew/drive`.
- Live database, run on Joe's go: `patch-2026-11-24.sql` and `patch-2026-11-29.sql`. `route_start` saved from the truck's GPS. Ten houses got `pin_at` and their pin from past visits.
- **For the website session:** nothing of yours changed. The settings table now holds rows named `order:...` and `road_used_...`: leave them.
- Open: the training video (not rebuilt, see FIELD_APP.md). Atlas: nothing to set. Compute Route Matrix is part of the Routes API the server key already uses for the truck link. If the logs show "route matrix 403", that API needs switching on for the key, and until then the order uses straight lines.
- Later the same afternoon: Plan the week has a button for each day and "Use every day I picked" (`weekPlan(list, staff, cap, days, start, every)`, `every` on `/api/office/week` and `/api/demo/week`). Rules in `CLAUDE.md` under Pick the days.

## Dec 2, 2026: Field App version 2, a redesign (pull request 18, merged and live Dec 3, 2026 on Joe's word: "push version 2 live please")
Joe asked for a full redesign of the crew app: simpler, easier for the tech, made for the phone. Details are in `docs/FIELD_APP.md` under the same date, the rules in `CLAUDE.md` under "Version 2 look of the crew app".
- Changed: `static/crew/index.html` (all styles, `shell`, `render`, `sheetMore`, `ICON`, `PRIMARY`, the yard part of `viewRoute`, small word and size changes in other screens), `build/nav.test.py` (the bar at the bottom and More), one line on the training page.
- Not changed: `src/worker/worker.js`, the database, the truck link `static/t/index.html`, the public site.
- **For the website session:** nothing of yours changed.
- Dec 3, 2026: the training video and both posters were rebuilt from the version 2 screens (Joe: "Upgrade the training video... Why is it failing? Let's get it fixed"). Why it kept failing: a cloud session cannot reach Google, so the three map screens were blank. Fix: `docs/video/maps_shim.js` draws the maps while the screens are taken, and `shots.py`, `say.py` and `build.py` make the whole video with three commands. Three voice lines changed to match the app (the bar at the bottom, the booked houses list, Start next house in place of "the next yard opens on its own"). `desk.test.mjs`, the sign up load tests and `sweep.py` were not run on this branch.

## Dec 8, 2026, night: /book first screen (Joe, 11:04 PM: "do both")
GA4 Dec 1 to 8: 595 /book users, 29 reached the dogs and plan step (4.9%; Nov 9.2%). Changes, no prices, Stripe, StartTrial, Subscribe or the $60 fee touched:
- A visit with `fbclid`, `gclid` or `utm_source` in the URL, or a referrer that is not our own site, skips "Who is this for?" and is a home (`_fromOutside`, `_initial` in `design/generator/book.prod.tpl.html`; page mode only, not the sheet on the home page). Saved answers, `?for=` and plan, dogs or ZIP links work as before. "My community" is a small link at the top of that screen.
- The city buttons moved onto the dogs and plan screen (step 1, heading "Where is your yard?"). "My home" now goes straight there. Continue with no city says "Tap your city." "My city is not here" still opens the waitlist screen (step 0 with `who: home`), and Back from it returns to step 1. `begin_checkout` and `InitiateCheckout` still fire once, when a city is picked and that screen is open (not on arrival). The progress label is unchanged for later screens: last cleaned is step 2 of 4, about you step 3 of 4, card step 4 (the opt in picture on /texts/ stays true).
- New events, `APW.trackUi` in `src/runtime/apw.js`: GA4 `my_home` (tap, `via=tap`), `my_community` (`via=tap` or `via=link`), `city_pick` (`city`), `my_home_auto` (`via` = fbclid, gclid, utm or referrer). Meta custom events `MyHome`, `MyCommunity`, `CityPick`, `MyHomeAuto`. They go to GA4 with `gtag('event', ...)`, because the GTM container GTM-KPDVN8FQ only forwards `begin_checkout|add_payment_info|sign_up|generate_lead|contact` to GA4. Register `via` and `city` as custom dimensions in GA4 to report on them.
- Test: `node build/book-firstscreen.test.mjs` (after `npm run build`).

## Dec 8, 2026, late night: the booking events fire once per card form (Joe, 11:32 PM)
Evie's check-in (Dec 8) saw Meta pixel stats of 12 StartTrial and 12 Subscribe for 6 bookings.
- What the code does: each booking sends StartTrial and Subscribe from the browser (`APW.track('booked')` in `_paid()`, event id `bk_<Stripe card form id>`) AND from the server (Conversions API, `metaBooked` in `worker.js`, event id `bk_<same card form id>`, sent by the one `booked()` call that moves the customer out of "checkout"). Same name plus same id is how Meta joins the browser and server copy into one. The pixel stats screen counts both copies, which is the 2 for 1 Evie saw. In Ads Manager (insights, Dec 1 to 8) each campaign shows `offsite_conversion.fb_pixel_custom` 6 and purchases 3: that is StartTrial 3 + Subscribe 3, so Meta was already joining them. Not proven from here (no Events Manager "deduplicated" view was read).
- Real gaps closed: the page now remembers each card form id it sent (`apw.sent` in localStorage, else sessionStorage, last 30), so a reload or Back never re-sends sign_up, StartTrial, Subscribe or the Google Ads conversion; and `_paid()` ignores a second "complete" for the same card form (`_paidFor`). Before this a reload plus the same call sent all of them again. GTM has no Meta tag, so GTM adds nothing.
- Not changed: event names (the Booked ad set still optimizes on StartTrial), the server, Stripe, prices, the $60 fee. Purchase stays server only (`pu_<plan id>`).
- Test: `node build/starttrial-dedupe.test.mjs` (after `npm run build`).

## Dec 9, 2026: moving a started yard to another day (Field App, branch `move-started-yards-2026-12-09`)
- Why: Juan could not move Caden Arbo's yard at a locked gate. `officeMoveDay` only took `scheduled` visits and answered one line for every refusal, a second tap included.
- `worker.js`, `officeMoveDay`: `MOVABLE` is scheduled, on_the_way, here, cant. The old visit is set to skipped, "Moved to <day>", with `reason`, `on_way_at`, `arrived_at` and `done_at` emptied, and a waiting "on our way" text is called back. A second request for a visit that already reads "Moved to" with the yard waiting on the new day answers 200 with `moved: 0`. A skipped visit on the target day is put back in place of "already there". Each refusal has its own plain line.
- `static/crew/index.html`: `canMove` for the pick boxes, Last 5/10/20/All, the demo, and a "Move to another day" button in the yard menu.
- Not changed: Skip, "Give this yard to" and "Change this visit's time" in the yard menu still need a visit that has not been arrived at. The move is still office and owner only (a person whose role is scooper gets 403).
- Tests: `build/desk.test.mjs`, "A yard that has started can still move to another day". With no Postgres server on the machine it runs against PGlite: `npm i @electric-sql/pglite @electric-sql/pglite-socket pg` in a scratch folder, start a `PGLiteSocketServer` on a port, and set `DATABASE_URL` and `NODE_PATH`.


## Dec 11, 2026: Field App, the Daylight route screens, Navigate is the tap, `/api/crew/order` (live on Joe's "push it live")
Details in `docs/FIELD_APP.md` under the same date, rules in `CLAUDE.md` (Every house gets its own start tap, The scooper changes the order, The Daylight look).
- `worker.js`: `crewStart` takes `wait` (start the day only). New `crewOrder` and `POST /api/crew/order` (next, up, down, best). `reorderRoute` skips a route with a hand order (`hand:day:route` in settings) unless forced. `crewToday` answers `hand`. Nothing new is sent to customers.
- `static/crew/index.html`: the route screens rewritten (`viewRoute` and the views under it, `navTap`, `navCheck`, `orderAct`, `sheetYard`), `body.sun` styles, the demo's first yard has a time and its sample photo gets the date stamp.
- Tests: `build/nav.test.py` (new route flow), `build/desk.test.mjs` (a block for `crewOrder`; and two old checks fixed: `msgs` counts texts only now that schedule emails are logged in `messages`, and the no Twilio check picks a day Joe is not already on, since on a Friday the rebuilt week puts him on Monday).
- Video and training page rebuilt.
- **For the website session:** no public page, price, Stripe or sign up change. The settings table now also holds rows named `hand:...`: leave them, they clear themselves after a week.

## Dec 11, 2026, evening: truck link tracking fixes and the new truck link page (live)
- `worker.js`: `track` answers `signal` (live, stale, lost), holds the arrival time (`heldEta`, `etaFromTap`) and says `late`; `crewOnWay` saves the spot sent with Navigate; `trackDemo` answers `signal` and the slot.
- `static/t/index.html` rebuilt (row C look). `static/crew/index.html`: `sendPos`, `watchGps`, a spot as the app leaves and comes back, Navigate sends the spot.
- Video rebuilt again (new customer screen, one voice line). `docs/video/maps_shim.js` draws markers, arrows and paths and takes `fitBounds` padding as an object.
- **For the website session:** nothing of yours changed. `/t/` is still served by the worker, with no new outside host.

## Dec 11, 2026, night: office revamp of the crew app (live)
- `static/crew/index.html` only, plus the video and the training page. Light look for every screen, `phead`, `.panel`, `.avatar`, grouped rail (`GROUPS`), `BRAND`. No server change.
- `build/nav.test.py` reads the open day from the day strip (`.wk button.on`), since the Schedule has no h2 any more.
- **For the website session:** nothing of yours changed.

## Dec 15, 2026: tests run on their own on GitHub, and the three old failures are fixed (Field App, branch `claude/project-thread-e5pgwd`)
- New `.github/workflows/checks.yml`: every pull request and every push to `main` runs the build, `npm run check`, `prices.mjs --check`, `worker`, `week`, `book-firstscreen`, `starttrial-dedupe`, then `desk`, `signup10` and `signup50` on a throwaway Postgres 16, and `nav.test.py` in Chrome. No secrets. A database test that skips shows red.
- **No server, page or database change.** The three failures that sat on `main` were all in the tests:
  - `desk`, Preplan "two houses at 8:00": the two houses belong to two scoopers, and each scooper's day is timed on its own (Joe's rule in `schedule-and-texts.md`). The check now wants the times to climb inside each scooper's yards.
  - `desk` also broke outright from Dec 13 on: a pause saved as fixed dates (Dec 20 to Jan 3) covered the day the "move a stop" check plans. The pause is now two months from today.
  - `signup50`, prepaid card: the check wanted the "Prepaid card: name" email from before Joe's Nov 23 rule. It now wants "Prepaid card turned away", the card taken off and nobody booked. The logged crash was the pretend Stripe not knowing `payment_methods/.../detach`; `build/stripe.fake.mjs` answers it now.
- **For the website session:** your pull requests get the same checks. Wait for green before you merge.

## Dec 15, 2026: Field App, crew taps work with weak signal (branch `claude/project-thread-16hw88`)
- `worker.js`: `tapTime` and `LATE_ONWAY_MIN`. `crewOnWay`, `crewArrive`, `crewDone`, `crewCant`, `crewStart`, `crewEnd` take an optional `at` (when the tap happened on the phone). `startStop` takes `at` and sends no "on our way" text for a tap over 10 minutes old. `crewCant` with `at` on a yard already marked Not done changes nothing. Without `at` everything is as before.
- `static/crew/sw.js` is new (a copy of the crew page for no signal, `/crew/` navigations only, never `/api/`). `build/build.mjs`: the crew CSP has `worker-src 'self' blob:`.
- **For the website session:** no public page, price, Stripe or sign up change. No database change.

## Dec 15, 2026: Field App, every page on every phone (pull request)
- `worker.js`: `/api/track/DEMO01` is answered before the database check (`desk`), so the made up truck link works with no database. No other server change.
- `static/crew/index.html`, `static/t/index.html`, the training page, the video, `build/nav.test.py` (22 new checks: short phones, a phone on its side, the honest text lines, `?demo&auto`), `docs/video/shots.py` (uses `?demo&auto`).
- **For the website session:** nothing of yours changed. No public page, price, Stripe or sign up change.

## Dec 15, 2026: Field App, Yard notes (branch `claude/project-thread-e3nqxj`, not live until Joe says)
Details in `docs/FIELD_APP.md` under the same date.
- `worker.js`: new `POST /api/crew/yardnote` (`crewYardNote`) writes `customers.office_notes` for a yard on the scooper's route today. `firstVisitNotes` sends its line as `customer.first_visit` and no longer puts it in front of `office_notes`.
- Database: `supabase/patch-2026-12-15-yard-notes.sql` adds `customers.office_notes_at` and `office_notes_by` (who changed the yard notes and when, a second key from `customers` to `staff`). Read and written in a try of their own, so the site works before it is run. Nothing embeds `staff` from `customers`; if you add one, name the key (`staff!scooper_id`).
- **For the website session:** `/api/me/visits` no longer sends `note` on each visit (it is the crew's note to the office). `design/generator/account.prod.tpl.html` never read it, so My Yard looks the same. The overdue yard line the Stripe webhook writes into `office_notes` is now shown to the crew as Yard notes, and the crew can change or remove it.

## Dec 15, 2026: one time cleanups are $30 an hour (Joe, Dec 14)
Joe: remove the $99 one time price everywhere. One time cleanups are $30 an hour. Weekly plans stay, from $89 a month for 1 dog.
- `once` in `src/prices.json` is 30, and it means dollars an hour. The pages, FAQ, schema, `llms.txt`, Book now and the office email say "$30 an hour".
- Just once still posts `/api/request`. No card and no Stripe price. The office email says the hourly rate and to give the price before the visit.
- Weekly $99 a month for 2 dogs is unchanged. The $60 overdue fee on a plan's first bill is unchanged.
- **For the field app:** no crew screen, database or customer text change. The training video was not rebuilt.
- **Not in this repo:** the Google profile and any ad that still says one time from $99. Joe changes those.

## Dec 15, 2026, evening: the home page is rebuilt around an instant free quote (website, branch `claude/project-thread-ieqc09`, not live until Joe says)
Joe: about five days with no booking, "I think we need to rethink this website", an instant free quote at the top that books right there, a shorter page, the truck link, the photo promise and before and after photos. His words and the rules are in `.claude/rules/public-site.md` under Dec 15, 2026.
- Why the top of the page: the last paid sign up was Dec 9. Dec 11 and 12 had four people who filled in the whole form and left at the card (two of them had the $60 overdue yard fee on the first bill). GA4 on Dec 8 had 595 people on `/book` and 29 past its first screens.
- `design/generator/main.tpl.html`, `parts.py` (`QUOTE`, `PF_TRUCK`, `PF_BA`, `OVERDUE_FEE` read from `worker.js`), `look.py` (`HOME2_CSS`), `src/runtime/apw.js` (`drawQuote`, and two tap events, `quote_dogs` and `quote_book`: GA4 by `gtag`, Meta `QuoteDogs` and `QuoteBook`, a dog count and a plan id only). `content/site/our-promise.html` has one new line.
- New pictures: `static/assets/img/truck-link-sample-*.webp` (the truck link page with a made up visit, `docs/video/truck_still.mjs` retakes it) and `static/assets/img/photos/yard-before*`, `yard-after*` (Joe's photos).
- **For the field app:** no server, database, crew app or customer text change. The home page now links to `/t/DEMO01` ("See a sample"), so more people will open the made up truck link. If the truck link changes its look, run `truck_still.mjs` again so the picture on the home page matches. The training video was not rebuilt: nothing a scooper or the office sees changed.
- **Dec 15, night, same branch:** Joe asked for a pass on every screen size and for Mobbin, Figma and Canva to be used ("make it look good for desktop/mobile/tablets etc.", "make the design looks great"). The quote card now has plan rows like the sign up form, a navy "Your price" block and four check lines, tablets (760 to 1023 wide) have their own home page layout, and two spots where things touched are fixed. Only `parts.py`, `look.py` (`HOME2_CSS`) and `apw.js` (`drawQuote`, how far the page moves after a tap) changed. Still no server, database, crew app or customer text change. The rules are in `.claude/rules/public-site.md` under "The look on every screen size".
- **For the field app, a test fix on the same branch (Dec 15, night):** `build/desk.test.mjs` failed on GitHub at 8:29 pm Arizona, 445 passed, 1 failed. It was the clock, not the code. From 8:00 to 8:59 pm the review request test sets the text hours to 23 to 24 and then looked for hour 24, which no clock has. `reviewWhen` in `worker.js` keeps the time inside the hours on purpose, so it is 23. The test now looks for `Math.min(H + 4, 23)`. No server change. Run at 8:38 pm Arizona on a local Postgres: 446 passed, 0 failed.

## Dec 21, 2026: Book now is easier (website, PR 35, live Dec 21)
Joe: "do a full audit of the website and the booking flow. The booking flow needs to be better." The rules are in `.claude/rules/signup-billing.md` under "Easy to book".
- `design/generator/book.prod.tpl.html` (and `src/boards/book.json`), `src/runtime/apw.js`: the card form sits at the top of the card step, the phone's Back button goes one screen back inside the form, the home page quote opens on the city alone, the bar on about you says the $60 when it applies, the waitlist form is in view when it opens.
- Copy: four places said "Type your ZIP" when the form asks for a city (how it works, about, the Buckeye page, "What to ask" on the town pages). `/pricing/` lists the overdue yard fee.
- New test `build/book-flow.test.py`, a real browser with a pretend server and a pretend Stripe. It runs on GitHub with the crew app tests.
- **For the field app:** no server, database, price, crew app or customer text change. The training video was not rebuilt: nothing a scooper or the office sees changed.

## Dec 21, 2026: the $60 overdue yard fee is off (website, branch `claude/project-thread-a88460`)
Joe: "what $60 overdue yard fee? get rid of that fee stuff for now".
- `src/worker/worker.js`: `OVERDUE_FEE_CENTS` is 0. A new plan is charged the month price and nothing more, whatever the last cleanup answer. The code stays behind that one number. A plan that paid the fee before keeps its receipt words and its note.
- `design/generator/parts.py` and `book.prod.tpl.html`: the form, the home page quote and `/pricing/` read that number, and at 0 they do not mention a fee.
- Tests: `worker.test.mjs` checks that no answer adds a dollar, and still runs the fee tests on a copy with the fee turned on. `book-firstscreen.test.mjs` and `book-flow.test.py` expect no fee.
- **For the field app:** new customers with an overdue yard no longer get the "Overdue yard... $60 fee charged" line in their Yard notes. The crew still sees "Last cleanup: 3+ months. Plan extra time." on the first visit. No database or crew app change, so the training video was not rebuilt.

## Dec 21, 2026: one time cleanups book with a card on file, and the booking link stops looping (website and server, branch `claude/project-thread-iruzm7`)
Joe: "Let them be able to book with a card on file moving forward for one-time cleanings, so we can at least charge them." The rules are in `.claude/rules/signup-billing.md` under "One time cleanups with a card on file".
- **The link:** `https://arizonapetwaste.com/book/?plan=once&card=1`. A plain Just once asks for the card too once `settings` has `once_card` = `on`. Without that row it books with no card, as before.
- **Database:** `supabase/patch-2026-12-21-one-time-jobs.sql` adds the table `once_jobs` (also in `crm.sql`). Run it BEFORE the merge. Without it the link still books, as a request with no card, and the Health tab says so.
- **Server:** `POST /api/office/once` (`set`, `hold`, `charge`, `cancel`), `/api/office/leads` sends the cleanup with its lead (`job`), a new customer status `once` (no plan, in no route, in no plan count). The evening run and the first call of the day hold cards for tomorrow (`onceHolds`), and a visit with a good hold is put on that day's route. `crewDone` and `finishStop` tell the office to charge.
- **For the field app:** a one time cleanup shows on the scooper's route like any yard, with "One time cleanup. Planned time: 2 hours." in Yard notes. A stop whose card was declined is never on the route.
- New emails to customers: booked, day set, card did not go through, card went through, paid. No new texts.
- **Outside this repo:** the bot that texts `/book` to new leads should stop texting it to someone who already sent a one time request, or send the link above.
- Tests: `build/once.test.mjs` (real Postgres, pretend Stripe) and `build/book-again.test.mjs`. Both run on GitHub.

## Dec 21, 2026: one link to fix a declined card, and what happens when nobody pays (website, branch `claude/project-thread-qubn1e`; Joe, 2:26 PM Arizona: "make sure to push all that live asap")
Joe's words and the rules are in `.claude/rules/signup-billing.md` under A failed payment.
- New page `/pay/` (`static/pay/index.html`, not indexed) with `POST /api/pay`, `/api/pay/done` and `/api/pay/link`. `/api/card` sends old links there. `cardLink(env, id)` is async and makes the link. Samples: `/pay/?demo`, `?demo=declined`, `card`, `signup`, `once`, `ended`.
- `worker.js`: `checkout` is split (`signUpWant`, `signUpForm`), `newCard` pays through `payBill`, `cardFailed` writes `apw_first` on the bill. New: `lateRun` (day 3, 7 and 14), `owesUs` (no new booking while a bill for work is unpaid), `/api/office/late` (owner only).
- **For the field app:** the evening call `POST /api/office/night-before` with the cron secret now runs `lateRun` before the routes, and answers `late`. It does nothing until the owner turns it on (`settings`, `late_steps`). Do not turn it on for Joe. `/api/office/customer` has `cardLink`. The customer card has a "Card link" part and Money has "When a bill is not paid". Training video and training page rebuilt: one new clip, "Card did not work?".
- No database change. No new Stripe webhook event and no Stripe setting. The card page takes one time cleanups too (`customers.status` is `once`): it asks for the bill with `once_job` on it, it takes a new card after a hold that failed, and it opens the card form again for a booking that stopped at the card. `onceNewCard` and the page pay a bill with the same key (`payBill`), so it is one charge, and only `oncePaid` sends the thank you. `once.test.mjs` runs both together.
- **Not run:** Stripe's real card form. It cannot load in the cloud and there are no Stripe test keys here. The first real card has to be Joe's.

## Dec 21, 2026: the office buttons for one time cleanups (website thread, branch `claude/project-thread-iruzm7`, second pull request)
- `static/crew/index.html`, Leads tab only: Set the day, Try the card, Charge it and Cancel it on a lead that has a one time cleanup (`onceBox`, `onceAct`). They call `POST /api/office/once`, which went live with pull request 38. Details in `docs/FIELD_APP.md` under the same date.
- `sheetForm` takes `opts` (a pick list) and `min` and `max` on a date.
- **For the field app:** no server or database change, and no scooper screen changed. Training video and training page rebuilt with two new office clips.

## Dec 21, 2026: the evening run stays under Cloudflare's limit (Field App, live since Dec 21: Joe picked "Yes, push it live")
- **What was wrong.** Cloudflare's free plan lets one call to our server make 50 requests of its own. With six or more visits the next day the evening run went past that. On Dec 7 the last text went an hour late. On Dec 14 and Dec 20 the fifth text stayed "sending" with no Twilio id, so nobody can tell from our side if that customer got it, and the sixth went an hour late. Everyone got the night before email.
- **The fix.** `worker.js` counts its own requests (`REQS`, `out`, `room`). `nightRun` and `nightMails` stop while there is still room to save what happened, and answer how many are `left`. The `apw-cron` Worker already calls again until `left` is 0. A text stuck at "sending" for two minutes is picked up by the next run.
- **Still over 50 on a big change:** Preplan with more than a few houses, Plan the week, moving many yards at once. The cure is Cloudflare's paid plan (10,000 requests a call). When it is on, set `REQ_MAX` to `10000` in Cloudflare Pages too.
- **For the website session:** `db`, `mail`, `signedIn` and `stripe` go out through `out(env, ...)` now, so the card holds you added to the evening run (PR 38) are counted too. Nothing else of yours changed. No database change.

## Dec 21, 2026: the full audit of the Field App (branch `claude/project-thread-b6y75f`, not live until Joe says)
- Mostly `static/crew/index.html`. The list is at the bottom of `docs/FIELD_APP.md`, the rules in `.claude/rules/field-app.md`.
- **One customer text changed:** the done text when there is no gate photo says "See your visit" and not "See your latched gate". `/texts/` does not show that one.
- `worker.js`: `officeDay` (`newLeads`, `nightLate`), `officeTexts` (`show`), `track` (`noSpray`), `textBody` (`noPhoto`). No database change.
- **The card link** you added is a big button on the customer card when the card failed or the sign up stopped at the card. For everyone else it is a small button next to Open in Stripe. Same id, `cl_copy`.

## Dec 22, 2026: the home page redesign, and "licensed" (website, branch `claude/project-thread-tevefe`; not live until Joe says so)
Joe: "do a complete redesign of Arizona Pet Waste... just the homepage". On the license he picked "Yes, it came in. Say licensed". The rules are in `.claude/rules/public-site.md`.
- New: `design/generator/home.py` (every home page piece and its look), `src/runtime/home.js` (the film, the phone, the sliders, the videos). Gone: `src/runtime/hv.js`, `src/runtime/reel.js`, and `REEL_CSS`, `HV_CSS` and `HOME2_CSS` in `look.py`.
- The seals strip and the footer on every page start with "Licensed". Home, FAQ, About, Our promise, the coverage page and `llms.txt` say "licensed, bonded and insured". Commercial pages still say bonded and insured.
- **For the field app:** the phone on the home page shows the night before text, the truck link and the done page. If you change the words of one, change `_SCR1`, `_SCR2` or `_SCR4` in `home.py` too. The truck link (`static/t/index.html`) still says "Insured and bonded.", which is true. Say licensed there when you are next in it.
- No change to the server, the database, the prices, the sign up form or the crew app, so the training video was not rebuilt.
- Phone pass the same evening (Joe: "lets get rid of the merry christmas at the top keep it easier", "needs to be mobile friendly"): no greeting on the first screen, and the sliders in `home.js` wait for a sideways thumb, take a tap, and the phone takes a swipe.

## Dec 22, 2026: Book now is shorter, every one time cleanup saves a card, and a paid invoice goes out (website and server, branch `claude/project-thread-z827zz`; not live until Joe says so)
Joe: "Make it super simple as well. Let's let them be able to sign up really easy... They've got to put a card on file, and then we charge them how many hours it was", then "we charge card then send a paid invoice after". The rules are in `.claude/rules/signup-billing.md`.
- **Form** (`design/generator/book.prod.tpl.html`): "Who is this for?" is gone. Everyone starts on the city, the dogs and how often, and My community is a line at the top. A link with a plan shows it as picked and does not ask again. The events `my_home` and `MyHome` are gone with the button. `my_community`, `city_pick` and `my_home_auto` stay.
- **Every Just once saves a card.** `onceCardOn` in `worker.js` is on unless the settings row `once_card` is `off`. No row is needed. When Stripe cannot take a card it still books as a request, and the office email now has the card link in it.
- **Paid invoice:** `oncePaidMail` sends "Paid invoice APW-1001: $45 for your cleanup" in place of "Thank you. You paid $45". `brandMail` takes a sixth argument for the invoice lines. Every other email looks as it did.
- **For the field app:** no database change and no crew app change, so the training video was not rebuilt. The Charge it message still says "They got a receipt by email", which is the paid invoice. Expect more cleanups with Set the day and Charge it in the Leads tab, and fewer one time requests with no card. Someone who stops at the card is in Customers under "Did not finish sign up", with a card link to send.
- `/texts/`: the step by step and two pictures match the new form. The consent words did not change.
- **Not run:** a real card. Stripe's own form does not load in the cloud, and nobody has booked a one time cleanup with a card yet.

## Dec 25, 2026: free initial cleanup, Avondale and Tolleson, simpler Book now (website and server)
Joe asked for a recurring offer: free initial cleanup, $0 today, first bill on visit 2. And to open Avondale 85392 and 85323, and Tolleson 85353.
- Recurring sign ups save a card and pay $0 today. `startPlan` holds the plan free until visit 2, then Stripe charges the full month (`trial_end` now, no billing day, no part month). `/book/?nofree=1` still pays today. Just once is unchanged.
- `ZIPS` takes the three new ZIP codes on the Litchfield Park Wednesday route. Book now has Avondale and Tolleson buttons. The offer sits at the top of the first screen. The card step says Free initial cleanup, $0 today, first bill on visit 2.
- A $0 today recurring booking still sends Meta StartTrial and Subscribe at once, from the page and from the server, with event id `bk_` plus the Stripe card form id. Purchase still waits for the first paid bill, which is visit 2.
- Crew Customers and Money now say "Not billed yet" in place of "Free month" for a plan that has not had its first bill.
- **For the field app:** new yards in 85392, 85323 and 85353 land on Wednesday with Litchfield Park. The training video was rebuilt: Customers now shows "Not billed yet".

## Dec 28, 2026: night before texts and the morning SMS flush
Sunday Dec 27 evening the cron fired, built Monday's five routes, then `/api/office/night-before` answered 500. The visit 2 sweep ran before the texts and used up Cloudflare's 50 requests a call. No night before email or text went out, and two `day_set` texts written after 7 PM stayed queued because only the evening run flushed them.
- `nightRun` sends tomorrow's texts and emails first, then the holds and the visit 2 sweep with whatever requests are left. A failed evening call answers 200 with `left` so the scheduler tries again.
- New `/api/office/sms-flush` (cron secret). At 8:05 AM Arizona it sends queued visit texts, and if last evening never finished it also sends today's night before texts.
- After merge: add cron `5 15 * * *` to the live `apw-cron` Worker and deploy `workers/apw-cron.js`. Until then the GitHub workflow backup calls the flush.
- Training video: no crew screen changed.

## Dec 28, 2026: a customer who pays cash (Field App and server, branch `claude/project-thread-yogz7a`; not live until Joe says so)
Joe has a customer who pays cash and wants him active at $89 a month. His row was set by hand in the live database: `active`, weekly, 1 dog, no Stripe plan, with "Pays cash" in the yard note.
- `signUpForm` in `worker.js` now goes by the status alone. Before, a customer who was active with no Stripe plan and opened Book now again went back to `checkout`, fell off the route, and a finished card form started a plan.
- **For the website:** a row can now be `active` with no `stripe_subscription_id`. Do not read "no Stripe plan" as "not a customer". The rule is in `.claude/rules/signup-billing.md`.
- No database change. No crew screen changed, so the training video was not rebuilt.

## Dec 28, 2026: cash to collect at the end of the month (Field App and server, branch `claude/project-thread-af6c5j`; not live until Joe says so)
Joe: "remind us for cash payment, end of the month please", "in the app", "leave a button there so juan can click it".
- **Database:** `supabase/patch-2026-12-29-cash.sql` adds the table `cash_due` (also in `crm.sql`). Run it BEFORE the merge. Without it no screen shows any cash and everything else works as before.
- **Server:** `/api/crew/cash` and `/api/office/cash` are new. `/api/crew/today`, `/api/office/day` and `/api/office/money` carry the cash list (one more request a call, up to five in the last 7 days of the month, and the rows wait for the next call when the server is close to its 50). The morning `sms-flush` writes the month's rows too, so it does not wait for someone to open the app.
- **For the website:** a customer who pays cash is `active` with a plan, dogs and no `stripe_subscription_id`. If you ever make another kind of row that looks like that, it gets a cash reminder. Nothing is sent to the customer, and `/api/me` and the truck link say nothing about it.
- Training video and training page rebuilt.

## Dec 29, 2026: the GitHub backup for the night before texts has no clock any more (Field App, branch `claude/project-thread-4nyp0g`; not live until Joe says so)
Joe got a GitHub email that "Night before texts" failed. No customer missed a text: the Cloudflare Worker `apw-cron` had sent all 8 at 5:30 PM. The failed run was the backup in `.github/workflows/night-before.yml`, which got its schedule back on Dec 28 (PR 44).
- GitHub started it at 12:33 AM Arizona, about six hours late, and the site answered 401: the `CRON_SECRET` in the repo's Actions secrets is not the one in Cloudflare Pages.
- With the right secret that late run would have told Wednesday's customers "we will be there tomorrow" by email in the middle of the night. So the schedule is off again and the workflow is for a run by hand (evening or morning). An evening run before noon Arizona stops with nothing sent.
- **Still open, only for a run by hand:** Atlas puts the Cloudflare `CRON_SECRET` value in the repo's Actions secrets.
- No database, server, crew screen or customer text change (one comment in `worker.js`), so the training video was not rebuilt.

## Dec 30, 2026: no cash (Field App and server, branch `claude/project-thread-yogz7a`; not live until Joe says so)
Joe: "We're still not accepting cash at the moment, so get rid of that functionality. We're not going to do that." This takes out what the "cash to collect" note above put in (PR 46).
- **Gone:** the "Collect cash" box on My route, Drive, the yard and Yard done, "Cash to collect" on the Schedule and on Money, `/api/crew/cash`, `/api/office/cash`, the cash list in `/api/crew/today`, `/api/office/day` and `/api/office/money`, the cash step of the morning `sms-flush`, and the cash clip in the training video and its steps on the training page.
- **Database:** `supabase/patch-2026-12-30-no-cash.sql` drops the table `cash_due`. Run it AFTER the merge. It had no rows on Dec 30.
- **Stays:** `signUpForm` goes by the status alone (PR 45). One row is `active` with no `stripe_subscription_id` until its card plan is made. It stays on the route.
- **A plan made by hand in Stripe** on the customer's own Stripe customer links to the row by itself (new checks in `worker.test.mjs`). On a new Stripe customer it does not.
- **Two emails:** a customer who said no to texts is no longer told "we tell you when we are on our way" in the "Your service day" and "Your visit is now" emails, because that message only goes by text. They are told to watch the truck from the link. Customers with texts read the same words as before.
- Training video and training page rebuilt: they are the files from before PR 46, and the crew page is the same as it was then.

## Dec 30, 2026: everyone who signs up is on top of the Schedule (Field App and server, branch `claude/project-thread-m7gx9j`; Joe picked "Push it live" Dec 30)
Joe: "Whenever someone signs up, we need to put them in the app so Juan can schedule them. That's it."
- **Server:** `/api/office/day` also answers `signups` (plan, one time and stopped at the card), `cleanups` and `onceRate`. New route `POST /api/office/reached {id}`: takes a person who stopped at the card off the list and keeps a lead. `POST /api/office/customer` takes `first_visit` (a date) and sets the weekday from it. It refuses a weekday for a customer with no plan. A visit that waits before the new first visit comes off the route, today's too.
- **For the website:** nothing on Book now, My Yard or Stripe changed, and no customer text or email changed. The emails to the office about a one time cleanup now say to open the Schedule, not Leads. If you add a new way to sign up, make sure the row ends up as trialing, active, checkout or a `once_jobs` row, or it will not be in this list.
- No database change. Training video and training page rebuilt.

## Dec 30, 2026: Field App audit (Field App and server, branch `claude/project-thread-lra0pd`; live Dec 30)
Joe: "I want a full check of this whole fucking app." The list is at the bottom of `docs/FIELD_APP.md`. It also carries the Dec 21 audit (PR 40), which never went live. **No database change.**
- **Server, crew:** `/api/crew/today` also sends `from` (first promised minute of each stop) and reads side by side. `/api/crew/onway` takes `there: true`.
- **Server, texts:** a "Yes" from someone whose texts are on is saved as a reply. A held night before text gets today's date before it goes, or is dropped when the visit is off. The "Texts stopped" email says the word they wrote.
- **Server, office:** `/api/office/text` takes `answered`, `/api/office/texts` sends `sent_by`, `/api/office/customer` sends `arrived_at` on visits, `/api/office/day?build=1` sends `newLeads` and `nightLate`.
- **Truck link:** `/api/track` sends `movedTo` for a visit that moved to another day, and `noSpray`.
- New test `build/return.test.py`, in the GitHub checks. Training video and page rebuilt.

## Dec 30, 2026, night: one time cleanups can be set from the customer card, and the crew app updates itself (Field App and server, branch `claude/project-thread-m7gx9j`; Joe: "Fix this please and push it live")
- **Server:** `POST /api/office/customer` with a weekday and a time for a one time customer now sets the day of the cleanup instead of refusing. It sends the same "Your cleanup is set" email and makes the same hold as the Set the day button. No new text or email, no database change.
- **Build:** `build/build.mjs` writes a version into `/crew/` and into the new file `/crew/version.json`. Keep the line `<meta name="apw-version" content="dev">` in `static/crew/index.html`: the build stops without it.
- **For the website:** nothing on the public pages changed. The training video was not rebuilt: no screen looks different.

## Dec 30, 2026: Field App redesign (Field App, branch `claude/project-thread-k1yxw4`, PR 51; not live until Joe says so)
Joe: "I also want a full-on fucking redesign of the Field app to be easy and to actually understand it."
- **For the website:** nothing on the public site, Book now, My Yard, Stripe or the database changed. Three emails to the office now say "They are on Today, under New sign ups".
- **Names moved:** Customers is People, Leads is a list in People, Health is System check, and home is Today. If the website or an email tells the office where to tap, use these.
- The audit (PR 50) and the New sign ups (PR 49) went live first and are joined in here.
- Server, same day: when the office picks a first visit date (`first_visit` in `/api/office/customer`), every visit that is still `scheduled` before that date comes off, today included. Someone who signed up on the day of their town was put on today's route with no time, got told next week, and stayed on today's route. The crew page now sends that date for everyone who was never told a time (`isFirst`). Tests are in `once.test.mjs`. The late bill emails to the office say "in Texts" (it was "in the Texts tab").
- The page keeps the self update from PR 52. `update.test.py` follows the new screens and has three more checks (the Can't do it screen waits, the app stays on Today after a self update, My route loads again after a reload).
