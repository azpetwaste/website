# Field App: start here

Joe calls the Arizona Pet Waste field desk the **Field App**. This file is the handoff for any new Claude chat that picks it up. Written Nov 9, 2026.
Read `CLAUDE.md` and `docs/HANDOFF.md` after this.

## What it is
One tool for a dog poop scooping company in the West Valley, Arizona. First visits are Nov 20, 2026.
- **Staff app:** arizonapetwaste.com/crew. Scoopers run their route. The office sees every route, customers, leads, texts, team, money and health.
- **Customer truck link:** arizonapetwaste.com/t/CODE. Live map, minutes away, gate photo. No app, no login.
- **Demo, no sign in:** arizonapetwaste.com/crew/?demo (500 made up yards) and arizonapetwaste.com/t/DEMO01.
- **Joe's practice copy (Nov 22, 2026):** Joe has a private Claude page with the crew app in demo mode and his own six customers, for trying buttons. The link is not kept in this repo. It is rebuilt by hand from `static/crew/index.html`, so it can fall behind the app.
- **Staff training page:** arizonapetwaste.com/staff-73d752e4/ (video and steps, not indexed, not linked).
- **Visit day protocol doc:** https://claude.ai/artifact/VG2yTne8FPhP4UDH7xrrck

## Where the code is
- GitHub `azpetwaste/website`, branch `main`. Cloudflare Pages deploys every push in about 80 seconds.
- Server `src/worker/worker.js`. Staff app `static/crew/index.html`. Truck link `static/t/index.html`. Tables `supabase/crm.sql`.
- Supabase project `arizonapetwaste`, id `iqfdplhcfwvrmndqaglj`.
- Joe works here from two Claude Code projects, APW Field App and APW Website, on this one repo. Work on a branch, fetch `main` and rebase before you open the pull request, and leave a note in `docs/HANDOFF.md` when the other side needs to know.

## How Joe wants the work done
- Do everything for him. Only hand him a task when you truly cannot do it. Atlas, his other agent, does sign ins, billing and secret keys.
- Direct answers. No dashes. Plain words. Customer copy at a third grade level.
- Design: SpaceX simple. Black, one orange accent, big type, few buttons. Phone first.
- Never call something tested until it has been run. Say what passed, what failed and what was not run.

## Hard rules
- Never type, paste or commit a key, token, password or sign in code.
- Texts: Twilio approved the campaign on Nov 19, 2026, and visit texts send on their own through `tellGate` once the Twilio settings are in. While `SMS_TEST_ALLOWLIST` is set they go only to the test list, and it stays until Joe says. Never place a call by code. Full rules: `.claude/rules/schedule-and-texts.md`.
- No Stripe products, prices, webhooks or charges by hand.
- Google Maps only for the truck map.
- Keep the scooper's one time location OK on the first Start route.
- Do not loosen the money rules without asking Joe: they are in `.claude/rules/signup-billing.md` (the 60 day rule is off since Nov 16, 2026, and the free month ended with the sale on Dec 1, 2026).
- Do not invent the missed gate photo credit amount.

## State on Nov 9, 2026
Built and live:
- Schedule tab: seven day strip, the day's routes, tap a yard for one plain menu, and **Plan the week** (day and scooper for every yard).
- Yards per scooper per day: buttons for 20, 25, 30, 35, 40, saved in the `settings` table. Joe's range is 20 to 40.
- Plan the week makes town days (a Buckeye day, a Litchfield Park day) and never puts a scooper over the daily limit. A sign up only takes a day with room. Past the limit it waits for the office.
- Routes build themselves in the shortest driving order when the scooper opens the app.
- One tap texts: Send opens Messages with the text filled in and marks it sent.
- Truck link with a full screen map and a minutes away card.
- Crash log and Health tab.
- Stripe is in test mode. The public gets the "we call you" sign up. `/book/?test=1` turns on test checkout.
- Supabase sign in emails send through Resend. A real code email arrived on Nov 9.

Tests on the last commit: desk 64, ten sign ups 35, fifty sign ups 101, five hundred sign ups 116. All pass. Commands are in `CLAUDE.md`.
Later the same night the week planner changed (town days, truck start, teams of 3 and 4). Counts are now: week 74 (`build/week.test.mjs`), desk 68, ten sign ups 35, fifty 102, five hundred 117, one thousand 137. All pass.
Run again by the new Field App chat on Nov 9 at night, on a fresh clone: same counts, all pass. The demo was also walked at phone size (all tabs, Plan the week, a full stop with a gate photo, the truck link map). Details are at the bottom of `docs/HANDOFF.md`.

Not run yet:
- The real signed in staff app with real data.
- A test mode sign up by a person, start to finish.
- A real phone road test with a scooper driving.

## Nov 10, 2026: simple pass
The scooper screen is three steps for every yard: Drive, Scoop, Photo. Buttons read Directions, I'm here, Take gate photo, I can't do this yard. "Photo trouble?" holds the upload and the no photo path. Details and test counts are at the bottom of `docs/HANDOFF.md`.

## Nov 16, 2026: Back buttons and a security pass
Back, top left, on every office screen. The logo is home. The phone's back button works and no longer leaves the app. Sign in is locked after 5 wrong codes, password sign ins are refused, and the crew page only runs its own script. The database patch (`supabase/patch-2026-11-16.sql`) is on the live database, and it added the `skips` column too. The Cloudflare rate limit rule is live and the sign in code now lasts 10 minutes. Still open, for a person: turn on Captcha in Supabase (it needs the Turnstile secret key pasted in). Details, what is left for Atlas and test counts are at the bottom of `docs/HANDOFF.md`.

## Nov 18, 2026: easier office screens, and an owner who scoops
Joe asked for the time on every lead, a Health list he can read, a plainer Money screen and a Team screen that looks right for a second owner (Juan Gonzalez).
- **Leads** are cards now, on a phone too: name, date and time in, what they asked for, Call, Text, I reached them. New leads show how long they have waited. Reached leads show how fast we got to them (`leads.contacted_at`).
- **Health**: "What went wrong" groups the same problem into one card with a count, in plain words, tagged Fixed, To do, Nothing to do or Look at this. Clear the list hides what is there and deletes nothing.
- **Money**: four plain blocks. Coming in every month, Not billed yet (with names), Card did not go through, Started sign up and did not finish (with names and phones).
- **Team**: one card for each person with role, mobile, Runs a route and whether they have signed in. Edit name and mobile. A mobile number must be 10 digits.
- **An owner who scoops gets the yards.** `staff.scoops` is new. Before this the week plan and new sign ups gave every yard to the first person on the team when nobody had the Scooper role. That was Joe's sign in, not Juan's. Juan is set to run a route on the live database. An owner or office person who runs a route gets a "My route today" button on the Schedule.
- Database: `supabase/patch-2026-11-18.sql` is on the live database (two new columns, nothing removed).
- The training video was not rebuilt: it shows none of these four screens and every line in `docs/video/lines.json` is still true. Details and test counts are at the bottom of `docs/HANDOFF.md`.

## Nov 21, 2026: the post booking flow sends on its own (pull request, not live until Joe tests)
Twilio approved the campaign on November 19. Built on the branch `field-app/auto-texts`:
- Visit texts go through the Twilio Messaging Service: your day and time are set, one visit changed, night before, on our way, yard is done, could not service. The Texts screen is the log and the backup, with Send now and Send by hand.
- Test mode (`SMS_TEST_ALLOWLIST`): texts only go to the listed numbers.
- STOP, START, replies and delivery news come back from Twilio. A reply is emailed to the office.
- **The schedule is a day and a time, set in the Field App, and it is the one trigger** (Joe's core rule, the same day). On the customer card the office sets Service day and Time and saves. That sends the confirmation by email and text. Nothing goes to the customer before both are set: a sign up tells nobody a day, and a house with no time gets no night before and no "on our way" text. Changing the day or the time sends the new schedule. Booked houses that still need one are listed on the Schedule.
- A change for one visit: tap the yard on the Schedule, "Change this visit's time". Or move the yard to another day for this once. The customer is told that visit's new day and time.
- The night before text says the day and the slot (since Nov 29, 2026: 8 AM to 12 PM or 1 PM to 4 PM, or an exact time with 30 minutes each side), with the truck link. Routes run in time order.
- The evening run is a GitHub workflow that calls the site at 5:30 PM Arizona time.
- A gate photo text that fails sends the photo by email.
- Customer card: Customer name, My Yard status (invited or last signed in), Resend welcome email, Resend text, each with an "are you sure".
- Database: `supabase/patch-2026-11-21.sql` (adds columns only, the visit times included). It was NOT run on the live database from this chat.
- How a person tests it: `docs/TEST_AUTO_TEXTS.md`. Rules: `CLAUDE.md`, "Texts".
- The hard rule above, "No texts or calls go out by code", is replaced by those rules. Calls are still never placed by code.

## Nov 22, 2026: Preplan my days, and a Schedule that builds itself (live: Joe said "push it live" at 9:02 PM)
Branch `field-app/pre-plan`. Joe asked for it while trying the app with his six customers. The rules are in `CLAUDE.md` under Texts.
- **Preplan my days.** One button on the Schedule, under "Booked houses with no day and time yet". Pick one day or a few, tap "Plan it for me", and every waiting house gets a day, a place in the driving order and a time. Move any house to another day or leave it out. Nothing is saved and nobody is told until Confirm.
- **Lock a house to a day.** Step 3 on the Preplan screen: pick the day for any house that has to be on a certain day, and the app plans everyone else around it. Added the same night after Joe tried the first version.
- **The shortest drive.** A day of up to 12 houses is now the true shortest order, checked against every possible order in the tests. Bigger days are tightened too, about 2 percent shorter on made up days of 20 to 100 houses.
- **Confirm** saves the day and time, builds the days and sends the confirmation by email and text through the usual gate (test mode holds it). If the evening run has already gone by, tomorrow's customers get their night before email and text right then.
- **Night before email.** The evening run emails as well as texts.
- **The Schedule builds itself.** A house shows on its day as soon as it has one. The "Build this day's routes" and "Add new sign ups to this day" buttons are gone. The day strip starts at today.
- **Customers list** says "Not scheduled" in place of "Set day and time".
- The demo (`/crew/?demo`) does all of this with made up yards (`demoBuild`, `demoPre`, `demoNight`).
- No database change.

Tests run on this branch on Nov 22, 2026: week 100 of 100, desk 261 of 261 (and 155 of 155 on a database without the Nov 21 patch), worker 542 of 542, ten sign ups 40 of 40, nav 68 of 68, `npm run check` passes. Fifty sign ups: 130 pass and 1 fails ("only Monday to Friday is used"). That one fails the same way on `main` without this change, so it is not from this branch. It was not looked into.
Walked in a browser at phone size in the demo: plan one day, plan two days, move a house, confirm, the Texts tab, a house set by hand showing on its day, My route.

Not run: the signed in app against the live database. No real customer was scheduled, emailed or texted.
Not done yet: the training video and the training page steps. They still show the Schedule with the old buttons. Rebuild them before this goes live (the standing rule), once Joe is happy with the screens.
Answered Nov 24, 2026 (one text, see below). It was an open question for Joe: a customer planned for tomorrow gets two messages close together when the plan is confirmed in the evening, the confirmation and the night before reminder. Say so if one is enough.

## Nov 23, 2026: a way back into every yard (live the same day on Joe's "fix all that right now")
What happened: on the first real route, Juan marked the first house "I can't do this yard" (gate locked). The customer texted that the gate was open. He did the yard, and the office uploaded the gate photo by hand at 1:10 PM. The visit still read Not done and no done text went out, because the office upload only finished a visit that was still open. The crew app also had no way back into a yard once it was closed, and no way to change a note.
- Fixed by hand that day: stop 4 was set to Done at the photo time (12:33 PM) in the database, and the done text was sent from the Texts screen at 1:40 PM. It was delivered.
- Crew app: a Not done yard has a red box at the top of My route with "Go back and do this yard". Every yard in the list opens and shows its note, with "Add a note" or "Change my note". The open yard shows the note with a Change link, and the day's yards are listed under it.
- Office: a gate photo uploaded on a Not done visit marks it Done and sends the done text (it asks first). "Mark this visit done" shows for a visit that has its photo. "Add a note" or "Change the note" is in the yard menu.
- Tested: `build/desk.test.mjs` (22 new checks: the note, going back, finishing, the office upload, mark done, one done text only), a walk of the demo in a real browser at phone size, `npm run check`, `worker.test.mjs`, `week.test.mjs`, `nav.test.py`. Not run: `sweep.py`, the two sign up load tests, and no test on a real phone.
- One check in `desk.test.mjs` fails on `main` too, before this change: "the plan for one day has every waiting house on it, with a time for each" (Preplan). Two houses get 8:00 AM. Somebody should look at it.
- The training video was NOT rebuilt. The written steps on the training page were updated.

## Nov 24, 2026: one text not two, and no schedule text after 7 PM (live the same day, Joe: "fix number one, and then obviously fix number two")
Joe asked how many texts a customer gets in the whole flow. The answer from the code and the live log: first visit 4 texts (day set, night before, on our way, done) and 2 emails (welcome, night before). Every visit after that 3 texts and 1 email. About 13 texts a month for a weekly customer. Two problems showed in the log.
- **Two texts back to back.** On Nov 23 at 5:30 PM two customers got "your service day is" and "we will be there tomorrow" in the same minute, and a third got them 37 minutes apart. The day texts had been written at 9:13 PM the night before, held, and sent by the evening run together with the night before texts. Now a customer whose next visit is tomorrow gets one text, the night before text. The day email still goes. This also closes the open question from Nov 22 ("a customer planned for tomorrow gets two messages close together").
- **A text at 9:10 PM.** On Nov 22 the day text for the first customer was held at 9:09 PM, as the rule said, and then sent at 9:10 PM by an owner sign in with "Send now" on the Texts screen. That button skipped the hours. Now the hours are 8 AM to 7 PM and no button skips them: "Send now" and "Send the night before text now" say the hours and send nothing.
- Not changed: on our way, done and can't do texts go whenever the crew taps, at any hour.
- The Preplan confirm note and the customer card note say the new rule in plain words. No scooper screen changed, and the training video does not say the text hours, so the video was not rebuilt.
- Tested: `build/desk.test.mjs` 300 of 301 (15 new checks: the 8 to 7 default, one text for a visit tomorrow before and after the evening run, the day email still going, "Send their day and time again", a held day text marked skipped, a held day text for a later visit still going, both buttons refused outside the hours). `week` 100 of 100, `signup10` 40 of 40, `nav` 68 of 68, `npm run check`, `prices --check`.
- Failing on `main` before this change and still failing, not looked at here: `desk` 1 (Preplan: two houses get 8:00 AM), `worker` 1 of 587 (Meta gets the month price), `signup50` 2 of 131 (a prepaid card is flagged to the office, no server crashes logged).
- Not run: a real text to a real phone. Nothing was sent to a customer for this.
- Kill switch: `ONE_TEXT=off` in Cloudflare goes back to both texts. `SMS_HOURS` moves the hours. `/api/health` shows the hours as `textHours`.

## Nov 24, 2026: Directions drives to the house's confirmed pin
Joe: "My tech hit Get Directions, and it was trying to take him on a wild goose chase... I don't even know if we're using the proper tool."
- **What happened.** Juan's third house, 24313 W Grove St in Buckeye, is new. The button sent Google Maps "24313 W Grove St 85396, AZ". Google does not have that house and matched it to W Grove St in Litchfield Park: a 22 minute, 14 mile drive east. The real house was 4 miles south. The truck trail shows him start north at 11:20 and turn around. The exact link was run in a browser and gave the same wrong route. The pin on file for that house was right.
- **All 8 houses were tested the same day.** 1 link went to another town (Grove St). 1 house has no pin (30232 W Columbus Ave: the Census lookup found nothing, so Preplan lists it under "Not on the map"). 1 pin is a quarter mile off (17959 W Townley Ave). The other links land on the right house.
- **The fix.** A finished visit saves where the truck was parked as the house's confirmed pin, and Directions drives to it. A house with no confirmed pin yet gets its full address, now with the city and the state. The button looks the same, so the training video was not rebuilt.
- **One step is waiting on Joe.** The confirmed pin needs one new empty column in the live database (`supabase/patch-2026-11-24.sql`). On Nov 24 at 2 PM it had not been run: a change to the live database needs his yes. Until then every link is the full address with the city, which does NOT fix a house Google does not have, such as Grove St. Once it is run, pins confirm on their own, and the four houses already visited can be confirmed from the Nov 23 and 24 truck trails.
- **Is Google Maps the right tool?** Yes. The research is in the Project doc `claude/directions-and-maps-tools-nov-24.md`. A map link is free at any size, and every route and field service app looked at hands off to a map app the same way. No paid tool finds brand new homes better than Google. The thing to buy later is a truck tracker or a real phone app, so the truck link does not freeze when the worker is in Google Maps (26 minutes with no GPS on Nov 24). Joe's standing call on that is to wait until about 50 houses.
- **Still open.** A first visit to a house Google does not have still gets words. Next piece: check each new house before its first visit (compare Google's match with our pin, flag the ones that disagree) and let the office move the pin on a map. That piece changes office screens, so it comes with a video rebuild.
- Tested: `NO_PIN=1 node build/desk.test.mjs` 303 of 304 (the app on a database without the new column: 3 checks). `build/desk.test.mjs` 309 of 310 (11 new checks: the full address, the pin saved at a finished visit, the link as a pin, a tap made down the road, a test visit miles away, a visit outside our towns, no GPS, an address typed in full, a new address clearing the pin). The demo was opened in a real browser at phone size and the Directions link read. Not run: the link on Juan's phone.

## Nov 24, 2026: the review request (built, OFF)
Joe: "we want to start scheduling text messages when we're done with the yard, maybe 2 hours later. You decide... We're running the same model in Mobile IV. As soon as the visit's done, we send them the review."
- **The call on timing:** two hours after the yard is done, not right away. The done text with the gate photo already lands at that minute, and most customers are not home to see the yard yet. In Mobile IV the customer is in the room when the visit ends. Here they are at work.
- **What is built:** one email and one text that ask for a Google review, once for each customer, never after 7 PM, called back if the customer writes to us first. The rules and the words are in `docs/TEST_REVIEW_REQUEST.md`.
- **It is off.** Nothing goes to anyone until `REVIEW_ASK=on` is in Cloudflare. `REVIEW_ONLY` with Joe's number makes it go to him alone, for his test.
- **The text needs three things first:** the opt in words, the text policy page and the Twilio campaign must name review requests. The email needs nothing.
- The office log names the new line "Review request". No other screen changed, and the training video does not show the log, so the video was not rebuilt.
- Tested: `build/desk.test.mjs` 328 of 329 (19 new checks: off by default, the email two hours later, its words, once ever, a reply and a STOP calling it back, a can't do visit, no gate photo, the test list, the text behind its own switch, one text long, a customer with texts off, and the two hour rules at the edges of the day). Not run: a real email or text through Resend or Twilio. Their hold until a set time was read in their docs on Nov 24, 2026 and has not been tried on the live accounts.

## Dec 1, 2026: the zigzag is fixed, real road times, a better map
Joe: "My tech was saying that it's zigzagging, and it's sending them to places that aren't closer. When we hit to optimize the route... we need to be able to optimize the route so we can optimize gas, optimize flow, and optimize time." Then: "Go ahead and do what you need to do... Push whatever you think needs to be live."
- **Why it zigzagged.** Every house has a time saved on it, and the route ran in clock order. The shortest drive was only worked out for a house with no time, and there were none. On December 1 Juan drove 218th Lane, west to 256th Ave, back east to Harrison, then Grove: about 5 miles more than the shortest way (straight line math).
- **The rule now.** Morning houses first, then Afternoon. Inside each, the shortest drive. Only an exact time holds a house in place. A place the office set by hand still wins. The customer was told the slot, so nothing they were told changes.
- **Where the drive starts.** The truck start is saved: the spot the truck's GPS started from on five mornings (33.4821, -112.5063). Type an address in Plan the week to change it.
- **Real roads.** The day's order uses Google's road minutes between the houses. Free up to 10,000 legs a month. The app counts them and stops at 9,000, so the bill is $0. Past that it uses straight lines until the next month.
- **The map.** Ready to roll shows the truck start (S), the yards numbered, the drive along the real roads, and the miles and minutes under it.
- **Directions.** The two database changes that were waiting are in. Ten houses got their confirmed pin from past visits, so Directions drives to the pin for them. Townley Ave's pin was a quarter mile off and is right now.
- **A day built before this fixes itself** the next time anyone opens it. A yard the office moved by hand stays where it was put.
- **Pick the days (same afternoon).** Joe: "when Juan picks routes... he needs to be able to pick certain days. He's not going to run all houses on one day." Plan the week now has a button for each day, Mon to Sun. Tap a day on or off. "Use every day I picked" is on to start, so every picked day gets houses. "Fewest days, least driving" is the older way. Nothing is saved until Save, as before. `week.test.mjs` 106 (6 new).
- **Not done.** The training video was not rebuilt (line 3 and 4 of the script still hold, the Plan the week screen in it shows the old two day choices): its words are still true ("the best driving order, with a map"), and the map screen cannot be retaken from a cloud session, which cannot reach Google. A first visit to a house Google does not have still gets words in Directions. The week planner and Preplan still use straight lines.
- **Tests on Dec 1:** `desk.test.mjs` 362 of 363 (the one that fails failed before this change: "the plan for one day..."), 356 with `NO_PIN=1`, 351 with `NO_EXACT=1`, 181 with `OLD_DB=1`. 20 new checks: the December 1 houses in the shortest order, the truck start, Afternoon after Morning, an exact time held, a yard moved by hand, road minutes from a pretend Google, Google refusing, the month's cap, `ROAD_CAP`, `ROAD_TIMES=off`, the map's numbers. `worker.test.mjs` 601, `week.test.mjs` 100, `signup10` 40, `nav.test.py` 68, `npm run check` passes. `signup50` 129 pass and 2 fail, the same 2 as before this change (prepaid). The Ready to roll screen was opened in a real browser at phone size with a stand in for Google's map. Not run: the real Google road calls (no key here), and the screen on Juan's phone.

## Nov 29, 2026: slots, not clock times (Morning, Afternoon, or an exact time with leeway)
Joe: "give them a window, like, 'Hey, you're scheduled out from 8 to 12'... because we can't really predict when we get there", "be easy on the person going to the houses", "Make the time slots be nice. Let's put... 8 to 12, 1 to 4. Let it be easy like that", "But also give them the options to set an exact time as well, but also give the leeway of that as well."
- **What the office picks.** The Time box on the customer card, the second day box and "Change this visit's time" are one box now (`slotSel`): No time yet, Morning (8 AM to 12 PM), Afternoon (1 PM to 4 PM), then Exact times every 15 minutes. Preplan still works out a time for each house, and those are always slots.
- **What the customer is told.** A slot: "Monday, 8 AM to 12 PM" and "between 8 AM and 12 PM", never the clock time. An exact time: "around 10:30 AM, between 10:00 and 11:00 AM" (30 minutes each side, `EXACT_LEEWAY`). This is in the day text and email, the night before text and email, the one visit change text and email and the truck link before the tap (`whenText`, `whenSay`, `slotOf` in `worker.js`, mirrored by `toldSay`, `toldText`, `slotOf` in the crew page). The 30 minute window is gone.
- **A slot is always true.** A slot time before 8 AM, in the noon hour or after 4 PM stretches the slot to hold it: 12:30 is told "12 PM to 4 PM", 4:40 is told "4 PM to 6 PM", 7:15 is told "7 AM to 12 PM". Preplan can land a house in those places.
- **The time orders the route (changed Dec 1, 2026: the slot does, see above).** A slot saves a time too: 08:00 for Morning, 13:00 for Afternoon, or the time the house already had inside that slot (Preplan's 9:25 stays 9:25, so saving a card again never moves a house).
- **Not news, not sent.** A time that moves inside the same slot (9:30 to 11:00) tells nobody: the card says "What Sam was told did not change". Same for one visit.
- **The crew.** My route reads "Customer was told 8 AM to 12 PM" (`told` in `/api/crew/today` and `/api/office/day`), not "Set for around 9:25 AM". The "on our way" tap is still the exact signal to the customer.
- **Database.** `customers.time_exact`, `customers.time_exact2`, `stops.visit_exact` (`supabase/patch-2026-11-29.sql`, in `crm.sql` too). Read only after `exactOn` says yes. Without the patch every time is a slot, the Exact choices do not show and an exact time is refused with a plain line (`NO_EXACT=1 node build/desk.test.mjs`). **On Nov 29, 2026, 5 PM the patch had NOT been run on the live database:** this chat was not allowed to. Joe or Atlas runs it in the Supabase SQL editor. Slots work without it.
- **Tests on Nov 29:** `desk.test.mjs` 343 of 343 (334 with `NO_EXACT=1`, 337 with `NO_PIN=1`, 181 with `OLD_DB=1`), `worker.test.mjs` 601, `week.test.mjs` 100, `signup10` 40, `nav.test.py` 68, `npm run check` passes. `signup50` 128 pass and 3 fail, the same 3 as on `main` before this change (prepaid flag, Monday to Friday, crash log). In a real browser on `/crew/?demo`: the card saves Morning, Exact 10:30 and Afternoon, the visit box saves an exact time, My route shows what the customer was told. NOT run: a real text or email to a phone. NOT done: the training video (it was already behind since Preplan).
- **Site words.** Every "30 minute window" on the public site, My Yard, Terms and the text policy now reads "arrival window". `llms.txt` names the two slots. The opt in words did not change.

## Dec 2, 2026: version 2, a redesign of every screen (live since Dec 3, 2026)
Joe: "Let's go through a full redesign... It's still clunky and not really user-friendly. It needs to be super easy for our technicians to come in and know exactly what to do, what to click... simplified, easier to understand, and super optimized for phone." He also wants a real phone app next, iPhone first through TestFlight, then Android.
- **Only the look and the layout changed.** `src/worker/worker.js` was not touched. Every button does what it did. The file is still `static/crew/index.html`.
- **Tabs moved to the thumb.** Version 1 had eight tabs in a strip at the top that slid sideways, so half of them were off screen. Now a bar at the bottom has Schedule, My route, Customers, Texts and More. More opens Leads, Team, Money, Health, the training video and Sign out. On a computer the tabs are a rail on the left.
- **Bigger words and buttons.** The small spaced out capital letters are gone. Body words are 17 px, buttons are 52 to 68 px tall with plain words, labels are 13 px or more. Nothing a person taps is under 44 px.
- **The yard screen.** Yard count and how many are done, the three steps as pills, the address, Directions and Call with icons, the gate code in its own box, each note as a card, "Do not spray" as a red card (it used to be a row that read "Spray: Yes"), the three check boxes as big cards that turn green, one orange button. The list of the day's yards is folded under "All my yards today" and opens with one tap.
- **Nothing twice.** Plan the week and Preplan had a Back in the top bar and a "Back to the schedule" button under it. The second one is gone.
- **Shorter help words** on Ready to roll, the Schedule and the customer card. The rules they describe did not change.
- **Fonts.** One web font now (Schibsted Grotesk). The gate code and house numbers use the phone's own fixed width font.
- Tested Dec 2: `nav.test.py` 69 of 69 (two checks rewritten for the bottom bar, one new for More), `worker.test.mjs` 616, `week.test.mjs` 117, `npm run check`, `prices --check`. Every screen was opened in a real browser in the demo at 320, 390 and 1280 wide: no sideways scroll, no crash, a full yard from Start route to the gate photo to the next house. NOT run: `desk.test.mjs` and the sign up load tests (they test the server, which did not change), `sweep.py`, a signed in session, a real phone.
- **Live on Dec 3, 2026** (Joe, 10:50 am: "push version 2 live please"). Rebased on `main` first and every test above run again (the server tests are 624 now). The training video was rebuilt the same day from the version 2 screens (see `docs/video/README.md`): new voice lines for the bar at the bottom, the gate code box and Start next house. The written steps on the training page have one new line about the bar at the bottom.
- The phone app plan (Capacitor shell, TestFlight, what Atlas has to set up) is the Project doc `claude/native-app-plan-dec-2.md`.

## Open items
1. Staff test: someone signs in at /crew inside the Claude browser pane, then Claude runs a test yard through a route. A test customer "TEST Yard (delete me)" sits in the live database for this. Delete it after.
2. Test sign up at `/book/?test=1` with card 4242 4242 4242 4242.
3. Atlas: `RESEND_API_KEY`, `MAIL_FROM`, `NOTIFY_EMAIL` in Cloudflare Pages. Stripe live keys after the road test.
4. Done Dec 1, 2026: the truck start is saved from the truck's own GPS (33.4821, -112.5063). Joe said "208 East East View Way" and that address was never found. Typing an address in Plan the week replaces it.
5. Done Nov 16, 2026: the `skips` column is on the live database.
6. Twilio approval, then wire sending into `queueText`.
7. The training video shows the older Today screen. Re-record when the screens settle.

## Decided, do not reopen without Joe
- Location needs the crew app open and on screen. Joe chose to wait on background tracking until about 50 houses. Then: the Traccar Client app first, a real App Store app later.
- Joe wants to sell this tool to other companies later. It is single company today. Making it multi company is a database rebuild, planned for after launch.
- A scooper can send the customer texts from the route screen. Those come from the scooper's own number unless they carry the business phone, 623.309.6104.

## Dec 9, 2026: a started yard can move to another day (branch `move-started-yards-2026-12-09`, not live until merged)
Juan was at a locked gate and the app would not move the yard to the next day. The toast read "Only yards that have not started can move".
- Any visit that is not finished can move to another day now: waiting, on the way, arrived, and "I can't do this yard". Done and skipped visits stay.
- Two ways in: "Move yards to another day" on the route (tap the yards), and new, "Move to another day" in the menu of one yard.
- The old visit reads Moved. Nothing about it counts as a visit. On a live route the worker's screen goes on to the next house.
- Tapping the move twice is fine: the second answer is "Those yards are already on that day."
- New words when a move is refused: "Done yards cannot move. Pick a yard that is not finished."
- The training video was not rebuilt: its move screen (a day with no started yards) looks the same, and the line in `docs/video/lines.json` is still true. The one new thing it does not show is the "Move to another day" button in the yard menu.

## Dec 11, 2026: the Daylight look, Navigate is the tap, the scooper moves his own yards (live, Joe: "Let's go ahead and build this out. Let's push it live.")
Joe picked direction B of the redesign canvas (Project doc `claude/field-tool-redesign-plan-dec-10.md`): "built for the sun", one job per screen, and "Whenever he clicks navigate, I want that to send the text message to the people that he's on the way." He also asked for a way for the tech to move yards himself, and a video, "New app, check this first", that a tech can read along with.
- **Look.** My route is white and near black with thick borders (`body.sun`). The tabs are gone on that screen. The office reaches it from My route and has "Office" top right to go back. The big button always sits at the foot of the phone (`rscreen`): it used to float half way up a short screen.
- **Screens.** Ready (yards, miles, drive time, map, the yards in order, Start route), Drive (the three steps, a line that says who gets or got the text, the yard card, Navigate, I'm here, Call, I can't do this yard), Yard (gate code box, notes as cards, the three boxes, Take gate photo), Photo (Back to the boxes, the whole photo with its date stamp, Take photo, Upload from photos, Camera not working?), Done (what happened, the next yard, Next house), Can't do (four big reasons, a note, Tell the office). The day's yards are one tap away under "All my yards today".
- **Navigate is the tap.** It opens Google Maps and sends `/api/crew/onway` in the same tap (`navTap`, with `keepalive` so a phone that leaves the page still sends it). Back from the map, `navCheck` sends it again if the first one did not land (the server sends one on the way text a visit, so a second call sends nothing). Start route sends `wait: true` and starts the day only.
- **Moving yards.** "Change the order" (arrows and Do next), "Do this yard next" in the yard menu, "Use the app's best order". `/api/crew/order` (`crewOrder`), rules in `CLAUDE.md`. The office can also "Move to another day" from that menu (not a scooper).
- **Video.** "New app. Watch this first.", 2 min 13 s, the scooper's day first and one screen for the office. The spoken words are printed under each screen, and the button to tap has a blue ring. `docs/video/shots.py`, `lines.json`, `clips.json` and `build.py` were rewritten for it. The training page steps were rewritten too, and its office steps now say texts go out on their own.
- **Tested Dec 11.** `npm run check`, `prices --check`, `worker.test.mjs` 640, `week.test.mjs` 117, `nav.test.py` 85 (new checks: Daylight look, Start route waits, Navigate starts the house, boxes, photo, Yard 1 done, Next house, the arrows and the best order), `desk.test.mjs` with PGlite 412 of 413 (17 new checks for `crewOrder` and `wait`: who may move what, broken ids and bodies, a hand order the office does not undo, best order, one on the way text, Do next while driving, refused while in a yard), `signup10` 40, `signup50` 129 of 131. The one desk failure (Preplan gives a house with a day and no time the same 8:00 as the first house) and the two signup50 failures (the prepaid email subject, a logged crash) fail the same way on the code before this change. The demo was walked at 320 and 390 wide with no sideways scroll and no crash. NOT run: `sweep.py` (public pages did not change), a real phone, a signed in scooper on the live site.
- **Still true:** the customer's map only moves while the crew app is on screen. In Google Maps the phone stops sending its place, so the truck freezes until he comes back. The fix is a tracking app (Traccar Client) and that needs Joe's yes (Decided, below).

## Dec 11, 2026, evening: tracking fixes and a new truck link (live, Joe: "no not yet [to Traccar], but throw in the fixes for tracking make it look better and make sure everything is live")
- **Why the customer's time never counted down.** With no truck spot under 10 minutes old, `track` answered "now plus 15 minutes" on every check. On Nov 25 to Dec 10 the truck had a fresh spot only 12% of drive time, because the crew page stops sending its place while Google Maps is open.
- **Server (`track`).** `signal` is `live`, `stale` or `lost` (2 and 10 minutes). Stale keeps the truck where it was last seen and holds the time worked out from that spot (`heldEta`). Lost shows no truck, only the held time (`etaFromTap`: the tap time plus the drive from the yard done before, else from the truck start, else no time). A held time that has passed reads "Running a little behind." The demo answers `signal: 'live'` and its first 10 seconds show the slot "8 AM to 12 PM".
- **Crew page.** Navigate sends the phone's place with the tap, and `crewOnWay` saves it as a spot just after `on_way_at`, so the customer has a truck and a time from the first second even when Google Maps opens at once. One more spot goes as the app leaves the screen. The moment it is back: a fresh spot, a new GPS watch (a phone can drop the old one quietly) and a fresh route.
- **Truck link page.** Rebuilt in row C of the canvas: Scheduled (the slot big, the scooper, Before we come), On the way live (full map, Live chip, minutes, Arrives about, Miles, steps, Truck seen 12 seconds ago), Updating (grey ring where the truck was seen, held time, "We lost the truck's signal for a minute"), On the way with no map, Here now, Done (the gate photo with "Latched · Fri, Dec 11 · 6:05 PM"), Could not get in. Checked at 320 by 568 and 390 by 844: no sideways scroll, no words under 15 px, no button under 44 px, no script error.
- **Video.** "What the customer sees" is now the real new page (a made up visit), and the line at "I'm here" says the customer sees the truck move while the app is on screen. `maps_shim.js` learned the truck link's map calls. `customer.png` is gone.
- **Tests.** `desk.test.mjs` 6 new checks (the spot at the tap, live, stale with a held time, lost and late, a tap with no spot makes up no time). Same results as before otherwise: 417 of 418 (the old Preplan check), `nav.test.py` 85, `worker.test.mjs` 640, `week.test.mjs` 117, `signup10` 40, `signup50` 129 of 131 (the same two old checks).
- **Still true:** while Google Maps is on screen the phone sends nothing. The link now says so honestly and keeps a time that counts down, but the truck only moves when the crew app is on screen. The full fix is a tracking app on the phone, which waits on Joe.

## Dec 11, 2026, night: the office revamp (live, Joe: "I want everything revamped... simple and easy to understand, but I want it upgraded... like a real app")
- **One light look.** The whole crew app uses the light colors of My route. The office screens have thin lines, white panels and soft shadows. The route screens keep their thick black lines (`body.sun`). Sign in is a white card.
- **Like a real app.** Every screen starts with the same head: a big title, one plain line on what to do there, and its buttons (`phead`). Numbers are tiles, lists sit in white panels, people and houses have a circle with their initials. On a computer the left rail is grouped: Daily work (Schedule, My route), People (Customers, Leads, Team), Messages (Texts), Business (Money, Health), with who is signed in and Sign out at the bottom. On a phone the bottom bar is white: Schedule, My route, Customers, Texts, More.
- **Each screen.** Schedule: the week strip in a panel, tiles (Yards, Done, Problems, Texts waiting), "Needs a day and time" with Preplan, each route as a card. Customers: search with a magnifier, the filter chips in one row, the list with initials. Leads: tiles (New, Reached, Quoted, Won) and the cards. Texts: a colored line says if texts send on their own, test mode, or off. Team, Money (the four numbers as panels, two across on a computer) and Health (tiles, What is on, What went wrong) got the same parts. Plan the week and Preplan got the page head and panels.
- **White label.** `BRAND` in the crew page holds the name, logo and phone the app shows.
- **Not changed:** the server, every button and what it does (all the `data-` hooks stayed), the security rule (no `onclick=`, every value through `h()`), the gate photo rules.
- **Video.** Three office clips now: the Schedule (Preplan ringed), Customers (the search ringed) and More. 2 min 33 s.
- **Tested.** `nav.test.py` 85 (the day check reads the day strip now), `worker.test.mjs` 640, `week.test.mjs` 117, `desk.test.mjs` 417 of 418, `signup10` 40, `signup50` 129 of 131 (the same old checks as before), every office screen opened in the demo at 390 and 1280 wide with no script error and no sideways scroll.

## Dec 15, 2026: taps keep working with weak signal (pull request, not live until Joe says)
A scooper in a yard with one bar used to see a grey button, then "Something went wrong", and the tap was lost. Only the gate photo was kept. Now:
- **Every tap from the yard waits on the phone.** I'm here, Navigate, the gate photo, Done, I can't do this yard, a note, Start route and End my route. When one cannot reach the server (no answer in 15 seconds, 60 for a photo), it is saved on the phone (IndexedDB, so a photo fits and it lives through a reload), the screen moves on as if it went, and the saved taps go one by one, oldest first, when signal comes back (the phone says it is online, the app comes back on screen, every 15 seconds, or Try now). `OB`, `obTap`, `obFlush`, `obApply` in the crew page.
- **The yellow bar** on top of My route: "No signal. 3 taps and 1 gate photo saved on this phone. They send when signal comes back." with Try now. It is gone when all are sent, with a toast "Signal is back".
- **Real times.** Each saved tap carries `at`, when it was tapped. The server uses it for `on_way_at`, `arrived_at`, `done_at`, `started_at`, `ended_at` and the Navigate spot (`tapTime` in `worker.js`). A time in the future, more than 12 hours old or from another day is not believed.
- **No late "on our way" text.** A Navigate tap that reaches the server more than 10 minutes after it was tapped marks the yard on the way but sends no text (`LATE_ONWAY_MIN`): the truck is most likely there already. The done text and the can't do text still go.
- **The gate photo is still never lost.** The localStorage copy stays until the server has the photo. A photo the server refuses (not a signal problem) stays on the phone with a red bar, "A gate photo did not send", and See photo, which shows it and saves it to the phone for the office to upload.
- **No sign out for no signal.** An old sign in with no signal used to sign the scooper out. Now only a real "no" from the server does.
- **The app opens with no signal.** `/crew/sw.js` keeps one copy of the crew page, fetched fresh whenever there is signal, used only when the fetch fails or takes 10 seconds. The last route the server sent is kept on the phone (`apw_today`, cleared at sign out). The crew CSP allows `worker-src 'self'`. To take the worker off phones, delete `sw.js`.
- With taps waiting, Change the order and Go back and do this yard say to wait until they are sent, so they reach the server in the right order.
- Demo: `/crew/?demo&nosignal=2` makes the next 2 taps from the yard find no signal.
- Test: `build/offline.test.py` (a real browser, the phone goes offline, reloads, comes back). `build/desk.test.mjs` has a block for `at` and the late text. The pause in `desk.test.mjs` was fixed dates (Dec 20 to Jan 3) and broke the "Move a stop" step from Dec 13: it is now 60 days out.
- Video and training page rebuilt: line 12 is now "No signal? Keep going."

## Dec 15, 2026: every page checked on every phone (pull request, not live until Joe says)
Joe: "go through everything and make it as simple and easy as possible... check every single page... It needs to work with phones perfectly, work with the Apple Duo, and work with Androids and iPhones... make sure the mapping for the trucks and everything is good on that as well for when the client sees it."
- **How it was checked.** Every crew and office screen in `/crew/?demo` (31 screens: sign in, Schedule, yard menu, Plan the week, Preplan, Customers, a customer, Texts, More, Leads, Team, Money, Health, every route screen from Ready to Can't do, the truck link, the training page) at 11 sizes: iPhone SE 375x667, iPhone 17 402x874, iPhone 17 Pro Max 440x956, iPhone Duo cover 466x678, iPhone Duo open 626x890 and turned 890x626, Galaxy 360x780, Pixel 412x915, Galaxy Fold cover 344x882, a small phone 320x640 and a phone on its side 844x390. The truck link was checked in all 11 of its states (scheduled, live, stale, late, lost, here, done, can't, ended, not found, server error) at 10 sizes. iPhone Duo sizes: Apple's spec page gives 1398x2034 at 460 ppi (cover) and 1878x2670 at 430 ppi (open); read at 3x that is about 466x678 and 626x890. Apple does not publish the browser size.
- **Phone on its side.** The top bar and the foot stayed stuck, so on a phone on its side (390 tall) a strip of 120 px was left and the address, the gate code and the yard list were hidden. Under 520 px tall both now scroll with the page.
- **Short phones (iPhone Duo cover, SE).** The yard's boxes sat under the foot, which said "Tap the 2 boxes first" with no box on screen. That button now scrolls to the first box that is not tapped and flashes it.
- **Honest text lines.** When a text waits for Send text (test mode, the 8 to 7 hours, texts not on), the Drive screen said "We texted Dana" and the done screen said "Dana gets the photo by text" right under a red "Send text" row. Now they say "The text did not go out: tap Send text at the top." Once he is in the yard, the "on the way" Send text row is gone.
- **Office.** The bar words stay 13 px on small phones (they were 12). The four Customers filters wrap so Canceled and All show. Leads and Team cards put their tags in a row under the name on a phone, and the Leads buttons are a tidy grid. Plan the week has one plain line and numbered steps 1 to 4, and its plan button is full width. The sign in "See a demo" link is 44 px tall. The Team checkbox no longer gets squeezed. A phone on its side keeps the office screens and the bar clear of the Dynamic Island.
- **Demo.** `?demo` holds texts for Send text, like the live site in test mode. `?demo&auto` sends them on their own, like the live site once test mode is off. The training video uses `auto`. The demo Texts screen says "Test mode is on", as the live site does.
- **Truck link.** A phone on its side, or the iPhone Duo open and turned, put the card over 85 percent of the map, so the truck and the home were hidden. The card now sits on the right side and the map fits the truck and the home beside it (and fits again when the phone turns or the Duo opens). A server hiccup used to wipe the live map, show the server's own words ("needs the Supabase keys") and stop checking for good; now it keeps the map, says "We try again on our own" and retries. `/t/DEMO01` works even when the database cannot be reached.
- **Training.** Video rebuilt (2 min 33 s) and the training page: plain case buttons and labels (no 11 px capitals), the boxes button, the Send text line, Preplan for new sign ups.
- **Not done.** A road test on a real iPhone, iPhone Duo and Android phone. The Schedule day buttons are 64 px tall but 33 to 42 px wide on phones under 403 px wide (the rule is 44 px tall, which they meet).

## Dec 15, 2026, later: the Yard sign look (pull request 30, not live until Joe says)
Joe: "please make it not look like ai slop, use our tools Mobbin figma and canva to make sure the design is beautiful and stunning". Two looks were drawn from Mobbin references (field service, delivery and ride apps), built in Figma (file "APW Field App: design directions (Dec 2026)") and laid out in Canva, for five screens: scooper drive, scooper yard, office schedule, truck on the way, yard done. Joe picked "A. Yard sign" over "B. Map first" (Dec 14, 2026, 8 PM Phoenix). The rule is in `.claude/rules/field-app.md`.
- **What it is.** The company's own look from the website: navy top band with the light logo, the logo font (Archivo, self hosted, narrow and heavy) for addresses, gate codes, counts, titles and the truck link minutes, orange with navy words for the one button, sand and cream behind. Lists and notes are thin lines; only a thing you tap gets a box.
- **Crew app.** One `<style>` block was rewritten (`static/crew/index.html`); Google Fonts are gone, so the page loads one font from our own site. Markup changes are small: the three steps are short lines in the navy band (`sbar`, moved to the top of the screen by `viewRoute`), Told and the gate code sit side by side (`facts`) on the Drive screen and the next yard on the Done screen, the yard screen's gate code is a navy sign with a key, sign in is navy with a white card (`siwrap`), the money totals use the sign font, and the maps are navy (`MAPDARK`). Every `data-` hook and every button stayed.
- **Truck link.** Navy instead of black, Archivo instead of Schibsted Grotesk and IBM Plex Mono, the minutes in sand, Text us as a white outline button, the gate photo as a print with a "Gate latched" stamp, a navy map with brighter streets. Same states, same words, same sizes (nothing under 15 px, buttons 52 px or more).
- **Training.** The training page uses the same look. One narration line changed ("Under the address, the screen says who got the text", since that line moved under the address). The video was rebuilt (2 min 34 s) on a navy frame with the app's own font; `shots.py` needs no font download now, `build.py` takes Archivo as a ttf (README has the one line to make it). `maps_shim.js` draws a navy map.
- **With the weak signal taps (pull request 29).** The "No signal" bar stays yellow (`.strip.obar`), so the training words "the yellow bar" stay true and it is never mixed up with a text that waits (sand). `/crew/sw.js` now keeps the page copy as soon as the worker starts (`activate` adds `/crew/`), so even the first open can be reloaded with no signal. Before, the copy was kept only on the next open, and `build/offline.test.py` failed about half the time with the heavier page. Video rebuilt with both changes: 2 min 38 s.
- **The server and the database did not change.**

## Dec 15, 2026: Yard notes, one note per yard for the team (pull request, not live until Joe says)
Joe (Dec 14, 2026, 8:12 PM Phoenix): "can we make sure we have an area where the tech can have a note for every customer internally, just for every yard? Doesn't matter."
- **What was there before.** The office could write "Notes for the crew" on the customer card (`customers.office_notes`), and the scooper read it as "From the office". The scooper could only write a note on today's visit (`stops.note`), which is gone at the next visit. So a tech had no place to keep "the gray dog gets out" for the next time.
- **Yard notes.** The yard screen always shows a "Yard notes, team only" card, with "+ Add a yard note" or "Change yard notes". The yard menu from All my yards has it too. Saving keeps the boxes and the photo. It is the same note the office writes on the customer card (now labeled "Yard notes, team only"), so the office and the crew read and change one note. No new column, no database change.
- **Server.** `POST /api/crew/yardnote` (`crewYardNote`): the scooper's own yards today, open or finished, up to 1,000 letters, empty takes it off. The first visit line ("Last cleanup: 3+ months. Plan extra time.") is now sent as `first_visit` and shown as its own "First visit" card. It used to be put in front of `office_notes` in the answer, and the crew would have saved it into the note.
- **Never to the customer.** Checked in `desk.test.mjs`: the yard note is not in `/api/me`, `/api/me/visits` or `/api/track`. `/api/me/visits` also stopped sending the visit note (`stops.note`, the crew's note to the office and "Moved to Thursday"). My Yard never showed it, but it was in the answer.
- **The office card** only sends the yard notes when they were changed on the card, so a card left open does not wipe a note the crew saved from the yard.
- **Names on the yard screen.** The visit note reads "Your note for the office, today only", its button "+ Note for the office", its box "Note for the office". The yard note reads "Yard notes".
- **Video and training page rebuilt.** A new clip after the gate code: "Yard notes, team only". 2 min 49 s, rebuilt on the Yard sign look, with the "Changed by" line under the note. The crew page now says "Under three minutes" for it (it said "Two minutes"). The training page has a new step and the note row in the trouble table says which note is which.
- **Who changed it and when** (Joe, Dec 14, 2026: "sure do the optional too"). Under the note: "Changed by Juan, Dec 14, 3:10 PM", on the yard screen and on the office card. Saved in `customers.office_notes_at` and `office_notes_by` (a team member) by `notesStamp`, read by `notesStamps`, both in a try of their own. Saving the same words again changes nothing. Needs `supabase/patch-2026-12-15-yard-notes.sql`: without it the notes save and show as before, with no name (`NO_NOTE_STAMP=1 node build/desk.test.mjs`).
- **A test fixed on the way.** `desk.test.mjs` "the route for that day runs in time order" wanted clock order for two Morning houses. Since Dec 1, 2026 the drive decides inside a slot, and with no truck start saved the two orders are the same drive, so the check passed only by the order rows came back in. These changes moved that order and it failed. It now checks the slot rule.
- **With the weak signal taps (pull request 29).** A yard note saved with no signal waits on the phone with the other taps (`yardnote` in `OBQ`) and goes in order when signal comes back. The server stamps the time it was typed (`tapTime`). `build/offline.test.py` checks it.

## Dec 21, 2026: Card link on the customer card, and unpaid bills on Money (pull request, not live until Joe says)
Joe: "so we can just drop a link to the customer". The rules are in `.claude/rules/signup-billing.md` under A failed payment.
- **Customer card, "Card link".** Copy card link and Text it to them. The words over the buttons follow the customer: a card that failed, a sign up that stopped at the card, or a new card with nothing due. Shown for anyone Stripe knows who is not canceled.
- **Money, "When a bill is not paid".** The list of what happens on the same day and days 3, 7 and 14. The owner sends the emails to themselves first, then turns it on or off. Office staff see the list and not the buttons.
- **Video and training page rebuilt.** One new clip after Customers, "Card did not work?", and one new row in the help table.

## Dec 21, 2026, later: one time cleanups on the Leads tab (pull request)
Joe: "Let them be able to book with a card on file moving forward for one-time cleanings, so we can at least charge them." The rules are in `.claude/rules/signup-billing.md` under One time cleanups with a card on file. The server side went live earlier the same day (pull request 38).
- **Where.** A one time cleanup with a saved card sits on its own lead (More, then Leads), in a "One time cleanup" box. The tag says where it is: Card saved, Day set, Good to go, Do not go, Charge it now, Paid, Owes, Canceled.
- **Set the day.** Day (today to 90 days out), Morning or Afternoon, and how long it should take, in quarter hours with the price next to each. Saving emails the customer the day and the price. Today or tomorrow holds the card right away.
- **Charge it.** Shows from the visit day on. It starts at the minutes between I'm here and Done, rounded up to a quarter hour. A second screen says the dollars, what is held and what goes back or goes on top, and only then charges.
- **Do not go.** The card was declined. The visit is not on the route. Try the card again, Change the day or Cancel it.
- **Cancel it** lets the hold go and takes the visit off the route. The site does not email them about it, so the office tells them.
- `sheetForm` can now show a pick list (`opts`) and a first and last day (`min`, `max`). Demo: Rosa Bell (Card saved) and Theo Park (Charge it now) on the Leads tab of `/crew/?demo`.
- **Video and training page rebuilt.** Two new clips after "Card did not work?": "One time cleanup: set the day" and "After the visit: Charge it". It runs a little over three minutes, so both pages say "About four minutes".

## Dec 21, 2026: the full audit (never went live on its own; it ships with the Dec 30 audit below)
Joe: "I'd love to do a full audit. Just make sure everything looks good, crisp, easy, to the point, and super understandable. If there's anything wrong, let's think about fixing it. Simplicity is everything when it comes to this business." Every screen was opened at 12 phone, tablet and computer sizes before and after. The rules it left are in `.claude/rules/field-app.md`.
- **Was broken, fixed.** The yard opened half way down after I'm here (it opens at its top now, `act`). The done text for a visit with no gate photo said "See your latched gate" (it says "See your visit"). The truck link told a no spray customer that we spray. "1 dogs". "1 days ago" in the card emails. The night before button sent texts with no question first. A change on the customer card was lost without a word when Back was tapped.
- **Scooper.** Call is on the yard and on Can't do. Gate code first, then Do not spray, the gate note and the yard notes. "Next yard", not "Next house".
- **Yard menu on the Schedule.** The same buttons in short groups: 783 px tall, it was 1,225.
- **Customer card.** One Save at the foot, shown when something changed. Name, dogs and place on the route are folded away. Every other week shows the two real dates. The card link is a big orange button when the card failed or the sign up stopped at the card, and a small button for everyone else.
- **Schedule.** The everyday "Get tomorrow's texts ready" box is gone, since the texts go on their own. When the evening run is more than 26 hours old a red box says so, with one button that asks first. More and Leads carry the number of new leads nobody has reached.
- **Texts.** All, Replies and Did not send, over the log (`/api/office/texts?show=replies` or `failed`).
- **Health.** What went wrong first, then what is on, with On and Off tags.
- **Server.** `/api/office/day?build=1` adds `newLeads` and `nightLate`. `/api/track` adds `noSpray` for a no spray customer in the yard. No database change.
- **Training.** The training page and the video use the new words.
## Dec 30, 2026: New sign ups on top of the Schedule (live Dec 30, Joe picked "Push it live")
Joe: "Whenever someone signs up, we need to put them in the app so Juan can schedule them. That's it." The rules are in `.claude/rules/field-app.md`.
- **What was wrong.** A weekly sign up showed on the Schedule under "Needs a day and time". A one time cleanup showed only in Leads, under More, and a person who stopped at the card only in a filter on Customers. So Juan did not see them.
- **New sign ups.** One box, first on the Schedule: name, address, what they booked, the last cleanup, how long they have waited. Set the day, Call, Text. The first three show, then Show all. Preplan my days is in the same box for the weekly houses.
- **Set the day.** A date and Morning or Afternoon. The date starts on the next day their city gets service. Twice a week asks for the second day too. A one time cleanup also asks how long it will take, with the price. The app says what the customer was told.
- **Stopped at the card.** One line. Tap it for Call, Text the link and I reached them. Card first: no day until the card is saved.
- **One time cleanups.** The ones that need a hand (a card that said no, one to charge, one on this day) are a box on the Schedule with the same buttons as in Leads.
- **Customers.** A one time customer is in the list until the cleanup is paid or canceled, with the day or "Not scheduled". Their card shows the cleanup buttons, and hides the weekly day, the pause and the dogs on the plan.
- **Server.** `signupsNow`, `officeReached` (`POST /api/office/reached {id}`), `first_visit` in `POST /api/office/customer`. `onceAct(act, jobId)` takes the cleanup's own number now. No database change.
- **Video and training page rebuilt.** The office part now has New sign ups, Set the day and Stopped at the card.

## Dec 30, 2026: the second full audit (live Dec 30)
Joe: "I want a full check of this whole fucking app. Whatever you think is broken or could be fixed or could be easier, I want an in-depth audit." And: "Juan's saying the tracking app feels a little buggy." Checked: every screen in the demo at iPhone and Android size, the live records and server logs (read only), and the server code for the crew, the texts, the route day and the truck link. This branch carries the Dec 21 audit too.
- **The screen that jumped.** Back from Google Maps at the yard, the app asked for the route and marked the arrival at the same moment. The older answer could land last and put the Drive screen back, up to four times. Every ask now has a number (`askStart`, `askShow`): an older answer is dropped. On Dec 29 one yard was marked arrived 4 times in 4 seconds.
- **A tap the server refuses** shows the route as it is now, so he is not stuck on an old screen.
- **Sign in pass.** Renewed 10 minutes early, once for all asks, and never in front of Navigate (`token(keep)`).
- **Navigate with no signal.** If the tap only gets out when he is at the gate, it says `there: true` and no "on our way" text goes. The tap is kept until it went out, even if the phone closes the app (`navCheck`).
- **You are early.** `/api/crew/today` sends `from`, the first promised minute of each yard. More than 30 minutes before it, the Drive screen says so before he drives (`tooEarly`). From Dec 8 to 30, 7 of 9 afternoon visits came before 1 PM.
- **Location is off** shows as a red line on the route (`gpsBar`). Before, nothing said why the customer saw no truck.
- **Texts.** "Yes" from a customer whose texts are on was read as START and thrown away: it is a reply now. "Cancel" turns texts off as before, and the office email says what they wrote and to call them. A night before text held past 7 PM went out in the morning still saying "tomorrow": it gets the date (`nightFresh`), and one for a skipped visit is dropped.
- **Truck link.** A visit moved to another day says "Your visit moved to Friday", not "skipped" (`movedTo`).
- **Skip this visit** says the customer is not told, so call or text them.
- **For the redesign.** `/api/office/text` takes `answered` on a reply, the texts log sends `sent_by`, and the customer card sends `arrived_at` on each visit.
- **Faster.** The route answer reads side by side.
- **Not fixable in a web page.** The truck does not move on the customer's map while Google Maps is on the scooper's screen, because the phone stops a web page in the background. The link shows a held arrival time then. The cure is a real phone app or a small tracking app next to it (Joe, Dec 11: not yet).
- **Tests.** `build/return.test.py` (new, in the checks): back from the map, a refused tap, the sign in pass, a late Navigate, location off, too early.
- **Training.** The page and the video have the new lines. `/crew/?demo&early` shows the early line.

## Dec 30, 2026, night: Save sets the day of a one time cleanup, and phones get new versions on their own (Joe: "Fix this please and push it live")
Joe sent a recording: a one time customer, Thursday, Morning, Save, and the app said "This is a one time cleanup" and saved nothing.
- **Two causes.** The phone ran the page from that morning, before the New sign ups release: weekly boxes on a one time customer. And the server had refused that Save since the same release.
- **Save works.** `POST /api/office/customer` with a weekday and a time for a one time customer sets the cleanup (`onceSet`, shared with `POST /api/office/once`), from any version of the screen. The card and the Customers list then show that weekday and time.
- **The app updates itself.** `static/crew/index.html`, "the newest app, on its own", and `static/crew/sw.js`. The rules are in `.claude/rules/field-app.md`. Every call carries the version in the header `x-apw-app`. A phone with a page from before this has no such code: the new worker moves it to the new page the first time the Schedule is open on the screen after the phone picks up the worker. A phone looks for a new worker each time the page is opened, or on its own once a day.
- **Why closing the app did not always help.** When a phone brings a closed page back, it may take it from the browser's memory. The old worker passed that wish on. A test in Chrome shows the old way brings back the old page and the new way does not.
- **Tests.** `build/update.test.py` (new, in the checks) and a new part in `build/once.test.mjs` that sends what the recording sent.

## Dec 30, 2026: the redesign (PR 51, not live until Joe says)
Joe: "I also want a full-on fucking redesign of the Field app to be easy and to actually understand it." The rules it left are at the bottom of `.claude/rules/field-app.md`. Looked at first: Jobber's home screen, the Sweep and Go tech app, Grab Driver, Shopify and Postmates on Mobbin, and the live records (read only).
- **What was hard.** The app was laid out by what is in the database, so what needed a person sat in five places: Schedule, Leads, Texts, Customers and Money. A customer was one form with 14 boxes. A yard was 8 taps and two screens that only said "go on".
- **The office.** Today, Schedule, People, Money at the bottom, the rest under Menu. Today is home.
- **The scooper.** One job and one button on each screen. 6 taps and the camera for a yard.
- **In the page.** `officeHome`, `needList`, `newPanel`, `officePeople`, `leadSheet`, `replySheet`, `drawCustomer`, `dayPick`, `daySheet`, `onceDay`, `stopMenu`, `viewReady`, `viewDrive`, `viewYard`, `viewEnd`, `foot`, `noteAsk`.
- **The demo.** `/crew/?demo` is a small company now (36 customers, one scooper). `&as=crew` is what a scooper sees. `&n=500` is the old big one with three scoopers. Texts go out on their own, as on the live site: `&hold` keeps them for Send text. `&early` shows the "You are early" line.
- **Server.** The words in the emails to the office, and a first visit date takes earlier waiting visits off the route. No database change.
- **Tests.** `nav.test.py` walks the new screens (`PART=phone`, `computer`, `short`, `look` or `crew` runs one part), `offline.test.py` follows the new taps, `return.test.py` only got the new key of the "New app" card.
