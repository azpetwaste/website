// A one time cleanup from the booking to the money (Joe, Dec 21, 2026: "I think you book it and save a card. I think
// that's the best scenario, so we get paid for it"). Runs the server on a real Postgres with a pretend Stripe that saves
// cards, holds money, takes less than it held, lets holds run out and says no.
//
// Needs a local Postgres and the `pg` package. It empties the database it is given.
//   DATABASE_URL=postgres://postgres:postgres@localhost:5432/apw_test node build/once.test.mjs
// STRIPE_SPEC=/path/to/spec3.json (github.com/stripe/openapi) also checks every field sent to Stripe against Stripe's list.
// MAIL_OUT=/path/mails.json writes every email the run sent. Nothing leaves this computer.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { pgRest } from './pgrest.fake.mjs';
import { holdStripe } from './stripe.hold.fake.mjs';
import { loadPrices } from './prices.mjs';

if (!process.env.DATABASE_URL) { console.log('skip: set DATABASE_URL to an empty test database'); process.exit(0); }

// A clock the test sets, so "the day before" and a hold that ran out can be tried. It starts at 10 AM Arizona, Monday, Dec 28, 2026.
const RealDate = Date;
let shift = RealDate.parse('2026-12-28T17:00:00Z') - RealDate.now();
globalThis.Date = class extends RealDate {
  constructor(...a) { if (a.length === 0) super(RealDate.now() + shift); else super(...a); }
  static now() { return RealDate.now() + shift; }
};
const setClock = (iso) => { shift = RealDate.parse(iso) - RealDate.now(); };

const pgr = await pgRest(process.env.DATABASE_URL);
if (!pgr) { console.log('skip: install the pg package to run this test'); process.exit(0); }
const { db, rest } = pgr;
const RATE = loadPrices().once * 100; // cents an hour (src/prices.json)
const usd = (c) => '$' + (c % 100 ? (c / 100).toFixed(2) : c / 100);

let pass = 0, failN = 0;
const ok = (label, cond, extra) => { if (cond) pass++; else failN++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (cond || extra === undefined ? '' : '  ' + JSON.stringify(extra).slice(0, 500))); };
const head = (t) => console.log('\n' + t);
const reply = (data, status = 200) => new Response(data == null ? '' : JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

const { S, stripe, newPm } = holdStripe(reply);

/* ---------- pretend Supabase sign in, email and maps ---------- */
const SB = 'https://demo.supabase.co', mails = [], allMails = [], users = {};
let noTable = false; // the live database before the new table is made
async function authUser(email) { const r = await db.query('select id from auth.users where email = $1', [email]); return r.rows[0] ? r.rows[0].id : (await db.query('insert into auth.users (email) values ($1) returning id', [email])).rows[0].id; }
globalThis.fetch = async (u, init = {}) => {
  u = String(u); const m = init.method || 'GET';
  if (u.startsWith(SB + '/rest/v1/')) {
    const rel = u.slice((SB + '/rest/v1/').length);
    if (noTable && rel.startsWith('once_jobs')) return reply({ code: 'PGRST205', message: "Could not find the table 'public.once_jobs' in the schema cache" }, 404);
    try { return reply(await rest(m, rel, init.body ? JSON.parse(init.body) : null, init.headers && init.headers.prefer), m === 'POST' ? 201 : 200); } catch (e) { console.log('  REST ERROR', m, rel.slice(0, 200), String(e.message).slice(0, 200)); return reply({ message: e.message }, 400); }
  }
  if (u === SB + '/auth/v1/admin/users') { const b = JSON.parse(init.body); if ((await db.query('select 1 from auth.users where email = $1', [b.email])).rows[0]) return reply({ msg: 'already registered' }, 422); return reply({ id: await authUser(b.email), email: b.email }); }
  if (u === SB + '/auth/v1/verify') { const b = JSON.parse(init.body), id = await authUser(b.email), t = 'tok_' + crypto.randomBytes(6).toString('hex'); users[t] = { id, email: b.email }; return reply({ access_token: t, refresh_token: 'r', expires_in: 3600, user: users[t] }); }
  if (u === SB + '/auth/v1/user') { const t = String((init.headers || {}).authorization || '').slice(7); return users[t] ? reply(users[t]) : reply({ msg: 'bad' }, 401); }
  if (u.startsWith(SB + '/storage/v1/')) return reply({ signedURL: '/x', Key: 'ok' });
  if (u.startsWith('https://geocoding.geo.census.gov/')) return reply({ result: { addressMatches: [{ coordinates: { x: -112.3951, y: 33.4501 } }] } });
  if (u === 'https://api.resend.com/emails') { const b = JSON.parse(init.body); mails.push(b); allMails.push(b); return reply({ id: 'm' }); }
  if (u.startsWith('https://api.stripe.com/v1/')) return stripe(m, u, init);
  return reply({ error: 'unmocked ' + u }, 500);
};

/* ---------- run the server ---------- */
const logged = []; if (!process.env.VERBOSE) console.error = (...a) => { logged.push(a.map(String).join(' ')); };
const worker = (await import('../src/worker/worker.js')).default;
const env = { SUPABASE_URL: SB, SUPABASE_ANON_KEY: 'sb_publishable_test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', SITE_URL: 'https://arizonapetwaste.com', ASSETS: { fetch: async () => new Response('static') },
  STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_PUBLISHABLE_KEY: 'pk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_test', RESEND_API_KEY: 're_test', CRON_SECRET: 'cron_secret_for_tests', PREPAID_SWEEP: 'off', TRY_WAIT_MS: '1' };
const waits = [], ctx = { waitUntil: (p) => { waits.push(Promise.resolve(p).catch((e) => console.error('wait', e))); } };
const settle = async () => { while (waits.length) await Promise.all(waits.splice(0)); };
async function call(p, method = 'GET', body, token, headers) {
  const r = await worker.fetch(new Request('https://arizonapetwaste.com' + p, { method, body: body ? JSON.stringify(body) : undefined, headers: Object.assign({ 'content-type': 'application/json' }, token ? { authorization: 'Bearer ' + token } : {}, headers || {}) }), env, ctx);
  let d = null; try { d = await r.json(); } catch (e) { }
  await settle();
  return { status: r.status, d };
}
async function hook(evt) {
  const payload = JSON.stringify(Object.assign({ created: Math.floor(Date.now() / 1000) }, evt)), t = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(t + '.' + payload).digest('hex');
  const r = await worker.fetch(new Request('https://arizonapetwaste.com/api/stripe-webhook', { method: 'POST', body: payload, headers: { 'stripe-signature': 't=' + t + ',v1=' + sig } }), env, ctx);
  await settle(); return r.status;
}
const evening = () => call('/api/office/night-before', 'POST', {}, null, { 'x-cron-key': env.CRON_SECRET, 'x-cron-secret': env.CRON_SECRET });
const subjects = () => mails.map((x) => x.subject);
const got = (re) => mails.filter((x) => re.test(x.subject));
const jobs = async (where = '') => (await db.query('select * from once_jobs ' + where + ' order by id')).rows;
const jobOf = async (id) => (await jobs('where id = ' + id))[0];
const stopsOf = async (id) => (await db.query('select s.*, r.status as route_status from stops s join routes r on r.id = s.route_id where s.customer_id = (select customer_id from once_jobs where id = ' + id + ')')).rows;
const person = (n, more) => Object.assign({ zip: '85338', plan: 'once', dogs: 3, name: 'Pat Test ' + n, phone: '623555' + String(2000 + n), email: 'pat' + n + '@example.com', address: n + ' N Test St', last: '1to3m', textsVisit: true, page: '/book/', card: true }, more || {});
const finish = async (sid) => { S.cs[sid].status = 'complete'; return call('/api/checkout/done', 'POST', { session: sid }); };
const book = async (n, card = 'good') => { S.nextCard = card; const r = await call('/api/checkout', 'POST', person(n)); S.nextCard = 'good'; await finish(r.d.session); return (await jobs()).pop(); };
// The customer puts in a new card on the card page: Stripe makes it the card on file and tells the site.
const newCard = async (job, kind = 'good') => { const c = (await db.query('select stripe_customer_id as id from customers where id = $1', [job.customer_id])).rows[0].id, was = S.cus[c].invoice_settings.default_payment_method, pm = newPm(kind); S.cus[c].invoice_settings.default_payment_method = pm; return hook({ type: 'customer.updated', data: { object: { id: c, object: 'customer', invoice_settings: { default_payment_method: pm } }, previous_attributes: { invoice_settings: { default_payment_method: was } } } }); };
const money = (cid) => Object.values(S.pi).filter((i) => i.customer === cid && i.status === 'succeeded').reduce((a, i) => a + i.amount_received, 0) + Object.values(S.inv).filter((i) => i.customer === cid).reduce((a, i) => a + i.amount_paid, 0);
const cusOf = async (job) => (await db.query('select stripe_customer_id as id from customers where id = $1', [job.customer_id])).rows[0].id;

let r = await call('/api/staff/verify', 'POST', { email: 'info@arizonapetwaste.com', code: '123456' });
const owner = r.d.session.access_token;
r = await call('/api/office/team', 'POST', { name: 'Maria Lopez', email: 'maria@example.com', phone: '623-555-0101', role: 'scooper' }, owner);
const office = (body) => call('/api/office/once', 'POST', body, owner);
const lead = async (jobId) => (await call('/api/office/leads', 'GET', null, owner)).d.leads.find((l) => l.job && l.job.id === jobId);

head('Every one time cleanup asks for a card (Joe, Dec 22, 2026)');
{ r = await call('/api/config');
  ok('the page is told to ask for a card on every Just once', r.d.onceCard === true, r.d);
  r = await call('/api/checkout', 'POST', person(30, { card: undefined }));
  ok('a plain Just once opens the card form', r.status === 200 && !!r.d.clientSecret && Object.keys(S.cs).length === 1, r.d);
  delete S.cs[r.d.session];
  noTable = true;
  r = await call('/api/checkout', 'POST', person(1));
  ok('without the new table the link still books, as a request, and the Health tab says why', r.status === 200 && r.d.request === true && !Object.keys(S.cs).length && (await db.query("select 1 from errors where message like 'A one time cleanup could not open its card step%'")).rows.length === 1, r.d);
  r = await call('/api/office/leads', 'GET', null, owner);
  ok('without the new table the Leads tab still opens', r.status === 200 && Array.isArray(r.d.leads));
  noTable = false;
}

head('Booking with a card');
let one;
{ mails.length = 0; S.calls.length = 0;
  r = await call('/api/checkout', 'POST', person(1));
  const s = S.cs[r.d.session], f = s && s.form;
  ok('the card form opens with no email code', r.status === 200 && !!r.d.clientSecret && !!s, r.d);
  ok('it saves a card and charges nothing: no price, no plan, no line to pay', f && f.get('mode') === 'setup' && !f.get('line_items[0][price]') && !S.calls.some((c) => /^(prices|products|subscriptions|invoices|payment_intents)/.test(c.p)), S.calls.map((c) => c.m + ' ' + c.p));
  ok('the price line has the hourly price from the price file', r.d.line === '$0 today. We charge your card after the visit, ' + usd(RATE) + ' an hour.', r.d.line);
  const note = f.get('custom_text[submit][message]');
  ok('the words by the button say what we hold, when, and what we charge (the bank needs this)', /save your card/.test(note) && /day before your visit, we hold/.test(note) && /charge \$30 for each hour/.test(note) && note.length <= 1200, note);
  ok('prepaid cards are blocked in the form', f.get('payment_method_options[card][restrictions][funding_types_blocked][0]') === 'prepaid');
  ok('no row is booked before the card is saved', (await jobs()).length === 0);
  let d = await call('/api/checkout/done', 'POST', { session: s.id });
  ok('a card form that is not finished books nothing', d.d.booked === false && (await jobs()).length === 0, d.d);
  d = await finish(s.id);
  ok('the page is told it is booked', d.status === 200 && d.d.booked === true, d.d);
  const evt = { type: 'checkout.session.completed', data: { object: Object.assign({}, s, { form: undefined }) } };
  ok('Stripe telling us too, twice, is fine', (await hook(evt)) === 200 && (await hook(evt)) === 200);
  const all = await jobs(); one = all[0];
  ok('one booking, one lead', all.length === 1 && one.status === 'booked' && one.dogs === 3 && (await db.query('select * from leads')).rows.length === 1, all);
  const c = (await db.query('select * from customers where id = $1', [one.customer_id])).rows[0];
  ok('the customer row says once, has no plan and got a map pin', c.status === 'once' && c.plan === null && c.lat != null && c.service_day === null, c);
  ok('the card is the card on file at Stripe', S.cus[c.stripe_customer_id].invoice_settings.default_payment_method === S.seti[s.setup_intent].payment_method);
  ok('one email to the office and one to the customer', mails.length === 2 && got(/^One time cleanup booked, card saved: Pat Test 1, /).length === 1 && got(/^You are booked for a one time cleanup$/).length === 1, subjects());
  const m = got(/^You are booked/)[0];
  ok('the customer email goes to them and says nothing was charged', JSON.stringify(m.to).includes('pat1@example.com') && /Nothing was charged today/.test(m.text), m.text);
  const l = await lead(one.id);
  ok('the lead has the booking on it, and starts with the words other tools read', !!l && /^One time cleanup, 3 dogs\. \$30 an hour\. Card saved\./.test(l.details), l);
  ok('nothing is on any route yet', (await stopsOf(one.id)).length === 0);
}

head('They open the link again');
{ mails.length = 0; const forms = Object.keys(S.cs).length;
  r = await call('/api/checkout', 'POST', person(1));
  ok('they are told they are booked, and no second card form opens', r.status === 200 && r.d.again === true && Object.keys(S.cs).length === forms, r.d);
  ok('the office hears that they are waiting', got(/^STILL WAITING: Pat Test 1/).length === 1 && mails.length === 1, subjects());
  mails.length = 0; r = await call('/api/checkout', 'POST', person(1));
  ok('a second time in a row does not email again', r.d.again === true && mails.length === 0, subjects());
  r = await call('/api/checkout', 'POST', person(1, { email: 'someone@example.com' }));
  ok('the same phone with another email learns nothing: it is a new booking', r.status === 200 && !!r.d.clientSecret && !r.d.again, r.d);
  ok('no second booking was made', (await jobs()).length === 1);
}

head('Someone who sent the request with no card before (our waiting customer)');
{ mails.length = 0;
  const q = await call('/api/request', 'POST', person(2, { card: undefined }));
  const before = (await db.query("select * from leads where phone = '6235552002'")).rows;
  ok('their request is a lead', q.status === 200 && before.length === 1, q);
  const j = await book(2), after = (await db.query("select * from leads where phone = '6235552002'")).rows;
  ok('booking with a card uses the same lead', after.length === 1 && j.lead_id === before[0].id && /Card saved/.test(after[0].details), after);
}

head('A prepaid card');
{ mails.length = 0; S.nextFunding = 'prepaid'; r = await call('/api/checkout', 'POST', person(3)); S.nextFunding = 'credit';
  const n = (await jobs()).length, d = await finish(r.d.session);
  ok('is turned away and nothing is booked', d.d.booked === false && d.d.prepaid === true && d.d.charged === false && (await jobs()).length === n, d.d);
  ok('the email sends them back to the one time link', /book\/\?plan=once&card=1/.test(got(/^Please use a credit or debit card$/)[0].text), got(/^Please use/)[0]);
  const j = await book(3);
  ok('a normal card right after books it', j.status === 'booked' && (await jobs()).length === n + 1);
}

head('Everyone who signs up is on the Schedule (Joe, Dec 30, 2026)');
{ const day = async (date, build) => (await call('/api/office/day?' + (build ? 'build=1&' : '') + 'date=' + (date || ''), 'GET', null, owner)).d;
  const add = async (email, more) => { const c = Object.assign({ id: await authUser(email), email, name: email.split('@')[0], phone: '6235553' + String(100 + Math.floor(Math.random() * 899)), address: '9 W Test St', zip: '85326', area: 'buckeye', plan: 'week', dogs: 1, status: 'trialing', texts_visit: true }, more), k = Object.keys(c);
    await db.query('insert into customers (' + k.join(',') + ') values (' + k.map((x, i) => '$' + (i + 1)).join(',') + ')', Object.values(c)); return c.id; };
  const of = (d, id) => d.signups.find((x) => x.id === id), row = async (id) => (await db.query('select * from customers where id = $1', [id])).rows[0];
  let d = await day();
  const mine = d.signups.filter((x) => x.kind === 'once');
  ok('the three one time cleanups that need a day are on it, the one who waited longest first', mine.length === 3 && mine[0].job.id === one.id && mine.every((x) => x.job.status === 'booked' && x.phone && x.address && x.city === 'Goodyear' && x.lastCleanup === '1 to 3 months'), d.signups);
  ok('each opens on the next day their city has its route: Goodyear is Monday', mine.every((x) => x.nextDay === '2027-01-04' && x.job.nextDay === '2027-01-04'), mine.map((x) => x.nextDay));
  ok('the same person who first stopped at the card is not on it twice', !d.signups.some((x) => x.kind === 'card' && x.phone === '6235552001'), d.signups);
  const trial = await add('tina@example.com', {}), paid = await add('eve@example.com', { plan: 'eow', status: 'active', service_day: 2, eow_week: 0 }), two = await add('two@example.com', { plan: 'twice', service_day: null });
  const stopped = await add('sam@example.com', { status: 'checkout', stripe_customer_id: 'cus_sam' }), done = await add('set@example.com', { service_day: 2, service_time: '08:00' });
  const old = await add('old@example.com', { status: 'checkout', updated_at: '2026-11-01T12:00:00Z' });
  await call('/api/request', 'POST', person(40, { card: undefined }));
  await db.query("insert into leads (kind, name, phone, details) values ('signup_request', 'Ad Lead', '6235559999', 'Facebook lead ad. Form: x. Meta lead 1')");
  d = await day();
  ok('a free trial with no day is on it', of(d, trial) && of(d, trial).kind === 'plan' && of(d, trial).nextDay === '2026-12-29', of(d, trial));
  ok('a paid plan with a day and no time is on it, on the week it belongs to', of(d, paid) && of(d, paid).serviceDay === 2 && of(d, paid).nextDay === '2027-01-05', of(d, paid));
  ok('one who stopped at the card is on it to call, with the card link', of(d, stopped) && of(d, stopped).kind === 'card' && /\/pay\/\?k=/.test(of(d, stopped).cardLink), of(d, stopped));
  ok('one who asked with no card is on it to call', d.signups.some((x) => x.kind === 'ask' && x.lead && x.phone === '6235552040'), d.signups);
  ok('a house that is set, an ad lead and one from two months ago are not', !of(d, done) && !of(d, old) && !d.signups.some((x) => x.name === 'Ad Lead'), d.signups.map((x) => x.name));
  ok('people with a card come first', d.signups.map((x) => ['plan', 'once'].includes(x.kind) ? 'a' : 'b').join('') === d.signups.map((x) => ['plan', 'once'].includes(x.kind) ? 'a' : 'b').sort().join(''), d.signups.map((x) => x.kind));
  ok('Preplan still gets the plan houses only', d.needDay.length === 3 && d.needDay.every((c) => [trial, paid, two].includes(c.id)), d.needDay);

  const save = (b) => call('/api/office/customer', 'POST', b, owner);
  ok('today or a day that went by is refused', (await save({ id: trial, first_visit: '2026-12-28', service_time: '08:00' })).status === 400 && (await save({ id: trial, first_visit: '2026-12-01', service_time: '08:00' })).status === 400);
  r = await save({ id: trial, first_visit: '2027-01-05', service_time: '08:00' });
  let c = await row(trial);
  ok('Set the day takes a date: the weekday and the first visit are saved', r.status === 200 && c.service_day === 2 && c.service_time === '08:00' && c.first_visit === '2027-01-05', r.d);
  r = await save({ id: paid, first_visit: '2026-12-29', service_time: '13:00' }); c = await row(paid);
  ok('every other week gets the week of that date', c.service_day === 2 && c.eow_week === 1 && c.first_visit === '2026-12-29', c);
  ok('twice a week needs two different days', (await save({ id: two, first_visit: '2027-01-05', service_time: '08:00' })).status === 400 && (await save({ id: two, first_visit: '2027-01-05', service_day2: 2, service_time: '08:00' })).status === 400);
  r = await save({ id: two, first_visit: '2027-01-05', service_day2: 5, service_time: '08:00' }); c = await row(two);
  ok('and saves both', r.status === 200 && c.service_day === 2 && c.service_day2 === 5, c);
  d = await day('2026-12-29', true);
  const names = (x) => x.stops.map((s) => s.customer.name).sort().join();
  ok('nobody goes before the date that was picked', names(d) === 'eve,set', names(d));
  d = await day('2027-01-05', true);
  ok('on the day, the scooper has them', names(d) === 'set,tina,two', names(d));
  ok('they are off the list', !of(d, trial) && !of(d, paid) && !of(d, two), d.signups.map((x) => x.name));
  // They signed up on the day of their town: a visit for today is built before anyone told them a time.
  const mon = await add('mona@example.com', { service_day: 1 }), go = await add('gia@example.com', { service_day: 1 });
  d = await day('2026-12-28', true);
  ok('a sign up on the day of their town is built on today with no time', /gia/.test(names(d)) && /mona/.test(names(d)), names(d));
  await db.query("update stops set status = 'on_the_way' where day = '2026-12-28' and customer_id = $1", [go]);
  for (const id of [mon, go]) r = await save({ id, first_visit: '2027-01-04', service_time: '08:00' });
  d = await day('2026-12-28', true);
  ok('told next Monday: today\'s visit is off the route, and a visit that has started stays', !/mona/.test(names(d)) && /gia/.test(names(d)), names(d));
  d = await day('2027-01-04', true);
  ok('and next Monday has them', /gia/.test(names(d)) && /mona/.test(names(d)), names(d));
  for (const t of ['messages', 'stops']) await db.query('delete from ' + t + ' where customer_id = any($1)', [[mon, go]]);
  await db.query('delete from customers where id = any($1)', [[mon, go]]);

  ok('no card, no day: it is refused in plain words', (r = await save({ id: stopped, service_day: 2, service_time: '08:00' })).status === 400 && /No card yet/.test(r.d.error) && (await row(stopped)).service_day === null, r.d);
  const c1 = one.customer_id;
  ok('the notes on both still save', (await save({ id: c1, gate_code: '1212' })).status === 200 && (await save({ id: stopped, gate_code: '3434' })).status === 200 && (await row(c1)).gate_code === '1212');
  r = await call('/api/office/customer?id=' + c1, 'GET', null, owner);
  ok('the customer card shows the cleanup', r.d.once && r.d.once.job.id === one.id && r.d.once.job.nextDay === '2027-01-04' && r.d.once.onceRate === 30 && !('session' in r.d.once.job), r.d.once);
  r = await call('/api/office/customers?show=current', 'GET', null, owner);
  ok('and they are with the current customers, with no day yet', r.d.customers.filter((x) => x.status === 'once' && x.once && x.once.status === 'booked').length === 3 && !r.d.customers.some((x) => x.status === 'checkout'), r.d.customers.map((x) => x.status));

  setClock('2026-12-28T17:10:00Z');
  r = await call('/api/office/reached', 'POST', { id: stopped }, owner); await call('/api/office/reached', 'POST', { id: stopped }, owner);
  d = await day();
  const ld = (await db.query("select * from leads where details like 'Stopped at the card step.%'")).rows;
  ok('I reached them takes them off and keeps them in Leads, once', r.status === 200 && !of(d, stopped) && ld.length === 1 && ld[0].status === 'contacted' && ld[0].details === 'Stopped at the card step. Every week, 1 dog.', ld);
  await db.query("update customers set updated_at = '2026-12-28T17:20:00Z' where id = $1", [stopped]);
  ok('they stop at the card again: they are back on the list', !!of(await day(), stopped));
  ok('it is for someone who stopped at the card only', (await call('/api/office/reached', 'POST', { id: trial }, owner)).status === 400 && (await call('/api/office/reached', 'POST', { id: 'x' }, owner)).status === 404);
  const maria = (await call('/api/staff/verify', 'POST', { email: 'maria@example.com', code: '123456' })).d.session.access_token;
  ok('a scooper with no office role sees none of it', (await call('/api/office/day', 'GET', null, maria)).status === 403 && (await call('/api/office/reached', 'POST', { id: stopped }, maria)).status === 403);
  noTable = true; d = await day(); r = await call('/api/office/customers?show=current', 'GET', null, owner); noTable = false;
  ok('without the one time table the Schedule and Customers still open', d.signups.some((x) => x.kind === 'card') && Array.isArray(d.cleanups) && !d.cleanups.length && r.status === 200, d);
  await db.query('delete from stops'); await db.query('delete from routes'); await db.query('delete from customers where id = any($1)', [[trial, paid, two, stopped, done, old]]); await db.query("delete from leads where phone in ('6235552040', '6235559999') or details like 'Stopped at the card%'");
  setClock('2026-12-28T17:00:00Z');
}

head('The office sets the day');
{ mails.length = 0;
  ok('a scooper cannot', (await call('/api/office/once', 'POST', { id: one.id, action: 'set' }, 'tok_nobody')).status === 401);
  for (const [why, b] of [['a day that passed', { day: '2026-12-27', time: '08:00', hours: 2 }], ['no time', { day: '2026-12-30', hours: 2 }], ['no hours', { day: '2026-12-30', time: '08:00' }], ['20 hours', { day: '2026-12-30', time: '08:00', hours: 20 }]])
    ok(why + ' is refused', (await office(Object.assign({ id: one.id, action: 'set' }, b))).status === 400);
  r = await office({ id: one.id, action: 'set', day: '2026-12-30', time: '08:00', hours: 2 });
  const j = await jobOf(one.id), l = r.d.leads.find((x) => x.job && x.job.id === one.id);
  ok('the day, the time and the hours are saved', r.status === 200 && j.status === 'set' && j.day === '2026-12-30' && j.visit_time === '08:00' && Number(j.hours) === 2 && l.job.status === 'set', r.d);
  const m = got(/^Your cleanup is set for /)[0];
  ok('the customer gets the day and the price', mails.length === 1 && /2 hours/.test(m.text) && m.text.includes(usd(2 * RATE)) && /The day before, we hold/.test(m.text), m && m.text);
  ok('nothing is held and nothing is on the route two days before', !Object.keys(S.pi).length && (await stopsOf(one.id)).length === 0);
  await evening();
  ok('the evening run two days before holds nothing', !Object.keys(S.pi).length);
}

head('The day before: the hold');
{ setClock('2026-12-29T14:30:00Z'); mails.length = 0;
  await hook({ type: 'invoice.created', data: { object: {} } });
  ok('at 7:30 in the morning nothing happens yet', !Object.keys(S.pi).length);
  setClock('2026-12-30T00:30:00Z'); await evening();
  const pi = Object.values(S.pi), j = await jobOf(one.id), st = await stopsOf(one.id);
  ok('one hold, for the price they were told', pi.length === 1 && pi[0].amount === 2 * RATE && pi[0].status === 'requires_capture' && pi[0].metadata.once_job === String(one.id), pi);
  const f = S.calls.filter((c) => c.m === 'POST' && c.p === 'payment_intents')[0].f;
  ok('it is a hold on the saved card, made without the customer there', f.get('capture_method') === 'manual' && f.get('off_session') === 'true' && f.get('confirm') === 'true' && !!f.get('payment_method'));
  ok('the job is held, with the day the hold ends', j.status === 'held' && j.hold_cents === 2 * RATE && !!j.hold_until, j);
  ok('the visit is on the route for that day', st.length === 1 && st[0].day === '2026-12-30' && st[0].status === 'scheduled' && j.stop_id === st[0].id, st);
  ok('the visit has its time', st[0].visit_time === '08:00' || st[0].visit_time === null, st[0].visit_time);
  await evening(); await hook({ type: 'invoice.created', data: { object: {} } });
  ok('running it all again holds nothing more', Object.keys(S.pi).length === 1 && (await stopsOf(one.id)).length === 1);
  ok('nothing was charged', money(await cusOf(one)) === 0);
}

head('The visit, then the charge');
{ setClock('2026-12-30T15:00:00Z'); mails.length = 0;
  const maria = (await call('/api/staff/verify', 'POST', { email: 'maria@example.com', code: '123456' })).d.session.access_token;
  let t = (await call('/api/crew/today', 'GET', null, maria)).d;
  ok('the scooper sees the yard, with the planned time in the note', JSON.stringify(t).includes('Pat Test 1') && JSON.stringify(t).includes('Planned time: 2 hours'), t);
  const sid = (await stopsOf(one.id))[0].id;
  r = await office({ id: one.id, action: 'charge', hours: '' });
  ok('no hours is refused', r.status === 400);
  await call('/api/crew/start', 'POST', {}, maria); await call('/api/crew/arrive', 'POST', { stopId: sid }, maria);
  r = await office({ id: one.id, action: 'cancel' });
  ok('a visit that started cannot be canceled', r.status === 400, r.d);
  setClock('2026-12-30T16:35:00Z');
  r = await call('/api/crew/done', 'POST', { stopId: sid, noPhoto: true, note: 'test' }, maria);
  ok('the scooper finishes', r.status === 200, r.d);
  const m = got(/^CHARGE THIS ONE: Pat Test 1/);
  ok('the office is told to charge, with the time the crew app saw', m.length === 1 && /1 hour 35 minutes at the house/.test(m[0].text), m[0] ? m[0].text : subjects());
  mails.length = 0;
  const [a, b] = await Promise.all([office({ id: one.id, action: 'charge', hours: 1.5 }), office({ id: one.id, action: 'charge', hours: 1.5 })]);
  const j = await jobOf(one.id), cus = await cusOf(one);
  ok('1.5 hours is charged from the hold, once, even with two taps', a.status === 200 && [200, 400].includes(b.status) && money(cus) === 1.5 * RATE && j.status === 'paid' && j.paid_cents === 1.5 * RATE, [a.status, b.status, money(cus), j]);
  ok('no bill was made for it', !Object.keys(S.inv).length);
  const bill = got(/^Paid invoice APW-\d+: \$45 for your cleanup$/)[0];
  ok('one paid invoice goes to the customer, and no news for the office', !!bill && mails.length === 1 && [].concat(bill.to).includes('pat1@example.com'), subjects());
  ok('it has a number, the day it was paid, the hours at the hourly price, the total, the card and $0 left to pay',
    ['Invoice: APW-' + (1000 + Number(one.id)), 'Date paid: December 30, 2026', 'For: Pat Test 1', 'Address: 1 N Test St, Goodyear, AZ 85338', 'One time cleanup, December 30, 2026. 1.5 hours at ' + usd(RATE) + ' an hour: $45', 'Total: $45', 'Paid, Visa ending in ' + S.pm[S.cus[cus].invoice_settings.default_payment_method].card.last4 + ': $45', 'You owe: $0'].every((x) => bill.text.includes(x)), bill && bill.text);
  ok('and the same lines are in the email people see', ['APW-' + (1000 + Number(one.id)), 'Date paid', '1.5 hours at', 'You owe'].every((x) => bill.html.includes(x)));
  ok('the lead is won', (await lead(one.id)).status === 'won');
  r = await office({ id: one.id, action: 'charge', hours: 1.5 });
  ok('charging a paid one is refused', r.status === 400 && money(cus) === 1.5 * RATE, r.d);
  r = await call('/api/office/night-before', 'POST', {}, owner);
  ok('they are on no later route: one time is one time', (await stopsOf(one.id)).length === 1);
}

head('The card says no: nobody goes');
let bad;
{ setClock('2026-12-30T17:00:00Z'); mails.length = 0;
  bad = await book(4, 'no'); mails.length = 0;
  r = await office({ id: bad.id, action: 'set', day: '2026-12-31', time: '13:00', hours: 1 });
  const j = await jobOf(bad.id);
  ok('set for tomorrow, the card is tried right away', r.status === 200 && j.status === 'failed' && /not enough money/.test(j.hold_error), j);
  ok('the visit is on no route', (await stopsOf(bad.id)).length === 0);
  ok('the office is told not to go', got(/^DO NOT GO: Pat Test 4/).length === 1 && /NOT on the route/.test(got(/^DO NOT GO/)[0].text), subjects());
  const m = got(/^Your card did not go through$/);
  ok('the customer gets one email with the link to a new card', m.length === 1 && /https:\/\/arizonapetwaste\.com\/(api\/card|pay\/)\?k=/.test(m[0].text + m[0].html), m[0] && m[0].text);
  mails.length = 0; setClock('2026-12-31T00:30:00Z'); await evening();
  ok('the evening run does not try the same bad card again or email again', !got(/card did not|DO NOT GO/).length && (await jobOf(bad.id)).status === 'failed', subjects());
  ok('and still puts nobody on the route', (await stopsOf(bad.id)).length === 0);
  await newCard(bad, 'no');
  ok('a second bad card changes nothing', (await jobOf(bad.id)).status === 'failed' && (await stopsOf(bad.id)).length === 0);
  mails.length = 0; await newCard(bad, 'good');
  const k = await jobOf(bad.id);
  ok('a good new card is held right away and the visit goes on the route', k.status === 'held' && (await stopsOf(bad.id)).length === 1, k);
  ok('both sides hear it is on', got(/^GOOD TO GO: Pat Test 4/).length === 1 && got(/^Your card went through\. See you/).length === 1 && mails.length === 2, subjects());
}

head('The job ran long: the hold pays first, the rest goes on a bill');
{ setClock('2026-12-31T21:00:00Z'); mails.length = 0;
  await db.query("update stops set status = 'done', arrived_at = now(), done_at = now() where customer_id = $1", [bad.customer_id]);
  r = await office({ id: bad.id, action: 'charge', hours: 2.5 });
  const j = await jobOf(bad.id), cus = await cusOf(bad), inv = Object.values(S.inv);
  ok('2.5 hours on a 1 hour hold: $30 from the hold and $45 on a bill', r.status === 200 && j.status === 'paid' && money(cus) === 2.5 * RATE && inv.length === 1 && inv[0].amount_paid === 1.5 * RATE, [j, inv]);
  ok('one paid invoice for the whole price, with the card that paid', got(/^Paid invoice APW-\d+: \$75 for/).length === 1 && mails.length === 1 && /Paid, Visa ending in \d{4}: \$75/.test(mails[0].text), mails.map((x) => x.text));
  await hook({ type: 'invoice.paid', data: { object: Object.assign({}, inv[0], { lines: undefined }) } });
  ok('Stripe saying the bill is paid sends no second email', mails.length === 1, subjects());
}

head('The rest does not go through: they owe it');
{ setClock('2027-01-04T17:00:00Z');
  const j0 = await book(5, 'holdonly'); await office({ id: j0.id, action: 'set', day: '2027-01-05', time: '08:00', hours: 1 });
  ok('the hold worked', (await jobOf(j0.id)).status === 'held');
  setClock('2027-01-05T20:00:00Z'); mails.length = 0;
  r = await office({ id: j0.id, action: 'charge', hours: 2 });
  const j = await jobOf(j0.id), cus = await cusOf(j0), bill = S.inv[j.invoice_id];
  ok('the hold is taken and the other hour is owed', r.status === 200 && j.status === 'owed' && j.paid_cents === RATE && j.total_cents === 2 * RATE && money(cus) === RATE && bill.status === 'open', [r.d, j]);
  ok('the bill is marked for the reminders, from today', bill.metadata.once_job === String(j0.id) && bill.metadata.apw_first === '2027-01-05', bill.metadata);
  ok('the office and the customer both hear it', got(/^OWES \$30: Pat Test 5/).length === 1 && got(/^Your card did not go through$/).length === 1 && mails.length === 2, subjects());
  ok('the lead says owed', (await lead(j0.id)).job.status === 'owed');
  r = await call('/api/checkout', 'POST', person(5));
  ok('they cannot book again until it is paid', r.status === 409 && r.d.code === 'owes', r);
  mails.length = 0; await newCard(j0, 'good');
  ok('a new card pays the bill right away', bill.status === 'paid' && money(cus) === 2 * RATE, bill);
  await hook({ type: 'invoice.paid', data: { object: Object.assign({}, bill, { lines: undefined }) } });
  const k = await jobOf(j0.id);
  ok('the job is paid in full and both sides hear it once', k.status === 'paid' && k.paid_cents === 2 * RATE && got(/^Paid: Pat Test 5/).length === 1 && got(/^Paid invoice APW-\d+: \$60 for/).length === 1, [k, subjects()]);
  ok('two cards paid it, so the invoice names neither', /Paid by card: \$60/.test(got(/^Paid invoice/)[0].text), got(/^Paid invoice/).map((x) => x.text));
  const tok = (await fetch(SB + '/auth/v1/verify', { method: 'POST', body: JSON.stringify({ email: 'pat5@example.com' }) }).then((x) => x.json())).access_token;
  r = await call('/api/checkout', 'POST', person(5));
  ok('booking again with no sign in asks for the email code, since they have an account', r.status === 409 && r.d.code === 'use_code', r);
  r = await call('/api/checkout', 'POST', person(5), tok); await call('/api/checkout/done', 'POST', { session: (S.cs[r.d.session].status = 'complete', r.d.session) });
  ok('and signed in they can book again', (await jobs('where customer_id = \'' + j0.customer_id + '\'')).length === 2, r.d);
}

head('The card page: what they owe, a hold that failed, and a booking that stopped at the card');
{ setClock('2027-01-05T21:00:00Z');
  const keyIn = (x) => (/\/pay\/\?k=([\w.-]+)/.exec(x.text + ' ' + x.html) || [])[1];
  // What Stripe sends after the card page is done: the new card on file, and the finished card form.
  const after = async (sid, was) => { const c = S.cs[sid].customer;
    await hook({ type: 'customer.updated', data: { object: { id: c, object: 'customer', invoice_settings: S.cus[c].invoice_settings }, previous_attributes: { invoice_settings: { default_payment_method: was } } } });
    await hook({ type: 'checkout.session.completed', data: { object: Object.assign({}, S.cs[sid], { form: undefined }) } }); };
  const cardIn = async (k, kind = 'good') => { S.nextCard = kind; const p = await call('/api/pay', 'POST', { k }); S.nextCard = 'good'; return p; };
  const done = async (k, sid) => { S.cs[sid].status = 'complete'; return call('/api/pay/done', 'POST', { k, session: sid }); };

  const j0 = await book(20, 'holdonly'); await office({ id: j0.id, action: 'set', day: '2027-01-06', time: '08:00', hours: 1 });
  setClock('2027-01-06T20:00:00Z'); mails.length = 0;
  await office({ id: j0.id, action: 'charge', hours: 2 });
  const k = keyIn(got(/^Your card did not go through$/)[0]), cus = await cusOf(j0), was = S.cus[cus].invoice_settings.default_payment_method;
  mails.length = 0; let p = await cardIn(k, 'no'), d = await done(k, p.d.session);
  ok('the page asks for what is owed and nothing else', p.status === 200 && p.d.state === 'due' && p.d.kind === 'once' && p.d.due === '$30', p.d);
  ok('a card the bank says no to: the page says so, and it is still owed', d.d.saved === true && !d.d.paid && d.d.left === '$30' && !!d.d.why && (await jobOf(j0.id)).status === 'owed', d.d);
  await after(p.d.session, was); mails.length = 0;
  p = await cardIn(k); d = await done(k, p.d.session); await after(p.d.session, was);
  const bill = S.inv[(await jobOf(j0.id)).invoice_id];
  await hook({ type: 'invoice.paid', data: { object: Object.assign({}, bill, { lines: undefined }) } });
  ok('a good card pays it once, with the page and Stripe both asking', d.d.paid === '$30' && !d.d.left && bill.status === 'paid' && money(cus) === 2 * RATE && (await jobOf(j0.id)).status === 'paid', [d.d, bill]);
  ok('one paid invoice to the customer and one "Paid" to the office, not two', got(/^Paid: Pat Test 20/).length === 1 && got(/^Paid invoice APW-\d+: \$60 for/).length === 1 && mails.length === 2, subjects());

  const h0 = await book(21, 'no'); mails.length = 0; await office({ id: h0.id, action: 'set', day: '2027-01-07', time: '08:00', hours: 1 });
  const hk = keyIn(got(/^Your card did not go through$/)[0]), hwas = S.cus[await cusOf(h0)].invoice_settings.default_payment_method;
  ok('a hold that failed: the visit is off and they have the link', (await jobOf(h0.id)).status === 'failed' && !!hk, subjects());
  p = await cardIn(hk); d = await done(hk, p.d.session); await after(p.d.session, hwas);
  ok('nothing is charged on the page, the hold is tried on the new card and the visit is on', p.d.state === 'card' && p.d.kind === 'once' && d.d.saved === true && !d.d.paid && (await jobOf(h0.id)).status === 'held' && money(await cusOf(h0)) === 0 && got(/^GOOD TO GO: Pat Test 21/).length === 1, [p.d, d.d, subjects()]);

  await call('/api/checkout', 'POST', person(22)); const id = (await db.query("select id from customers where email = 'pat22@example.com'")).rows[0].id;
  const ck = keyIn({ text: (await call('/api/office/customer?id=' + id, 'GET', null, owner)).d.cardLink, html: '' });
  p = await cardIn(ck);
  ok('a booking that stopped at the card: the link opens the same card form, with nothing to pay', p.d.state === 'signup' && p.d.kind === 'once' && p.d.plan === 'One time cleanup, 3 dogs' && p.d.line === '$0 today. We charge your card after the visit, ' + usd(RATE) + ' an hour.', p.d);
  mails.length = 0; await finish(p.d.session);
  ok('and it books the cleanup once', (await jobs("where customer_id = '" + id + "'")).length === 1 && got(/^You are booked for a one time cleanup$/).length === 1, subjects());
}

head('A hold that ran out before the office charged');
{ setClock('2027-01-06T17:00:00Z'); const j0 = await book(6); await office({ id: j0.id, action: 'set', day: '2027-01-07', time: '08:00', hours: 1.5 });
  const pi = S.pi[(await jobOf(j0.id)).hold_id];
  await db.query("update stops set status = 'done', arrived_at = now(), done_at = now() where customer_id = $1", [j0.customer_id]);
  setClock('2027-01-09T00:30:00Z'); mails.length = 0; await evening(); await evening();
  ok('the evening run reminds the office once', got(/^CHARGE THIS ONE: Pat Test 6/).length === 1, subjects());
  setClock('2027-01-14T17:00:00Z'); pi.status = 'canceled'; pi.amount_capturable = 0; mails.length = 0;
  r = await office({ id: j0.id, action: 'charge', hours: 1.5 });
  const j = await jobOf(j0.id);
  ok('the whole price goes on a bill to the same card', j.status === 'paid' && S.inv[j.invoice_id].amount_paid === 1.5 * RATE && money(await cusOf(j0)) === 1.5 * RATE, j);
}

head('A new day, a cancel, and Stripe being down');
{ setClock('2027-01-18T17:00:00Z'); const j0 = await book(7); await office({ id: j0.id, action: 'set', day: '2027-01-19', time: '08:00', hours: 1 });
  const h1 = (await jobOf(j0.id)).hold_id;
  await office({ id: j0.id, action: 'set', day: '2027-01-19', time: '13:00', hours: 2 });
  let j = await jobOf(j0.id);
  ok('a new price lets the old hold go and holds the new one', S.pi[h1].status === 'canceled' && j.hold_id !== h1 && S.pi[j.hold_id].amount === 2 * RATE && (await stopsOf(j0.id)).length === 1, j);
  ok('the note on the customer has the new time only', (await db.query('select office_notes from customers where id = $1', [j0.customer_id])).rows[0].office_notes === 'One time cleanup. Planned time: 2 hours.');
  await office({ id: j0.id, action: 'set', day: '2027-01-25', time: '08:00', hours: 2 });
  j = await jobOf(j0.id);
  ok('moved a week out: no hold, and off the route', j.status === 'set' && !j.hold_id && !(await stopsOf(j0.id)).length && !Object.values(S.pi).some((x) => x.status === 'requires_capture' && x.metadata.once_job === String(j0.id)), j);
  r = await office({ id: j0.id, action: 'cancel' });
  ok('canceled: closed, and the lead is lost', (await jobOf(j0.id)).status === 'canceled' && (await db.query('select status from leads where id = ' + j.lead_id)).rows[0].status === 'lost');
  r = await office({ id: j0.id, action: 'charge', hours: 1 });
  ok('a canceled one cannot be charged', r.status === 400 && money(await cusOf(j0)) === 0, r.d);
  const j1 = await book(8); S.down = true; mails.length = 0;
  await office({ id: j1.id, action: 'set', day: '2027-01-19', time: '08:00', hours: 1 });
  ok('Stripe down: the customer is not told their card failed, and nobody goes', (await jobOf(j1.id)).status === 'set' && !got(/did not go through|DO NOT GO/).length && !(await stopsOf(j1.id)).length, subjects());
  S.down = false; setClock('2027-01-19T00:30:00Z'); await evening();
  ok('the evening run gets it', (await jobOf(j1.id)).status === 'held' && (await stopsOf(j1.id)).length === 1);
}

head('Many run the hold at the same time');
{ setClock('2027-01-20T17:00:00Z'); const j0 = await book(9); await office({ id: j0.id, action: 'set', day: '2027-01-22', time: '08:00', hours: 3 });
  setClock('2027-01-22T00:30:00Z'); await Promise.all([evening(), evening(), evening(), evening()]);
  const mine = Object.values(S.pi).filter((x) => x.metadata.once_job === String(j0.id));
  ok('one hold and one visit', mine.length === 1 && (await stopsOf(j0.id)).length === 1, mine);
}

head('The way back: once_card = off');
{ setClock('2027-02-01T17:00:00Z'); await db.query("insert into settings (key, value) values ('once_card', 'off') on conflict (key) do update set value = 'off'");
  r = await call('/api/config'); ok('the page is told', r.d.onceCard === false, r.d);
  const n = Object.keys(S.cs).length;
  r = await call('/api/checkout', 'POST', person(10, { card: undefined })); ok('a plain Just once is a request with no card again', r.d.request === true && Object.keys(S.cs).length === n, r.d);
  r = await call('/api/checkout', 'POST', person(11)); ok('the link still asks for the card', !!r.d.clientSecret, r.d);
}

head('Save on the customer card sets the day of a one time cleanup (Joe, Dec 30, 2026)');
{ // Joe: "when we try and set the date, it just pops up and this is a one-time cleanup. It doesn't save them or anything. So we
  // need to fix that." The screen from before that day has a weekday, a time and Save. This is what it sends.
  setClock('2026-12-31T04:09:00Z'); mails.length = 0;
  const card = (c, more) => call('/api/office/customer', 'POST', Object.assign({ id: c, name: 'Pat Test', service_day: '', stop_order: '', scooper_id: '', gate_code: '', dog_names: '', gate_notes: '', problem_spots: '', skip_spray: false, service_time: '', time_exact: false }, more), owner);
  const see = async (c) => (await call('/api/office/customer?id=' + c, 'GET', null, owner)).d, rowOf = async (c) => (await db.query('select * from customers where id = $1', [c])).rows[0];
  const a = await book(50), b = await book(51), c = await book(52, 'no'), e = await book(53); mails.length = 0;
  r = await card(a.customer_id, { service_day: '4', service_time: '08:00' });
  let j = await jobOf(a.id), st = await stopsOf(a.id);
  ok('Wednesday night, Thursday, Morning, Save: it is saved for tomorrow', r.status === 200 && j.day === '2026-12-31' && j.visit_time === '08:00' && Number(j.hours) === 2, [r.status, r.d.error, j]);
  ok('the card is held and the visit is on tomorrow\'s route', j.status === 'held' && j.hold_cents === 2 * RATE && st.length === 1 && st[0].day === '2026-12-31', [j, st]);
  ok('the customer gets one email with the day, the time and the price', got(/^Your cleanup is set for /).length === 1 && /Dec 31/.test(mails[0].subject) && /between 8 AM and 12 PM/.test(mails[0].text) && /2 hours/.test(mails[0].text), mails.map((x) => x.text));
  ok('the screen is told what they were told', r.d.told && r.d.told.mailed === true && r.d.told.text === 'none' && /^Thursday, Dec 31, 8 AM to 12 PM, 2 hours, \$60,$/.test(r.d.told.say), r.d.told);
  ok('the card then shows Thursday and the time, and the list does too', r.d.customer.service_day === 4 && r.d.customer.service_time === '08:00' && r.d.once.job.status === 'held' && (await call('/api/office/customers?show=current', 'GET', null, owner)).d.customers.some((x) => x.id === a.customer_id && x.service_day === 4 && x.service_time === '08:00' && x.once.day === '2026-12-31'), r.d.customer);
  ok('no weekday is written on the customer, so no weekly route picks them up', (await rowOf(a.customer_id)).service_day === null && (await rowOf(a.customer_id)).service_time === null, await rowOf(a.customer_id));
  ok('they are off the New sign ups list', !(await call('/api/office/day?date=', 'GET', null, owner)).d.signups.some((x) => x.id === a.customer_id));
  mails.length = 0;
  r = await card(a.customer_id, { service_day: '4', service_time: '08:00', gate_code: '4321' });
  ok('Save again with a gate code: the code is saved, the day stays, no second email, no second hold', r.status === 200 && (await rowOf(a.customer_id)).gate_code === '4321' && (await jobOf(a.id)).hold_id === j.hold_id && !mails.length && (await stopsOf(a.id)).length === 1, [r.d.error, subjects()]);
  for (const [why, more, say] of [['a day with no time', { service_day: '2' }, /Pick Morning or Afternoon/], ['a time with no day', { service_time: '13:00' }, /Pick a day too/]]) {
    r = await card(b.customer_id, more);
    ok(why + ' says what is missing and tells nobody', r.status === 400 && say.test(r.d.error) && (await jobOf(b.id)).status === 'booked' && !mails.length, r.d);
  }
  r = await card(b.customer_id, { service_day: '3', service_time: '13:00' });
  ok('the weekday of today is next week, never a day that is almost over', r.status === 200 && (await jobOf(b.id)).day === '2027-01-06' && (await jobOf(b.id)).status === 'set' && !(await stopsOf(b.id)).length, [r.d.error, await jobOf(b.id)]);
  await office({ id: b.id, action: 'set', day: '2027-01-06', time: '13:00', hours: 3 }); mails.length = 0;
  r = await card(b.customer_id, { service_day: '2', service_time: '08:00' }); j = await jobOf(b.id);
  ok('another weekday moves it, keeps the hours the office picked, and tells them once', j.day === '2027-01-05' && j.visit_time === '08:00' && Number(j.hours) === 3 && got(/^Your cleanup is set for .*Jan 5/).length === 1, [j, subjects()]);
  mails.length = 0; r = await card(c.customer_id, { service_day: '4', service_time: '08:00' }); j = await jobOf(c.id);
  ok('a card that says no is said on the screen, and nobody is on the route', r.status === 409 && /Do not go/.test(r.d.error) && j.status === 'failed' && !(await stopsOf(c.id)).length, [r, j]);
  await office({ id: e.id, action: 'cancel' }); mails.length = 0; r = await card(e.customer_id, { service_day: '4', service_time: '08:00' });
  ok('a canceled cleanup gets no day', r.status === 400 && /done or canceled/.test(r.d.error) && (await jobOf(e.id)).status === 'canceled' && !mails.length, r.d);
  ok('the card of a set one opens the same way', (await see(b.customer_id)).customer.service_day === 2);
}

head('One time customers stay out of the plan numbers');
{ r = await call('/api/office/money', 'GET', null, owner);
  ok('none of them counts as a customer who pays each month', r.status === 200 && r.d.paying.count === 0 && r.d.paying.monthly === 0 && r.d.freeMonth.count === 0, r.d);
  r = await call('/api/office/customers?show=current', 'GET', null, owner);
  const closed = (await db.query("select customer_id as id from once_jobs group by 1 having bool_and(status in ('paid', 'canceled'))")).rows.map((x) => x.id);
  ok('Current keeps one until it is paid or canceled, then lets go of it', closed.length > 0 && r.d.customers.length > 0 && r.d.customers.every((c) => c.status === 'once' && c.once && !closed.includes(c.id)), r.d.customers.map((c) => c.once));
  r = await call('/api/office/customers?show=current&q=Pat', 'GET', null, owner);
  ok('a search finds the paid ones too', closed.every((id) => r.d.customers.some((c) => c.id === id)), r.d.customers.length);
  ok('nothing went wrong on the way (Health tab)', !(await db.query("select message, detail from errors where message not like 'A one time cleanup could not open its card step%' and message not like 'The card for a one time cleanup could not be checked yet%'")).rows.length, (await db.query('select message, detail from errors')).rows);
}

if (process.env.STRIPE_SPEC) {
  head('Every field sent to Stripe is on Stripe’s own list');
  const spec = JSON.parse(fs.readFileSync(process.env.STRIPE_SPEC, 'utf8')), deref = (s) => { while (s && s.$ref) s = spec.components.schemas[s.$ref.split('/').pop()]; return s; };
  const paths = Object.keys(spec.paths).map((p) => ({ p, re: new RegExp('^' + p.replace(/\{[^}]+\}/g, '[^/]+') + '$'), n: (p.match(/\{/g) || []).length })).sort((a, b) => a.n - b.n);
  const walk = (schema, parts, value) => {
    schema = deref(schema);
    if (!schema) return 'no such field';
    if (schema.anyOf) { const errs = schema.anyOf.map((a) => walk(a, parts, value)); return errs.includes(null) ? null : errs[0]; }
    if (!parts.length) return schema.type === 'object' || schema.type === 'array' ? 'needs more' : schema.enum && !schema.enum.includes(value) ? 'not one of ' + schema.enum.slice(0, 9) : schema.type === 'integer' && !/^-?\d+$/.test(value) ? 'not a whole number' : schema.type === 'boolean' && !/^(true|false)$/.test(value) ? 'not true or false' : null;
    const [h, ...more] = parts;
    if (schema.type === 'array') return /^\d+$/.test(h) ? walk(schema.items, more, value) : 'expected a list';
    if (schema.type === 'object') return schema.properties && schema.properties[h] ? walk(schema.properties[h], more, value) : schema.additionalProperties ? null : 'no such field';
    return 'not a group';
  };
  const wrong = new Set(), kinds = new Set();
  for (const c of S.calls) {
    const hit = paths.find((x) => x.re.test('/v1/' + c.p)), op = hit && spec.paths[hit.p][c.m.toLowerCase()];
    if (!op) { wrong.add('no ' + c.m + ' ' + c.p); continue; }
    const top = c.m === 'GET' ? { type: 'object', properties: Object.fromEntries((op.parameters || []).filter((x) => x.in === 'query').map((x) => [x.name, x.schema])) } : op.requestBody.content['application/x-www-form-urlencoded'].schema;
    for (const [k, v] of (c.m === 'GET' ? c.q : c.f).entries()) { kinds.add(c.m + hit.p + k.replace(/\d+/g, '')); const e = walk(top, k.match(/[^\[\]]+/g), v); if (e) wrong.add(c.m + ' ' + hit.p + ' ' + k + ': ' + e); }
  }
  ok(kinds.size + ' kinds of field, none refused (Stripe API ' + spec.info.version + ')', !wrong.size, [...wrong]);
}
if (process.env.MAIL_OUT) fs.writeFileSync(process.env.MAIL_OUT, JSON.stringify(allMails, null, 1));
console.log('\n' + pass + ' passed, ' + failN + ' failed');
await db.end();
process.exit(failN ? 1 : 0);
