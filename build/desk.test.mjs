// End to end test of the field desk server against a real Postgres.
// It runs supabase/schema.sql and supabase/crm.sql, then answers the Worker's Supabase REST calls with a small
// stand in for PostgREST (filters, embeds, upserts), and fakes Supabase Auth, Storage and the Census geocoder.
//
// Needs: a local Postgres and the `pg` package. Example:
//   DATABASE_URL=postgres://postgres@localhost:5433/apw_test NODE_PATH=/path/to/node_modules node build/desk.test.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);
let pg;
try { pg = require('pg'); } catch (e) { console.log('skip: install the pg package (or set NODE_PATH) to run this test'); process.exit(0); }
const url = process.env.DATABASE_URL;
if (!url) { console.log('skip: set DATABASE_URL to an empty test database'); process.exit(0); }

pg.types.setTypeParser(1082, (v) => v); // dates as YYYY-MM-DD, like PostgREST
pg.types.setTypeParser(1182, (v) => (v === '{}' ? [] : v.slice(1, -1).split(','))); // date lists too
pg.types.setTypeParser(20, (v) => Number(v)); // bigint ids as numbers, like PostgREST
pg.types.setTypeParser(1184, (v) => { let t = v.replace(' ', 'T'); if (/[+-]\d\d$/.test(t)) t += ':00'; return t; }); // timestamps like PostgREST: 2026-11-09T19:08:46.01592+00:00
const db = new pg.Client({ connectionString: url });
await db.connect();
await db.query("set timezone = 'UTC'");
await db.query('drop schema if exists public cascade; create schema public; drop schema if exists auth cascade; drop schema if exists storage cascade;');
await db.query(`create schema auth; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  do $$ begin create role authenticated; exception when duplicate_object then null; end $$;`);
await db.query(fs.readFileSync(path.join(ROOT, 'supabase/schema.sql'), 'utf8'));
await db.query(fs.readFileSync(path.join(ROOT, 'supabase/crm.sql'), 'utf8'));
await db.query(fs.readFileSync(path.join(ROOT, 'supabase/crm.sql'), 'utf8')); // safe to run twice
// OLD_DB=1: the database as it is before supabase/patch-2026-11-21.sql is run. The new code must still run on it:
// nothing breaks, nobody has a time, so no day, night before or "on our way" text is made. The texts block is skipped.
const OLD = process.env.OLD_DB === '1';
// NO_PIN=1: the database as it is before supabase/patch-2026-11-24.sql is run (no customers.pin_at). The crew app must
// still run on it: Directions gets the full address, a finished visit still finishes, and nothing is confirmed.
const NOPIN = process.env.NO_PIN === '1';
if (NOPIN) await db.query('alter table public.customers drop column if exists pin_at');
// NO_EXACT=1: the database as it is before supabase/patch-2026-11-29.sql is run (no exact time marks). Every time is a
// slot, an exact time is refused with a plain line, and nothing else changes.
const NOEXACT = process.env.NO_EXACT === '1';
if (NOEXACT) await db.query('alter table public.customers drop column if exists time_exact, drop column if exists time_exact2; alter table public.stops drop column if exists visit_exact;');
// NO_NOTE_STAMP=1: the database as it is before supabase/patch-2026-12-15-yard-notes.sql is run (no name or time on the
// yard notes). The notes still save and show, with no name on them.
const NOSTAMP = process.env.NO_NOTE_STAMP === '1';
if (NOSTAMP) await db.query('alter table public.customers drop column if exists office_notes_at, drop column if exists office_notes_by');
// NO_CASH=1: the database as it is before supabase/patch-2026-12-29-cash.sql is run (no cash_due table). No screen shows
// any cash and everything opens as before.
const NOCASH = process.env.NO_CASH === '1';
if (NOCASH) await db.query('drop table if exists public.cash_due');
const PRICE3 = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/prices.json'), 'utf8')).month.week[2] * 100;
if (OLD) await db.query(`alter table public.customers drop column if exists service_time, drop column if exists service_time2, drop column if exists texts_stopped_at;
  alter table public.stops drop column if exists visit_time;
  alter table public.messages drop column if exists provider_id, drop column if exists error, drop column if exists delivered_at;`);

/* ---------- a small PostgREST stand in ---------- */
const cols = {};
for (const r of (await db.query(`select table_name, column_name from information_schema.columns where table_schema = 'public'`)).rows) (cols[r.table_name] ||= new Set()).add(r.column_name);
const FK = { customers: 'customer_id', routes: 'route_id', staff: 'staff_id', stops: 'stop_id' };
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('bad identifier ' + s); return '"' + s + '"'; };
function splitTop(s) { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur); cur = ''; } else cur += ch; } if (cur) out.push(cur); return out; }
function selectSql(table, sel, alias) {
  const parts = splitTop(sel || '*').map((p) => p.trim()).filter(Boolean);
  return parts.map((p) => {
    const m = /^(?:([a-z_]+):)?([a-z_]+)\((.*)\)$/s.exec(p);
    if (m) {
      const name = m[1] || m[2], t = m[2], sub = 'e_' + t + '_' + Math.random().toString(36).slice(2, 7);
      const fk = FK[t];
      if (!cols[table].has(fk)) throw new Error('no relation ' + table + ' -> ' + t);
      return `(select row_to_json(x) from (select ${selectSql(t, m[3], sub)} from ${ident(t)} ${sub} where ${sub}.id = ${alias}.${ident(fk)}) x) as ${ident(name)}`;
    }
    if (p === '*') return alias + '.*';
    if (!cols[table].has(p)) throw new Error('no column ' + table + '.' + p);
    return alias + '.' + ident(p);
  }).join(', ');
}
function cond(col, expr, vals, alias) {
  const i = expr.indexOf('.');
  const op = expr.slice(0, i), v = decodeURIComponent(expr.slice(i + 1));
  const c = alias + '.' + ident(col);
  const add = (x) => { vals.push(x); return '$' + vals.length; };
  if (op === 'eq') return `${c} = ${add(v)}`;
  if (op === 'neq') return `${c} <> ${add(v)}`;
  if (op === 'lt') return `${c} < ${add(v)}`;
  if (op === 'lte') return `${c} <= ${add(v)}`;
  if (op === 'gt') return `${c} > ${add(v)}`;
  if (op === 'gte') return `${c} >= ${add(v)}`;
  if (op === 'ilike') return `${c}::text ilike ${add(v.replace(/\*/g, '%'))}`;
  if (op === 'is') return `${c} is ${({ null: 'null', true: 'true', false: 'false' })[v]}`;
  if (op === 'not' && v === 'is.null') return `${c} is not null`;
  if (op === 'cs') return `${c} @> ${add(v)}`;
  if (op === 'in') return `${c}::text = any(${add(v.replace(/^\(|\)$/g, '').split(','))})`;
  throw new Error('op ' + op);
}
function whereSql(table, params, vals, alias) {
  const w = [];
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue;
    if (k === 'or') {
      const inner = decodeURIComponent(v).replace(/^\(|\)$/g, '');
      w.push('(' + splitTop(inner).map((p) => { const i = p.indexOf('.'); return cond(p.slice(0, i), p.slice(i + 1), vals, alias); }).join(' or ') + ')');
    } else w.push(cond(k, v, vals, alias));
  }
  return w.length ? ' where ' + w.join(' and ') : '';
}
function orderSql(o, alias) {
  if (!o) return '';
  return ' order by ' + o.split(',').map((p) => { const [c, ...mods] = p.split('.'); return alias + '.' + ident(c) + (mods.includes('desc') ? ' desc' : ' asc') + (mods.includes('nullsfirst') ? ' nulls first' : mods.includes('nullslast') ? ' nulls last' : ''); }).join(', ');
}
async function rest(method, rel, body, prefer) {
  const [table, qs] = rel.split('?');
  // Like PostgREST, a raw + in the query string means a space, so an unencoded timestamp fails here too.
  const params = [...new URLSearchParams(qs || '')].map(([k, v]) => [k, encodeURIComponent(v)]);
  const get = (k) => { const p = params.find((x) => x[0] === k); return p ? decodeURIComponent(p[1]) : null; };
  if (!cols[table]) throw new Error('no table ' + table);
  const vals = [];
  const ret = /return=representation/.test(prefer || '');
  if (method === 'GET') {
    const sql = `select ${selectSql(table, get('select'), 't0')} from ${ident(table)} t0${whereSql(table, params, vals, 't0')}${orderSql(get('order'), 't0')}${get('limit') ? ' limit ' + parseInt(get('limit'), 10) : ''}${get('offset') ? ' offset ' + parseInt(get('offset'), 10) : ''}`;
    return (await db.query(sql, vals)).rows;
  }
  if (method === 'POST') {
    const rows = Array.isArray(body) ? body : [body];
    const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
    const valuesSql = rows.map((r) => '(' + keys.map((k) => { vals.push(r[k] === undefined ? null : (Array.isArray(r[k]) ? r[k] : r[k])); return '$' + vals.length; }).join(',') + ')').join(',');
    let sql = `insert into ${ident(table)} (${keys.map(ident).join(',')}) values ${valuesSql}`;
    const oc = get('on_conflict');
    if (oc) {
      if (/ignore-duplicates/.test(prefer || '')) sql += ` on conflict (${oc.split(',').map(ident).join(',')}) do nothing`;
      else if (/merge-duplicates/.test(prefer || '')) sql += ` on conflict (${oc.split(',').map(ident).join(',')}) do update set ${keys.map((k) => ident(k) + ' = excluded.' + ident(k)).join(', ')}`;
    }
    const r = await db.query(sql + (ret ? ' returning *' : ''), vals);
    return ret ? r.rows : null;
  }
  if (method === 'PATCH') {
    const keys = Object.keys(body);
    const sets = keys.map((k) => { vals.push(body[k]); return ident(k) + ' = $' + vals.length; }).join(', ');
    const r = await db.query(`update ${ident(table)} t0 set ${sets}${whereSql(table, params, vals, 't0')}${ret ? ' returning t0.*' : ''}`, vals);
    return ret ? r.rows : null;
  }
  if (method === 'DELETE') { await db.query(`delete from ${ident(table)} t0${whereSql(table, params, vals, 't0')}`, vals); return null; }
}

/* ---------- fake Supabase Auth, Storage, Census, Resend ---------- */
const SB = 'https://demo.supabase.co';
const users = {}; // token -> user
const codes = {}; // email -> code
const files = {};
let otpSent = [];
let routesCalls = 0;
// The road time table (Compute Route Matrix). MATRIX.secs(a, b) answers the seconds for one leg, MATRIX.status fakes a refusal.
const MATRIX = { calls: 0, legs: 0, status: 200, secs: null };
const TW = { sent: [], refused: [], fail: 0, seen: {}, later: [], canceled: [] }; const MAIL = { later: [], canceled: [] }; // later: held for a set time (the review request). canceled: called back
// // the pretend Twilio: every text it took, the ones it refused, and a code to refuse the next one with
async function authUser(email) {
  const r = await db.query('select id from auth.users where email = $1', [email]);
  if (r.rows[0]) return r.rows[0].id;
  return (await db.query('insert into auth.users (email) values ($1) returning id', [email])).rows[0].id;
}
const reply = (data, status = 200) => new Response(data == null ? '' : JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const realFetch = globalThis.fetch;
const mailBodies = [];
let failUploads = 0;
globalThis.fetch = async (u, init = {}) => {
  u = String(u);
  const m = init.method || 'GET';
  try {
    if (u.startsWith(SB + '/rest/v1/')) {
      const data = await rest(m, u.slice((SB + '/rest/v1/').length), init.body ? JSON.parse(init.body) : null, init.headers && init.headers.prefer);
      return reply(data, m === 'POST' ? 201 : 200);
    }
  } catch (e) { console.log('  REST ERROR', m, u.slice(SB.length), String(e.message).slice(0, 200)); return reply({ message: e.message }, 400); }
  if (u === SB + '/auth/v1/otp') { const b = JSON.parse(init.body); otpSent.push(b.email); codes[b.email] = '123456'; await authUser(b.email); return reply({}); }
  if (u === SB + '/auth/v1/verify') {
    const b = JSON.parse(init.body);
    if (codes[b.email] !== b.token) return reply({ msg: 'bad code' }, 400);
    const id = await authUser(b.email); const t = 'tok_' + crypto.randomBytes(6).toString('hex');
    users[t] = { id, email: b.email };
    return reply({ access_token: t, refresh_token: 'r_' + t, expires_in: 3600, user: { id, email: b.email } });
  }
  if (u === SB + '/auth/v1/user') { const t = String((init.headers || {}).authorization || '').slice(7); return users[t] ? reply(users[t]) : reply({ msg: 'bad' }, 401); }
  if (u.startsWith(SB + '/storage/v1/object/sign/')) { const k = u.split('/object/sign/')[1]; return files[k] != null ? reply({ signedURL: '/object/sign/' + k + '?token=x' }) : reply({ error: 'Object not found' }, 404); }
  if (u.startsWith(SB + '/storage/v1/object/')) { if (failUploads > 0) { failUploads--; return reply({ error: 'storage is down' }, 500); } files[u.split('/object/')[1]] = init.body.length; return reply({ Key: 'ok' }); }
  if (u === 'https://routes.googleapis.com/directions/v2:computeRoutes') { routesCalls++; return reply({ routes: [{ duration: '420s', distanceMeters: 2500, polyline: { encodedPolyline: '_p~iF~ps|U_ulLnnqC' } }] }); }
  if (u === 'https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix') {
    MATRIX.calls++;
    if (MATRIX.status !== 200) return reply({ error: { message: 'refused' } }, MATRIX.status);
    const b = JSON.parse(init.body), ll = (w) => w.waypoint.location.latLng, out = [];
    b.origins.forEach((o, i) => b.destinations.forEach((d, j) => { MATRIX.legs++; const e = { duration: Math.round(MATRIX.secs(ll(o), ll(d))) + 's', distanceMeters: 1000, condition: 'ROUTE_EXISTS' }; if (i) e.originIndex = i; if (j) e.destinationIndex = j; out.push(e); }));
    return reply(out);
  }
  if (u.startsWith('https://geocoding.geo.census.gov/')) return reply({ result: { addressMatches: [{ coordinates: { x: -112.5501, y: 33.4801 } }] } });
  if (/^https:\/\/api\.resend\.com\/emails\/[^/]+\/cancel$/.test(u)) { MAIL.canceled.push(u.split('/emails/')[1].split('/')[0]); return reply({ object: 'email', id: 'x' }); }
  if (u === 'https://api.resend.com/emails' && /"scheduled_at"/.test(String(init.body || ''))) { const b = JSON.parse(init.body); b.id = 'mail_later_' + (MAIL.later.length + 1); MAIL.later.push(b); return reply({ id: b.id }); }
  if (u.startsWith('https://api.resend.com/')) { mailBodies.push(String(init.body || '')); return reply({ id: 'm1' }); }
  if (u.startsWith('https://api.twilio.com/2010-04-01/Accounts/')) {
    const f = new URLSearchParams(String(init.body || ''));
    if (/\/Messages\/SM\w+\.json$/.test(u)) { TW.canceled.push({ sid: u.split('/Messages/')[1].replace('.json', ''), status: f.get('Status') }); return reply({ status: 'canceled' }); }
    if (f.get('ScheduleType')) { const held = { to: f.get('To'), body: f.get('Body'), service: f.get('MessagingServiceSid'), type: f.get('ScheduleType'), sendAt: f.get('SendAt'), sid: 'SM' + String(9000 + TW.later.length).padStart(32, '0') }; TW.later.push(held); return reply({ sid: held.sid, status: 'scheduled' }, 201); }
    const call = { to: f.get('To'), body: f.get('Body'), service: f.get('MessagingServiceSid'), callback: f.get('StatusCallback'), auth: String((init.headers || {}).authorization || ''), account: u.split('/Accounts/')[1].split('/')[0] };
    if (TW.fail) { const code = TW.fail; TW.fail = 0; TW.refused.push(call); return reply({ code, message: 'refused' }, 400); }
    call.sid = 'SM' + String(TW.sent.length + 1).padStart(32, '0');
    TW.sent.push(call);
    return reply({ sid: call.sid, status: 'accepted' }, 201);
  }
  if (u.startsWith(SB + '/auth/v1/admin/users/')) { const id = u.split('/users/')[1]; return reply({ id, last_sign_in_at: TW.seen[id] || null }); }
  return reply({ error: 'unmocked ' + u }, 500);
};

/* ---------- run the Worker ---------- */
const worker = (await import(path.join(ROOT, 'src/worker/worker.js'))).default;
// REQ_MAX: most checks here do one big thing in one call. The checks at the end take it out and run under Cloudflare's real limit of 50.
const env = { REQ_MAX: '100000', SUPABASE_URL: SB, SUPABASE_ANON_KEY: 'sb_publishable_test', SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test', SITE_URL: 'https://arizonapetwaste.com', ASSETS: { fetch: async () => new Response('static') } };
const waits = [];
const ctx = { waitUntil: (p) => waits.push(p) };
let pass = 0, failN = 0;
const ok = (label, cond, extra) => { if (cond) pass++; else failN++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (extra !== undefined ? '  ' + JSON.stringify(extra).slice(0, 220) : '')); };
async function call(p, method = 'GET', body, token, headers) {
  const r = await worker.fetch(new Request('https://arizonapetwaste.com' + p, {
    method, body: body ? JSON.stringify(body) : undefined,
    headers: Object.assign({ 'content-type': 'application/json' }, token ? { authorization: 'Bearer ' + token } : {}, headers || {})
  }), env, ctx);
  let d = null; try { d = await r.json(); } catch (e) { }
  return { status: r.status, d };
}
const today = new Date(Date.now() - 7 * 3600e3).toISOString().slice(0, 10);
const wd = new Date(today + 'T19:00:00Z').getUTCDay();

console.log('\nStaff sign in');
let r = await call('/api/staff/code', 'POST', { email: 'stranger@example.com' });
ok('stranger gets the same answer', r.status === 200 && /If that email/.test(r.d.message));
ok('stranger gets no code', !otpSent.includes('stranger@example.com'));
r = await call('/api/staff/code', 'POST', { email: 'info@arizonapetwaste.com' });
ok('owner gets a code', otpSent.includes('info@arizonapetwaste.com'));
r = await call('/api/staff/verify', 'POST', { email: 'info@arizonapetwaste.com', code: '000000' });
ok('wrong code refused', r.status === 400);
r = await call('/api/staff/verify', 'POST', { email: 'info@arizonapetwaste.com', code: '123456' });
ok('owner signs in', r.status === 200 && r.d.staff.role === 'owner', r.d);
const owner = r.d.session.access_token;
codes['customer@example.com'] = '123456';
r = await call('/api/staff/verify', 'POST', { email: 'customer@example.com', code: '123456' });
ok('a customer cannot get in', r.status === 403);
r = await call('/api/office/day', 'GET', null, null);
ok('office needs sign in', r.status === 401);

console.log('\nTeam and areas');
r = await call('/api/office/team', 'POST', { name: 'Maria Lopez', email: 'maria@example.com', phone: '623-555-0101', role: 'scooper' }, owner);
ok('owner adds a scooper', r.status === 200 && r.d.team.some((t) => t.email === 'maria@example.com'), r.d);
const maria = r.d.team.find((t) => t.email === 'maria@example.com');
r = await call('/api/office/area', 'POST', { area: 'buckeye', day: wd }, owner);
ok('set Buckeye service day', r.status === 200 && r.d.areas.find((a) => a.area === 'buckeye').day === wd, r.d);

console.log('\nA website sign up lands in the CRM');
const cid = await authUser('sam@example.com');
await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit) values ($1,'sam@example.com','Sam Rivera','6235550100','123 W Test St','85396','buckeye','week',2,'checkout',true)`, [cid]);
// The card form saves a card, then the server starts the plan. Stripe's "plan created" event is what books the row here.
const evt = JSON.stringify({ type: 'customer.subscription.created', data: { object: { id: 'sub_1', customer: 'cus_1', status: 'trialing', metadata: { user_id: cid } } } });
const t = Math.floor(Date.now() / 1000);
env.STRIPE_WEBHOOK_SECRET = 'whsec_test'; env.STRIPE_SECRET_KEY = 'sk_test_1'; env.STRIPE_PUBLISHABLE_KEY = 'pk_test_1';
const sig = crypto.createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(t + '.' + evt).digest('hex');
await worker.fetch(new Request('https://arizonapetwaste.com/api/stripe-webhook', { method: 'POST', body: evt, headers: { 'stripe-signature': 't=' + t + ',v1=' + sig } }), env, ctx);
await Promise.all(waits);
let c = (await db.query('select * from public.customers where id = $1', [cid])).rows[0];
ok('status trialing, pinned on the map, area day set', c.status === 'trialing' && c.lat && c.service_day === wd, { status: c.status, lat: c.lat, day: c.service_day });
// Joe, Nov 21, 2026: a sign up tells the customer no day. They hear their day and time when the office sets both.
ok('the sign up put the yard on a day and told the customer nothing about it: no day email, no day text', !mailBodies.some((x) => /Your service day is/.test(x)) && (await db.query(`select 1 from public.messages where customer_id = $1 and kind = 'day_set'`, [cid])).rows.length === 0);
if (!OLD) await db.query(`update public.customers set service_time = '09:00' where id = $1`, [cid]);
const cid2 = await authUser('pat@example.com');
await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit, service_day, scooper_id, stop_order, lat, lng) values ($1,'pat@example.com','Pat Lee','6235550111','9 N Second Ave','85396','buckeye','eow',3,'active',false,$2,$3,1,33.5,-112.56)`, [cid2, wd, maria.id]);
await db.query(`update public.customers set eow_week = $1 where id = $2`, [((Math.floor((Date.parse(today + 'T19:00:00Z') - Date.parse('2026-01-05T19:00:00Z')) / (7 * 864e5)) % 2) + 2) % 2, cid2]);
if (!OLD) await db.query(`update public.customers set service_time = '09:30' where id = $1`, [cid2]);

console.log('\nLeads');
r = await call('/api/waitlist', 'POST', { name: 'Wendy Wait', phone: '(623) 555-0122', address: '1 W Main St', zip: '85301', texts: true });
ok('waitlist ok', r.status === 200, r.d);
r = await call('/api/office/leads', 'GET', null, owner);
ok('waitlist shows in leads', r.d.leads.some((l) => l.name === 'Wendy Wait' && l.kind === 'waitlist'));
r = await call('/api/office/lead', 'POST', { kind: 'commercial', name: 'Verrado HOA', phone: '6235550133', details: '12 pet stations' }, owner);
const hoa = r.d.leads.find((l) => l.name === 'Verrado HOA');
r = await call('/api/office/lead', 'POST', { id: hoa.id, status: 'quoted', notes: 'Sent $ quote' }, owner);
ok('lead moves to quoted', r.d.leads.find((l) => l.id === hoa.id).status === 'quoted');

console.log('\nPlan today');
r = await call('/api/office/plan', 'POST', { date: today }, owner);
ok('routes built', r.status === 200 && r.d.added === 2, r.d);
r = await call('/api/office/plan', 'POST', { date: today }, owner);
ok('pressing again adds nothing', r.d.added === 0, r.d);
r = await call('/api/office/day?date=' + today, 'GET', null, owner);
ok('both yards on Maria\'s route', r.d.routes.length === 1 && r.d.stops.length === 2 && r.d.routes[0].staff.name === 'Maria Lopez', { routes: r.d.routes.length, stops: r.d.stops.length });
ok('needs-a-day list empty', r.d.needDay.length === 0);
const stops = r.d.stops;
const samStop = stops.find((s) => s.customer.id === cid), patStop = stops.find((s) => s.customer.id === cid2);
ok('Pat (stop order 1) first', stops[0].customer.id === cid2);
r = await call('/api/office/stop', 'POST', { id: samStop.id, action: 'up' }, owner);
ok('move Sam up', r.d.stops[0].customer.id === cid, r.d.stops.map((s) => s.customer.name));

console.log('\nCrew');
codes['maria@example.com'] = '123456';
r = await call('/api/staff/code', 'POST', { email: 'maria@example.com' });
r = await call('/api/staff/verify', 'POST', { email: 'maria@example.com', code: '123456' });
const mt = r.d.session.access_token;
ok('Maria signs in as scooper', r.d.staff.role === 'scooper');
r = await call('/api/office/day', 'GET', null, mt);
ok('scooper cannot open the office', r.status === 403);
r = await call('/api/crew/today', 'GET', null, mt);
ok('Maria sees 2 stops with gate fields', r.d.stops.length === 2 && 'gate_code' in r.d.stops[0].customer, r.d.stops.map((s) => s.status));
{ // How long since the last cleanup (Joe, Nov 23, 2026): the scooper sees it on the stop card of the first visit.
  const [a1, a2] = r.d.stops.map((s) => s.customer.id), day0 = r.d.day, noteWas = r.d.stops[0].customer.office_notes;
  ok('with no answer on file the card is as it was', r.d.stops.every((s) => !s.customer.first_visit && !/FIRST VISIT/.test(s.customer.office_notes || '')));
  await db.query("update customers set last_cleanup = '3mplus', office_notes = 'Dog is shy.' where id = $1", [a1]);
  await db.query("update customers set last_cleanup = 'week', office_notes = null where id = $1", [a2]);
  r = await call('/api/crew/today', 'GET', null, mt);
  const c1 = r.d.stops.find((s) => s.customer.id === a1).customer, c2 = r.d.stops.find((s) => s.customer.id === a2).customer, n1 = c1.first_visit, n2 = c2.first_visit;
  ok('first visit, 3+ months: its own line says to plan extra time', n1 === 'FIRST VISIT. Last cleanup: 3+ months. Plan extra time.', n1);
  ok('first visit, within the last week: it says so, with no "extra time"', n2 === 'FIRST VISIT. Last cleanup: Within the last week.', n2);
  ok('the yard notes are sent as they are, with no first visit line in them, so the crew never saves it there', c1.office_notes === 'Dog is shy.' && c2.office_notes === null, [c1.office_notes, c2.office_notes]);
  ok('nothing was saved over the office note', (await db.query('select office_notes from customers where id = $1', [a1])).rows[0].office_notes === 'Dog is shy.');
  // A finished visit on an earlier day: it is no longer a first visit.
  const old = (await db.query("insert into routes (day, staff_id, status) select ($1::date - 7), staff_id, 'done' from routes where day = $1 limit 1 returning id", [day0])).rows[0].id;
  await db.query("insert into stops (route_id, customer_id, day, status, code, done_at) values ($1, $2, ($3::date - 7), 'done', 'OLDV01', now())", [old, a1, day0]);
  r = await call('/api/crew/today', 'GET', null, mt);
  ok('from the second visit on the line is gone, for that yard only', !r.d.stops.find((s) => s.customer.id === a1).customer.first_visit && /^FIRST VISIT/.test(r.d.stops.find((s) => s.customer.id === a2).customer.first_visit), r.d.stops.map((s) => s.customer.first_visit));
  // A finished visit long ago (back from a long pause) counts too.
  await db.query("update stops set day = ($1::date - 200) where code = 'OLDV01'", [day0]); await db.query("update routes set day = ($1::date - 200) where id = $2", [day0, old]);
  r = await call('/api/crew/today', 'GET', null, mt);
  ok('a visit from long ago counts as well', !r.d.stops.find((s) => s.customer.id === a1).customer.first_visit, r.d.stops.map((s) => s.customer.first_visit));
  await db.query('delete from routes where id = $1', [old]);
  await db.query('update customers set last_cleanup = null, office_notes = $2 where id = $1', [a1, noteWas || null]); await db.query('update customers set last_cleanup = null where id = $1', [a2]);
  r = await call('/api/crew/today', 'GET', null, mt);
}
r = await call('/api/track/' + samStop.code, 'GET');
ok('truck link before start: on the route, with the set time and nothing about the route order', r.status === 200 && r.d.status === 'scheduled' && r.d.stopsAway === undefined && r.d.eta === undefined && r.d.truck === undefined && (OLD || r.d.around === '8 AM to 12 PM') && r.d.scooper === 'Maria', r.d);
r = await call('/api/crew/start', 'POST', {}, mt);
ok('first start asks for location consent', r.status === 428 && r.d.code === 'location_consent', r.d);
r = await call('/api/crew/start', 'POST', { locationOk: true }, mt);
ok('start route: first stop on the way', r.d.route.status === 'live' && r.d.stops[0].status === 'on_the_way');
ok(OLD ? 'before the patch nobody has a time, so no on the way text is made' : 'Start route is the tap for the first house: the on the way text is queued for Sam (opted in)', OLD ? !r.d.texts.some((x) => x.kind === 'on_the_way') : r.d.texts.some((x) => x.kind === 'on_the_way' && /arizonapetwaste\.com\/t\//.test(x.body)) && r.d.tap === null, r.d.texts);
// A truck position from before this house was started (taken at another house) is never shown to this customer.
await db.query(`insert into public.positions (route_id, lat, lng, at) select route_id, 33.60, -112.40, now() - interval '3 minutes' from public.stops where id = $1`, [samStop.id]);
r = await call('/api/track/' + samStop.code, 'GET');
ok('the truck link shows no truck from a position older than the tap for this house', r.d.status === 'on_the_way' && r.d.truck === undefined && r.d.miles === undefined, r.d);
r = await call('/api/crew/ping', 'POST', { lat: 33.47, lng: -112.53, accuracy: 8 }, mt);
ok('GPS ping saved', r.d.ok === true);
r = await call('/api/track/' + samStop.code, 'GET');
ok('truck link: on the way with miles and arrival time', r.d.status === 'on_the_way' && r.d.miles > 0 && r.d.eta, r.d);
ok('no map keys: no map data', r.d.mapsKey === undefined && r.d.polyline === undefined);
env.GOOGLE_MAPS_BROWSER_KEY = 'browser_key_test'; env.GOOGLE_MAPS_SERVER_KEY = 'server_key_test';
r = await call('/api/track/' + samStop.code, 'GET');
ok('with map keys: truck, home, road route, traffic arrival', r.d.mapsKey === 'browser_key_test' && r.d.truck && r.d.home && r.d.polyline && r.d.miles === 1.6 && routesCalls === 1, r.d);
r = await call('/api/track/' + samStop.code, 'GET');
ok('road route cached for 60 seconds, same miles', routesCalls === 1 && r.d.polyline && r.d.miles === 1.6, { routesCalls, miles: r.d.miles });
r = await call('/api/track/' + patStop.code, 'GET');
ok('next customer sees no truck and no map', r.d.truck === undefined && r.d.mapsKey === undefined, r.d);
delete env.GOOGLE_MAPS_BROWSER_KEY; delete env.GOOGLE_MAPS_SERVER_KEY;
r = await call('/api/track/' + patStop.code, 'GET');
ok('the next customer sees no truck, no miles, no arrival time and no count of houses before theirs', r.d.status === 'scheduled' && r.d.stopsAway === undefined && r.d.eta === undefined && r.d.miles === undefined && r.d.truck === undefined, r.d);
r = await call('/api/track/DEMO01', 'GET');
ok('demo truck link works with no real visit', r.status === 200 && r.d.demo === true && r.d.scooper === 'Sam' && ['scheduled', 'on_the_way', 'here', 'done'].includes(r.d.status), r.d);
r = await call('/api/log', 'POST', { source: 'crew', path: '/crew route', message: 'Test crash', detail: 'stack' });
ok('crew app crash is logged', r.status === 200);
r = await call('/api/log', 'POST', { source: 'nope', message: 'x' });
r = await call('/api/office/settings', 'GET', null, owner);
ok('yard limit starts at 30, Monday to Friday', r.status === 200 && r.d.cap === 30 && r.d.days === '1,2,3,4,5', r.d);
r = await call('/api/office/settings', 'POST', { cap: 25, days: '1,2,3,4,5,6' }, owner);
ok('office saves 25 yards a day and Saturday', r.d.cap === 25 && r.d.days === '1,2,3,4,5,6', r.d);
r = await call('/api/office/week', 'POST', { mode: 'new' }, owner);
ok('the week plan uses the saved limit', r.status === 200 && r.d.cap === 25, { cap: r.d.cap });
r = await call('/api/office/settings', 'POST', { cap: 30, days: '1,2,3,4,5' }, owner);
r = await call('/api/office/settings', 'POST', { start: '20800 W Eastview Way, Buckeye, AZ 85396' }, owner);
ok('office saves where the truck starts', r.status === 200 && /Eastview/.test(r.d.start || ''), r.d.start);
ok('the start is kept with its map pin', (await db.query("select value from settings where key = 'route_start'")).rows[0]?.value === '33.4801,-112.5501');
r = await call('/api/office/settings', 'GET', null, owner);
ok('the start comes back when the planner opens', /Eastview/.test(r.d.start || '') && r.d.cap === 30, r.d);
r = await call('/api/office/settings', 'POST', { start: '' }, owner);
ok('an empty start clears it', r.status === 200 && r.d.start === '', r.d.start);
r = await call('/api/office/settings', 'POST', { cap: 25 }, mt);
ok('scooper cannot change the yard limit', r.status === 403);
r = await call('/api/office/health', 'GET', null, mt);
ok('scooper cannot open health', r.status === 403);
r = await call('/api/office/health', 'GET', null, owner);
ok('health: checks, live truck, last GPS, one crash', r.status === 200 && r.d.checks.desk === true && r.d.liveRoutes === 1 && r.d.lastPing && r.d.errors.length === 1 && r.d.errors[0].message === 'Test crash', r.d);
r = await call('/api/crew/done', 'POST', { stopId: samStop.id }, mt);
ok('done without photo refused', r.status === 400 && /photo/.test(r.d.error), r);
r = await call('/api/crew/arrive', 'POST', { stopId: samStop.id }, mt);
ok('arrived', r.d.stops.find((s) => s.id === samStop.id).status === 'here');
const JPEG = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]); // every real JPEG starts with these bytes
const jpg = 'data:image/jpeg;base64,' + Buffer.concat([JPEG, Buffer.from('fake jpeg bytes')]).toString('base64');
// The gate photo is the proof of the visit. These checks are the ones that must never fail.
const photoOf = async () => (await db.query('select photo_path, no_photo from public.stops where id = $1', [samStop.id])).rows[0];
r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: 'data:text/html;base64,' + Buffer.from('<b>hi</b>').toString('base64') }, mt);
ok('a file that is not a picture is refused', r.status === 400 && !(await photoOf()).photo_path, r.d);
r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: 'data:image/jpeg;base64,' + Buffer.alloc(3 * 1024 * 1024 + 10, 1).toString('base64') }, mt);
r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: 'data:image/jpeg;base64,' + Buffer.from('<html>not a real picture, only labeled as one</html>').toString('base64') }, mt);
ok('a file labeled as a picture that is not one is refused', r.status === 400 && /not a photo/.test(r.d.error || '') && !(await photoOf()).photo_path, r.d.error);
r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: 'data:image/jpeg;base64,' + Buffer.alloc(3 * 1024 * 1024 + 10, 1).toString('base64') }, mt);
ok('a photo over 3 MB is refused with a plain message', r.status === 400 && /too big/.test(r.d.error || ''), r.d.error);
r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: jpg }, null);
ok('nobody can send a photo without signing in', r.status === 401);
failUploads = 2;
r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: jpg }, mt);
ok('storage down twice: the app is told the photo did not save', r.status === 502 && /did not save/.test(r.d.error || ''), r.d);
ok('and the stop is NOT marked as having a photo', !(await photoOf()).photo_path);
r = await call('/api/crew/done', 'POST', { stopId: samStop.id }, mt);
ok('and the yard still cannot be finished without the photo', r.status === 400);
failUploads = 1;
r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: jpg }, mt);
ok('storage fails once: the server tries again and the photo saves', r.status === 200 && !!(await photoOf()).photo_path && r.d.bytes > 0, r.d);
await db.query('update public.stops set photo_path = null where id = $1', [samStop.id]);
for (const k of Object.keys(files)) delete files[k];
r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: jpg }, mt);
ok('the saved photo is proven to be in storage before the stop is marked', r.status === 200 && Object.keys(files).some((k) => k.startsWith('gate-photos/')));
ok('gate photo saved to private bucket', r.status === 200 && Object.keys(files).some((k) => k.startsWith('gate-photos/')), r.d);
{
  const row = await photoOf(), big = 'data:image/jpeg;base64,' + Buffer.concat([JPEG, Buffer.alloc(600 * 1024 - 4, 7)]).toString('base64');
  ok('the stop points at the exact file that was saved', files['gate-photos/' + row.photo_path] != null && row.no_photo === false, row.photo_path);
  r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: big }, mt);
  const row2 = await photoOf();
  ok('a retake of a real size photo (600 KB) saves and replaces the link', r.status === 200 && r.d.bytes === 600 * 1024 && row2.photo_path !== row.photo_path && files['gate-photos/' + row2.photo_path] === 600 * 1024, r.d);
  // Time stamps. Every photo carries the time it was taken.
  ok('a photo with no time sent still gets one, from the server clock', /-t\d{10}\.jpg$/.test(row.photo_path) && Math.abs(Date.parse(r.d.photoAt) - Date.now()) < 60e3 && r.d.timeTyped === false, row.photo_path);
  const at1049 = today + 'T10:49:00-07:00', okTime = Date.parse(at1049) <= Date.now();
  const typed = okTime ? at1049 : new Date(Date.now() - 20 * 60e3).toISOString();
  r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: jpg, takenAt: typed, manual: true }, mt);
  const row3 = await photoOf();
  ok('an uploaded photo keeps the time the scooper set, and is marked as typed', r.status === 200 && Date.parse(r.d.photoAt) === Math.floor(Date.parse(typed) / 1000) * 1000 && r.d.timeTyped === true && /-t\d{10}m\.jpg$/.test(row3.photo_path), { photoAt: r.d.photoAt, path: row3.photo_path });
  r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: jpg, takenAt: new Date(Date.now() + 3 * 3600e3).toISOString(), manual: true }, mt);
  ok('a time in the future is not believed: the server clock is used and it is not marked typed', r.status === 200 && Math.abs(Date.parse(r.d.photoAt) - Date.now()) < 60e3 && r.d.timeTyped === false, r.d.photoAt);
  r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: jpg, takenAt: '2020-01-01T10:00:00-07:00', manual: true }, mt);
  ok('a time from another day is not believed either', r.status === 200 && Math.abs(Date.parse(r.d.photoAt) - Date.now()) < 60e3 && r.d.timeTyped === false, r.d.photoAt);
  r = await call('/api/crew/photo', 'POST', { stopId: samStop.id, image: jpg, takenAt: typed, manual: true }, mt);
}
env.RESEND_API_KEY = 're_test'; mailBodies.length = 0;
r = await call('/api/crew/done', 'POST', { stopId: samStop.id, note: 'Gate sticks' }, mt);
const after = r.d.stops;
ok('Sam said yes to visit texts, so no done email (the text carries the photo)', !mailBodies.some((x) => /Your yard is done/.test(x)), mailBodies.length);
ok('done: the next house is NOT started. It waits for its own tap', after.find((s) => s.id === samStop.id).status === 'done' && after.find((s) => s.id === patStop.id).status === 'scheduled' && r.d.tap === patStop.id, { tap: r.d.tap });
ok('done text queued for Sam, none for Pat (no texts)', r.d.texts.some((x) => x.kind === 'done') && !r.d.texts.some((x) => x.stop_id === patStop.id), r.d.texts.map((x) => x.kind));
{ // Between houses: the truck is still pinging, and neither customer's link shows it.
  await call('/api/crew/ping', 'POST', { lat: 33.48, lng: -112.54, accuracy: 8 }, mt);
  env.GOOGLE_MAPS_BROWSER_KEY = 'browser_key_test';
  const a = await call('/api/track/' + samStop.code, 'GET'), b2 = await call('/api/track/' + patStop.code, 'GET');
  delete env.GOOGLE_MAPS_BROWSER_KEY;
  ok('between houses nobody sees the truck: not the customer just done, not the next one', a.d.status === 'done' && a.d.truck === undefined && b2.d.status === 'scheduled' && b2.d.truck === undefined && b2.d.eta === undefined && b2.d.mapsKey === undefined, [a.d, b2.d]);
  const x = await call('/api/crew/onway', 'POST', { stopId: patStop.id }, mt);
  ok('Start next house: that house is on the way, and no text for Pat (no texts)', x.d.stops.find((s) => s.id === patStop.id).status === 'on_the_way' && x.d.tap === null && !x.d.texts.some((t) => t.stop_id === patStop.id));
  const y = await call('/api/crew/onway', 'POST', { stopId: samStop.id }, mt);
  ok('a house that is done cannot be started again', y.status === 200 && y.d.stops.find((s) => s.id === samStop.id).status === 'done');
}
r = await call('/api/track/' + samStop.code, 'GET');
ok('truck link: done with gate photo link', r.d.status === 'done' && /\/storage\/v1\/object\/sign\/gate-photos\//.test(r.d.photo || ''), r.d);
ok('truck link: the customer sees when the photo was taken, and that the time was typed', !!r.d.photoAt && r.d.timeTyped === true, { photoAt: r.d.photoAt, timeTyped: r.d.timeTyped });
{ // A customer who said no to visit texts gets the gate photo link by email instead (Joe, Nov 16, 2026: the photo must always reach them).
  await db.query('update public.customers set texts_visit = false where id = $1', [cid]);
  await db.query("update public.stops set status = 'here' where id = $1", [samStop.id]);
  mailBodies.length = 0;
  r = await call('/api/crew/done', 'POST', { stopId: samStop.id }, mt);
  const m = mailBodies.map((x) => JSON.parse(x)).find((x) => /Your yard is done/.test(x.subject));
  ok('no visit texts: the gate photo link goes by email, once', r.status === 200 && !!m && m.to[0] === 'sam@example.com' && m.text.includes('https://arizonapetwaste.com/t/' + samStop.code) && mailBodies.length === 1, mailBodies);
  const t = await db.query("select count(*)::int as n from public.messages where stop_id = $1 and kind = 'done'", [samStop.id]);
  ok('and no second done text is queued', t.rows[0].n === 1, t.rows);
  await db.query('update public.customers set texts_visit = true where id = $1', [cid]);
  delete env.RESEND_API_KEY;
}
r = await call('/api/crew/cant', 'POST', { stopId: patStop.id, reason: 'gate_locked', note: 'Padlock' }, mt);
ok('can\'t service recorded', r.d.stops.find((s) => s.id === patStop.id).status === 'cant');
r = await call('/api/crew/end', 'POST', {}, mt);
ok('route closed', r.d.route.status === 'done');

console.log('\nThe scooper moves his own yards, and Navigate is the tap (Joe, Dec 11, 2026)');
{
  r = await call('/api/office/team', 'POST', { name: 'Rio Route', email: 'rio@example.com', phone: '623-555-0177', role: 'scooper' }, owner);
  const rio = r.d.team.find((t) => t.email === 'rio@example.com');
  const pts = [[33.440, -112.360], [33.460, -112.380], [33.445, -112.365], [33.470, -112.390], [33.450, -112.370]];
  const ids = [];
  for (let i = 0; i < pts.length; i++) {
    const id = await authUser('rio' + i + '@example.com'); ids.push(id);
    await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit, service_day, scooper_id, lat, lng) values ($1,$2,$3,$4,$5,'85338','goodyear','week',2,'active',true,$6,$7,$8,$9)`,
      [id, 'rio' + i + '@example.com', 'Rio Yard ' + i, '62355502' + (60 + i), (100 + i) + ' W Order St', wd, rio.id, pts[i][0], pts[i][1]]);
    if (!OLD) await db.query(`update public.customers set service_time = '09:00' where id = $1`, [id]);
  }
  await call('/api/office/plan', 'POST', { date: today }, owner);
  codes['rio@example.com'] = '123456';
  await call('/api/staff/code', 'POST', { email: 'rio@example.com' });
  const rt = (await call('/api/staff/verify', 'POST', { email: 'rio@example.com', code: '123456' })).d.session.access_token;
  r = await call('/api/crew/today', 'GET', null, rt);
  ok('Rio has his five yards, in the app\'s order, and no hand order yet', r.status === 200 && r.d.stops.length === 5 && r.d.hand === false, { n: r.d.stops && r.d.stops.length, hand: r.d.hand });
  const order0 = r.d.stops.map((x) => x.id);
  const routeId = r.d.route.id;

  // Who may move what.
  r = await call('/api/crew/order', 'POST', { down: order0[0] });
  ok('nobody signed in: refused', r.status === 401, r.status);
  r = await call('/api/crew/order', 'POST', { down: order0[0] }, mt);
  ok('another scooper cannot move Rio\'s yards', r.status === 404 && (await db.query('select position from stops where id = $1', [order0[0]])).rows[0].position === 1, r.d);
  for (const bad of [{ down: 'abc' }, { down: '1 or 1=1' }, { up: -5 }, { next: { id: order0[0] } }, {}]) {
    r = await call('/api/crew/order', 'POST', bad, rt);
    if (r.status !== 404) { ok('a made up yard id is refused: ' + JSON.stringify(bad), false, r); break; }
  }
  for (const raw of ['', 'null', '7', '"down"', '[1,2]']) {
    const res = await worker.fetch(new Request('https://arizonapetwaste.com/api/crew/order', { method: 'POST', body: raw || undefined, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + rt } }), env, ctx);
    if (res.status !== 404) { ok('a body that is not a yard is refused without a crash: ' + JSON.stringify(raw), false, res.status); break; }
  }
  ok('made up and broken yard ids are refused with no change', (await call('/api/crew/today', 'GET', null, rt)).d.stops.map((x) => x.id).join() === order0.join());

  // Before the day starts: the arrows.
  r = await call('/api/crew/order', 'POST', { down: order0[0] }, rt);
  ok('down: yard 1 and yard 2 swap, and the answer says what it does to the drive', r.status === 200 && r.d.stops[0].id === order0[1] && r.d.stops[1].id === order0[0] && r.d.order.kind === 'down' && typeof r.d.order.addMin === 'number' && r.d.hand === true, r.d.order);
  r = await call('/api/crew/order', 'POST', { up: order0[1] }, rt);
  ok('up on the first yard does nothing', r.status === 200 && r.d.stops[0].id === order0[1]);
  const handOrder = r.d.stops.map((x) => x.id);
  r = await call('/api/office/day?date=' + today + '&build=1', 'GET', null, owner);
  r = await call('/api/crew/today', 'GET', null, rt);
  ok('the office opening the day does not undo his order', r.d.stops.map((x) => x.id).join() === handOrder.join(), r.d.stops.map((x) => x.id));
  r = await call('/api/crew/order', 'POST', { best: true }, rt);
  ok('"Use the app\'s best order" goes back to the app\'s order and clears the hand order', r.status === 200 && r.d.order.best === true && r.d.hand === false && r.d.stops.map((x) => x.id).join() === order0.join(), r.d.stops.map((x) => x.id));
  ok('no text went out for any of that', (await db.query(`select count(*)::int as n from messages where stop_id = any($1::bigint[])`, [order0])).rows[0].n === 0);

  // Start route now only starts the day. Navigate (onway) is the tap for each house, yard 1 included.
  await db.query('update staff set location_ok_at = now() where id = $1', [rio.id]);
  r = await call('/api/crew/start', 'POST', { wait: true }, rt);
  ok('Start route with the new app: the route is live and yard 1 still waits, with no text', r.status === 200 && r.d.route.status === 'live' && r.d.stops.every((x) => x.status === 'scheduled') && (await db.query(`select count(*)::int as n from messages where stop_id = any($1::bigint[])`, [order0])).rows[0].n === 0, r.d.stops.map((x) => x.status));
  r = await call('/api/crew/onway', 'POST', { stopId: order0[0], lat: 33.452, lng: -112.372, accuracy: 9, heading: 90 }, rt);
  const onA = (await db.query(`select count(*)::int as n from messages where stop_id = $1 and kind = 'on_the_way'`, [order0[0]])).rows[0].n;
  { // The truck link after the tap (Dec 11, 2026): the spot sent with Navigate, then an honest signal and a held time.
    const code1 = r.d.stops.find((x) => x.id === order0[0]).code;
    const tapRows = (await db.query('select lat, lng, at from positions where route_id = $1', [routeId])).rows;
    ok('Navigate saves where the phone was at the tap, after the tap', tapRows.length === 1 && tapRows[0].lat === 33.452 && Date.parse(tapRows[0].at) >= Date.parse((await db.query('select on_way_at from stops where id = $1', [order0[0]])).rows[0].on_way_at), tapRows);
    let tr = await call('/api/track/' + code1, 'GET');
    ok('right after the tap the link has the truck, live, with an arrival time', tr.d.status === 'on_the_way' && tr.d.signal === 'live' && tr.d.truck && tr.d.truck.lat === 33.452 && !!tr.d.eta && !tr.d.late, tr.d);
    await db.query(`update stops set on_way_at = now() - interval '6 minutes' where id = $1`, [order0[0]]);
    await db.query(`update positions set at = now() - interval '5 minutes' where route_id = $1`, [routeId]);
    tr = await call('/api/track/' + code1, 'GET');
    await new Promise((res) => setTimeout(res, 1100));
    const tr2 = await call('/api/track/' + code1, 'GET');
    ok('no new spot for 5 minutes (Google Maps on screen): the truck stays where it was seen, marked stale, and the time is held, not pushed out', tr.d.signal === 'stale' && tr.d.truck && tr.d.eta && tr.d.eta === tr2.d.eta && tr.d.seen, [tr.d.signal, tr.d.eta, tr2.d.eta]);
    await db.query(`update stops set on_way_at = now() - interval '13 minutes' where id = $1`, [order0[0]]);
    await db.query(`update positions set at = now() - interval '12 minutes' where route_id = $1`, [routeId]);
    tr = await call('/api/track/' + code1, 'GET');
    ok('no spot for 12 minutes: no truck on the map, the held time stays, and it says the visit is running behind once that time has passed', tr.d.signal === 'lost' && tr.d.truck === undefined && tr.d.mapsKey === undefined && !!tr.d.eta && tr.d.late === true, tr.d);
    await db.query(`delete from positions where route_id = $1`, [routeId]);
  }
  ok('Navigate on yard 1: it is on the way' + (OLD ? '' : ', and that customer gets one on the way text'), r.d.stops.find((x) => x.id === order0[0]).status === 'on_the_way' && onA === (OLD ? 0 : 1), onA);
  r = await call('/api/crew/onway', 'POST', { stopId: order0[0] }, rt);
  ok('Navigate again (back from the map): no second text', (await db.query(`select count(*)::int as n from messages where stop_id = $1 and kind = 'on_the_way'`, [order0[0]])).rows[0].n === onA);

  // While driving to yard 1 he picks yard 4.
  r = await call('/api/crew/order', 'POST', { next: order0[3] }, rt);
  const sa = r.d.stops, a = sa.find((x) => x.id === order0[0]);
  ok('Do next while driving: yard 4 is first, yard 1 waits again right behind it', r.status === 200 && sa[0].id === order0[3] && sa[0].status === 'scheduled' && sa[1].id === order0[0] && a.status === 'scheduled' && r.d.order.back === order0[0], sa.map((x) => [x.id, x.status]));
  r = await call('/api/track/' + a.code, 'GET');
  ok('yard 1\'s truck link no longer shows the truck', r.status === 200 && r.d.status === 'scheduled' && r.d.truck === undefined, r.d.status);
  r = await call('/api/crew/onway', 'POST', { stopId: order0[3] }, rt);
  { const tr = await call('/api/track/' + r.d.stops.find((x) => x.id === order0[3]).code, 'GET');
    ok('a tap with no spot at all: the link says on the way with no truck and makes up no time (no yard done yet, no truck start set)', tr.d.status === 'on_the_way' && tr.d.signal === 'lost' && tr.d.truck === undefined && tr.d.eta === undefined, tr.d); }
  r = await call('/api/crew/arrive', 'POST', { stopId: order0[3] }, rt);
  r = await call('/api/crew/order', 'POST', { next: order0[2] }, rt);
  ok('Do next while he is in a yard: refused in plain words', r.status === 409 && /Finish the yard/.test(r.d.error), r);
  r = await call('/api/crew/order', 'POST', { down: order0[3] }, rt);
  ok('a yard he is in cannot move', r.status === 400 && /waiting/.test(r.d.error), r.d);
  r = await call('/api/crew/order', 'POST', { down: order0[0] }, rt);
  ok('a yard that waits still moves while he is in another one', r.status === 200 && r.d.stops.find((x) => x.status === 'here').id === order0[3], r.d.order);
  // Take Rio and his yards out again, so the counts in the tests after this block do not change.
  await db.query(`delete from settings where key like 'hand:%' or key like 'order:%'`);
  await db.query(`delete from messages where stop_id = any($1::bigint[])`, [order0]);
  await db.query(`delete from positions where route_id = $1`, [routeId]);
  await db.query(`delete from stops where route_id = $1`, [routeId]);
  await db.query(`delete from routes where id = $1`, [routeId]);
  await db.query(`delete from customers where id = any($1::uuid[])`, [ids]);
  await db.query(`update staff set active = false where id = $1`, [rio.id]);
}


console.log('\nTexts and office');
r = await call('/api/office/texts', 'GET', null, owner);
ok('with no Twilio settings the texts wait for the business phone: the done text. The unsent on the way text left the list when the yard was done', r.d.texts.map((x) => x.kind).sort().join() === 'done' && r.d.twilio === false && r.d.test === null, r.d.texts.map((x) => x.kind));
{ const old = await db.query("select status from public.messages where kind = 'on_the_way' and stop_id = $1", [samStop.id]); ok('that on the way text is kept as skipped, not deleted', OLD ? old.rows.length === 0 : old.rows.length === 1 && old.rows[0].status === 'skipped', old.rows); }
for (const x of r.d.texts) await call('/api/office/text', 'POST', { id: x.id, status: 'sent' }, owner);
r = await call('/api/office/texts', 'GET', null, owner);
ok('mark sent: nothing waits, and the log has them', r.d.texts.length === 0 && r.d.log.filter((x) => x.status === 'sent').length >= 1, { waiting: r.d.texts.length, log: r.d.log.length });
r = await call('/api/office/customer?id=' + cid, 'GET', null, owner);
ok('customer page shows visit and texts', r.d.visits.length === 1 && r.d.texts.filter((x) => x.kind === 'done' || x.kind === 'on_the_way').length === (OLD ? 1 : 2) && r.d.monthly === 9900, { v: r.d.visits.length, t: r.d.texts.length, m: r.d.monthly });
// The pause sits two months out, so it never covers a day the checks below plan (it was fixed dates, Dec 20 to
// Jan 3, and from mid December the "move a stop" day a week out fell inside it, so that day had no stops).
const pauseFrom = new Date(Date.parse(today + 'T19:00:00Z') + 60 * 864e5).toISOString().slice(0, 10);
const pauseUntil = new Date(Date.parse(today + 'T19:00:00Z') + 74 * 864e5).toISOString().slice(0, 10);
r = await call('/api/office/customer', 'POST', { id: cid, gate_code: '4471#', pause_from: pauseFrom, pause_until: pauseUntil, office_notes: 'Side gate' }, owner);
ok('office saves gate code and pause', r.d.customer.gate_code === '4471#' && r.d.customer.pause_from === pauseFrom);
r = await call('/api/office/customers?show=current&q=rivera', 'GET', null, owner);
ok('search by name', r.d.customers.length === 1 && r.d.customers[0].name === 'Sam Rivera', r.d);
r = await call('/api/office/money', 'GET', null, owner);
ok('money: 1 paying, 1 free month', r.d.paying.count === 1 && r.d.freeMonth.count === 1, r.d);
r = await call('/api/office/night-before', 'POST', {}, owner);
ok('night before runs', r.status === 200 && 'queued' in r.d, r.d);
r = await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': 'nope' });
ok('night before refuses a bad secret', r.status === 401);
r = await call('/api/office/photo?stop=' + samStop.id, 'GET', null, owner);
ok('office photo link', /gate-photos/.test(r.d.url || ''));
r = await call('/api/office/stop', 'POST', { id: patStop.id, action: 'skip' }, owner);
ok('cannot skip a finished stop', r.status === 400);

console.log('\nMove a stop ends the old link');
const tom = new Date(Date.parse(today + 'T19:00:00Z') + 7 * 864e5).toISOString().slice(0, 10);
await call('/api/office/plan', 'POST', { date: tom }, owner);
r = await call('/api/office/day?date=' + tom, 'GET', null, owner);
const st1 = r.d.stops[0];
r = await call('/api/office/team', 'POST', { name: 'James Ortiz', email: 'james@example.com', role: 'scooper' }, owner);
const james = r.d.team.find((x) => x.email === 'james@example.com');
r = await call('/api/office/stop', 'POST', { id: st1.id, action: 'move', staffId: james.id }, owner);
const moved = r.d.stops.find((s) => s.id === st1.id);
ok('moved to James with a new link', moved && moved.code !== st1.code && r.d.routes.some((x) => x.staff.name === 'James Ortiz'));
r = await call('/api/track/' + st1.code, 'GET');
ok('old link is dead', r.status === 404);

console.log('\nOffice uploads a gate photo by hand (the backup when the app was down)');
{
  // A visit for today that the app never finished: the scooper was there, the app was down.
  await db.query(`update public.stops set status = 'scheduled', done_at = null, photo_path = null, no_photo = false
    where id = (select id from public.stops where day = $1 and status <> 'skipped' order by (status = 'done') desc, id desc limit 1)`, [today]);
  r = await call('/api/office/day?date=' + today, 'GET', null, owner);
  const open = r.d.stops.find((x) => ['scheduled', 'on_the_way', 'here'].includes(x.status));
  if (!open) ok('there is an open visit today to test with', false);
  else {
    const at = new Date(Date.now() - 20 * 60e3).toISOString();
    r = await call('/api/office/photo', 'POST', { stopId: open.id, image: jpg, takenAt: at, manual: true }, mt);
    ok('a scooper cannot use the office upload', r.status === 403);
    r = await call('/api/office/photo', 'POST', { stopId: open.id, image: 'data:image/jpeg;base64,AAAA', takenAt: at }, owner);
    ok('the office upload refuses a file that is not a picture', r.status === 400);
    r = await call('/api/office/photo', 'POST', { stopId: open.id, image: jpg, takenAt: at, manual: true }, owner);
    const row = (await db.query('select status, done_at, photo_path, no_photo from public.stops where id = $1', [open.id])).rows[0];
    ok('the office uploads a photo for a visit the app never finished', r.status === 200 && !!row.photo_path && row.no_photo === false && files['gate-photos/' + row.photo_path] != null, row.photo_path);
    ok('that visit is marked done at the time on the photo', row.status === 'done' && Math.abs(new Date(row.done_at) - Math.floor(Date.parse(at) / 1000) * 1000) < 1000, row.done_at);
    r = await call('/api/office/photo?stop=' + open.id, 'GET', null, owner);
    ok('the office sees the photo time and that it was typed', !!r.d.url && r.d.timeTyped === true && Date.parse(r.d.photoAt) === Math.floor(Date.parse(at) / 1000) * 1000, r.d.photoAt);
  }
  const old = (await db.query(`insert into public.stops (route_id, customer_id, day, code) select route_id, customer_id, $1, 'OLD999' from public.stops limit 1 returning id`, [new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10)])).rows[0];
  r = await call('/api/office/photo', 'POST', { stopId: old.id, image: jpg }, owner);
  ok('a visit older than 14 days cannot get a photo added', r.status === 400, r.d.error);
  await db.query('delete from public.stops where id = $1', [old.id]);
}

console.log('\nA yard marked Not done: the note, going back, and the office finishing it (Joe, Nov 23, 2026)');
{
  // Pat's yard was marked "can't" above and the route was ended. Everything here is put back at the end.
  const was = (await db.query('select * from public.stops where id = $1', [patStop.id])).rows[0];
  const routeWas = (await db.query('select status, ended_at from public.routes where id = $1', [was.route_id])).rows[0];
  const msgWas = (await db.query('select coalesce(max(id), 0)::int as n from public.messages')).rows[0].n;
  const mailsWas = mailBodies.length;
  const row = async () => (await db.query('select status, reason, note, done_at, photo_path, no_photo from public.stops where id = $1', [patStop.id])).rows[0];
  const doneTexts = async () => (await db.query("select count(*)::int as n from public.messages where stop_id = $1 and kind = 'done' and channel = 'sms'", [patStop.id])).rows[0].n;
  await db.query('update public.customers set texts_visit = true where id = $1', [was.customer_id]); // Pat said yes to visit texts for this part
  ok('the test starts from a yard marked Not done on today\'s route', was.status === 'cant' && was.day === today, { status: was.status, day: was.day });

  // The note
  r = await call('/api/crew/note', 'POST', { stopId: patStop.id, note: 'Gate was open after all. Two dogs out back.' }, mt);
  ok('the scooper changes his note on a finished yard', r.status === 200 && r.d.stops.find((x) => x.id === patStop.id).note === 'Gate was open after all. Two dogs out back.' && (await row()).status === 'cant', r.d.error);
  r = await call('/api/crew/note', 'POST', { stopId: patStop.id, note: '   ' }, mt);
  ok('an empty note takes the note off', r.status === 200 && (await row()).note === null);
  r = await call('/api/crew/note', 'POST', { stopId: 99999999, note: 'x' }, mt);
  ok('a note on a yard that is not his is refused', r.status === 404);
  r = await call('/api/office/stop', 'POST', { id: patStop.id, action: 'note', note: 'Office note' }, owner);
  ok('the office changes the note from the Schedule', r.status === 200 && (await row()).note === 'Office note', r.d.error);

  // Yard notes (Joe, Dec 14, 2026: "an area where the tech can have a note for every customer internally, just for every
  // yard"). One note per yard for the team, kept from visit to visit, shared with the office card. The customer never gets it.
  {
    const cust = was.customer_id, NOTE = 'Gray dog gets out. Close the gate fast.';
    const yardNote = async () => (await db.query('select office_notes from public.customers where id = $1', [cust])).rows[0].office_notes;
    const notesWas = await yardNote();
    r = await call('/api/crew/yardnote', 'POST', { stopId: patStop.id, note: '  ' + NOTE + '  ' }, mt);
    ok('the scooper writes a yard note: it is saved on the yard and sent back with the yard', r.status === 200 && (await yardNote()) === NOTE && r.d.stops.find((x) => x.id === patStop.id).customer.office_notes === NOTE, r.d.error);
    ok('the note on the visit did not change', (await row()).note === 'Office note' && (await row()).status === 'cant');
    // Who changed it and when (Joe, Dec 14, 2026: "sure do the optional too").
    const who = async () => NOSTAMP ? {} : (await db.query('select c.office_notes_at as at, s.name from public.customers c left join public.staff s on s.id = c.office_notes_by where c.id = $1', [cust])).rows[0];
    let yc = r.d.stops.find((x) => x.id === patStop.id).customer, w1 = await who();
    if (NOSTAMP) ok('with no patch the note saves and has no name on it', yc.office_notes === NOTE && yc.notes_by === undefined && yc.notes_at === undefined, yc);
    else {
      ok('the note says who changed it and when: the scooper, just now', w1.name === 'Maria Lopez' && Date.now() - Date.parse(w1.at) < 60e3, w1);
      ok('the scooper\'s app gets the name and the time', yc.notes_by === 'Maria Lopez' && yc.notes_at === w1.at, [yc.notes_by, yc.notes_at]);
      r = await call('/api/crew/yardnote', 'POST', { stopId: patStop.id, note: NOTE }, mt);
      ok('saving the same words again puts no new time on it', (await who()).at === w1.at);
    }
    r = await call('/api/office/customer?id=' + cust, 'GET', null, owner);
    ok('the office reads the same note on the customer card', r.status === 200 && r.d.customer.office_notes === NOTE, r.d.customer && r.d.customer.office_notes);
    if (!NOSTAMP) ok('with the name of who changed it', r.d.customer.notes_by === 'Maria Lopez' && !!r.d.customer.notes_at, [r.d.customer.notes_by, r.d.customer.notes_at]);
    r = await call('/api/office/customer', 'POST', { id: cust, office_notes: NOTE + ' Park on the street.' }, owner);
    const w2 = await who();
    if (!NOSTAMP) ok('a change on the office card puts the office person\'s name on it', w2.name === 'Joe' && w2.at > w1.at, w2);
    r = await call('/api/crew/today', 'GET', null, mt);
    ok('a change on the office card shows on the scooper\'s yard', r.d.stops.find((x) => x.id === patStop.id).customer.office_notes === NOTE + ' Park on the street.');
    r = await call('/api/office/customer', 'POST', { id: cust, gate_code: '1212' }, owner);
    ok('an office save that does not send the note leaves it alone', (await yardNote()) === NOTE + ' Park on the street.' && (NOSTAMP || (await who()).at === w2.at));
    r = await call('/api/office/customer', 'POST', { id: cust, office_notes: NOTE + ' Park on the street.' }, owner);
    ok('an office save with the same words puts no new name or time on it', NOSTAMP || ((await who()).at === w2.at && (await who()).name === 'Joe'));
    {
      // The next visit to the yard, on another day and on another route, reads the same note.
      const nxt = (await db.query("insert into public.stops (route_id, customer_id, day, status, code) values ($1, $2, ($3::date + 7), 'scheduled', 'YNOTE1') returning id", [was.route_id, cust, today])).rows[0].id;
      const q = (await db.query("select c.office_notes from public.stops s join public.customers c on c.id = s.customer_id where s.id = $1", [nxt])).rows[0];
      ok('the note stays with the yard for the next visit', q.office_notes === NOTE + ' Park on the street.');
      r = await call('/api/crew/yardnote', 'POST', { stopId: nxt, note: 'x' }, mt);
      ok('a yard note for a visit that is not today is refused', r.status === 404 && (await yardNote()) === NOTE + ' Park on the street.');
      await db.query('delete from public.stops where id = $1', [nxt]);
    }
    r = await call('/api/crew/yardnote', 'POST', { stopId: 99999999, note: 'x' }, mt);
    ok('a yard note on a yard that is not his is refused', r.status === 404);
    r = await call('/api/crew/yardnote', 'POST', { stopId: patStop.id, note: 'y'.repeat(1500) }, mt);
    ok('a long yard note is cut at 1,000 letters', r.status === 200 && (await yardNote()).length === 1000);
    r = await call('/api/crew/yardnote', 'POST', { stopId: patStop.id, note: NOTE }, mt);
    // Never to the customer: My Yard, the visit list and the truck link.
    const pat = (await db.query('select email from public.customers where id = $1', [cust])).rows[0];
    users['pat_tok'] = { id: cust, email: pat.email };
    const seen = [await call('/api/me', 'GET', null, 'pat_tok'), await call('/api/me/visits', 'GET', null, 'pat_tok'), await call('/api/track/' + patStop.code, 'GET')];
    ok('the customer can open My Yard, the visit list and the truck link', seen.every((x) => x.status === 200), seen.map((x) => x.status));
    ok('the yard note, and who changed it, is in none of them', seen.every((x) => !/Gray dog|notes_by|notes_at|office_notes/.test(JSON.stringify(x.d))), seen.map((x) => x.d));
    ok('the visit list has the visit but not the note on it', seen[1].d.visits.some((v) => v.status === 'cant') && seen[1].d.visits.every((v) => !('note' in v)) && !JSON.stringify(seen[1].d).includes('Office note'), seen[1].d);
    r = await call('/api/crew/yardnote', 'POST', { stopId: patStop.id, note: '   ' }, mt);
    ok('an empty yard note takes it off', r.status === 200 && (await yardNote()) === null && r.d.stops.find((x) => x.id === patStop.id).customer.office_notes === null);
    await db.query('update public.customers set office_notes = $2 where id = $1', [cust, notesWas]);
    if (!NOSTAMP) await db.query('update public.customers set office_notes_at = null, office_notes_by = null where id = $1', [cust]);
  }

  // The office cannot call a visit done with no gate photo
  r = await call('/api/office/stop', 'POST', { id: patStop.id, action: 'done' }, owner);
  ok('mark done with no gate photo is refused', r.status === 400 && /photo/i.test(r.d.error || '') && (await row()).status === 'cant', r.d.error);

  // Going back from the crew app
  r = await call('/api/crew/reopen', 'POST', { stopId: patStop.id }, mt);
  let now = await row();
  ok('the scooper opens a Not done yard again: it is back at the boxes and the route is live', r.status === 200 && now.status === 'here' && now.reason === null && now.done_at === null && r.d.route.status === 'live', { s: now.status, route: r.d.route && r.d.route.status, e: r.d.error });
  r = await call('/api/crew/reopen', 'POST', { stopId: patStop.id }, mt);
  ok('a yard that is not marked Not done cannot be opened again', r.status === 400);
  {
    // He is standing in another yard: that one is finished first. Driving to another yard does not block going back.
    const other = (await db.query("select id, status from public.stops where route_id = $1 and id <> $2 limit 1", [was.route_id, patStop.id])).rows[0];
    if (other) {
      await db.query("update public.stops set status = 'cant', reason = 'gate_locked', done_at = now() where id = $1", [patStop.id]);
      await db.query("update public.stops set status = 'here' where id = $1", [other.id]);
      r = await call('/api/crew/reopen', 'POST', { stopId: patStop.id }, mt);
      ok('standing in another yard, he is told to finish that one first', r.status === 409, r.d.error);
      await db.query("update public.stops set status = 'on_the_way' where id = $1", [other.id]);
      r = await call('/api/crew/reopen', 'POST', { stopId: patStop.id }, mt);
      ok('driving to another yard, he can still go back to this one', r.status === 200 && (await row()).status === 'here', r.d.error);
      await db.query('update public.stops set status = $2 where id = $1', [other.id, other.status]);
    }
  }
  r = await call('/api/crew/done', 'POST', { stopId: patStop.id }, mt);
  ok('it still cannot be finished with no gate photo', r.status === 400);
  r = await call('/api/crew/photo', 'POST', { stopId: patStop.id, image: jpg, takenAt: new Date().toISOString() }, mt);
  ok('he takes the gate photo', r.status === 200, r.d.error);
  r = await call('/api/crew/done', 'POST', { stopId: patStop.id }, mt);
  now = await row();
  ok('he finishes it: Done, with the photo, and one done text for the customer', r.status === 200 && now.status === 'done' && !!now.photo_path && now.no_photo === false && (await doneTexts()) === 1, { s: now.status, texts: await doneTexts() });

  // The office upload on a Not done visit finishes it and tells the customer
  await db.query("delete from public.messages where stop_id = $1 and kind = 'done'", [patStop.id]);
  await db.query("update public.stops set status = 'cant', reason = 'gate_locked', photo_path = null, done_at = now() where id = $1", [patStop.id]);
  const at = new Date(Date.now() - 10 * 60e3).toISOString();
  r = await call('/api/office/photo', 'POST', { stopId: patStop.id, image: jpg, takenAt: at }, owner);
  now = await row();
  ok('the office uploads the gate photo on a Not done visit: it is Done at the photo time, the reason is gone', r.status === 200 && now.status === 'done' && now.reason === null && !!now.photo_path && Math.abs(new Date(now.done_at) - Math.floor(Date.parse(at) / 1000) * 1000) < 1000, now);
  ok('and the customer gets the done text, once', (await doneTexts()) === 1, await doneTexts());
  r = await call('/api/office/photo', 'POST', { stopId: patStop.id, image: jpg, takenAt: at }, owner);
  ok('a second upload sends no second done text', r.status === 200 && (await doneTexts()) === 1, await doneTexts());

  // Mark done: a Not done visit that already has its photo (the state of the live visit on Nov 23, 2026)
  await db.query("delete from public.messages where stop_id = $1 and kind = 'done'", [patStop.id]);
  await db.query("update public.stops set status = 'cant', reason = 'gate_locked' where id = $1", [patStop.id]);
  r = await call('/api/office/stop', 'POST', { id: patStop.id, action: 'done' }, mt);
  ok('a scooper cannot use the office mark done', r.status === 403);
  r = await call('/api/office/stop', 'POST', { id: patStop.id, action: 'done' }, owner);
  now = await row();
  ok('the office marks it done: Done, and the customer gets the done text', r.status === 200 && now.status === 'done' && now.reason === null && (await doneTexts()) === 1, { s: now.status, texts: await doneTexts(), e: r.d.error });
  r = await call('/api/office/stop', 'POST', { id: patStop.id, action: 'done' }, owner);
  ok('marking it done twice tells nobody twice', r.status === 200 && (await doneTexts()) === 1);
  r = await call('/api/track/' + was.code, 'GET');
  ok('the customer\'s link reads done with the photo', r.status === 200 && r.d.status === 'done' && !!r.d.photo, { s: r.d.status, p: !!r.d.photo });

  // Put everything back for the tests below
  await db.query('delete from public.messages where id > $1', [msgWas]);
  await db.query('update public.stops set status = $2, reason = $3, note = $4, done_at = $5, arrived_at = $6, photo_path = $7, no_photo = $8 where id = $1', [patStop.id, was.status, was.reason, was.note, was.done_at, was.arrived_at, was.photo_path, was.no_photo]);
  await db.query('update public.routes set status = $2, ended_at = $3 where id = $1', [was.route_id, routeWas.status, routeWas.ended_at]);
  await db.query('update public.customers set texts_visit = false where id = $1', [was.customer_id]);
  mailBodies.length = mailsWas;
}

console.log('\nMove a group of yards to another day');
{
  const plus = (d, n) => new Date(Date.parse(d + 'T19:00:00Z') + n * 864e5).toISOString().slice(0, 10), wdOf = (d) => new Date(d + 'T19:00:00Z').getUTCDay();
  const tom2 = plus(tom, 1), tom3 = plus(tom, 2);
  r = await call('/api/office/day?date=' + tom, 'GET', null, owner);
  const group = r.d.stops.filter((x) => x.status === 'scheduled'), custIds = group.map((x) => x.customer.id);
  r = await call('/api/office/loads?from=' + tom + '&staff=' + james.id, 'GET', null, owner);
  ok('the office sees how full the next 7 days are', r.status === 200 && r.d.days.length === 7 && r.d.days[0].day === tom && r.d.days[0].yards >= 1 && r.d.cap === 30, r.d.days.map((x) => x.yards).join(','));
  r = await call('/api/office/loads?from=' + tom + '&staff=' + james.id + '&ids=' + group.map((x) => x.id).join(','), 'GET', null, owner);
  const t2 = r.d.days.find((x) => x.day === tom2);
  ok('before a move the office sees the extra miles and drive time for each day', r.status === 200 && r.d.moving === group.length && t2 && typeof t2.addMiles === 'number' && typeof t2.addMinutes === 'number' && r.d.saves && typeof r.d.saves.miles === 'number', { add: t2 && t2.addMiles, saves: r.d.saves, best: r.d.best });
  ok('it names the day that fits best', r.d.best == null || r.d.days.some((x) => x.day === r.d.best && x.works));
  r = await call('/api/office/move-day', 'POST', { ids: group.map((x) => x.id), to: tom2 }, mt);
  ok('a scooper cannot move yards between days', r.status === 403);
  r = await call('/api/office/move-day', 'POST', { ids: group.map((x) => x.id), to: tom2 }, owner);
  ok('a group of yards moves to the next day in one go', r.status === 200 && r.d.moved === group.length && r.d.toYards >= group.length && r.d.over === false, { moved: r.d.moved, toYards: r.d.toYards });
  ok('the old day shows them as moved, not as open visits', r.d.day.stops.filter((x) => custIds.includes(x.customer.id)).every((x) => x.status === 'skipped' && /^Moved to /.test(x.note || '')));
  r = await call('/api/office/day?date=' + tom2, 'GET', null, owner);
  const landed = r.d.stops.filter((x) => custIds.includes(x.customer.id));
  ok('the new day has them, ready and numbered', landed.length === group.length && landed.every((x) => x.status === 'scheduled' && x.position < 9000), landed.map((x) => x.position));
  ok('each moved visit has a new link', landed.every((x) => !group.some((g) => g.code === x.code)));
  r = await call('/api/office/plan', 'POST', { date: tom }, owner);
  ok('building the old day again does not put them back', r.d.added === 0, r.d.added);
  let rows = (await db.query('select service_day from customers where id = any($1)', [custIds])).rows;
  ok('just this visit: the regular day did not change', rows.every((x) => x.service_day === wdOf(tom)), rows.map((x) => x.service_day));
  r = await call('/api/office/move-day', 'POST', { ids: landed.map((x) => x.id), to: tom3, forever: true }, owner);
  rows = (await db.query('select service_day from customers where id = any($1)', [custIds])).rows;
  ok('every week from now on: the regular day changes', r.status === 200 && r.d.moved === landed.length && rows.every((x) => x.service_day === wdOf(tom3)), rows.map((x) => x.service_day));
  ok('the customer gets an email with the new day' + (env.RESEND_API_KEY ? '' : ' (mail is off in this test, so none is sent)'), env.RESEND_API_KEY ? mailBodies.some((x) => /Your new service day is /.test(x)) : true);
  r = await call('/api/office/move-day', 'POST', { ids: landed.map((x) => x.id), to: plus(today, -1) }, owner);
  ok('yards cannot move to a day in the past', r.status === 400);
  r = await call('/api/office/move-day', 'POST', { ids: [], to: tom3 }, owner);
  ok('nothing picked is refused', r.status === 400);
}

console.log('\nA yard that has started can still move to another day (Joe, Dec 9, 2026: Juan at a locked gate)');
{
  const plus = (d, n) => new Date(Date.parse(d + 'T19:00:00Z') + n * 864e5).toISOString().slice(0, 10), wdOf = (d) => new Date(d + 'T19:00:00Z').getUTCDay();
  const A = plus(tom, 2), B = plus(tom, 3), C = plus(tom, 4), D = plus(tom, 5), E = plus(tom, 6);
  const q1 = async (sql, args) => (await db.query(sql, args)).rows[0];
  // One yard is walked through every state. It starts as the waiting visit the test above left on day A.
  const first = await q1(`select * from public.stops where day = $1 and status = 'scheduled' order by id limit 1`, [A]);
  const cid = first.customer_id, custWas = await q1('select * from public.customers where id = $1', [cid]);
  const maxStop = (await q1('select coalesce(max(id), 0) as n from public.stops')).n, maxRoute = (await q1('select coalesce(max(id), 0) as n from public.routes')).n, maxMsg = (await q1('select coalesce(max(id), 0) as n from public.messages')).n;
  const routeWas = await q1('select * from public.routes where id = $1', [first.route_id]), mailsWas = mailBodies.length;
  const at = (day) => q1('select * from public.stops where customer_id = $1 and day = $2', [cid, day]);
  const clean = (x) => x.status === 'skipped' && /^Moved to /.test(x.note || '') && x.on_way_at == null && x.arrived_at == null && x.reason == null && x.done_at == null;

  // 1. A waiting visit moves, as before.
  r = await call('/api/office/move-day', 'POST', { ids: [first.id], to: B }, owner);
  let old = await at(A), now = await at(B);
  ok('a waiting visit moves to another day', r.status === 200 && r.d.moved === 1 && clean(old) && now && now.status === 'scheduled', { s: r.status, e: r.d.error, old: old.status, now: now && now.status });

  // 2. The same request again (a second tap, or a retry after a slow answer): a friendly answer, and nothing moves twice.
  r = await call('/api/office/move-day', 'POST', { ids: [first.id], to: B }, owner);
  const nB = (await db.query('select id from public.stops where customer_id = $1 and day = $2', [cid, B])).rows.length;
  ok('the same move sent twice is not an error: it answers that the yard is already on that day', r.status === 200 && r.d.moved === 0 && r.d.already === 1 && r.d.toName === ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][wdOf(B)] && !!r.d.day && nB === 1 && (await at(B)).id === now.id, { s: r.status, e: r.d.error, moved: r.d.moved, already: r.d.already, nB });

  // 3. The truck is driving to the yard on a live route: it moves, the old visit is wiped clean and the route is free for the next house.
  await db.query(`update public.stops set status = 'on_the_way', on_way_at = now() where id = $1`, [now.id]);
  await db.query(`update public.routes set status = 'live', started_at = now() where id = $1`, [now.route_id]);
  r = await call('/api/office/move-day', 'POST', { ids: [now.id], to: C }, owner);
  old = await at(B); let busy = (await db.query(`select id from public.stops where route_id = $1 and status in ('on_the_way', 'here')`, [old.route_id])).rows.length;
  now = await at(C);
  ok('a visit the truck is driving to moves to another day', r.status === 200 && r.d.moved === 1 && clean(old) && now && now.status === 'scheduled' && now.on_way_at == null, { s: r.status, e: r.d.error, old, now: now && now.status });
  ok('the live route is free again, so the worker can start the next house', busy === 0, busy);
  ok('the old day shows it as moved', r.d.day.stops.some((x) => x.id === old.id && x.status === 'skipped' && /^Moved to /.test(x.note)));

  // 4. The worker is standing at the gate ("I'm here"): it moves, this time for every week from now on.
  await db.query(`update public.stops set status = 'here', on_way_at = now(), arrived_at = now() where id = $1`, [now.id]);
  await db.query(`update public.routes set status = 'live', started_at = now() where id = $1`, [now.route_id]);
  r = await call('/api/office/move-day', 'POST', { ids: [now.id], to: D, forever: true }, owner);
  old = await at(C); busy = (await db.query(`select id from public.stops where route_id = $1 and status in ('on_the_way', 'here')`, [old.route_id])).rows.length; now = await at(D);
  let cu = await q1('select service_day from public.customers where id = $1', [cid]);
  ok('a visit the worker has arrived at moves to another day, for good', r.status === 200 && r.d.moved === 1 && r.d.forever === true && clean(old) && busy === 0 && now && now.status === 'scheduled' && now.arrived_at == null && cu.service_day === wdOf(D), { s: r.status, e: r.d.error, old, now: now && now.status, day: cu.service_day });

  // 5. Marked "I can't do this yard" (locked gate): it moves, and the old visit no longer reads Not done.
  await db.query(`update public.stops set status = 'cant', reason = 'gate_locked', note = 'Gate locked', on_way_at = now(), arrived_at = now(), done_at = now() where id = $1`, [now.id]);
  r = await call('/api/office/move-day', 'POST', { ids: [now.id], to: E }, owner);
  old = await at(D); now = await at(E);
  ok('a visit marked Not done moves to another day', r.status === 200 && r.d.moved === 1 && clean(old) && now && now.status === 'scheduled' && now.reason == null, { s: r.status, e: r.d.error, old, now: now && now.status });

  // 6. Moved to the wrong day and moved back: the visit that was moved away comes back, it is not "already there".
  r = await call('/api/office/move-day', 'POST', { ids: [now.id], to: D }, owner);
  const backD = await at(D), leftE = await at(E);
  ok('a yard moved back to the day it came from is really back on it', r.status === 200 && r.d.moved === 1 && backD.id === old.id && backD.status === 'scheduled' && backD.note == null && backD.code !== old.code && clean(leftE), { s: r.status, e: r.d.error, moved: r.d.moved, backD: backD.status, leftE: leftE.status });

  // 7. A finished visit never moves, and the words say why.
  await db.query(`update public.stops set status = 'done', done_at = now(), arrived_at = now() where id = $1`, [backD.id]);
  r = await call('/api/office/move-day', 'POST', { ids: [backD.id], to: E }, owner);
  const still = await at(D);
  ok('a done visit is refused in plain words and stays done', r.status === 400 && r.d.error === 'Done yards cannot move. Pick a yard that is not finished.' && still.status === 'done' && !!still.done_at, { s: r.status, e: r.d.error, still: still.status });
  // A visit the office skipped (not one that was moved) is refused too.
  await db.query(`update public.stops set status = 'skipped', note = null, done_at = null, arrived_at = null where id = $1`, [backD.id]);
  r = await call('/api/office/move-day', 'POST', { ids: [backD.id], to: C }, owner);
  ok('a skipped visit is refused and told to be put back first', r.status === 400 && /^Skipped yards cannot move\./.test(r.d.error) && (await at(D)).status === 'skipped', { s: r.status, e: r.d.error });
  r = await call('/api/office/move-day', 'POST', { ids: [99999999], to: C }, owner);
  ok('a yard that is not there any more is refused in plain words', r.status === 400 && !/not started/.test(r.d.error), { s: r.status, e: r.d.error });

  // Put everything back for the tests below.
  await db.query('delete from public.messages where id > $1', [maxMsg]);
  await db.query('delete from public.stops where id > $1', [maxStop]);
  await db.query('delete from public.routes where id > $1 and not exists (select 1 from public.stops s where s.route_id = routes.id)', [maxRoute]);
  await db.query('update public.stops set status = $2, note = $3, reason = $4, on_way_at = $5, arrived_at = $6, done_at = $7, route_id = $8, position = $9, code = $10 where id = $1', [first.id, first.status, first.note, first.reason, first.on_way_at, first.arrived_at, first.done_at, first.route_id, first.position, first.code]);
  await db.query('update public.routes set status = $2, started_at = $3 where id = $1', [routeWas.id, routeWas.status, routeWas.started_at]);
  await db.query('update public.customers set service_day = $2, service_day2 = $3, stop_order = $4, updated_at = $5 where id = $1', [cid, custWas.service_day, custWas.service_day2, custWas.stop_order, custWas.updated_at]);
  mailBodies.length = mailsWas;
}

console.log('\nCancel takes them off future routes');
const evt2 = JSON.stringify({ type: 'customer.subscription.deleted', data: { object: { id: 'sub_1', customer: 'cus_1', status: 'canceled', metadata: { user_id: cid } } } });
const sig2 = crypto.createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(t + '.' + evt2).digest('hex');
await worker.fetch(new Request('https://arizonapetwaste.com/api/stripe-webhook', { method: 'POST', body: evt2, headers: { 'stripe-signature': 't=' + t + ',v1=' + sig2 } }), env, ctx);
const left = (await db.query(`select count(*)::int n from public.stops where customer_id = $1 and day > $2`, [cid, today])).rows[0].n;
ok('future stops removed after cancel', left === 0, left);

console.log('\nShort truck link loads the /t/ page');
let asked = null;
env.ASSETS = { fetch: async (req) => { asked = new URL(req.url).pathname; return new Response('truck page', { status: 200 }); } };
const pageRes = await worker.fetch(new Request('https://arizonapetwaste.com/t/' + samStop.code), env, ctx);
ok('/t/CODE serves /t/ with noindex', pageRes.status === 200 && asked === '/t/' && /noindex/.test(pageRes.headers.get('x-robots-tag') || ''), { status: pageRes.status, asked });

console.log('\nMy Yard visits');
users['cust_tok'] = { id: cid, email: 'sam@example.com' };
r = await call('/api/me/visits', 'GET', null, 'cust_tok');
ok('customer sees their visit with photo', r.d.visits.length === 1 && r.d.visits[0].photo, r.d);

console.log('\nA brake on guessing and floods');
{
  const hit = async (p, ip, body) => (await worker.fetch(new Request('https://arizonapetwaste.com' + p, { method: body ? 'POST' : 'GET', headers: { 'cf-connecting-ip': ip, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env, ctx)).status;
  const codes = []; for (let i = 0; i < 12; i++) codes.push(await hit('/api/staff/verify', '203.0.113.9', { email: 'x@example.com', token: '000000' }));
  ok('guessing sign in codes is cut off after 10 tries from one address', codes.slice(0, 10).every((x) => x !== 429) && codes[10] === 429 && codes[11] === 429, codes.join(','));
  ok('another address is not blocked by that', (await hit('/api/staff/verify', '203.0.113.10', { email: 'x@example.com', token: '000000' })) !== 429);
  const tr = []; for (let i = 0; i < 125; i++) tr.push(await hit('/api/track/ZZZZZ' + (i % 9), '203.0.113.11'));
  ok('guessing truck link codes is cut off after 120 a minute', tr[119] === 404 && tr[120] === 429, tr.slice(118, 122).join(','));
}

console.log('\nThe sign in lock, the size cap and the second lock on the tables (Nov 16, 2026)');
{
  const from = async (ip, p, body, token) => { const r = await worker.fetch(new Request('https://arizonapetwaste.com' + p, { method: 'POST', headers: Object.assign({ 'cf-connecting-ip': ip, 'content-type': 'application/json' }, token ? { authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body) }), env, ctx); let d = null; try { d = await r.json(); } catch (e) { } return { status: r.status, d }; };
  const mail = 'info@arizonapetwaste.com';
  await db.query('delete from public.auth_tries');
  codes[mail] = '123456';
  // Wrong codes for one staff email, each from a different visitor address, so the per address brake never trips.
  const tries = []; for (let i = 0; i < 5; i++) tries.push((await from('198.51.100.' + (10 + i), '/api/staff/verify', { email: mail, code: '00000' + i })).status);
  ok('five wrong codes for a staff email are each just refused', tries.every((x) => x === 400), tries.join(','));
  let x = await from('198.51.100.77', '/api/staff/verify', { email: mail, code: '123456' });
  ok('the sixth try is locked out, from a new address and even with the right code', x.status === 429 && /Too many wrong codes/.test(x.d.error), x);
  ok('the lock is kept in the database, one row for each try', (await db.query("select count(*)::int n from public.auth_tries where email = $1 and kind = 'try'", [mail])).rows[0].n === 6);
  x = await from('198.51.100.78', '/api/staff/verify', { email: 'maria@example.com', code: '000000' });
  ok('another staff email is not locked by that', x.status === 400, x.status);
  await db.query("update public.auth_tries set at = at - interval '16 minutes'");
  x = await from('198.51.100.79', '/api/staff/verify', { email: mail, code: '123456' });
  ok('after 15 minutes the right code works again', x.status === 200 && x.d.staff.role === 'owner', x.status);
  ok('a good sign in clears the count', (await db.query("select count(*)::int n from public.auth_tries where email = $1 and kind = 'try'", [mail])).rows[0].n === 0);
  codes['customer@example.com'] = '123456';
  x = await from('198.51.100.80', '/api/staff/verify', { email: 'customer@example.com', code: '123456' });
  ok('a customer still cannot get in, and no lock row is written for them', x.status === 403 && (await db.query("select count(*)::int n from public.auth_tries where email = 'customer@example.com'")).rows[0].n === 0, x.status);

  // A flood of "email me a code" for one staff email.
  await db.query('delete from public.auth_tries');
  const before = otpSent.filter((e) => e === mail).length, asks = [];
  for (let i = 0; i < 6; i++) asks.push((await from('198.51.100.' + (120 + i), '/api/staff/code', { email: mail })).d.message);
  ok('code emails for one staff email stop at 3 in 15 minutes', otpSent.filter((e) => e === mail).length - before === 3, otpSent.filter((e) => e === mail).length - before);
  ok('the answer stays the same, so the page never says who is on the team or who is locked', asks.every((m) => m === asks[0]));
  await db.query('delete from public.auth_tries');

  // Too much to send at once.
  const big = JSON.stringify({ name: 'x'.repeat(200000), phone: '6235550100', address: '1 Main St', zip: '85326' });
  let r2 = await worker.fetch(new Request('https://arizonapetwaste.com/api/waitlist', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': String(big.length), 'cf-connecting-ip': '198.51.100.90' }, body: big }), env, ctx);
  ok('a 200 KB form post is turned away by its stated size', r2.status === 413, r2.status);
  const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(big)); c.close(); } });
  const leads0 = (await db.query('select count(*)::int n from public.leads')).rows[0].n;
  r2 = await worker.fetch(new Request('https://arizonapetwaste.com/api/waitlist', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.91' }, body: stream, duplex: 'half' }), env, ctx);
  ok('with the size left off it is still not read: nothing is saved', r2.status === 400 && (await db.query('select count(*)::int n from public.leads')).rows[0].n === leads0, r2.status);
  const tiny = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(2500000, 7)]).toString('base64');
  r2 = await call('/api/crew/photo', 'POST', { stopId: 999999, image: tiny }, owner);
  ok('a real size gate photo (2.5 MB) still gets past the size cap', r2.status === 404, r2.status);

  // Staff sign in by emailed code only. A session that came from a password is never staff.
  const jwt = (claims) => 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify(claims)).toString('base64url') + '.sig';
  const pw = jwt({ sub: users[owner].id, amr: [{ method: 'password', timestamp: 1 }] }), otp = jwt({ sub: users[owner].id, amr: [{ method: 'otp', timestamp: 1 }, { method: 'token_refresh', timestamp: 2 }] });
  users[pw] = users[owner]; users[otp] = users[owner];
  ok('a password session for the owner\'s email is refused', (await call('/api/office/day', 'GET', null, pw)).status === 401);
  users[jwt({ sub: cid, amr: [{ method: 'password' }] })] = { id: cid, email: 'sam@example.com' };
  ok('a password session is refused on My Yard too', (await call('/api/me', 'GET', null, jwt({ sub: cid, amr: [{ method: 'password' }] }))).status === 401);
  ok('an emailed code session, refreshed, is let in', (await call('/api/office/day', 'GET', null, otp)).status === 200);
  delete users[pw]; delete users[otp];

  // The second lock: table rights.
  const grants = (await db.query("select table_name, privilege_type from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated') order by 1, 2")).rows;
  ok('the public keys hold one table right in all: signed in customers may read customers (their own row, by policy)', grants.length === 1 && grants[0].table_name === 'customers' && grants[0].privilege_type === 'SELECT', grants);
  const open = (await db.query("select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity")).rows;
  ok('every table has row level security on', open.length === 0, open);
  await db.query('create table public.zz_new_table (id int)');
  const fresh = (await db.query("select count(*)::int n from information_schema.role_table_grants where table_schema = 'public' and table_name = 'zz_new_table' and grantee in ('anon', 'authenticated')")).rows[0].n;
  await db.query('drop table public.zz_new_table');
  ok('a table added later starts closed to the public keys', fresh === 0, fresh);
  // Before the patch is run on the live database the table is not there. Sign in must still work, with a lock kept in memory.
  await db.query('alter table public.auth_tries rename to auth_tries_off');
  const quiet = console.log; console.log = () => {}; // the stand in prints each refused read, and there are a few here
  const off = []; for (let i = 0; i < 6; i++) off.push((await from('198.51.100.' + (140 + i), '/api/staff/verify', { email: 'maria@example.com', code: '00000' + i })).status);
  codes[mail] = '123456';
  const stillIn = await from('198.51.100.150', '/api/staff/verify', { email: mail, code: '123456' });
  const hOff = await call('/api/office/health', 'GET', null, owner);
  console.log = quiet;
  await db.query('alter table public.auth_tries_off rename to auth_tries');
  ok('with the lock table missing, wrong codes are still cut off after five', off.slice(0, 5).every((x) => x === 400) && off[5] === 429, off.join(','));
  ok('with the lock table missing, staff can still sign in', stillIn.status === 200, stillIn.status);
  ok('and the Health tab says the lock is off', hOff.d.checks.signLock === false, hOff.d.checks);
  const patch = fs.readFileSync(path.join(ROOT, 'supabase/patch-2026-11-16.sql'), 'utf8');
  await db.query(patch); await db.query(patch);
  ok('the patch file runs clean, twice, and leaves the same single table right', (await db.query("select count(*)::int n from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated')")).rows[0].n === 1);
  const hl = await call('/api/office/health', 'GET', null, owner);
  ok('the Health tab says the sign in lock is on', hl.d.checks.signLock === true && hl.d.checks.botCheck === false, hl.d.checks);
}


console.log('\nNov 18, 2026: an owner who scoops, how fast a lead was reached, a Health list that clears, Money in plain lists');
{
  let t = await call('/api/office/team', 'GET', null, owner);
  const boss = t.d.team.find((x) => x.email === 'info@arizonapetwaste.com');
  ok('the Team list says who runs a route and who has signed in, and holds no sign in id', boss && boss.scoops === false && boss.signedIn === true && t.d.team.find((x) => x.email === 'maria@example.com').scoops === true && !('user_id' in boss), boss);
  t = await call('/api/office/team', 'POST', { name: 'Juan Test', email: 'juan@example.com', phone: '442-555-0190', role: 'owner', scoops: true }, owner);
  const juan = t.d.team.find((x) => x.email === 'juan@example.com');
  ok('an owner can be added who also runs a route', t.status === 200 && juan && juan.role === 'owner' && juan.scoops === true && juan.signedIn === false && juan.phone === '4425550190', juan);
  t = await call('/api/office/team', 'POST', { name: 'Short Phone', email: 'short@example.com', phone: '555-0190', role: 'office' }, owner);
  ok('a mobile number that is not 10 digits is refused', t.status === 400 && /10 digit/.test(t.d.error), t.d);
  t = await call('/api/office/team', 'POST', { id: juan.id, name: 'Juan G Test', phone: '(442) 555-0191' }, owner);
  ok('name and mobile can be changed', t.d.team.find((x) => x.id === juan.id).name === 'Juan G Test' && t.d.team.find((x) => x.id === juan.id).phone === '4425550191');
  // With no scooper on the team, the yards go to the owner who runs a route, not to the first owner on the list.
  const off = (await db.query(`update public.staff set active = false where role = 'scooper' and active returning id`)).rows.map((x) => x.id);
  let w = await call('/api/office/week', 'POST', { mode: 'all', apply: false }, owner);
  ok('the week plan gives the yards to the owner who scoops', w.status === 200 && w.d.slots.length > 0 && w.d.slots.every((x) => x.staffId === juan.id), w.d.slots && w.d.slots.map((x) => x.name));
  t = await call('/api/office/team', 'POST', { id: juan.id, scoops: false }, owner);
  w = await call('/api/office/week', 'POST', { mode: 'all', apply: false }, owner);
  ok('taken off routes, the plan falls back to the first person on the team', t.d.team.find((x) => x.id === juan.id).scoops === false && w.d.slots.every((x) => x.staffId === boss.id), w.d.slots && w.d.slots.map((x) => x.name));
  await db.query(`update public.staff set active = true where id = any($1)`, [off]);
  await db.query(`update public.staff set active = false where id = $1`, [juan.id]);

  // Leads: the time we first reached them is kept once.
  let l = await call('/api/office/lead', 'POST', { kind: 'phone', name: 'Fast Lead', phone: '6235550177' }, owner);
  const lead = l.d.leads.find((x) => x.name === 'Fast Lead');
  ok('a new lead has the time it came in and no reach time yet', lead && lead.created_at && lead.contacted_at == null, lead);
  l = await call('/api/office/lead', 'POST', { id: lead.id, notes: 'Left a voicemail' }, owner);
  ok('a note alone does not stop the clock', l.d.leads.find((x) => x.id === lead.id).contacted_at == null);
  l = await call('/api/office/lead', 'POST', { id: lead.id, status: 'contacted' }, owner);
  const at1 = l.d.leads.find((x) => x.id === lead.id).contacted_at;
  ok('moving off New saves the time we reached them', !!at1 && Date.parse(at1) >= Date.parse(lead.created_at), at1);
  await new Promise((res) => setTimeout(res, 30));
  l = await call('/api/office/lead', 'POST', { id: lead.id, status: 'won' }, owner);
  ok('a later status never moves that time', l.d.leads.find((x) => x.id === lead.id).contacted_at === at1 && l.d.leads.find((x) => x.id === lead.id).status === 'won');

  // Health: Clear the list hides what came before and deletes nothing.
  await db.query(`insert into public.errors (source, path, message) values ('server', '/api/checkout', 'Old trouble')`);
  let hh = await call('/api/office/health', 'GET', null, owner);
  const before = (await db.query('select count(*)::int n from public.errors')).rows[0].n;
  ok('the Health list shows the trouble', hh.d.errors.some((e) => e.message === 'Old trouble'));
  hh = await call('/api/office/health/clear', 'POST', {}, mt);
  ok('a scooper cannot clear the list', hh.status === 403);
  hh = await call('/api/office/health/clear', 'POST', {}, owner);
  ok('Clear the list empties the screen and deletes nothing', hh.status === 200 && hh.d.errors.length === 0 && !!hh.d.cleared && (await db.query('select count(*)::int n from public.errors')).rows[0].n === before, { shown: hh.d.errors.length, rows: before });
  await db.query(`insert into public.errors (source, path, message) values ('server', '/api/checkout', 'New trouble')`);
  hh = await call('/api/office/health', 'GET', null, owner);
  ok('new trouble after the clear still shows', hh.d.errors.length === 1 && hh.d.errors[0].message === 'New trouble', hh.d.errors);
  const st2 = await call('/api/office/settings', 'GET', null, owner);
  ok('the clear time does not disturb the planner settings', st2.status === 200 && st2.d.cap >= 5, st2.d);

  // Money: names behind the numbers.
  const mm = await call('/api/office/money', 'GET', null, owner);
  ok('Money lists who is in a free month and who stopped at the card step', Array.isArray(mm.d.freeMonth.list) && mm.d.freeMonth.list.length === mm.d.freeMonth.count && Array.isArray(mm.d.startedList) && mm.d.startedList.length === mm.d.started, mm.d);
  // When a bill is not paid (Joe, Dec 21, 2026): the owner sends the emails to themselves, and only then can turn it on.
  const late = (b, who) => call('/api/office/late', 'POST', b, who || owner), hadKey = env.RESEND_API_KEY;
  ok('the day 3, 7 and 14 steps start switched off', mm.d.late.on === false && mm.d.late.testedAt === null, mm.d.late);
  ok('they cannot be turned on before the owner has seen the emails', (await late({ on: true })).status === 409);
  ok('a scooper cannot touch the switch', (await late({ on: true }, mt)).status === 403 && (await late({ test: true }, mt)).status === 403);
  env.RESEND_API_KEY = 're_test'; const had = mailBodies.length;
  const lt = await late({ test: true }), mine = mailBodies.slice(had).map((x) => JSON.parse(x));
  ok('"Send the emails to me" sends every one of them to the owner and nobody else', lt.status === 200 && !!lt.d.testedAt && mine.length === 5 && new Set(mine.map((m) => m.to.join())).size === 1 && mine.every((m) => /^Test: /.test(m.subject)) && !(await db.query("select 1 from messages where kind = 'card_failed'")).rows.length, mine.map((m) => [m.to, m.subject]));
  ok('then they can be turned on and off, and the Money screen says which', (await late({ on: true })).d.on === true && (await call('/api/office/money', 'GET', null, owner)).d.late.on === true && (await late({ on: false })).d.on === false && (await late({})).status === 400);
  env.RESEND_API_KEY = hadKey;
}


/* ---------- texts that send on their own (Twilio), November 21, 2026 ---------- */
console.log('\nTexts send on their own');
if (OLD) console.log('  skipped: this run is the database before the patch');
else {
  Object.assign(env, { TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'twilio_token_test', TWILIO_MESSAGING_SERVICE_SID: 'MGtest', RESEND_API_KEY: 're_test', CRON_SECRET: 'cron-secret-for-tests-1234', SMS_HOURS: '0-24', ONE_TEXT: 'off' }); // ONE_TEXT off: these checks are about the day text itself. The one text rule has its own checks at the end.
  const settle = async () => { while (waits.length) await Promise.all(waits.splice(0)); };
  const mailsTo = (to) => mailBodies.map((b) => { try { return JSON.parse(b); } catch (e) { return null; } }).flat().filter((m) => m && [].concat(m.to).includes(to));
  // Texts only. Since Nov 30, 2026 the schedule emails are written to messages too (channel email, logMail).
  const msgs = async (cidX, all) => (await db.query("select * from public.messages where customer_id = $1" + (all ? '' : " and channel = 'sms'") + " order by id", [cidX])).rows;
  const twSign = (url, params) => crypto.createHmac('sha1', env.TWILIO_AUTH_TOKEN).update(url + Object.keys(params).sort().map((k) => k + params[k]).join('')).digest('base64');
  const tw = async (pathname, params, sig) => {
    const url = 'https://arizonapetwaste.com' + pathname;
    const res = await worker.fetch(new Request(url, { method: 'POST', body: new URLSearchParams(params).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': sig === undefined ? twSign(url, params) : sig } }), env, ctx);
    return { status: res.status, text: await res.text() };
  };
  const DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const sRealId = (d) => d.stops.find((x) => x.customer.name === 'Dana Real').id;
  const tomorrow = new Date(Date.parse(today + 'T19:00:00Z') + 864e5).toISOString().slice(0, 10), wd2 = (wd + 1) % 7, otherDay = (wd + 3) % 7;
  r = await call('/api/office/team', 'POST', { name: 'Tess Truck', email: 'tess@example.com', phone: '623-555-0190', role: 'scooper' }, owner);
  const tess = r.d.team.find((t) => t.email === 'tess@example.com');
  const mk = async (email, name, phone, texts, extra) => {
    const id = await authUser(email);
    await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit, lat, lng, scooper_id) values ($1,$2,$3,$4,'1 Test Way','85338','goodyear','week',2,'trialing',$5,33.44,-112.36,$6)`, [id, email, name, phone, texts, tess.id]);
    if (extra != null) await db.query(`update public.customers set service_day = $1, service_time = '09:00' where id = $2`, [extra, id]);
    return id;
  };
  const joe = await mk('joe-test@example.com', 'Lopez, Joseph', '6235550201', true);
  const real = await mk('real@example.com', 'Dana Real', '6235550202', true);
  const quiet = await mk('quiet@example.com', 'NO TEXTS', '6235550203', false);

  // Test mode: only the listed number hears anything new.
  env.SMS_TEST_ALLOWLIST = '(623) 555-0201';
  let m0 = mailBodies.length, t0 = TW.sent.length;
  // The core rule (Joe, Nov 21, 2026): a day AND a time. Nothing goes out until both are set.
  r = await call('/api/office/customer', 'POST', { id: joe, service_day: wd2 }, owner);
  ok('a day with no time tells nobody, even the test customer: the card says to pick a time', r.status === 200 && r.d.told && r.d.told.needTime === true && TW.sent.length === t0 && mailsTo('joe-test@example.com').length === 0 && (await msgs(joe)).length === 0 && r.d.timesOn === true, r.d.told);
  r = await call('/api/office/customer', 'POST', { id: joe, service_time: '25:99' }, owner);
  ok('a time that is not a time is refused', r.status === 400, r.d);
  r = await call('/api/office/day?date=' + today, 'GET', null, owner);
  ok('a booked house with a day and no time is on the "no day and time yet" list', r.d.timesOn === true && r.d.needDay.some((x) => x.id === joe && x.service_day === wd2) && r.d.needDay.some((x) => x.id === real && x.service_day === null), r.d.needDay.length);
  r = await call('/api/office/customer', 'POST', { id: real, service_day: wd2, service_time: '11:00' }, owner);
  ok('test mode: a day and time set for a customer who is not on the test list tells nobody (no text, no email, nothing waiting)', r.status === 200 && r.d.told && r.d.told.test === true && TW.sent.length === t0 && mailsTo('real@example.com').length === 0 && (await msgs(real)).length === 0, r.d.told);
  r = await call('/api/office/customer', 'POST', { id: joe, service_time: '10:30' }, owner);
  const dayTxt = TW.sent[TW.sent.length - 1] || {};
  ok('test mode: setting the time is what sends the test customer the day and time text, through the Messaging Service', TW.sent.length === t0 + 1 && dayTxt.to === '+16235550201' && dayTxt.service === 'MGtest' && dayTxt.account === 'ACtest' && dayTxt.callback === 'https://arizonapetwaste.com/api/twilio/status'
    && new RegExp('^Arizona Pet Waste: Your service day is ' + DAYN[wd2] + ', 8 AM to 12 PM\\. Your next visit is ' + DAYN[wd2] + ', [A-Z][a-z]{2} \\d{1,2}\\. We text you the night before each visit\\. Reply STOP to opt out\\.$').test(dayTxt.body), dayTxt);
  ok('the Twilio call is signed in with the account id and token, and the token is nowhere in the text', dayTxt.auth === 'Basic ' + Buffer.from('ACtest:twilio_token_test').toString('base64') && !/twilio_token_test/.test(JSON.stringify([dayTxt.body, dayTxt.callback])));
  const joeMail = mailsTo('joe-test@example.com');
  ok('and the "your day is set" email, which says Hi Joseph for a name typed "Lopez, Joseph"', joeMail.length === 1 && joeMail[0].subject === 'Your service day is ' + DAYN[wd2] + ', 8 AM to 12 PM' && /^Hi Joseph,\n\nYour service day is \w+, 8 AM to 12 PM\. Your next visit is /.test(joeMail[0].text) && /We cannot promise the exact minute/.test(joeMail[0].text) && /a link to watch our truck/.test(joeMail[0].text) && !/10:30/.test(joeMail[0].subject + joeMail[0].text), joeMail.map((x) => x.subject));
  ok('the office is told who was told, and what', r.d.told && r.d.told.mailed === true && r.d.told.text === 'sent' && r.d.told.say === DAYN[wd2] + ', 8 AM to 12 PM', r.d.told);
  let rows = await msgs(joe);
  ok('the text is in the log as sent, with Twilio\'s id', rows.length === 1 && rows[0].kind === 'day_set' && rows[0].status === 'sent' && rows[0].provider_id === dayTxt.sid && rows[0].sent_at, rows.map((x) => [x.kind, x.status]));
  r = await call('/api/office/customer', 'POST', { id: joe, service_day: wd2, service_time: '10:30', gate_code: '1234' }, owner);
  ok('saving the card again with the same day and time sends nothing', TW.sent.length === t0 + 1 && mailsTo('joe-test@example.com').length === 1 && !r.d.told);

  // Delivery news from Twilio.
  let w = await tw('/api/twilio/status', { MessageSid: dayTxt.sid, MessageStatus: 'delivered' }, 'bm90IGEgcmVhbCBzaWduYXR1cmU=');
  ok('a "delivered" that Twilio did not sign is refused', w.status === 403 && (await msgs(joe))[0].status === 'sent', w);
  w = await tw('/api/twilio/status', { MessageSid: dayTxt.sid, MessageStatus: 'delivered', To: '+16235550201' });
  rows = await msgs(joe);
  ok('a signed "delivered" marks the text delivered', w.status === 200 && rows[0].status === 'delivered' && rows[0].delivered_at, [w.status, rows[0].status]);

  // The office changes the day: a "new service day" text and email.
  r = await call('/api/office/customer', 'POST', { id: joe, service_day: otherDay }, owner);
  ok('a changed day sends "Your new service day" by text and email', /Your new service day is /.test((TW.sent[TW.sent.length - 1] || {}).body) && mailsTo('joe-test@example.com').some((x) => /^Your new service day is /.test(x.subject)));
  await call('/api/office/customer', 'POST', { id: joe, service_day: wd2 }, owner);
  // The office changes only the time: that is a change too.
  let tA = TW.sent.length, mA = mailsTo('joe-test@example.com').length;
  r = await call('/api/office/customer', 'POST', { id: joe, service_time: '14:00' }, owner);
  ok('a changed time sends the new day and time by text and email', TW.sent.length === tA + 1 && TW.sent[tA].body.startsWith('Arizona Pet Waste: Your new service day is ' + DAYN[wd2] + ', 1 PM to 4 PM.') && mailsTo('joe-test@example.com').length === mA + 1 && r.d.customer.service_time === '14:00', TW.sent.slice(tA));
  tA = TW.sent.length; mA = mailsTo('joe-test@example.com').length;
  r = await call('/api/office/customer', 'POST', { id: joe, tell: true }, owner);
  ok('"Send their day and time again" sends the same schedule once more and saves nothing', r.status === 200 && TW.sent.length === tA + 1 && /^Arizona Pet Waste: Your service day is \w+, 1 PM to 4 PM\./.test(TW.sent[tA].body) && mailsTo('joe-test@example.com').length === mA + 1, TW.sent.slice(tA));
  await call('/api/office/customer', 'POST', { id: joe, service_time: '10:30' }, owner);

  // Test mode off: everyone who said yes to texts.
  delete env.SMS_TEST_ALLOWLIST;
  t0 = TW.sent.length;
  r = await call('/api/office/customer', 'POST', { id: real, service_day: otherDay }, owner);
  ok('with test mode off a real customer gets the day text and email', TW.sent.length === t0 + 1 && TW.sent[t0].to === '+16235550202' && mailsTo('real@example.com').length === 1 && r.d.told.text === 'sent');
  r = await call('/api/office/customer', 'POST', { id: quiet, service_day: wd2, service_time: '12:00' }, owner);
  ok('a customer who said no to texts gets the email only, greeted "Hi No" from "NO TEXTS"', TW.sent.length === t0 + 1 && mailsTo('quiet@example.com').length === 1 && /^Hi No,/.test(mailsTo('quiet@example.com')[0].text) && r.d.told.mailed && r.d.told.text === 'none', r.d.told);
  await call('/api/office/customer', 'POST', { id: real, service_day: wd2 }, owner);

  // A customer texts us.
  await settle(); m0 = mailBodies.length;
  w = await tw('/api/twilio/inbound', { From: '+16235550202', Body: 'Stop', MessageSid: 'SMin1' }, 'AAAA');
  ok('an unsigned STOP is refused', w.status === 403 && (await db.query('select texts_visit from public.customers where id = $1', [real])).rows[0].texts_visit === true);
  await db.query(`insert into public.messages (customer_id, kind, channel, to_addr, body) values ($1, 'day_set', 'sms', '6235550202', 'waiting text')`, [real]);
  w = await tw('/api/twilio/inbound', { From: '+16235550202', Body: ' Stop ', MessageSid: 'SMin1' });
  await settle();
  let cr = (await db.query('select texts_visit, texts_stopped_at from public.customers where id = $1', [real])).rows[0];
  ok('a signed STOP turns visit texts off, drops what was waiting, and we send no reply of our own (Twilio answers STOP)', w.status === 200 && /<Response><\/Response>/.test(w.text) && cr.texts_visit === false && cr.texts_stopped_at
    && (await msgs(real)).filter((x) => x.body === 'waiting text')[0].status === 'skipped', cr);
  ok('the office gets an email about the STOP, and it is written to the consent log', mailsTo('info@arizonapetwaste.com').some((x) => x.subject === 'Texts stopped: Dana Real')
    && (await db.query(`select granted from public.consent_log where phone = '6235550202' order by id desc limit 1`)).rows[0].granted === false);
  t0 = TW.sent.length;
  r = await call('/api/office/customer', 'POST', { id: real, service_day: otherDay }, owner);
  ok('after STOP a day change sends the email and no text', TW.sent.length === t0 && r.d.told.mailed === true && r.d.told.text === 'none', r.d.told);
  const sentRow = (await msgs(real)).find((x) => x.status === 'sent' || x.status === 'delivered');
  r = await call('/api/office/text/send', 'POST', { id: sentRow.id }, owner);
  ok('"Resend text" is refused for a customer who said STOP', r.status === 400 && /said no to texts/.test(r.d.error) && TW.sent.length === t0, r.d);
  w = await tw('/api/twilio/inbound', { From: '+16235550202', Body: 'START', MessageSid: 'SMin2' });
  cr = (await db.query('select texts_visit, texts_stopped_at from public.customers where id = $1', [real])).rows[0];
  ok('START turns texts back on for someone who had stopped', cr.texts_visit === true && cr.texts_stopped_at === null, cr);
  w = await tw('/api/twilio/inbound', { From: '+16235550203', Body: 'start', MessageSid: 'SMin3' });
  ok('START from someone who never agreed to texts turns nothing on', (await db.query('select texts_visit from public.customers where id = $1', [quiet])).rows[0].texts_visit === false);
  await settle(); m0 = mailBodies.length;
  w = await tw('/api/twilio/inbound', { From: '+16235550201', Body: 'You missed a pile by the shed', MessageSid: 'SMin4' });
  w = await tw('/api/twilio/inbound', { From: '+16235550201', Body: 'You missed a pile by the shed', MessageSid: 'SMin4' });
  await settle();
  const got = (await msgs(joe)).filter((x) => x.kind === 'reply');
  ok('a real reply is saved once and emailed to the office once, even when Twilio calls twice', got.length === 1 && got[0].status === 'received' && got[0].body === 'You missed a pile by the shed'
    && mailsTo('info@arizonapetwaste.com').filter((x) => /^Text from Lopez, Joseph: You missed a pile/.test(x.subject)).length === 1, got.length);

  // Resend from the customer card.
  t0 = TW.sent.length;
  const first1 = (await msgs(joe))[0];
  r = await call('/api/office/text/send', 'POST', { id: first1.id }, owner);
  ok('"Resend text" sends a new copy and keeps the first in the log', r.status === 200 && TW.sent.length === t0 + 1 && TW.sent[t0].body === first1.body && (await msgs(joe)).filter((x) => x.body === first1.body).length === 2, r.d);
  r = await call('/api/office/text/send', 'POST', { id: first1.id }, mt);
  ok('a scooper cannot resend texts', r.status === 403);
  env.SMS_TEST_ALLOWLIST = '6235559999';
  r = await call('/api/office/text/send', 'POST', { id: first1.id }, owner);
  ok('test mode also holds "Resend text": a number that is not on the list gets nothing', r.status === 409 && TW.sent.length === t0 + 1, r.d);
  delete env.SMS_TEST_ALLOWLIST;

  // Welcome email again, and My Yard status.
  await db.query(`update public.customers set name = 'Besserer Dan' where id = $1`, [joe]);
  r = await call('/api/office/customer?id=' + joe, 'GET', null, owner);
  ok('My Yard status: invited, not signed in yet', r.d.yard && r.d.yard.invited === true && r.d.yard.lastSeenAt === null && r.d.yard.resent === false, r.d.yard);
  r = await call('/api/office/customer', 'POST', { id: joe, name: 'Dan Besserer' }, owner);
  ok('the office can fix a name typed last name first', r.status === 200 && r.d.customer.name === 'Dan Besserer' && !r.d.told);
  m0 = mailsTo('joe-test@example.com').length;
  r = await call('/api/office/customer/welcome', 'POST', { id: joe }, owner);
  const wel = mailsTo('joe-test@example.com').slice(m0);
  ok('"Resend welcome email" sends it with a fresh My Yard link, says Hi Dan and what happens next', r.status === 200 && wel.length === 1 && wel[0].subject === 'You are booked with Arizona Pet Waste' && /^Hi Dan,/.test(wel[0].text)
    && /You are booked with Arizona Pet Waste\. Thank you\.\n\nWe will reach out with your start date\. If you booked over the weekend, you will hear from us on Monday\./.test(wel[0].text)
    && /What happens next:\n1\. We send your start date, with your service day and time, by text and email\.\n2\. The night before each visit, we text you a reminder\.\n3\. On visit day, we text you when we are on the way\./.test(wel[0].text)
    && /https:\/\/arizonapetwaste\.com\/account\/\?k=[0-9a-f-]{36}\.\d{10}\./.test(wel[0].text), wel.map((x) => x.text.slice(0, 300)));
  TW.seen[joe] = '2026-11-21T20:15:00Z';
  r = await call('/api/office/customer?id=' + joe, 'GET', null, owner);
  ok('My Yard status: invited again, and the last sign in shows', r.d.yard.resent === true && r.d.yard.lastSeenAt === '2026-11-21T20:15:00Z' && r.d.texts.some((x) => x.kind === 'welcome' && x.channel === 'email' && x.status === 'sent'), r.d.yard);
  r = await call('/api/office/customer/welcome', 'POST', { id: joe }, mt);
  ok('a scooper cannot resend the welcome email', r.status === 403);
  env.SMS_TEST_ALLOWLIST = '6235559999'; m0 = mailsTo('joe-test@example.com').length;
  r = await call('/api/office/customer/welcome', 'POST', { id: joe }, owner);
  ok('test mode holds "Resend welcome email" too: a customer who is not on the test list gets no email', r.status === 409 && /Test mode is on/.test(r.d.error) && mailsTo('joe-test@example.com').length === m0, r.d);
  env.SMS_TEST_ALLOWLIST = '+16235550201';
  r = await call('/api/office/customer/welcome', 'POST', { id: joe }, owner);
  ok('and a customer on the test list still gets it (the list may be written +1623...)', r.status === 200 && mailsTo('joe-test@example.com').length === m0 + 1);
  delete env.SMS_TEST_ALLOWLIST;

  // The night before run.
  await db.query('update public.customers set service_day = $1, stop_order = null where id = any($2)', [wd2, [joe, real, quiet]]);
  await db.query(`update public.customers set service_time = '10:30' where id = $1`, [joe]);
  await db.query(`update public.customers set service_time = '09:15' where id = $1`, [real]);
  await db.query(`update public.customers set service_time = '12:00' where id = $1`, [quiet]);
  await db.query('delete from public.stops where day = $1 and customer_id = any($2)', [tomorrow, [joe, real, quiet]]);
  // A booked house whose time the office has not set yet: it is on the route and gets no text.
  const noTime = await mk('notime@example.com', 'Nia Notime', '6235550206', true);
  await db.query('update public.customers set service_day = $1 where id = $2', [wd2, noTime]);
  r = await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': 'wrong-secret-wrong-secret' });
  ok('the evening run needs the right secret', r.status === 401);
  await db.query(`update public.messages set status = 'skipped' where status = 'queued'`); // texts the older tests left waiting
  env.SMS_BATCH = '1'; t0 = TW.sent.length;
  r = await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
  ok('the evening run builds tomorrow, writes a text for each customer with texts on and a time set, and sends them a few at a time', r.status === 200 && r.d.day === tomorrow && r.d.stops === 4 && r.d.timed === 3 && r.d.queued === 2 && r.d.sent === 1 && r.d.left === 1, r.d);
  r = await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
  ok('the next call sends the rest and writes no second text', r.d.queued === 0 && r.d.sent === 1 && r.d.left === 0 && TW.sent.length === t0 + 2, r.d);
  r = await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
  ok('running it again sends nothing', r.d.sent === 0 && TW.sent.length === t0 + 2, r.d);
  delete env.SMS_BATCH;
  const night = TW.sent.slice(t0);
  const codeOf = async (id) => (await db.query('select code from public.stops where customer_id = $1 and day = $2', [id, tomorrow])).rows[0].code;
  const nJoe = night.find((x) => x.to === '+16235550201'), nReal = night.find((x) => x.to === '+16235550202');
  ok('the night before text says the day and the slot the set time falls in, never the clock time, and has the truck link for that visit', !!nJoe && !!nReal
    && nJoe.body === 'Arizona Pet Waste: We will be there tomorrow (' + DAYN[wd2] + ') between 8 AM and 12 PM. We text you when we are on our way. Please unlock the gate and keep your dogs inside. Watch the truck on the way: arizonapetwaste.com/t/' + await codeOf(joe) + ' Reply STOP to opt out.'
    && nReal.body.includes('between 8 AM and 12 PM') && !/9:15/.test(nReal.body) && nReal.body.includes('/t/' + await codeOf(real)), night.map((x) => x.body));
  ok('a house with a day and no time gets no night before text', !night.some((x) => x.to === '+16235550206') && (await msgs(noTime)).length === 0);
  const posOf = async (id) => (await db.query('select position from public.stops where customer_id = $1 and day = $2', [id, tomorrow])).rows[0].position;
  ok('the route runs by slot: the two morning houses, then the 12:00 house, then the house with no time', Math.max(await posOf(real), await posOf(joe)) < (await posOf(quiet)) && (await posOf(quiet)) < (await posOf(noTime)), [await posOf(real), await posOf(joe), await posOf(quiet), await posOf(noTime)]);
  r = await call('/api/office/day?date=' + tomorrow, 'GET', null, owner);
  const sJoe = r.d.stops.find((x) => x.customer.id === joe), sNo = r.d.stops.find((x) => x.customer.id === noTime);
  ok('the Schedule shows each visit\'s time', r.d.times[sJoe.id] === '10:30' && r.d.times[sNo.id] === null, r.d.times);

  // The owner sends one customer the night before text now, to test without waiting for the evening run.
  t0 = TW.sent.length;
  r = await call('/api/office/customer/night', 'POST', { id: joe }, mt);
  ok('a scooper cannot send the night before text by hand', r.status === 403 && TW.sent.length === t0);
  env.SMS_TEST_ALLOWLIST = '6235559999';
  r = await call('/api/office/customer/night', 'POST', { id: joe }, owner);
  ok('in test mode it is refused for a customer who is not on the test list', r.status === 409 && TW.sent.length === t0, r.d);
  r = await call('/api/office/customer/night', 'POST', { id: noTime }, owner);
  env.SMS_TEST_ALLOWLIST = '6235550201';
  ok('it needs a day and a time', r.status === 400 && /day and time/.test(r.d.error), r.d);
  env.SMS_HOURS = '0-0';
  r = await call('/api/office/customer/night', 'POST', { id: joe }, owner);
  env.SMS_HOURS = '0-24';
  ok('late at night even the owner cannot send the night before text by hand (Joe, Nov 24, 2026)', r.status === 409 && /only go out from/.test(r.d.error) && TW.sent.length === t0 && !(await msgs(joe)).some((x) => x.kind === 'night_before' && x.status === 'queued' && x.sent_by), r.d);
  r = await call('/api/office/customer/night', 'POST', { id: joe }, owner);
  ok('the owner sends the night before text for one customer, right now, inside the text hours', r.status === 200 && r.d.night.state === 'sent' && r.d.night.day === tomorrow && r.d.night.linkOpens === true && TW.sent.length === t0 + 1 && TW.sent[t0].to === '+16235550201'
    && TW.sent[t0].body === nJoe.body, r.d.night);
  r = await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
  ok('the evening run does not send that visit another one', r.d.queued === 0 && TW.sent.length === t0 + 1, r.d);
  delete env.SMS_TEST_ALLOWLIST;

  // A one time change in the Field App: this visit gets another time, and the customer hears it.
  t0 = TW.sent.length; m0 = mailsTo('joe-test@example.com').length;
  r = await call('/api/office/stop', 'POST', { id: sJoe.id, action: 'time', time: '15:00' }, owner);
  const chg = TW.sent[t0] || {};
  ok('a new time for one visit texts and emails the customer that visit\'s day and time', r.status === 200 && r.d.times[sJoe.id] === '15:00' && TW.sent.length === t0 + 1 && chg.to === '+16235550201'
    && new RegExp('^Arizona Pet Waste: Your visit is now ' + DAYN[wd2] + ', [A-Z][a-z]{2} \\d{1,2}, between 1 PM and 4 PM\\. This change is for that visit only\\. Reply STOP to opt out\\.$').test(chg.body)
    && mailsTo('joe-test@example.com').slice(m0).some((x) => /^Your visit is now .*, 1 PM to 4 PM$/.test(x.subject)), chg);
  ok('the usual time did not change, and the route went back into time order', (await db.query('select service_time from public.customers where id = $1', [joe])).rows[0].service_time === '10:30' && (await posOf(joe)) > (await posOf(quiet)), [await posOf(joe), await posOf(quiet)]);
  r = await call('/api/office/stop', 'POST', { id: sJoe.id, action: 'time', time: '15:00' }, owner);
  ok('saving the same time again tells nobody', TW.sent.length === t0 + 1);
  // A night before text that has not gone out yet gets the new time.
  await db.query(`update public.messages set status = 'queued', sent_at = null where stop_id = $1 and kind = 'night_before' and channel = 'sms'`, [sRealId(r.d)]);
  env.SMS_HOURS = '0-0';
  r = await call('/api/office/stop', 'POST', { id: sRealId(r.d), action: 'time', time: '13:30' }, owner);
  env.SMS_HOURS = '0-24';
  const qRows = (await msgs(real)).filter((x) => x.status === 'queued');
  ok('a waiting night before text gets the new time, and at night the change text waits too', qRows.filter((x) => x.kind === 'night_before').length === 1 && qRows.filter((x) => x.kind === 'night_before').every((x) => /between 1 PM and 4 PM/.test(x.body)) && qRows.some((x) => x.kind === 'visit_change'), qRows.map((x) => [x.kind, x.status, x.body.slice(20, 70)]));
  await db.query(`update public.messages set status = 'skipped' where customer_id = $1 and status = 'queued'`, [real]);
  r = await call('/api/office/stop', 'POST', { id: sJoe.id, action: 'time', time: '' }, owner);
  ok('clearing the one time change puts the visit back on the usual time and says so', r.d.times[sJoe.id] === '10:30' && /between 8 AM and 12 PM\. This change/.test((TW.sent[TW.sent.length - 1] || {}).body), TW.sent.slice(-1));
  r = await call('/api/office/stop', 'POST', { id: sJoe.id, action: 'time', time: '09:00' }, mt);
  ok('a scooper cannot change a visit\'s time', r.status === 403);
  r = await call('/api/track/' + await codeOf(joe), 'GET');
  ok('that link opens the night before', r.status === 200 && r.d.status === 'scheduled' && !r.d.expired, r.d);
  r = await call('/api/office/health', 'GET', null, owner);
  ok('Health shows texts are on and when the evening run last called in', r.d.checks.texts === true && r.d.textsTest === null && !!r.d.nightRanAt && r.d.timesOn === true, { texts: r.d.checks.texts, ran: r.d.nightRanAt });

  // Quiet hours: a day text set late at night waits, and the evening run sends it.
  env.SMS_HOURS = '0-0'; t0 = TW.sent.length;
  r = await call('/api/office/customer', 'POST', { id: joe, service_day: otherDay }, owner);
  ok('outside the text hours a day text waits in the Texts tab', TW.sent.length === t0 && r.d.told.text === 'queued', r.d.told);
  env.SMS_HOURS = '0-24';
  await call('/api/office/customer', 'POST', { id: joe, service_day: wd2 }, owner);
  r = await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
  ok('the evening run sends the day text that waited', TW.sent.slice(t0).some((x) => x.to === '+16235550201' && /Your new service day is /.test(x.body)), TW.sent.slice(t0).map((x) => x.body.slice(0, 50)));

  // Visit day: on the way and done go out right away.
  const todayC = await mk('today@example.com', 'Tia Today', '6235550204', true, wd);
  // The next yard on the same route has no time set: it is served, and it gets no "on our way" text.
  const laterC = await mk('later@example.com', 'Lou Later', '6235550207', true);
  await db.query('update public.customers set service_day = $1 where id = $2', [wd, laterC]);
  codes['tess@example.com'] = '123456';
  await call('/api/staff/code', 'POST', { email: 'tess@example.com' });
  r = await call('/api/staff/verify', 'POST', { email: 'tess@example.com', code: '123456' });
  const tt = r.d.session.access_token;
  r = await call('/api/crew/today', 'GET', null, tt);
  const stop = r.d.stops.find((x) => x.customer.id === todayC);
  t0 = TW.sent.length;
  r = await call('/api/crew/start', 'POST', { locationOk: true }, tt);
  await call('/api/crew/start', 'POST', { locationOk: true }, tt);
  ok('Start route is the tap for the first house: its "on our way" text goes right away, with the truck link, once', TW.sent.length === t0 + 1 && TW.sent[t0].to === '+16235550204' && TW.sent[t0].body === 'Arizona Pet Waste: We are on our way! Here is the truck: arizonapetwaste.com/t/' + stop.code && r.d.texts.length === 0 && r.d.tap === null, TW.sent.slice(t0));
  r = await call('/api/crew/onway', 'POST', { stopId: stop.id }, mt);
  ok('another worker cannot start this house', r.status === 404 && TW.sent.length === t0 + 1);
  await call('/api/crew/arrive', 'POST', { stopId: stop.id }, tt);
  await call('/api/crew/photo', 'POST', { stopId: stop.id, image: jpg }, tt);
  m0 = mailsTo('today@example.com').length;
  r = await call('/api/crew/done', 'POST', { stopId: stop.id }, tt);
  const doneTxt = TW.sent[TW.sent.length - 1];
  ok('Done sends the gate photo text right away, and no email while the text is on its way', TW.sent.length === t0 + 2 && /^Arizona Pet Waste: Your yard is done\. See your latched gate: arizonapetwaste\.com\/t\//.test(doneTxt.body) && mailsTo('today@example.com').length === m0, doneTxt);
  const nextUp = r.d.stops.find((x) => x.customer.id === laterC);
  ok('after Done the next house is not started: it waits for Start next house, and its customer gets nothing', !!nextUp && nextUp.status === 'scheduled' && r.d.tap === nextUp.id && TW.sent.length === t0 + 2 && (await msgs(laterC)).length === 0, nextUp && nextUp.status);
  r = await call('/api/crew/onway', 'POST', { stopId: nextUp.id }, tt);
  ok('Start next house for a yard with no time set: the truck heads there and no "on our way" text goes out', r.d.stops.find((x) => x.id === nextUp.id).status === 'on_the_way' && TW.sent.length === t0 + 2 && (await msgs(laterC)).length === 0);
  w = await tw('/api/twilio/status', { MessageSid: doneTxt.sid, MessageStatus: 'undelivered', ErrorCode: '30003' });
  w = await tw('/api/twilio/status', { MessageSid: doneTxt.sid, MessageStatus: 'undelivered', ErrorCode: '30003' });
  const fb = mailsTo('today@example.com').slice(m0);
  rows = await msgs(todayC, true);
  ok('the done text did not reach the phone: the gate photo goes by email, once', fb.length === 1 && fb[0].subject === 'Your yard is done. Here is your gate photo.' && fb[0].text.includes('https://arizonapetwaste.com/t/' + stop.code)
    && rows.filter((x) => x.kind === 'done' && x.channel === 'email' && x.status === 'sent').length === 1, fb.map((x) => x.subject));
  const failedRow = rows.find((x) => x.kind === 'done' && x.channel === 'sms');
  ok('the log says the text did not send and why, in plain words', failedRow.status === 'failed' && /phone was off or out of reach/.test(failedRow.error), [failedRow.status, failedRow.error]);
  r = await call('/api/office/texts', 'GET', null, owner);
  ok('the Texts screen is the log: on, not in test mode, with the failed text and its reason', r.d.twilio === true && r.d.test === null && r.d.log.some((x) => x.id === failedRow.id && x.status === 'failed' && x.error) && r.d.log.some((x) => x.kind === 'reply'), { n: r.d.log.length });

  // Twilio refuses a text outright (the number opted out at the carrier): email, and texts off.
  const refC = await mk('refused@example.com', 'Rae Refused', '6235550205', true, wd);
  await call('/api/office/plan', 'POST', { date: today }, owner);
  const rs = (await db.query('select id, code from public.stops where customer_id = $1 and day = $2', [refC, today])).rows[0];
  await db.query(`update public.stops set status = 'here', photo_path = 'x/y.jpg' where id = $1`, [rs.id]);
  files['gate-photos/x/y.jpg'] = 10;
  TW.fail = 21610; m0 = mailsTo('refused@example.com').length;
  r = await call('/api/crew/done', 'POST', { stopId: rs.id }, tt);
  await settle();
  rows = await msgs(refC);
  ok('a done text Twilio refuses (they replied STOP to Twilio): the photo goes by email and texts turn off', r.status === 200 && mailsTo('refused@example.com').length === m0 + 1 && rows.some((x) => x.kind === 'done' && x.channel === 'sms' && x.status === 'failed' && /replied STOP/.test(x.error))
    && (await db.query('select texts_visit from public.customers where id = $1', [refC])).rows[0].texts_visit === false, rows.map((x) => [x.kind, x.channel, x.status]));
  r = await call('/api/office/health', 'GET', null, owner);
  ok('a failed text shows on the Health screen', r.d.errors.some((e) => e.message === 'A text did not send'));

  // Weak signal (Dec 15, 2026): the crew app saves taps on the phone and sends them later with `at`, when they were tapped.
  {
    await db.query(`update public.stops set status = 'done', done_at = now() where id = $1`, [nextUp.id]);
    const lateC = await mk('late@example.com', 'Lia Late', '6235550208', true, wd);
    await call('/api/office/plan', 'POST', { date: today }, owner);
    const ls = (await db.query('select id from public.stops where customer_id = $1 and day = $2', [lateC, today])).rows[0];
    const ago = (min) => new Date(Date.now() - min * 60e3).toISOString();
    const tOnway = ago(20), tHere = ago(6), tDone = ago(1);
    t0 = TW.sent.length;
    r = await call('/api/crew/onway', 'POST', { stopId: ls.id, at: tOnway, lat: 33.45, lng: -112.37, accuracy: 8 }, tt);
    let row = (await db.query('select status, on_way_at, arrived_at, done_at from public.stops where id = $1', [ls.id])).rows[0];
    ok('a Navigate tap saved with no signal keeps the time it was tapped', r.status === 200 && row.status === 'on_the_way' && Math.abs(new Date(row.on_way_at) - new Date(tOnway)) < 1000, row);
    ok('and it reached the server 20 minutes late, so no "on our way" text goes out after the fact', TW.sent.length === t0 && !(await msgs(lateC)).some((x) => x.kind === 'on_the_way'), TW.sent.slice(t0));
    const spot = (await db.query('select at from public.positions order by id desc limit 1')).rows[0];
    ok('the spot sent with that tap is kept at the tap time too', spot && Math.abs(new Date(spot.at) - new Date(tOnway)) < 1000, spot);
    await call('/api/crew/arrive', 'POST', { stopId: ls.id, at: tHere }, tt);
    await call('/api/crew/photo', 'POST', { stopId: ls.id, image: jpg }, tt);
    r = await call('/api/crew/done', 'POST', { stopId: ls.id, at: tDone }, tt);
    row = (await db.query('select status, arrived_at, done_at from public.stops where id = $1', [ls.id])).rows[0];
    ok('I\'m here and Done keep their own times', r.status === 200 && row.status === 'done' && Math.abs(new Date(row.arrived_at) - new Date(tHere)) < 1000 && Math.abs(new Date(row.done_at) - new Date(tDone)) < 1000, row);
    ok('the done text still goes, once', TW.sent.length === t0 + 1 && /Your yard is done/.test(TW.sent[t0].body), TW.sent.slice(t0).map((x) => x.body));
    r = await call('/api/crew/done', 'POST', { stopId: ls.id, at: tDone }, tt);
    ok('the same saved Done sent twice changes nothing and texts nobody twice', r.status === 200 && TW.sent.length === t0 + 1);
    // Dec 29, 2026: a Navigate tap waited 4 minutes with no signal and went out as he stood at the gate.
    for (const [who, there] of [['gate', true], ['far', false]]) {
      const g = await mk(who + 'tap@example.com', 'Tess ' + who, there ? '6235550251' : '6235550252', true, wd);
      await db.query(`update public.customers set service_time = '08:00' where id = $1`, [g]);
      await call('/api/office/plan', 'POST', { date: today }, owner);
      const gs = (await db.query('select id from public.stops where customer_id = $1 and day = $2', [g, today])).rows[0];
      const tn = TW.sent.length;
      await call('/api/crew/onway', 'POST', Object.assign({ stopId: gs.id, at: ago(4) }, there ? { there: true } : {}), tt);
      const gr = (await db.query('select status from public.stops where id = $1', [gs.id])).rows[0];
      if (there) ok('a tap 4 minutes late with the truck at the yard: the visit moves on and no "on our way" text goes', gr.status === 'on_the_way' && TW.sent.length === tn, TW.sent.slice(tn));
      else ok('a tap 4 minutes late and still driving: the text goes', gr.status === 'on_the_way' && TW.sent.length === tn + 1 && /on our way/i.test(TW.sent[tn].body), TW.sent.slice(tn));
      await db.query(`update public.stops set status = 'done', done_at = now() where id = $1`, [gs.id]);
    }
    const odd = await mk('odd@example.com', 'Ola Odd', '6235550209', false, wd);
    await call('/api/office/plan', 'POST', { date: today }, owner);
    const os = (await db.query('select id from public.stops where customer_id = $1 and day = $2', [odd, today])).rows[0];
    const before = Date.now();
    await call('/api/crew/onway', 'POST', { stopId: os.id, at: new Date(Date.now() + 3600e3).toISOString() }, tt);
    await call('/api/crew/arrive', 'POST', { stopId: os.id, at: '2020-01-01T10:00:00Z' }, tt);
    r = await call('/api/crew/cant', 'POST', { stopId: os.id, reason: 'gate_locked', at: 'not a time' }, tt);
    row = (await db.query('select on_way_at, arrived_at, done_at, status from public.stops where id = $1', [os.id])).rows[0];
    const near = (v) => new Date(v).getTime() >= before - 2000 && new Date(v).getTime() <= Date.now() + 2000;
    ok('a time in the future, from another day or not a time is not believed: the server clock is used', row.status === 'cant' && near(row.on_way_at) && near(row.arrived_at) && near(row.done_at), row);
    const doneAt = row.done_at;
    r = await call('/api/crew/cant', 'POST', { stopId: os.id, reason: 'other', at: new Date().toISOString() }, tt);
    row = (await db.query('select reason, done_at from public.stops where id = $1', [os.id])).rows[0];
    ok('a saved "I can\'t do this yard" sent twice keeps the first one', row.reason === 'gate_locked' && String(row.done_at) === String(doneAt), row);
  }

  // Moving a visit to another day. One time: the customer hears that visit's new day, at their usual time.
  const mover = await mk('mover@example.com', 'Mo Mover', '6235550208', true);
  await db.query(`update public.customers set service_day = $1, service_time = '08:00' where id = $2`, [wd2, mover]);
  await call('/api/office/plan', 'POST', { date: tomorrow }, owner);
  const day3 = new Date(Date.parse(tomorrow + 'T19:00:00Z') + 864e5).toISOString().slice(0, 10), day4 = new Date(Date.parse(tomorrow + 'T19:00:00Z') + 2 * 864e5).toISOString().slice(0, 10);
  let ms = (await db.query('select id from public.stops where customer_id = $1 and day = $2', [mover, tomorrow])).rows[0];
  t0 = TW.sent.length; m0 = mailsTo('mover@example.com').length;
  r = await call('/api/office/move-day', 'POST', { ids: [ms.id], to: day3 }, owner);
  ok('a visit moved to another day, just this once: the customer is told that visit\'s new day at their usual time', r.status === 200 && r.d.moved === 1 && TW.sent.length === t0 + 1 && TW.sent[t0].to === '+16235550208'
    && new RegExp('^Arizona Pet Waste: Your visit is now ' + DAYN[(wd2 + 1) % 7] + ', [A-Z][a-z]{2} \\d{1,2}, between 8 AM and 12 PM\\. This change is for that visit only\\.').test(TW.sent[t0].body) && mailsTo('mover@example.com').length === m0 + 1, TW.sent.slice(t0));
  ms = (await db.query('select id, visit_time from public.stops where customer_id = $1 and day = $2', [mover, day3])).rows[0];
  ok('the moved visit keeps the time', ms && ms.visit_time === '08:00', ms);
  // For good: the usual day changes, the time stays, and the customer gets the new schedule.
  t0 = TW.sent.length;
  r = await call('/api/office/move-day', 'POST', { ids: [ms.id], to: day4, forever: true }, owner);
  let mv = (await db.query('select service_day, service_time from public.customers where id = $1', [mover])).rows[0];
  ok('a visit moved for good: the customer gets "Your new service day" with the day and the time', r.status === 200 && mv.service_day === (wd2 + 2) % 7 && mv.service_time === '08:00' && TW.sent.length === t0 + 1
    && TW.sent[t0].body.startsWith('Arizona Pet Waste: Your new service day is ' + DAYN[(wd2 + 2) % 7] + ', 8 AM to 12 PM.'), TW.sent.slice(t0));
  // The same move for a house with no time set: the day moves and nobody is told.
  await call('/api/office/plan', 'POST', { date: tomorrow }, owner);
  const ns = (await db.query('select id from public.stops where customer_id = $1 and day = $2', [noTime, tomorrow])).rows[0];
  t0 = TW.sent.length; m0 = mailsTo('notime@example.com').length;
  r = await call('/api/office/move-day', 'POST', { ids: [ns.id], to: day3, forever: true }, owner);
  ok('moving a house that has no time set tells nobody', r.status === 200 && r.d.moved === 1 && TW.sent.length === t0 && mailsTo('notime@example.com').length === m0 && (await msgs(noTime)).length === 0);
  // A whole week rebuilt: only houses with a day and a time hear about a new day.
  t0 = TW.sent.length; m0 = mailBodies.length;
  r = await call('/api/office/week', 'POST', { mode: 'all', apply: true }, owner);
  await settle();
  const timedPhones = new Set((await db.query(`select phone from public.customers where service_time is not null`)).rows.map((x) => '+1' + x.phone));
  ok('a rebuilt week only texts houses whose day and time are set (' + (TW.sent.length - t0) + ' told)', r.status === 200 && TW.sent.slice(t0).every((x) => timedPhones.has(x.to) && /service day is \w+, \d+ [AP]M to \d+ [AP]M/.test(x.body)) && (await msgs(noTime)).length === 0, TW.sent.slice(t0).map((x) => x.to));

  // Twilio settings gone: everything waits for a person, as before.
  const keep = { a: env.TWILIO_ACCOUNT_SID };
  const mBefore0 = mailsTo('joe-test@example.com').length;
  delete env.TWILIO_ACCOUNT_SID; t0 = TW.sent.length;
  // A day Joe is not on now: the rebuilt week above can put him on otherDay (on a Friday it is Monday, Goodyear's day).
  const joeDay = (await db.query('select service_day from public.customers where id = $1', [joe])).rows[0].service_day;
  r = await call('/api/office/customer', 'POST', { id: joe, service_day: joeDay === otherDay ? (otherDay + 1) % 7 : otherDay }, owner);
  ok('with no Twilio settings the customer card tells nobody about a day and time', TW.sent.length === t0 && r.d.told.off === true && r.d.told.mailed === false && mailsTo('joe-test@example.com').length === mBefore0, r.d.told);
  r = await call('/api/office/text/send', 'POST', { id: first1.id }, owner);
  ok('and "Resend text" says to send it by hand', r.status === 400 && /by hand/.test(r.d.error), r.d);
  r = await call('/api/health', 'GET');
  ok('/api/health says texts are off', r.d.texts === false && r.d.textsTest === false, r.d);
  env.TWILIO_ACCOUNT_SID = keep.a;

  // Preplan my days (Joe, Nov 22, 2026): the app plans the booked houses with no day and time. Nothing is saved or sent
  // until the office confirms. Then the confirmation goes out, and tomorrow's customers get their night before email and text.
  console.log('\nPreplan my days');
  {
  const day2 = new Date(Date.parse(today + 'T19:00:00Z') + 2 * 864e5).toISOString().slice(0, 10);
  const wdOf = (d) => new Date(d + 'T19:00:00Z').getUTCDay();
  const parity = (d) => ((Math.floor((Date.parse(d + 'T19:00:00Z') - Date.parse('2026-01-05T19:00:00Z')) / (7 * 864e5)) % 2) + 2) % 2;
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const row = async (id) => (await db.query('select service_day, service_time, first_visit, eow_week, plan from public.customers where id = $1', [id])).rows[0];
  const pA = await mk('pre-a@example.com', 'Ann Alpha', '6235550301', true), pB = await mk('pre-b@example.com', 'Bob Bravo', '6235550302', true);
  const pC = await mk('pre-c@example.com', 'Cy Charlie', '6235550303', true), pD = await mk('pre-d@example.com', 'Di Delta', '6235550304', false), pN = await mk('pre-n@example.com', 'Ned Nopin', '6235550305', true);
  await db.query(`update public.customers set lat = 33.430, lng = -112.554 where id = $1`, [pA]);
  await db.query(`update public.customers set lat = 33.521, lng = -112.476 where id = $1`, [pB]);
  await db.query(`update public.customers set lat = 33.444, lng = -112.396, plan = 'eow' where id = $1`, [pC]);
  await db.query(`update public.customers set lat = 33.474, lng = -112.341 where id = $1`, [pD]);
  await db.query(`update public.customers set lat = null, lng = null where id = $1`, [pN]);
  const mine4 = [pA, pB, pC, pD], pMails = ['pre-a@example.com', 'pre-b@example.com', 'pre-c@example.com', 'pre-d@example.com'], pPhones = ['+16235550301', '+16235550302', '+16235550303', '+16235550304'];
  const mailCount = () => pMails.reduce((n, e) => n + mailsTo(e).length, 0), textCount = () => TW.sent.filter((x) => pPhones.includes(x.to)).length;
  const msgCount = async () => Number((await db.query('select count(*) n from public.messages where customer_id = any($1)', [mine4])).rows[0].n);
  delete env.SMS_TEST_ALLOWLIST; env.NIGHT_RUN_AT = '00:00';
  let mc = mailCount(), tc = textCount();
  r = await call('/api/office/preplan', 'POST', { dates: [] }, owner);
  ok('with no day picked it asks for one', r.status === 400 && /Pick at least one day/.test(r.d.error), r.d);
  r = await call('/api/office/preplan', 'POST', { dates: [tomorrow] }, mt);
  ok('a scooper cannot plan the days', r.status === 403, r.status);
  r = await call('/api/office/preplan', 'POST', { dates: ['2020-01-01', '2099-01-01'] }, owner);
  ok('a day in the past or far off is not a day to plan', r.status === 400, r.d);
  r = await call('/api/office/preplan', 'POST', { dates: [tomorrow] }, owner);
  let yards = r.d.days[0].yards, got = mine4.map((id) => yards.find((y) => y.id === id));
  // Each scooper's day is timed on its own (Joe's rule, schedule-and-texts.md): two trucks can both start at 8:00, so the
  // times only have to climb inside one scooper's yards. The earlier tests leave a house with a day and no time (Nia
  // Notime) on a second scooper, which is why one check across the whole day saw two 8:00 houses and failed.
  const whoOf = Object.fromEntries((await db.query('select id, scooper_id from public.customers where id = any($1)', [yards.map((y) => y.id)])).rows.map((x) => [x.id, x.scooper_id || '']));
  const climbs = (list) => list.every((y, i) => i === 0 || mins(y.time) > mins(list[i - 1].time));
  ok('the plan for one day has every waiting house on it, with a time for each, and each scooper\'s times climb', r.status === 200 && r.d.days.length === 1 && got.every(Boolean) && yards.every((y) => /^\d\d:\d\d$/.test(y.time))
    && [...new Set(yards.map((y) => whoOf[y.id]))].every((w) => climbs(yards.filter((y) => whoOf[y.id] === w))), yards.map((y) => y.time + ' ' + y.name + ' ' + String(whoOf[y.id]).slice(0, 4)));
  ok('with nothing on that day yet the first house is at 8:00 AM', r.d.days[0].had > 0 || yards[0].time === '08:00', [r.d.days[0].had, yards[0].time]);
  ok('the house with no map pin is listed apart and not planned', r.d.noPin.some((y) => y.id === pN) && !yards.some((y) => y.id === pN));
  ok('it says who would be told: an email for each, and a text for the ones who said yes', r.d.tell.gate === '' && r.d.tell.email >= 4 && r.d.tell.text >= 3 && r.d.tell.tomorrow >= 4 && r.d.tell.nightNow === true, r.d.tell);
  ok('looking at a plan saves nothing and tells nobody', (await row(pA)).service_day === null && (await row(pA)).service_time === null && mailCount() === mc && textCount() === tc && await msgCount() === 0
    && Number((await db.query('select count(*) n from public.stops where customer_id = any($1)', [mine4])).rows[0].n) === 0);
  r = await call('/api/office/preplan', 'POST', { dates: [tomorrow, day2], assign: { [pA]: day2, [pB]: day2, [pC]: tomorrow, [pD]: 'none' } }, owner);
  const d1 = r.d.days.find((d) => d.date === tomorrow), d2 = r.d.days.find((d) => d.date === day2);
  ok('the office moves houses between the days and leaves one out: the plan follows', d2.yards.some((y) => y.id === pA) && d2.yards.some((y) => y.id === pB) && d1.yards.some((y) => y.id === pC) && r.d.none.some((y) => y.id === pD) && !d1.yards.concat(d2.yards).some((y) => y.id === pD));
  // Test mode: confirm it. Only the customer on the test list hears a thing.
  env.SMS_TEST_ALLOWLIST = '623-555-0301';
  mc = mailCount(); tc = textCount();
  r = await call('/api/office/preplan', 'POST', { dates: [tomorrow, day2], start: '09:00', assign: { [pA]: tomorrow, [pB]: day2, [pC]: tomorrow, [pD]: 'none' }, apply: true }, owner);
  await settle();
  const ra = await row(pA), rb = await row(pB), rc = await row(pC), rd = await row(pD);
  ok('confirming saves the day and the time for each house on the plan', r.status === 200 && r.d.applied === true && r.d.done.saved >= 3 && ra.service_day === wdOf(tomorrow) && /^\d\d:\d\d/.test(ra.service_time || '') && rb.service_day === wdOf(day2) && !!rb.service_time && rc.service_day === wdOf(tomorrow), [ra, rb, r.d.done]);
  ok('the first visit is that day, and an every other week house is put on that week', ra.first_visit === tomorrow && rb.first_visit === day2 && rc.eow_week === parity(tomorrow), [ra.first_visit, rc.eow_week]);
  ok('the house that was left out stays unplanned', rd.service_day === null && rd.service_time === null);
  const st1 = (await db.query('select s.customer_id, s.position, s.status from public.stops s where s.day = $1 and s.customer_id = any($2) order by s.position, s.id', [tomorrow, mine4])).rows;
  const st2 = (await db.query('select s.customer_id from public.stops s where s.day = $1 and s.customer_id = any($2)', [day2, mine4])).rows;
  ok('the visits are on the Schedule for those days, with no button to press', st1.length === 2 && st2.length === 1 && st2[0].customer_id === pB, [st1.length, st2.length]);
  const tA = (ra.service_time || '').slice(0, 5), tC = (rc.service_time || '').slice(0, 5);
  // Since Dec 1, 2026 a slot is a group and the shortest drive orders the houses inside it (Joe: "it's zigzagging"),
  // not the clock. Both houses here are Morning and no truck start is saved at this point, so the two orders are the same
  // drive and either one is right. This check used to want clock order and passed only by the order rows came back in.
  const slotAB = (t) => (mins(t) < 12 * 60 ? 'Morning' : 'Afternoon');
  ok('the route for that day runs by slot, and inside one slot the drive decides', slotAB(tA) === slotAB(tC) ? st1.length === 2 : (mins(tA) < mins(tC)) === (st1[0].customer_id === pA), [tA, tC, st1.map((x) => x.position)]);
  const aTexts = TW.sent.filter((x) => x.to === '+16235550301').slice(-2).map((x) => x.body), aMsgs = await msgs(pA, true);
  ok('test mode: the customer on the test list gets the day and time by text and by email', aTexts.some((b) => /Your service day is \w+, \d+ [AP]M to \d+ [AP]M/.test(b)) && mailsTo('pre-a@example.com').some((m) => /Your service day is/.test(m.subject)), aTexts);
  ok('and, since the evening run has gone by, the night before text and email for tomorrow', aTexts.some((b) => /We will be there tomorrow/.test(b)) && mailsTo('pre-a@example.com').some((m) => /^We will be there tomorrow, \d+ [AP]M to \d+ [AP]M$/.test(m.subject) && /between/.test(m.text) && /arizonapetwaste\.com\/t\//.test(m.text)) && r.d.done.night && r.d.done.night.emailed >= 1, r.d.done.night);
  ok('the night before email is in the log, once', aMsgs.filter((m) => m.kind === 'night_before' && m.channel === 'email' && m.status === 'sent').length === 1 && aMsgs.filter((m) => m.kind === 'night_before' && m.channel === 'sms').length === 1, aMsgs.map((m) => m.kind + ' ' + m.channel));
  ok('test mode: the customers who are not on the test list get nothing at all', textCount() - tc === 2 && mailCount() - mc === 2 && (await msgs(pB)).length === 0 && (await msgs(pC)).every((m) => m.kind === 'night_before' && m.channel === 'sms' && m.status === 'queued'), [textCount() - tc, mailCount() - mc, (await msgs(pC)).map((m) => m.kind + ' ' + m.channel + ' ' + m.status)]);
  const nMail = mailsTo('pre-a@example.com').length, nText = textCount();
  r = await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
  ok('the evening run after that sends tomorrow\'s customers no second email and no second text', r.status === 200 && mailsTo('pre-a@example.com').length === nMail && textCount() === nText && r.d.emailed === 0, r.d);
  // Test mode off. The house left out is planned now, for tomorrow, with the evening run still ahead.
  delete env.SMS_TEST_ALLOWLIST; env.NIGHT_RUN_AT = '23:59';
  mc = mailsTo('pre-d@example.com').length; tc = TW.sent.filter((x) => x.to === '+16235550304').length;
  r = await call('/api/office/preplan', 'POST', { dates: [tomorrow], apply: true }, owner);
  await settle();
  ok('a house added to a day that has yards goes after the last one, and nobody already set is moved', r.status === 200 && (await row(pA)).service_time.slice(0, 5) === tA && mins((await row(pD)).service_time.slice(0, 5)) > Math.max(mins(tA), mins(tC)), [(await row(pD)).service_time, tA, tC]);
  ok('a customer who said no to texts gets the email and no text', mailsTo('pre-d@example.com').length - mc === 1 && TW.sent.filter((x) => x.to === '+16235550304').length === tc && !(await msgs(pD)).some((m) => m.channel === 'sms'));
  ok('before the evening run, confirming sends no night before message: the evening run does that', r.d.done.night === null && !(await msgs(pD, true)).some((m) => m.kind === 'night_before'), r.d.done);
  r = await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
  const dMsgs = await msgs(pD, true);
  ok('the evening run sends the night before email to a customer with no texts too', r.status === 200 && r.d.emailed >= 1 && dMsgs.filter((m) => m.kind === 'night_before' && m.channel === 'email').length === 1 && mailsTo('pre-d@example.com').some((m) => /^We will be there tomorrow/.test(m.subject)), r.d);
  r = await call('/api/office/preplan', 'POST', { dates: [tomorrow] }, owner);
  ok('a planned house is off the waiting list, so a second plan does not touch it', !r.d.days[0].yards.some((y) => mine4.includes(y.id)));
  // Twilio off: the plan is still saved and nobody is told.
  const pE = await mk('pre-e@example.com', 'Eve Echo', '6235550306', true);
  delete env.TWILIO_ACCOUNT_SID; tc = TW.sent.length;
  r = await call('/api/office/preplan', 'POST', { dates: [day2], apply: true }, owner);
  await settle();
  ok('with texts not switched on the plan is saved and no customer is told', r.status === 200 && r.d.tell.gate === 'off' && (await row(pE)).service_day === wdOf(day2) && TW.sent.length === tc && mailsTo('pre-e@example.com').length === 0, r.d.tell);
  env.TWILIO_ACCOUNT_SID = keep.a;

  // The Schedule builds a day when it is opened, so a house shows on its day with no button to press.
  console.log('\nThe Schedule builds itself');
  const day4 = new Date(Date.parse(today + 'T19:00:00Z') + 4 * 864e5).toISOString().slice(0, 10), past = new Date(Date.parse(today + 'T19:00:00Z') - 3 * 864e5).toISOString().slice(0, 10);
  const pF = await mk('pre-f@example.com', 'Flo Foxtrot', '6235550307', true);
  await db.query(`update public.customers set service_day = $1, service_time = '10:15' where id = $2`, [wdOf(day4), pF]);
  tc = TW.sent.length; mc = mailBodies.length;
  r = await call('/api/office/day?date=' + day4, 'GET', null, owner);
  ok('a plain look at a day builds nothing (the screen refresh)', !r.d.stops.some((x) => x.customer.id === pF));
  r = await call('/api/office/day?build=1&date=' + day4, 'GET', null, owner);
  ok('opening a day on the Schedule shows the house set for that weekday, with its time', r.status === 200 && r.d.stops.some((x) => x.customer.id === pF && r.d.times[x.id] === '10:15'), r.d.stops.length);
  r = await call('/api/office/day?build=1&date=' + day4, 'GET', null, owner);
  ok('opening it again adds nothing twice', r.d.stops.filter((x) => x.customer.id === pF).length === 1);
  ok('building a day emails and texts nobody', TW.sent.length === tc && mailBodies.length === mc && (await msgs(pF)).length === 0);
  await db.query(`update public.customers set service_day = $1 where id = $2`, [wdOf(past), pF]);
  r = await call('/api/office/day?build=1&date=' + past, 'GET', null, owner);
  ok('a day that is over is never built', !r.d.stops.some((x) => x.customer.id === pF));
  delete env.NIGHT_RUN_AT;

  // ---- One text, not two, and the 8 am to 7 pm hours (Joe, Nov 24, 2026) ----
  // "fix number one": on November 23 two customers got "your day is set" and "we will be there tomorrow" in the same minute.
  // "9 pm, sending a text, is way too late. The last text should be going out at 6 or 7."
  delete env.ONE_TEXT; delete env.SMS_TEST_ALLOWLIST; delete env.SMS_HOURS;
  r = await call('/api/health', 'GET');
  ok('with no setting, schedule texts go out from 8 am to 7 pm', r.d.textHours === '8-19', r.d.textHours);
  env.SMS_HOURS = '0-24';
  const evening = async () => { let out; for (let i = 0; i < 12; i++) { out = (await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET })).d; if (!out.left) break; } return out; };
  const textsTo = (n) => TW.sent.filter((x) => x.to === '+1' + n);
  await evening(); // anything the checks above left waiting goes first

  // 1. Set for tomorrow before the evening run: no day text. The evening run sends the one text.
  env.NIGHT_RUN_AT = '23:59';
  const one = await mk('one@example.com', 'Olive One', '6235550211', true);
  r = await call('/api/office/customer', 'POST', { id: one, service_day: wd2, service_time: '09:30' }, owner);
  ok('a visit set for tomorrow writes no day text, and the card says why', r.status === 200 && r.d.told.text === 'night' && r.d.told.mailed === true && textsTo('6235550211').length === 0 && !(await msgs(one)).some((x) => x.kind === 'day_set'), r.d.told);
  ok('the "your day is set" email still goes right away', mailsTo('one@example.com').length === 1 && /^Your service day is /.test(mailsTo('one@example.com')[0].subject), mailsTo('one@example.com').map((x) => x.subject));
  await evening();
  ok('the evening run sends them the night before text, and that is their only text', textsTo('6235550211').length === 1 && /^Arizona Pet Waste: We will be there tomorrow \(\w+\) between 8 AM and 12 PM\. /.test(textsTo('6235550211')[0].body), textsTo('6235550211').map((x) => x.body));
  // Once that text has gone, a new time must still reach them by text.
  r = await call('/api/office/customer', 'POST', { id: one, service_time: '11:00' }, owner);
  ok('a time moved inside the same slot (9:30 to 11:00, both Morning) is not news: saved, and no text or email', r.status === 200 && r.d.customer.service_time === '11:00' && r.d.told && r.d.told.same === true && r.d.told.say === DAYN[wd2] + ', 8 AM to 12 PM' && textsTo('6235550211').length === 1, [r.d.told, textsTo('6235550211').length]);
  r = await call('/api/office/customer', 'POST', { id: one, service_time: '13:00' }, owner);
  ok('after tomorrow\'s night before text has gone, a new slot is still sent as a day text', r.d.told.text === 'sent' && textsTo('6235550211').length === 2 && /Your new service day is \w+, 1 PM to 4 PM/.test(textsTo('6235550211')[1].body), [r.d.told, textsTo('6235550211').map((x) => x.body)]);

  // 2. Set for tomorrow after the evening run has started: the night before text goes right then. Still one text.
  env.NIGHT_RUN_AT = '00:00';
  const two = await mk('two@example.com', 'Tom Two', '6235550212', true);
  r = await call('/api/office/customer', 'POST', { id: two, service_day: wd2, service_time: '12:30' }, owner);
  ok('set for tomorrow after the evening run has started: the night before text goes right then, with no day text', r.d.told.text === 'night' && textsTo('6235550212').length === 1 && /We will be there tomorrow \(\w+\) between 12 PM and 4 PM\./.test(textsTo('6235550212')[0].body) && !(await msgs(two)).some((x) => x.kind === 'day_set'), [r.d.told, textsTo('6235550212').map((x) => x.body)]);

  // 3. "Send their day and time again" is the office asking for it: it still sends.
  env.NIGHT_RUN_AT = '23:59';
  const three = await mk('three@example.com', 'Tia Three', '6235550213', true);
  r = await call('/api/office/customer', 'POST', { id: three, service_day: wd2, service_time: '13:15' }, owner);
  r = await call('/api/office/customer', 'POST', { id: three, tell: true }, owner);
  ok('"Send their day and time again" still sends the day text for a visit tomorrow', textsTo('6235550213').length === 1 && /^Arizona Pet Waste: Your service day is \w+, 1 PM to 4 PM\./.test(textsTo('6235550213')[0].body), textsTo('6235550213').map((x) => x.body));

  // 4. A day text that waited overnight is dropped when the same evening run sends that customer the night before text.
  const four = await mk('four@example.com', 'Fay Four', '6235550214', true);
  env.ONE_TEXT = 'off'; env.SMS_HOURS = '0-0'; // stands in for a day text written last night, when the visit was two days out
  r = await call('/api/office/customer', 'POST', { id: four, service_day: wd2, service_time: '14:45' }, owner);
  delete env.ONE_TEXT; env.SMS_HOURS = '0-24';
  const heldDay = (await msgs(four)).find((x) => x.kind === 'day_set');
  ok('(a day text is waiting for them)', r.d.told.text === 'queued' && heldDay && heldDay.status === 'queued' && textsTo('6235550214').length === 0, r.d.told);
  await evening();
  const fourRows = await msgs(four);
  ok('the evening run sends one text, the night before text, and marks the day text skipped', textsTo('6235550214').length === 1 && /We will be there tomorrow \(\w+\) between 1 PM and 4 PM\./.test(textsTo('6235550214')[0].body) && fourRows.find((x) => x.id === heldDay.id).status === 'skipped', [textsTo('6235550214').map((x) => x.body), fourRows.map((x) => [x.kind, x.channel, x.status])]);
  // A day text that waited for someone with no visit tomorrow still goes with the evening run.
  const five = await mk('five@example.com', 'Finn Five', '6235550215', true);
  env.SMS_HOURS = '0-0';
  r = await call('/api/office/customer', 'POST', { id: five, service_day: otherDay, service_time: '10:00' }, owner);
  const heldFive = (await msgs(five)).find((x) => x.kind === 'day_set');
  ok('outside the hours a day text for a later visit waits', r.d.told.text === 'queued' && heldFive && heldFive.status === 'queued' && textsTo('6235550215').length === 0, r.d.told);

  // 5. Nothing gets around the hours.
  r = await call('/api/office/text/send', 'POST', { id: heldFive.id }, owner);
  ok('"Send now" on the Texts screen is refused outside the hours, and nothing is sent', r.status === 409 && /only go out from/.test(r.d.error) && textsTo('6235550215').length === 0 && (await msgs(five)).find((x) => x.id === heldFive.id).status === 'queued', r.d);
  r = await call('/api/office/customer/night', 'POST', { id: five }, owner);
  ok('"Send the night before text now" is refused outside the hours too', r.status === 409 && /only go out from/.test(r.d.error) && textsTo('6235550215').length === 0 && !(await msgs(five)).some((x) => x.kind === 'night_before' && x.channel === 'sms'), r.d);
  env.SMS_HOURS = '0-24';
  await evening();
  ok('inside the hours the evening run sends the day text that waited, since they have no visit tomorrow', textsTo('6235550215').length === 1 && /^Arizona Pet Waste: Your service day is /.test(textsTo('6235550215')[0].body), textsTo('6235550215').map((x) => x.body));
  delete env.NIGHT_RUN_AT;

  // ---- Slots and exact times (Joe, Nov 29, 2026) ----
  // "Make the time slots be nice... 8 to 12, 1 to 4... But also give them the options to set an exact time as well,
  // but also give the leeway of that as well." A slot is told as the slot. An exact time is told with 30 minutes each side.
  {
    const six = await mk('six@example.com', 'Sam Six', '6235550216', true);
    r = await call('/api/office/customer', 'POST', { id: six, service_day: otherDay, service_time: '10:30', time_exact: true }, owner);
    if (NOEXACT) {
      ok('before the exact time patch: an exact time is refused with a plain line and nothing is saved', r.status === 409 && /Exact times are not switched on yet/.test(r.d.error || '') && textsTo('6235550216').length === 0, r.d);
      r = await call('/api/office/customer', 'POST', { id: six, service_day: otherDay, service_time: '10:30' }, owner);
      ok('before the exact time patch: a slot still saves and is told as a slot', r.status === 200 && r.d.exactOn === false && r.d.told.say === DAYN[otherDay] + ', 8 AM to 12 PM' && textsTo('6235550216').length === 1, r.d.told);
    } else {
      ok('an exact time is saved with its mark, and the card says exact times are on', r.status === 200 && r.d.exactOn === true && r.d.customer.service_time === '10:30' && r.d.customer.time_exact === true, r.d.customer && [r.d.customer.service_time, r.d.customer.time_exact]);
      ok('an exact time is told as the time: "around 10:30 AM"', r.d.told.say === DAYN[otherDay] + ', around 10:30 AM' && textsTo('6235550216').length === 1 && new RegExp('^Arizona Pet Waste: Your service day is ' + DAYN[otherDay] + ', around 10:30 AM\\.').test(textsTo('6235550216')[0].body), [r.d.told, textsTo('6235550216').map((x) => x.body)]);
      r = await call('/api/office/customer', 'POST', { id: six, service_time: '10:30', time_exact: false }, owner);
      ok('the same time turned into a slot is news: the customer is told Morning', r.status === 200 && r.d.customer.time_exact === false && textsTo('6235550216').length === 2 && /Your new service day is \w+, 8 AM to 12 PM\./.test(textsTo('6235550216')[1].body), textsTo('6235550216').map((x) => x.body));
      r = await call('/api/office/customer', 'POST', { id: six, service_time: '' }, owner);
      const cleared = (await db.query('select service_time, time_exact from public.customers where id = $1', [six])).rows[0];
      ok('taking the time off takes the exact mark off too', cleared.service_time === null && cleared.time_exact === false, cleared);
      // The night before text and the truck link for an exact time: the time, with half an hour each side.
      const seven = await mk('seven@example.com', 'Sue Seven', '6235550217', true);
      env.NIGHT_RUN_AT = '23:59';
      r = await call('/api/office/customer', 'POST', { id: seven, service_day: wd2, service_time: '10:30', time_exact: true }, owner);
      delete env.NIGHT_RUN_AT;
      await evening();
      const nb = textsTo('6235550217').find((x) => /We will be there/.test(x.body));
      ok('the night before text for an exact time says the time and its leeway', !!nb && /We will be there tomorrow \(\w+\) around 10:30 AM, between 10:00 and 11:00 AM\. We text you when we are on our way\./.test(nb.body), textsTo('6235550217').map((x) => x.body));
      ok('the night before email for an exact time says the same', mailsTo('seven@example.com').some((m) => /^We will be there tomorrow, around 10:30 AM$/.test(m.subject) && /around 10:30 AM, between 10:00 and 11:00 AM\./.test(m.text)), mailsTo('seven@example.com').map((m) => m.subject));
      const sv = (await db.query('select id, code from public.stops where customer_id = $1 and day = $2', [seven, tomorrow])).rows[0];
      r = await call('/api/track/' + sv.code, 'GET');
      ok('the truck link shows an exact time as "around 10:30 AM"', r.status === 200 && r.d.around === 'around 10:30 AM', r.d);
      r = await call('/api/office/day?date=' + tomorrow, 'GET', null, owner);
      ok('the Schedule is told what each customer was told', r.status === 200 && r.d.exactOn === true && r.d.told && r.d.told[sv.id] === 'around 10:30 AM' && r.d.times[sv.id] === '10:30', r.d.told);
      // One visit: an exact time for that visit only, then back to a slot.
      const t7 = textsTo('6235550217').length;
      r = await call('/api/office/stop', 'POST', { id: sv.id, action: 'time', time: '14:15', exact: true }, owner);
      ok('one visit can get an exact time, told with its leeway', r.status === 200 && textsTo('6235550217').length === t7 + 1 && /Your visit is now .*, around 2:15 PM, between 1:45 and 2:45 PM\. This change is for that visit only\./.test(textsTo('6235550217')[t7].body), textsTo('6235550217').slice(t7).map((x) => x.body));
      r = await call('/api/office/stop', 'POST', { id: sv.id, action: 'time', time: '14:15', exact: false }, owner);
      ok('the same visit set to the Afternoon slot is told the slot', r.status === 200 && textsTo('6235550217').length === t7 + 2 && /Your visit is now .*, between 1 PM and 4 PM\./.test(textsTo('6235550217')[t7 + 1].body), textsTo('6235550217').slice(t7).map((x) => x.body));
      r = await call('/api/office/stop', 'POST', { id: sv.id, action: 'time', time: '15:00', exact: false }, owner);
      ok('a visit moved inside its slot (2:15 to 3:00, both Afternoon) tells nobody', r.status === 200 && r.d.times[sv.id] === '15:00' && textsTo('6235550217').length === t7 + 2, textsTo('6235550217').length - t7);
    }
    // What a slot stretches to, so the customer is never told something untrue.
    const eight = await mk('eight@example.com', 'Ed Eight', '6235550218', true);
    r = await call('/api/office/customer', 'POST', { id: eight, service_day: otherDay, service_time: '16:40' }, owner);
    ok('a time after 4 PM is told as a late slot that holds it', r.status === 200 && r.d.told.say === DAYN[otherDay] + ', 4 PM to 6 PM', r.d.told);
    r = await call('/api/office/customer', 'POST', { id: eight, service_time: '07:15' }, owner);
    ok('a time before 8 AM stretches the morning slot back to hold it', r.status === 200 && r.d.told.say === DAYN[otherDay] + ', 7 AM to 12 PM', r.d.told);
  }

  // ---- The house's own pin, and where Directions drives to (Joe, Nov 24, 2026) ----
  // "My tech hit Get Directions, and it was trying to take him on a wild goose chase." The link had no city, and
  // Google matched a new house to a street in another town. Our own pin for it was right.
  {
    let rt = (await db.query('select id from public.routes where staff_id = $1 and day = $2', [tess.id, today])).rows[0];
    if (!rt) rt = (await db.query(`insert into public.routes (day, staff_id, status) values ($1, $2, 'live') returning id`, [today, tess.id])).rows[0];
    const visit = async (cust, code, spots) => { // spots: [[seconds after the "I'm here" tap, lat, lng]]
      await db.query('delete from public.positions where route_id = $1', [rt.id]); // one truck is in one place: each visit here has the trail to itself
      const st = (await db.query(`insert into public.stops (route_id, customer_id, day, position, status, code, photo_path, arrived_at) values ($1, $2, $3, 9000, 'here', $4, 'gate.jpg', now() - interval '12 minutes') returning id`, [rt.id, cust, today, code])).rows[0];
      for (const [sec, la, ln] of spots) await db.query(`insert into public.positions (route_id, lat, lng, accuracy, at) values ($1, $2, $3, 5, now() - interval '12 minutes' + make_interval(secs => $4))`, [rt.id, la, ln, sec]);
      return st.id;
    };
    const cRow = async (id) => (await db.query('select lat, lng, pin_at from public.customers where id = $1', [id])).rows[0];
    const navOf = async (id) => { const d = (await call('/api/crew/today', 'GET', null, tt)).d; const x = d.stops.find((y) => y.customer.id === id); return x && x.customer.nav_to; };
    if (NOPIN) {
      const oldC = await mk('nopatch@example.com', 'Nell Nopatch', '6235550221', false);
      const sOld = await visit(oldC, 'PINZZ9', [[-20, 33.44252, -112.36254], [5, 33.4425, -112.3625], [30, 33.4425, -112.36251], [80, 33.44251, -112.3625], [300, 33.44255, -112.36258]]);
      ok('with no pin_at column, Directions gets the full address', (await navOf(oldC)) === '1 Test Way, Goodyear, AZ 85338', await navOf(oldC));
      r = await call('/api/crew/done', 'POST', { stopId: sOld }, tt);
      const after = (await db.query('select lat, lng from public.customers where id = $1', [oldC])).rows[0];
      ok('with no pin_at column, a visit still finishes, the pin on file does not move and the link stays the address', r.status === 200 && (await db.query('select status from public.stops where id = $1', [sOld])).rows[0].status === 'done' && after.lat === 33.44 && (await navOf(oldC)) === '1 Test Way, Goodyear, AZ 85338', after);
      r = await call('/api/office/customer', 'POST', { id: oldC, address: '77 Old Db Rd' }, owner);
      ok('with no pin_at column, the office can still change an address', r.status === 200 && r.d.customer.address === '77 Old Db Rd', r.status);
    } else {
    const parked = [[-20, 33.44252, -112.36254], [5, 33.44250, -112.36250], [30, 33.44250, -112.36251], [80, 33.44251, -112.36250], [200, 33.44258, -112.36260], [400, 33.44260, -112.36262], [600, 33.44255, -112.36258]]; // about a quarter mile from the pin on file (33.44, -112.36)

    const pinC = await mk('pin@example.com', 'Pat Pin', '6235550216', false);
    const sPin = await visit(pinC, 'PINAA1', parked);
    ok('a house with no confirmed pin gets its full address in the Directions link, with the city and the state', (await navOf(pinC)) === '1 Test Way, Goodyear, AZ 85338', await navOf(pinC));
    r = await call('/api/crew/done', 'POST', { stopId: sPin }, tt);
    let cp = await cRow(pinC);
    ok('finishing the visit saves where the truck was parked as the confirmed pin', r.status === 200 && cp.pin_at && Math.abs(cp.lat - 33.4425) < 0.0001 && Math.abs(cp.lng + 112.3625) < 0.0001, cp);
    ok('from then on Directions drives to the pin, not to words', /^33\.4425\d*,-112\.3625\d*$/.test(await navOf(pinC)), await navOf(pinC));

    // The worker tapped "I'm here" down the road and then drove on: that confirms nothing.
    const farC = await mk('far@example.com', 'Fern Far', '6235550217', false);
    const sFar = await visit(farC, 'PINBB2', [[-20, 33.4300, -112.3900], [5, 33.4300, -112.3900], [40, 33.4300, -112.3901], [200, 33.4400, -112.3800], [400, 33.4400, -112.3800], [600, 33.4400, -112.3801], [650, 33.4400, -112.3800]]);
    await call('/api/crew/done', 'POST', { stopId: sFar }, tt);
    cp = await cRow(farC);
    ok('a tap made down the road confirms no pin, and the link stays the address', !cp.pin_at && cp.lat === 33.44 && cp.lng === -112.36 && (await navOf(farC)) === '1 Test Way, Goodyear, AZ 85338', cp);

    // A visit run as a test from somewhere else (Joe tests the flow on himself): the house does not move.
    const testC = await mk('testvisit@example.com', 'Tad Test', '6235550219', false);
    const sTest = await visit(testC, 'PINDD4', parked.map((x) => [x[0], x[1] + 0.05, x[2]])); // parked, but 3.5 miles from the pin on file
    await call('/api/crew/done', 'POST', { stopId: sTest }, tt);
    cp = await cRow(testC);
    ok('a visit finished miles from the pin on file confirms nothing', !cp.pin_at && cp.lat === 33.44 && cp.lng === -112.36, cp);
    const outC = await mk('out@example.com', 'Otis Out', '6235550220', false);
    await db.query('update public.customers set lat = null, lng = null where id = $1', [outC]);
    const sOut = await visit(outC, 'PINEE5', parked.map((x) => [x[0], 33.4942, -111.9261])); // Scottsdale, outside the towns we scoop
    await call('/api/crew/done', 'POST', { stopId: sOut }, tt);
    ok('a visit finished outside the towns we scoop confirms nothing, even for a house with no pin', !(await cRow(outC)).pin_at, await cRow(outC));

    // No GPS for the visit (the app was not open): nothing is confirmed.
    const noC = await mk('nogps@example.com', 'Ned Nogps', '6235550218', false);
    const sNo = await visit(noC, 'PINCC3', []);
    await call('/api/crew/done', 'POST', { stopId: sNo }, tt);
    ok('a visit with no GPS confirms no pin', !(await cRow(noC)).pin_at);

    // An address typed in full is sent as it is.
    await db.query(`update public.customers set address = '19390 W Palo Verde Dr, Litchfield Park, AZ 85340', zip = '85340' where id = $1`, [noC]);
    ok('an address that already has the city and the state is not given them twice', (await navOf(noC)) === '19390 W Palo Verde Dr, Litchfield Park, AZ 85340', await navOf(noC));

    // The office changes the address: the old confirmed pin is no longer confirmed.
    r = await call('/api/office/customer', 'POST', { id: pinC, address: '99 New Home Ln' }, owner);
    cp = await cRow(pinC);
    ok('a new address clears the confirmed pin, so Directions goes back to the address', r.status === 200 && !cp.pin_at && (await navOf(pinC)) === '99 New Home Ln, Goodyear, AZ 85338', [cp, await navOf(pinC)]);
    }
  }

  // ---- The review request (Joe, Nov 24, 2026) ----
  // "We want to start scheduling text messages when we're done with the yard, maybe 2 hours later. You decide."
  {
    let rt = (await db.query('select id from public.routes where staff_id = $1 and day = $2', [tess.id, today])).rows[0];
    if (!rt) rt = (await db.query(`insert into public.routes (day, staff_id, status) values ($1, $2, 'live') returning id`, [today, tess.id])).rows[0];
    let n = 0;
    const yard = async (cust) => (await db.query(`insert into public.stops (route_id, customer_id, day, position, status, code, photo_path, arrived_at) values ($1, $2, $3, 9500, 'here', $4, 'gate.jpg', now() - interval '12 minutes') returning id`, [rt.id, cust, today, 'REV' + String(++n).padStart(3, '0')])).rows[0].id;
    const revs = async (id) => (await db.query(`select * from public.messages where customer_id = $1 and kind = 'review' order by id`, [id])).rows;
    const near = (iso, min) => Math.abs(Date.parse(iso) - (Date.now() + min * 60e3)) < 90e3;
    delete env.SMS_TEST_ALLOWLIST; env.SMS_HOURS = '0-24';
    delete env.REVIEW_ASK; delete env.REVIEW_TEXT; delete env.REVIEW_ONLY; delete env.REVIEW_DELAY_MIN;

    // Off until it is switched on.
    r = await call('/api/health', 'GET');
    ok('the review request is off until it is switched on, and Health says so', r.d.reviewAsk === 'off' && r.d.reviewOnly === 0, r.d);
    const offC = await mk('rev-off@example.com', 'Olga Off', '6235550230', true);
    await call('/api/crew/done', 'POST', { stopId: await yard(offC) }, tt);
    ok('switched off, a finished yard sets up no review request', (await revs(offC)).length === 0 && MAIL.later.length === 0 && TW.later.length === 0 && Number((await db.query(`select count(*) n from public.messages where kind = 'review'`)).rows[0].n) === 0);

    // The email, two hours after the yard is done.
    env.REVIEW_ASK = 'on';
    r = await call('/api/health', 'GET');
    ok('REVIEW_ASK=on turns on the email only', r.d.reviewAsk === 'email', r.d.reviewAsk);
    const revC = await mk('rev@example.com', 'Lopez, Rita', '6235550231', true);
    const sRev = await yard(revC);
    await call('/api/crew/done', 'POST', { stopId: sRev }, tt);
    let rv = await revs(revC);
    const m1 = MAIL.later[MAIL.later.length - 1] || {};
    ok('a finished yard with its gate photo sets up one review email for two hours later', rv.length === 1 && rv[0].channel === 'email' && rv[0].status === 'sent' && rv[0].provider_id === m1.id && near(rv[0].sent_at, 120) && m1.scheduled_at && Date.parse(m1.scheduled_at) === Date.parse(rv[0].sent_at) && m1.to[0] === 'rev@example.com', [rv.map((x) => [x.channel, x.status, x.sent_at, x.provider_id]), m1.scheduled_at]);
    ok('the email says hi by first name, has the Google review link and the phone number, and no dash', m1.subject === 'How did we do at your yard?' && /^Hi Rita,/.test(m1.text) && m1.text.includes('https://g.page/r/CXY5n8YnkReiEAI/review') && m1.text.includes('623.309.6104') && !/[\u2012-\u2015]| - /.test(m1.subject + m1.text), m1.text);
    ok('with REVIEW_TEXT off, no review text is set up, even for a customer who said yes to texts', TW.later.length === 0 && !rv.some((x) => x.channel === 'sms'));
    ok('the done text still went out right away, as before', TW.sent.some((x) => x.to === '+16235550231' && /Your yard is done/.test(x.body)));

    // Once for each customer, ever.
    await db.query('delete from public.stops where id = $1', [sRev]);
    const before = MAIL.later.length;
    await call('/api/crew/done', 'POST', { stopId: await yard(revC) }, tt);
    ok('a customer is asked once, ever: their next finished yard sets up nothing', (await revs(revC)).length === 1 && MAIL.later.length === before);

    // A reply before it goes out calls it back.
    const tC = MAIL.canceled.length;
    let w2 = await tw('/api/twilio/inbound', { From: '+16235550231', Body: 'You missed a spot by the gate', MessageSid: 'SMreviewreply0000000000000000000001' });
    rv = await revs(revC);
    ok('a reply from the customer before it goes out calls the review email back', w2.status === 200 && MAIL.canceled.length === tC + 1 && MAIL.canceled[tC] === m1.id && rv[0].status === 'skipped', [w2.status, MAIL.canceled.slice(tC), rv[0].status]);

    // A yard that was marked "I can't do this yard" first: no review request for that day.
    const roughC = await mk('rev-rough@example.com', 'Rob Rough', '6235550232', true);
    const sRough = await yard(roughC);
    await db.query(`insert into public.messages (customer_id, stop_id, kind, channel, to_addr, body, status) values ($1, $2, 'cant', 'sms', '6235550232', 'We could not service your yard today', 'delivered')`, [roughC, sRough]);
    await call('/api/crew/done', 'POST', { stopId: sRough }, tt);
    ok('a yard that was marked "I can\'t do this yard" first gets no review request', (await revs(roughC)).length === 0);

    // No gate photo: nothing.
    const noPhotoC = await mk('rev-nophoto@example.com', 'Nia Nophoto', '6235550233', true);
    const sNoPhoto = await yard(noPhotoC);
    await db.query('update public.stops set photo_path = null where id = $1', [sNoPhoto]);
    await call('/api/crew/done', 'POST', { stopId: sNoPhoto, noPhoto: true }, tt);
    ok('a visit with no gate photo gets no review request', (await revs(noPhotoC)).length === 0);
    { const t = TW.sent.filter((x) => x.to === '+16235550233').pop();
      ok('and its done text does not promise a gate photo', !!t && /^Arizona Pet Waste: Your yard is done\. See your visit: arizonapetwaste\.com\/t\//.test(t.body) && !/gate/i.test(t.body), t && t.body); }

    // REVIEW_ONLY: how Joe tries it on himself.
    env.REVIEW_ONLY = '(623) 555-0234';
    r = await call('/api/health', 'GET');
    const otherC = await mk('rev-other@example.com', 'Otto Other', '6235550235', true), meC = await mk('rev-me@example.com', 'Joe Tester', '6235550234', true);
    await call('/api/crew/done', 'POST', { stopId: await yard(otherC) }, tt);
    await call('/api/crew/done', 'POST', { stopId: await yard(meC) }, tt);
    ok('with REVIEW_ONLY set, only a customer with that mobile number is asked', r.d.reviewOnly === 1 && (await revs(otherC)).length === 0 && (await revs(meC)).length === 1, [(await revs(otherC)).length, (await revs(meC)).length]);
    delete env.REVIEW_ONLY;

    // The text version, behind its own switch.
    env.REVIEW_TEXT = 'on';
    r = await call('/api/health', 'GET');
    const txtC = await mk('rev-text@example.com', 'Tina Text', '6235550236', true), noTxtC = await mk('rev-notext@example.com', 'Ned Notext', '6235550237', false);
    await call('/api/crew/done', 'POST', { stopId: await yard(txtC) }, tt);
    rv = await revs(txtC);
    const held = TW.later[TW.later.length - 1] || {}, smsRow = rv.find((x) => x.channel === 'sms') || {};
    ok('REVIEW_TEXT=on also sets up the text, held by Twilio for the same time, through the Messaging Service', r.d.reviewAsk === 'email and text' && rv.length === 2 && held.to === '+16235550236' && held.type === 'fixed' && held.service === 'MGtest' && Date.parse(held.sendAt) === Date.parse(smsRow.sent_at) && near(held.sendAt, 120) && smsRow.provider_id === held.sid && smsRow.status === 'sent', [r.d.reviewAsk, rv.map((x) => [x.channel, x.status]), held]);
    ok('the review text is one text long, with the link and Reply STOP', held.body && held.body.length <= 160 && held.body.includes('https://g.page/r/CXY5n8YnkReiEAI/review') && /Reply STOP to opt out\.$/.test(held.body) && /^Arizona Pet Waste: /.test(held.body), [held.body, (held.body || '').length]);
    const laterBefore = TW.later.length;
    await call('/api/crew/done', 'POST', { stopId: await yard(noTxtC) }, tt);
    ok('a customer who said no to texts gets the review email and no review text', TW.later.length === laterBefore && (await revs(noTxtC)).length === 1 && (await revs(noTxtC))[0].channel === 'email');
    const cT = TW.canceled.length, cM = MAIL.canceled.length;
    w2 = await tw('/api/twilio/inbound', { From: '+16235550236', Body: 'STOP', OptOutType: 'STOP', MessageSid: 'SMreviewstop00000000000000000000001' });
    rv = await revs(txtC);
    ok('STOP calls back both the held text and the held email', TW.canceled.length === cT + 1 && TW.canceled[cT].sid === held.sid && TW.canceled[cT].status === 'canceled' && MAIL.canceled.length === cM + 1 && rv.every((x) => x.status === 'skipped'), [TW.canceled.slice(cT), rv.map((x) => x.status)]);
    await db.query(`update public.customers set texts_visit = true, texts_stopped_at = null where id = $1`, [txtC]);

    // Never outside the text hours: one that would land late goes the next morning.
    const azNow = new Date(Date.now() - 7 * 3600e3), H = azNow.getUTCHours();
    const azDay = (iso) => new Date(Date.parse(iso) - 7 * 3600e3);
    // The delay is two hours. After 9 pm Arizona that delay lands after midnight, inside a window that opens at midnight, so this setup would not be "after hours".
    if (H >= 2 && H <= 21) {
      env.SMS_HOURS = '0-' + H; // the hours closed at the top of this hour
      const lateC = await mk('rev-late@example.com', 'Lana Late', '6235550238', false);
      await call('/api/crew/done', 'POST', { stopId: await yard(lateC) }, tt);
      const at = azDay((await revs(lateC))[0].sent_at), tomorrowAz = new Date(azNow.getTime() + 86400e3);
      ok('a review request that would land after the text hours goes the next morning, an hour after they open', at.getUTCDate() === tomorrowAz.getUTCDate() && at.getUTCHours() === 1 && at.getUTCMinutes() === 0, at.toISOString());
    }
    if (H <= 20) {
      env.SMS_HOURS = (H + 3) + '-24'; // the hours have not opened yet today
      const earlyC = await mk('rev-early@example.com', 'Earl Early', '6235550239', false);
      await call('/api/crew/done', 'POST', { stopId: await yard(earlyC) }, tt);
      const at = azDay((await revs(earlyC))[0].sent_at);
      // The server never sets it past the last open hour. From 8 pm Arizona the hours here are 23 to 24, so an hour after they open would be midnight: it stays at 23.
      ok('one that would land before the text hours open waits until an hour after they open, the same day', at.getUTCDate() === azNow.getUTCDate() && at.getUTCHours() === Math.min(H + 4, 23) && at.getUTCMinutes() === 0, at.toISOString());
    }
    env.SMS_HOURS = '0-24';
    delete env.REVIEW_ASK; delete env.REVIEW_TEXT;
    const lastC = await mk('rev-last@example.com', 'Lars Last', '6235550240', true);
    await call('/api/crew/done', 'POST', { stopId: await yard(lastC) }, tt);
    ok('REVIEW_TEXT alone does nothing: with REVIEW_ASK off again, nothing is set up', (await revs(lastC)).length === 0);
  }
  }
}

/* ---------- the day's drive order (Joe, Dec 1, 2026: "it's zigzagging") ---------- */
if (!OLD) {
  console.log('\nThe drive order: slots are groups, the shortest drive inside each');
  r = await call('/api/office/team', 'POST', { name: 'Rita Route', email: 'rita@example.com', phone: '623-555-0177', role: 'scooper' }, owner);
  const rita = r.d.team.find((x) => x.email === 'rita@example.com');
  codes['rita@example.com'] = '123456';
  await call('/api/staff/code', 'POST', { email: 'rita@example.com' });
  const rt = (await call('/api/staff/verify', 'POST', { email: 'rita@example.com', code: '123456' })).d.session.access_token;
  // The four houses of Tuesday December 1, 2026, with the times that were saved on them that day.
  const H = { h218: [33.42248, -112.52088, '08:00'], h256: [33.41507, -112.60286, '08:00'], har: [33.43078, -112.55425, '09:45'], gro: [33.39846, -112.57412, '10:45'] }, ID = {};
  for (const k of Object.keys(H)) {
    ID[k] = await authUser('order-' + k + '@example.com');
    await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit, lat, lng, scooper_id, service_day, service_time)
      values ($1,$2,$3,'6235550300',$4,'85326','buckeye','week',1,'trialing',false,$5,$6,$7,$8,$9)`, [ID[k], 'order-' + k + '@example.com', 'Order ' + k, k + ' St', H[k][0], H[k][1], rita.id, wd, H[k][2]]);
  }
  const name = Object.fromEntries(Object.keys(ID).map((k) => [ID[k], k]));
  const built = async () => { await call('/api/office/day?date=' + today + '&build=1', 'GET', null, owner); return (await db.query('select s.customer_id from public.stops s join public.routes r on r.id = s.route_id where r.staff_id = $1 and s.day = $2 order by s.position, s.id', [rita.id, today])).rows.map((x) => name[x.customer_id]).join(' '); };
  await db.query(`delete from public.settings where key in ('route_start', 'route_start_label')`);
  let seq = await built();
  ok('four morning houses with four clock times drive the shortest way, not in clock order (no truck start saved: either end first)', seq === 'h218 har gro h256' || seq === 'h256 gro har h218', seq);
  await db.query(`insert into public.settings (key, value) values ('route_start', '33.4821,-112.5063') on conflict (key) do update set value = excluded.value`);
  seq = await built();
  ok('saving where the truck starts puts a day that was already built in order again, from the start', seq === 'h218 har gro h256', seq);
  await db.query(`update public.customers set service_time = '13:00' where id = $1`, [ID.h218]);
  seq = await built();
  ok('an Afternoon house goes after every Morning house, even when it is the closest to the start', seq === 'har gro h256 h218', seq);
  await db.query(`update public.customers set service_time = '08:00' where id = $1`, [ID.h218]);
  if (!NOEXACT) {
    await db.query(`update public.customers set service_time = '08:00', time_exact = true where id = $1`, [ID.gro]);
    seq = await built();
    ok('an exact time holds its house in place: told around 8:00 AM, it is first', seq.startsWith('gro '), seq);
    await db.query(`update public.customers set service_time = '11:30' where id = $1`, [ID.gro]);
    seq = await built();
    ok('and told around 11:30 AM, it is last of the morning', seq === 'h218 har h256 gro', seq);
    await db.query(`update public.customers set service_time = '10:45', time_exact = false where id = $1`, [ID.gro]);
  }
  seq = await built();
  ok('back to four slot times: the shortest drive again', seq === 'h218 har gro h256', seq);
  // A place moved by hand stays until something about the day changes.
  const ritaStops = (await db.query('select s.id, s.position from public.stops s join public.routes r on r.id = s.route_id where r.staff_id = $1 and s.day = $2 order by s.position', [rita.id, today])).rows;
  await db.query('update public.stops set position = $1 where id = $2', [ritaStops[1].position, ritaStops[0].id]);
  await db.query('update public.stops set position = $1 where id = $2', [ritaStops[0].position, ritaStops[1].id]);
  seq = await built();
  ok('with nothing changed the order is not worked out again, so a house moved by hand stays where it was put', seq === 'har h218 gro h256', seq);
  await db.query(`update public.customers set lat = lat + 0.00002 where id = $1`, [ID.h256]);
  seq = await built();
  ok('and when the day changes, it is put in the best order again', seq === 'h218 har gro h256', seq);

  // Real road minutes from Google.
  const flat = (a, b) => 1609 * Math.hypot((a.latitude - b.latitude) * 69, (a.longitude - b.longitude) * 57.6) / 13.4;
  // On the road, 218th Lane and Harrison are far apart (think of a canal with no bridge), and so are the start and 218th.
  const near = (p, q) => Math.abs(p.latitude - q[0]) < 1e-4 && Math.abs(p.longitude - q[1]) < 1e-4;
  MATRIX.secs = (a, b) => ((near(a, H.h218) && near(b, H.har)) || (near(a, H.har) && near(b, H.h218)) ? 9000 : flat(a, b));
  env.GOOGLE_MAPS_SERVER_KEY = 'server_key_test';
  const month = 'road_used_' + today.slice(0, 7);
  await db.query('delete from public.settings where key = $1', [month]);
  seq = await built();
  const usedNow = async () => Number(((await db.query('select value from public.settings where key = $1', [month])).rows[0] || {}).value || 0);
  ok('with the Google key the day is ordered by real road minutes: one call for the whole day, 25 legs counted', MATRIX.calls === 1 && MATRIX.legs === 25 && (await usedNow()) === 25 && !/h218 har|har h218/.test(seq) && seq.split(' ').length === 4, { seq, calls: MATRIX.calls, used: await usedNow() });
  const roadSeq = seq;
  seq = await built(); seq = await built();
  ok('opening the day again asks Google nothing', MATRIX.calls === 1 && seq === roadSeq, { calls: MATRIX.calls, seq });
  // Google refuses: straight lines, and the next open tries Google again.
  MATRIX.status = 403;
  await db.query(`update public.customers set lat = lat + 0.00002 where id = $1`, [ID.har]);
  seq = await built();
  ok('Google refuses: the day is still in order, by straight lines', MATRIX.calls === 2 && seq === 'h218 har gro h256', { seq, calls: MATRIX.calls });
  MATRIX.status = 200;
  seq = await built();
  ok('and the next time the day is opened Google is asked again, so one bad minute does not stick', MATRIX.calls === 3 && seq === roadSeq, { seq, calls: MATRIX.calls });
  // The month's cap.
  await db.query(`insert into public.settings (key, value) values ($1, '8990') on conflict (key) do update set value = excluded.value`, [month]);
  await db.query(`update public.customers set lat = lat + 0.00002 where id = $1`, [ID.gro]);
  seq = await built(); seq = await built();
  ok('at the month\'s cap Google is not asked (so no bill): straight lines until next month', MATRIX.calls === 3 && (await usedNow()) === 8990 && seq === 'h218 har gro h256', { seq, calls: MATRIX.calls, used: await usedNow() });
  env.ROAD_CAP = '20000';
  seq = await built();
  ok('ROAD_CAP in Cloudflare raises the cap', MATRIX.calls === 4 && seq === roadSeq && (await usedNow()) === 9015, { seq, calls: MATRIX.calls, used: await usedNow() });
  delete env.ROAD_CAP;
  env.ROAD_TIMES = 'off';
  await db.query(`update public.customers set lat = lat + 0.00002 where id = $1`, [ID.gro]);
  seq = await built();
  ok('ROAD_TIMES=off uses straight lines', MATRIX.calls === 4 && seq === 'h218 har gro h256', { seq, calls: MATRIX.calls });
  delete env.ROAD_TIMES;

  // The scooper's map.
  const rc0 = routesCalls;
  r = await call('/api/crew/drive', 'GET', null, rt);
  ok('the scooper\'s map gets the truck start, the road line, the miles and the minutes of the day\'s drive', r.status === 200 && r.d.road === true && r.d.line && r.d.miles === 1.6 && r.d.minutes === 7 && r.d.yards === 4 && r.d.start && Math.abs(r.d.start.lat - 33.4821) < 1e-6 && routesCalls === rc0 + 1, r.d);
  r = await call('/api/crew/drive', 'GET', null, rt);
  ok('asked again within ten minutes, Google is not', r.d.road === true && routesCalls === rc0 + 1);
  delete env.GOOGLE_MAPS_SERVER_KEY;
  r = await call('/api/crew/drive', 'GET', null, rt);
  ok('with no Google key the map still gets the start and straight line numbers, and draws straight lines', r.status === 200 && r.d.road === false && r.d.line === null && r.d.miles > 10 && r.d.miles < 20 && r.d.minutes > 20 && r.d.yards === 4, r.d);
  r = await call('/api/crew/drive', 'GET', null, null);
  ok('the day\'s drive needs a staff sign in', r.status === 401);
  r = await call('/api/crew/today', 'GET', null, rt);
  ok('the scooper opens the day in the same order', r.d.stops.map((x) => name[x.customer.id]).join(' ') === 'h218 har gro h256', r.d.stops.map((x) => name[x.customer.id]));
  await db.query(`delete from public.settings where key in ('route_start', 'route_start_label')`);
}

/* ---------- the route order stays inside each city and keeps itself in order (Joe via Atlas, Dec 2, 2026) ---------- */
if (!OLD) {
  console.log('\nAlways on route order: inside each city, nothing sent');
  const addD = (d, n) => new Date(Date.parse(d + 'T19:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const wdOfD = (d) => new Date(d + 'T19:00:00Z').getUTCDay();
  const D = addD(today, 4), wdD = wdOfD(D), otherWd = (wdD + 1) % 7;
  await call('/api/office/team', 'POST', { name: 'Cora City', email: 'cora@example.com', phone: '623-555-0188', role: 'scooper' }, owner);
  const cora = (await db.query(`select id from public.staff where email = 'cora@example.com'`)).rows[0].id;
  await db.query(`insert into public.settings (key, value) values ('route_start', '33.4821,-112.5063') on conflict (key) do update set value = excluded.value`);
  // Buckeye (85326) and Goodyear (85338) on one day. g_edge is a Goodyear house that sits right between the Buckeye
  // houses, so the shortest drive by distance alone would weave it in. The route must keep each city together.
  const C = {
    b1: ['85326', 'buckeye', 33.4221, -112.5209], b2: ['85326', 'buckeye', 33.4308, -112.5541], b3: ['85326', 'buckeye', 33.3983, -112.5742],
    g1: ['85338', 'goodyear', 33.4445, -112.3955], g2: ['85338', 'goodyear', 33.4112, -112.4547], g_edge: ['85338', 'goodyear', 33.4260, -112.5400]
  }, CID = {};
  for (const k of Object.keys(C)) {
    CID[k] = await authUser('city-' + k + '@example.com');
    await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit, lat, lng, scooper_id, service_day, service_time)
      values ($1,$2,$3,'6235550400',$4,$5,$6,'week',1,'trialing',false,$7,$8,$9,$10,'08:00')`, [CID[k], 'city-' + k + '@example.com', 'City ' + k, k + ' Way', C[k][0], C[k][1], C[k][2], C[k][3], cora, wdD]);
  }
  const cname = Object.fromEntries(Object.keys(CID).map((k) => [CID[k], k]));
  const area = (k) => C[k][1];
  const seqOf = async (date) => (await db.query(`select s.customer_id from public.stops s join public.routes r on r.id = s.route_id where r.staff_id = $1 and s.day = $2 and s.status = 'scheduled' order by s.position, s.id`, [cora, date])).rows.map((x) => cname[x.customer_id]).join(' ');
  const msgs = async () => Number((await db.query('select count(*) as n from public.messages')).rows[0].n);
  const blocks = (seq) => { const a = seq.split(' ').map(area), runs = a.filter((x, i) => i === 0 || x !== a[i - 1]); return { runs, whole: new Set(a).size === runs.length }; };
  const m0 = await msgs();
  r = await call('/api/office/plan', 'POST', { date: D }, owner);
  let seq = await seqOf(D);
  ok('optimize on a day with two cities: all six houses are on the route', r.status === 200 && seq.split(' ').length === 6, { status: r.status, seq });
  ok('each city is one block: the Goodyear house between the Buckeye houses is not woven in', blocks(seq).whole && blocks(seq).runs.length === 2, seq);
  // Inside a block it is the shortest drive from where the block starts (brute force, straight lines times 1.35 like the app).
  const R = 3958.8, rad = (x) => x * Math.PI / 180, mi = (a, b) => { const h = Math.sin(rad(b[2] - a[2]) / 2) ** 2 + Math.cos(rad(a[2])) * Math.cos(rad(b[2])) * Math.sin(rad(b[3] - a[3]) / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
  const perm = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => perm([...a.slice(0, i), ...a.slice(i + 1)]).map((q) => [x, ...q])));
  const shortest = (from, keys) => { let best = null; for (const q of perm(keys)) { let t = 0, at = from; for (const k of q) { t += mi(at, C[k]); at = C[k]; } if (!best || t < best.t - 1e-9) best = { t, q }; } return best.q.join(' '); };
  const order = seq.split(' '), firstCity = area(order[0]), part1 = order.slice(0, 3), part2 = order.slice(3);
  const home = [0, 0, 33.4821, -112.5063];
  ok('inside the first city the drive is the shortest from the truck start', part1.join(' ') === shortest(home, part1), { seq, want: shortest(home, part1) });
  ok('inside the second city it is the shortest from where the first city ended', part2.join(' ') === shortest(C[part1[2]], part2), { seq, want: shortest(C[part1[2]], part2) });
  { const orderCost = (list) => list.reduce((t, k, i) => t + (i === 0 ? mi(home, C[k]) : mi(C[list[i - 1]], C[k])), 0);
    const bk = ['b1', 'b2', 'b3'], gk = ['g_edge', 'g2', 'g1'], bFirst = shortest(home, bk).split(' '), gFirst = shortest(home, gk).split(' ');
    const a = bFirst.concat(shortest(C[bFirst[2]], gk).split(' ')), b = gFirst.concat(shortest(C[gFirst[2]], bk).split(' '));
    ok('and the cities go in the order with the least driving', orderCost(seq.split(' ')) <= Math.min(orderCost(a), orderCost(b)) + 1e-6, { seq, a: a.join(' '), b: b.join(' ') }); }
  ok('optimize sends nothing: no message of any kind was made', (await msgs()) === m0, { before: m0, after: await msgs() });
  ok('and nobody was moved: every house still has the same weekday', (await db.query(`select count(*)::int as n from public.customers where scooper_id = $1 and service_day = $2`, [cora, wdD])).rows[0].n === 6);

  // A morning house is never put behind an afternoon house, even when it would save driving.
  r = await call('/api/office/customer', 'POST', { id: CID.b1, service_time: '13:00' }, owner);
  seq = await seqOf(D);
  ok('an Afternoon house goes after every Morning house, and each city is still one block', blocks(seq).whole && seq.split(' ').indexOf('b1') > Math.max(...['g_edge', 'g2', 'g1', 'b2', 'b3'].map((k) => seq.split(' ').indexOf(k))), seq);
  await call('/api/office/customer', 'POST', { id: CID.b1, service_time: '08:00' }, owner);
  await call('/api/office/plan', 'POST', { date: D }, owner);

  // Always on: a house is moved onto the day by the office, with no button pressed.
  const MV = await authUser('city-mv@example.com');
  await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit, lat, lng, scooper_id, service_day, service_time)
    values ($1,'city-mv@example.com','City mv','6235550401','mv Way','85326','buckeye','week',1,'trialing',false,33.4015,-112.5600,$2,$3,null)`, [MV, cora, otherWd]);
  cname[MV] = 'mv';
  C.mv = ['85326', 'buckeye', 33.4015, -112.5600];
  const m1 = await msgs();
  r = await call('/api/office/customer', 'POST', { id: MV, service_day: wdD }, owner);
  seq = await seqOf(D);
  ok('moving a house to the day (no time yet, so nobody is told) puts it on the route in order by itself', r.status === 200 && seq.split(' ').includes('mv') && blocks(seq).whole, { status: r.status, seq });
  ok('and that sent nothing', (await msgs()) === m1, { before: m1, after: await msgs() });
  // A pause takes the house off the route, and the rest is put in order again.
  const before = seq;
  r = await call('/api/office/customer', 'POST', { id: MV, pause_from: addD(today, 1), pause_until: addD(D, 1) }, owner);
  seq = await seqOf(D);
  ok('pausing a house takes it off the days inside the pause and the rest stays in order, city by city', r.status === 200 && !seq.split(' ').includes('mv') && seq.split(' ').length === 6 && blocks(seq).whole, { before, seq });
  ok('pausing sent nothing', (await msgs()) === m1, { before: m1, after: await msgs() });
  // A house set by hand keeps its place first, and a new map pin puts the day in order again.
  r = await call('/api/office/customer', 'POST', { id: CID.g2, stop_order: 1 }, owner);
  seq = await seqOf(D);
  ok('a place set by hand goes first and the rest is in order again, by itself', r.status === 200 && seq.startsWith('g2 '), seq);
  r = await call('/api/office/customer', 'POST', { id: CID.g2, stop_order: '' }, owner);
  seq = await seqOf(D);
  ok('taking the place off puts the shortest city blocks back, by itself', r.status === 200 && blocks(seq).whole && blocks(seq).runs.length === 2, seq);
  ok('none of that sent a message', (await msgs()) === m1, { before: m1, after: await msgs() });
  await db.query(`delete from public.settings where key in ('route_start', 'route_start_label')`);
}


/* ---------- city-first sign up (Joe via Atlas, Dec 2, 2026) ---------- */
if (!OLD) {
  console.log('\nCity-first sign up: the city day first, nearest yards only on that day');
  const settle = async () => { while (waits.length) await Promise.all(waits.splice(0)); };
  const signUp = async (email, name, zip, area, plan, pin) => {
    const id = await authUser(email);
    await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit, lat, lng) values ($1,$2,$3,'6235550500','City First St',$4,$5,$6,1,'checkout',true,$7,$8)`, [id, email, name, zip, area, plan, pin ? pin[0] : null, pin ? pin[1] : null]);
    const evt = JSON.stringify({ type: 'customer.subscription.created', data: { object: { id: 'sub_cf_' + email.slice(0, 8), customer: 'cus_cf_' + email.slice(0, 8), status: 'trialing', metadata: { user_id: id } } } });
    const t = Math.floor(Date.now() / 1000);
    env.STRIPE_WEBHOOK_SECRET = env.STRIPE_WEBHOOK_SECRET || 'whsec_test';
    env.STRIPE_SECRET_KEY = env.STRIPE_SECRET_KEY || 'sk_test_1';
    const sig = crypto.createHmac('sha256', env.STRIPE_WEBHOOK_SECRET).update(t + '.' + evt).digest('hex');
    await worker.fetch(new Request('https://arizonapetwaste.com/api/stripe-webhook', { method: 'POST', body: evt, headers: { 'stripe-signature': 't=' + t + ',v1=' + sig } }), env, ctx);
    await settle();
    return (await db.query('select * from public.customers where id = $1', [id])).rows[0];
  };
  const msgN = async () => Number((await db.query('select count(*) as n from public.messages')).rows[0].n);
  // A Buckeye yard already on Tuesday, close to the Census pin the new sign ups will get (33.4801, -112.5501).
  const bDay = await authUser('cityfirst-b@example.com');
  await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit, lat, lng, service_day, service_time, scooper_id)
    values ($1,'cityfirst-b@example.com','Cityfirst Buckeye','6235550501','B Yard','85326','buckeye','week',1,'trialing',false,33.4780,-112.5520,2,'08:00',$2)`, [bDay, maria.id]);
  const beforeDay = (await db.query('select service_day, service_time from public.customers where id = $1', [bDay])).rows[0];
  // Fill area_days directly. The office area save would also give a day to houses that have none, so it is not used here.
  await db.query(`insert into public.area_days (area, day) values ('goodyear',1),('buckeye',2),('litchfield',3),('citrus',3)
    on conflict (area) do update set day = excluded.day`);
  const m0 = await msgN();
  const gy = await signUp('cityfirst-g@example.com', 'Cityfirst Goodyear', '85338', 'goodyear', 'week');
  ok('a Goodyear sign up near a Tuesday Buckeye yard gets Monday, Goodyear\'s day, not Tuesday', gy.status === 'trialing' && gy.service_day === 1, { day: gy.service_day, lat: gy.lat, lng: gy.lng, status: gy.status });
  ok('the existing Buckeye yard kept its Tuesday and its time', (await db.query('select service_day, service_time from public.customers where id = $1', [bDay])).rows[0].service_day === 2
    && (await db.query('select service_time from public.customers where id = $1', [bDay])).rows[0].service_time === beforeDay.service_time);
  const gy2 = await signUp('cityfirst-g2@example.com', 'Cityfirst Goodyear Two', '85395', 'goodyear', 'week');
  ok('a second Goodyear sign up also lands on Monday, and can match the first Goodyear yard\'s scooper', gy2.service_day === 1, { day: gy2.service_day, scooper: gy2.scooper_id, first: gy.scooper_id });
  const wad = await signUp('cityfirst-w@example.com', 'Cityfirst Waddell', '85355', 'citrus', 'eow');
  ok('a Waddell sign up gets Wednesday, Citrus Park\'s day', wad.service_day === 3, { day: wad.service_day, eow: wad.eow_week });
  const kinds = (await db.query(`select kind, channel, count(*)::int as n from public.messages where customer_id in ($1,$2,$3) group by 1,2 order by 1,2`, [gy.id, gy2.id, wad.id])).rows;
  ok('those sign ups sent no day, change or night-before message (a welcome email from booking is the usual one, not a schedule notice)',
    kinds.every((x) => x.kind === 'welcome' && x.channel === 'email') &&
    (await db.query(`select count(*)::int as n from public.messages where kind in ('day_set','visit_change','night_before') and customer_id in ($1,$2,$3)`, [gy.id, gy2.id, wad.id])).rows[0].n === 0, kinds);
  // Unmapped city: the old closest-yard rule.
  const px = await signUp('cityfirst-x@example.com', 'Cityfirst Other', '85326', 'phoenix', 'week', [33.4779, -112.5521]);
  ok('an unmapped city still joins the closest yard within 4 miles (the Tuesday Buckeye yard)', px.service_day === 2, { day: px.service_day, area: px.area });
  // Empty area_days still uses the built-in city days.
  await db.query('delete from public.area_days');
  const lp = await signUp('cityfirst-l@example.com', 'Cityfirst Litchfield', '85340', 'litchfield', 'week');
  ok('with no area_days row, a Litchfield Park sign up still gets Wednesday from the built-in city days', lp.service_day === 3, { day: lp.service_day });
}

/* ---------- Cloudflare's limit: 50 requests out for each request in (free plan) ----------
   Dec 14 and Dec 20, 2026: six visits the next day. The evening run hit the limit on the fifth text, so one customer's
   text stayed "sending" for good and the sixth waited an hour. Here the pretend network refuses request 51, like Cloudflare. */
if (!OLD) {
  console.log('\nThe evening run stays under the limit on requests');
  await db.query(`delete from public.stops where day = $1`, [new Date(Date.now() - 7 * 3600e3 + 864e5).toISOString().slice(0, 10)]);
  await db.query(`update public.customers set status = 'canceled'`);
  await db.query(`update public.messages set status = 'skipped' where status in ('queued', 'sending')`);
  const tmr = new Date(Date.now() - 7 * 3600e3 + 864e5).toISOString().slice(0, 10), wdT = new Date(tmr + 'T19:00:00Z').getUTCDay();
  Object.assign(env, { SMS_HOURS: '0-24', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tw', TWILIO_MESSAGING_SERVICE_SID: 'MG1', RESEND_API_KEY: 're_1', CRON_SECRET: env.CRON_SECRET || 'cron-secret-cron-secret' });
  delete env.SMS_TEST_ALLOWLIST; delete env.REQ_MAX;
  const N = 14, ids = [];
  for (let i = 0; i < N; i++) {
    const id = await authUser('cap' + i + '@example.com'); ids.push(id);
    await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit, service_day, service_time, scooper_id, lat, lng) values ($1,$2,$3,$4,$5,'85326','buckeye','week',1,'active',true,$6,'08:00',$7,$8,$9)`,
      [id, 'cap' + i + '@example.com', 'Cap ' + i, '62355530' + String(10 + i), i + ' Cap St', wdT, maria.id, 33.4 + i / 200, -112.5 - i / 300]);
  }
  const plain = globalThis.fetch; let n = 0, over = 0, most = 0;
  globalThis.fetch = async (u, init) => { if (++n > 50) { over++; throw new Error('Too many subrequests.'); } return plain(u, init); };
  const t0 = TW.sent.length; let calls = 0, last;
  for (; calls < 30; ) { n = 0; last = await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET }); calls++; most = Math.max(most, n); if (!last.d || !last.d.left) break; }
  globalThis.fetch = plain;
  const rows = (await db.query(`select status, channel, count(*)::int as n from public.messages where kind = 'night_before' and customer_id = any($1) group by 1,2 order by 1,2`, [ids])).rows;
  const got = TW.sent.slice(t0).map((x) => x.to);
  ok('no call goes over the limit', over === 0 && most <= 50, { most, over, calls });
  ok('every customer of tomorrow gets one night before text and one email, in as many calls as it takes', got.length === N && new Set(got).size === N && rows.length === 2 && rows.every((x) => x.status === 'sent' && x.n === N), rows);
  // A call that dies after the claim leaves a text at "sending". The next evening run takes it up once it is two minutes old.
  const stuck = (await db.query(`select id, to_addr from public.messages where kind = 'night_before' and channel = 'sms' and customer_id = $1`, [ids[0]])).rows[0];
  await db.query(`update public.messages set status = 'sending', provider_id = null, sent_at = now() where id = $1`, [stuck.id]);
  let t1 = TW.sent.length;
  await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
  ok('a text that is going out right now is left alone', TW.sent.length === t1, TW.sent.length - t1);
  await db.query(`update public.messages set sent_at = now() - interval '10 minutes' where id = $1`, [stuck.id]);
  await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
  ok('a text stuck at "sending" goes out with the next evening run, once', TW.sent.length === t1 + 1 && TW.sent[t1].to === '+1' + stuck.to_addr && (await db.query('select status from public.messages where id = $1', [stuck.id])).rows[0].status === 'sent', TW.sent.length - t1);
}

// Tomorrow's night before texts, even with trialing plans on file, and a day text held overnight (Dec 28, 2026).
if (!OLD) {
  console.log('\nNight before for tomorrow, and texts held overnight');
  await db.query(`update public.messages set status = 'skipped' where status in ('queued', 'sending')`);
  await db.query(`update public.customers set status = 'canceled' where email like 'sun%@example.com' or email = 'held-night@example.com'`);
  Object.assign(env, { SMS_HOURS: '0-24', TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'twilio_token_test', TWILIO_MESSAGING_SERVICE_SID: 'MGtest', RESEND_API_KEY: 're_test', CRON_SECRET: env.CRON_SECRET || 'cron-secret-for-tests-1234', REQ_MAX: '100000' });
  delete env.SMS_TEST_ALLOWLIST;
  const tmr = new Date(Date.now() - 7 * 3600e3 + 864e5).toISOString().slice(0, 10), wdT = new Date(tmr + 'T19:00:00Z').getUTCDay();
  const ids = [];
  for (let i = 0; i < 5; i++) {
    const id = await authUser('sun' + i + '@example.com'); ids.push(id);
    await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit, service_day, service_time, scooper_id, lat, lng) values ($1,$2,$3,$4,$5,'85338','goodyear','week',1,'active',true,$6,'08:00',$7,$8,$9)`,
      [id, 'sun' + i + '@example.com', 'Sunday ' + i, '62355505' + String(10 + i), i + ' Sunday St', wdT, maria.id, 33.41 + i / 200, -112.41]);
  }
  const t0 = TW.sent.length;
  let left = 1, calls = 0, last;
  while (left && calls < 12) { last = await call('/api/office/night-before', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET }); calls++; left = last.d && last.d.left; }
  const night = (await db.query(`select customer_id, status from public.messages where kind = 'night_before' and channel = 'sms' and customer_id = any($1)`, [ids])).rows;
  ok('the evening run writes and sends a night before text for each of the five yards due tomorrow', night.length === 5 && night.every((x) => x.status === 'sent' || x.status === 'delivered') && TW.sent.length >= t0 + 5, { night, calls, last: last && last.d, sent: TW.sent.length - t0 });

  env.SMS_HOURS = '0-0';
  const held = await authUser('held-night@example.com');
  await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, texts_visit, scooper_id, lat, lng) values ($1,'held-night@example.com','Held Night','6235550599','9 Held St','85340','litchfield','week',1,'active',true,$2,33.53,-112.35)`, [held, maria.id]);
  // The day after tomorrow, never tomorrow: a yard due tomorrow gets the night before text and no day text (nightCovers).
  // A fixed Wednesday here failed on every Tuesday.
  r = await call('/api/office/customer', 'POST', { id: held, service_day: (wdT + 1) % 7, service_time: '13:00' }, owner);
  const row = (await db.query(`select * from public.messages where customer_id = $1 and kind = 'day_set' and channel = 'sms'`, [held])).rows[0];
  ok('a day text written outside the hours stays queued', row && row.status === 'queued' && !TW.sent.some((x) => x.to === '+16235550599'), { told: r.d && r.d.told, row });
  env.SMS_HOURS = '8-19';
  const azHour = Number(new Date(Date.now() - 7 * 3600e3).toISOString().slice(11, 13));
  if (azHour < 8 || azHour >= 19) {
    r = await call('/api/office/sms-flush', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
    ok('outside the text hours the morning flush sends nothing', r.status === 200 && (await db.query(`select status from public.messages where id = $1`, [row.id])).rows[0].status === 'queued', r.d);
  }
  env.SMS_HOURS = '0-24';
  r = await call('/api/office/sms-flush', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
  ok('once the hours are open the held day text goes out', (await db.query(`select status, provider_id from public.messages where id = $1`, [row.id])).rows[0].status === 'sent' && TW.sent.some((x) => x.to === '+16235550599'), { flush: r.d });
  const n1 = TW.sent.length;
  await call('/api/office/sms-flush', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
  ok('a second flush does not send that day text again', TW.sent.length === n1, TW.sent.length - n1);
  delete env.SMS_HOURS;
}

// Cash to collect (Joe, Dec 28, 2026: "remind us for cash payment, end of the month please", "in the app", "leave a button
// there so juan can click it"). The clock is moved to the days that matter: Date.now is what the server goes by.
{
  console.log('\nCash to collect at the end of the month');
  const now0 = Date.now, at = (iso) => { const gap = Date.parse(iso) - now0(); Date.now = () => now0() + gap; };
  const mk = async (key, more) => {
    const id = await authUser('cash-' + key + '@example.com');
    const c = Object.assign({ status: 'active', plan: 'week', dogs: 1, sub: null }, more);
    await db.query(`insert into public.customers (id, email, name, phone, address, zip, area, plan, dogs, status, stripe_subscription_id, scooper_id, lat, lng) values ($1,$2,$3,'6235550700',$4,'85326','buckeye',$5,$6,$7,$8,$9,33.37,-112.58)`,
      [id, 'cash-' + key + '@example.com', 'Cash ' + key, key + ' Cash St', c.plan, c.dogs, c.status, c.sub, maria.id]);
    return id;
  };
  const visit = async (id, day, status = 'done') => {
    const rt = (await db.query(`insert into public.routes (day, staff_id, status) values ($1,$2,'live') on conflict (day, staff_id) do update set status = 'live' returning id`, [day, maria.id])).rows[0].id;
    return (await db.query(`insert into public.stops (route_id, customer_id, day, status, code) values ($1,$2,$3,$4,$5) returning id`, [rt, id, day, status, 'C' + crypto.randomBytes(4).toString('hex').toUpperCase()])).rows[0].id;
  };
  const rowsOf = async (id) => NOCASH ? [] : (await db.query('select month, cents, status, marked_at, staff_id from public.cash_due where customer_id = $1 order by month', [id])).rows;
  const mt = await (async () => { await call('/api/staff/code', 'POST', { email: 'maria@example.com' }); return (await call('/api/staff/verify', 'POST', { email: 'maria@example.com', code: '123456' })).d.session.access_token; })();
  // Nobody else in this test database is a cash customer: everyone made above with no Stripe plan gets a made up one.
  await db.query(`update public.customers set stripe_subscription_id = 'sub_test_' || left(id::text, 8) where status = 'active' and stripe_subscription_id is null`);

  // Steve's own dates: his first visit is Tuesday, December 29, 2026.
  const steve = await mk('steve'), card = await mk('card', { sub: 'sub_card_1' }), gone = await mk('gone', { status: 'canceled' }), away = await mk('away'), three = await mk('three', { dogs: 3 }), quiet = await mk('quiet'), locked = await mk('locked');
  await visit(steve, '2026-12-29'); await visit(card, '2026-12-08'); await visit(card, '2026-12-29'); await visit(gone, '2026-12-08'); await visit(three, '2026-12-08');
  await visit(away, '2026-12-01');
  at('2026-12-24T18:00:00Z');
  r = await call('/api/office/day', 'GET', null, owner);
  ok('before the last 7 days of the month nothing is asked', r.status === 200 && Array.isArray(r.d.cash) && r.d.cash.length === 0, r.d.cash);
  if (NOCASH) {
    at('2027-01-26T18:00:00Z');
    r = await call('/api/office/day', 'GET', null, owner);
    const m = await call('/api/office/money', 'GET', null, owner), t = await call('/api/crew/today', 'GET', null, mt);
    ok('with no cash table yet the Schedule, Money and My route open as before, with no cash on them', r.status === 200 && r.d.cash.length === 0 && m.status === 200 && m.d.cash.list.length === 0 && t.status === 200, [r.status, m.status, t.status]);
  } else {
    at('2026-12-30T18:00:00Z');
    r = await call('/api/office/day', 'GET', null, owner);
    ok('someone who starts in the last week of December is not asked for December', !(await rowsOf(steve)).length && !r.d.cash.some((x) => x.customerId === steve), r.d.cash);
    ok('a cash customer we worked for all month is asked, at the price of their plan (3 dogs)', r.d.cash.some((x) => x.customerId === three && x.label === 'December' && x.cents === PRICE3 && x.status === 'due' && !x.late), r.d.cash);
    ok('a card customer and a canceled customer are never asked', !r.d.cash.some((x) => x.customerId === card || x.customerId === gone));
    let m = await call('/api/office/money', 'GET', null, owner);
    ok('Money names the cash customers and says when the next reminder is: January 25', m.d.cash.customers.some((x) => x.id === steve && x.monthly === 8900) && !m.d.cash.customers.some((x) => x.id === card) && m.d.cash.next === '2027-01-25', m.d.cash);

    for (const d of ['2027-01-05', '2027-01-12', '2027-01-19']) await visit(steve, d);
    await visit(quiet, '2027-01-12', 'scheduled'); await visit(locked, '2027-01-05', 'cant'); await visit(locked, '2027-01-12', 'skipped');
    const stopId = await visit(steve, '2027-01-26', 'scheduled');
    at('2027-01-24T18:00:00Z');
    r = await call('/api/office/day', 'GET', null, owner);
    ok('January 24: not yet', !r.d.cash.some((x) => x.customerId === steve));
    ok('December was never tapped for the other customer, so it is still there and it is late', r.d.cash.some((x) => x.customerId === three && x.label === 'December' && x.late), r.d.cash);
    at('2027-01-25T18:00:00Z');
    const two = await Promise.all([call('/api/office/day', 'GET', null, owner), call('/api/office/day', 'GET', null, owner), call('/api/crew/today', 'GET', null, mt)]);
    let rows = await rowsOf(steve);
    ok('January 25: Steve is on the list, $89 for January, once, even when three phones open the app together', two.every((x) => x.status === 200) && rows.length === 1 && rows[0].month === '2027-01-01' && rows[0].cents === 8900 && rows[0].status === 'due', rows);
    ok('someone we did no work for in January is not asked for January', !(await rowsOf(away)).some((x) => x.month === '2027-01-01'), await rowsOf(away));
    ok('a cleanup nobody tapped Done on still counts: the reminder comes', (await rowsOf(quiet)).filter((x) => x.month === '2027-01-01' && x.status === 'due').length === 1, await rowsOf(quiet));
    ok('visits that were skipped or could not be done do not count', !(await rowsOf(locked)).length, await rowsOf(locked));

    at('2027-01-26T18:00:00Z');
    r = await call('/api/crew/today', 'GET', null, mt);
    let k = (r.d.stops.find((x) => x.id === stopId) || { customer: {} }).customer.cash;
    ok('at the yard the scooper is asked to collect $89 for January', k && k.length === 1 && k[0].cents === 8900 && k[0].label === 'January' && k[0].status === 'due', k || r.d);
    ok('no other yard on his route shows it', r.d.stops.filter((x) => x.id !== stopId).every((x) => !x.customer.cash));
    r = await call('/api/crew/cash', 'POST', { stopId: 99999999, cashId: k[0].id }, mt);
    ok('a yard that is not his is refused', r.status === 404 && (await rowsOf(steve))[0].status === 'due');
    const other = (await db.query('select id from public.cash_due where customer_id = $1', [three])).rows[0].id;
    r = await call('/api/crew/cash', 'POST', { stopId, cashId: other }, mt);
    ok('and so is the cash of another customer', r.status === 404 && (await rowsOf(three))[0].status === 'due');
    r = await call('/api/crew/cash', 'POST', { stopId, cashId: 'x' }, mt);
    ok('a broken id is refused', r.status === 404);
    const tapped = new Date(Date.now() - 20 * 60e3).toISOString();
    r = await call('/api/crew/cash', 'POST', { stopId, cashId: k[0].id, at: tapped }, mt);
    k = r.d.stops.find((x) => x.id === stopId).customer.cash; rows = await rowsOf(steve);
    ok('Got the cash: saved with who and when, a tap that waited for signal keeps its own time', r.status === 200 && rows[0].status === 'paid' && rows[0].staff_id === maria.id && Date.parse(rows[0].marked_at) === Date.parse(tapped) && k[0].status === 'paid' && k[0].by === 'Maria Lopez' && k[0].mine === true, [rows, k]);
    await call('/api/crew/cash', 'POST', { stopId, cashId: k[0].id }, mt);
    await call('/api/office/cash', 'POST', { id: k[0].id, action: 'got' }, owner);
    ok('tapped again, there and in the office: the first name and time stay', Date.parse((await rowsOf(steve))[0].marked_at) === Date.parse(tapped) && (await rowsOf(steve))[0].staff_id === maria.id);
    r = await call('/api/office/day', 'GET', null, owner);
    ok('the office sees who has the cash', r.d.cash.some((x) => x.customerId === steve && x.status === 'paid' && x.by === 'Maria Lopez'), r.d.cash);
    r = await call('/api/crew/cash', 'POST', { stopId, cashId: k[0].id, undo: true }, mt);
    ok('he takes his own tap back', r.status === 200 && (await rowsOf(steve))[0].status === 'due' && (await rowsOf(steve))[0].marked_at === null);
    r = await call('/api/office/cash', 'POST', { id: k[0].id, action: 'got' }, owner);
    ok('the office taps it on the Schedule', r.status === 200 && r.d.cash.some((x) => x.id === k[0].id && x.status === 'paid' && x.by === 'Joe'), r.d);
    r = await call('/api/crew/cash', 'POST', { stopId, cashId: k[0].id, undo: true }, mt);
    ok('the scooper cannot take back a tap of the office', r.status === 404 && (await rowsOf(steve))[0].status === 'paid', r.d.error);

    r = await call('/api/office/cash', 'POST', { id: other, action: 'off' }, owner);
    ok('Not owed: off the list', r.status === 200 && r.d.cash.some((x) => x.id === other && x.status === 'off'));
    at('2027-01-31T18:00:00Z');
    await call('/api/office/day', 'GET', null, owner);
    ok('a month that was tapped, or is not owed, never comes back on its own', (await rowsOf(steve)).filter((x) => x.month === '2027-01-01').every((x) => x.status === 'paid') && (await rowsOf(three)).filter((x) => x.month === '2026-12-01').every((x) => x.status === 'off'));
    r = await call('/api/office/cash', 'POST', { id: other, action: 'undo' }, owner);
    ok('the office undoes it', r.d.cash.some((x) => x.id === other && x.status === 'due' && x.late));
    r = await call('/api/office/cash', 'POST', { id: other, action: 'steal' }, owner);
    ok('an action we do not know is refused', r.status === 400);
    r = await call('/api/office/cash', 'POST', { id: other, action: 'got' }, mt);
    ok('a scooper cannot use the office button', r.status === 403);
    r = await call('/api/office/cash', 'POST', { id: other, action: 'got' });
    ok('and nobody can without a sign in', r.status === 401);

    // Nobody opens the app in the last week of February: the morning run makes the list.
    for (const d of ['2027-02-02', '2027-02-09']) await visit(steve, d);
    at('2027-02-22T15:05:00Z');
    r = await call('/api/office/sms-flush', 'POST', {}, null, { 'x-cron-secret': env.CRON_SECRET });
    ok('the morning run puts February on the list, 7 days before the month ends', r.status === 200 && (await rowsOf(steve)).some((x) => x.month === '2027-02-01' && x.status === 'due'), await rowsOf(steve));

    // Never to the customer.
    users['cash_tok'] = { id: steve, email: 'cash-steve@example.com' };
    const code = (await db.query('select code from public.stops where id = $1', [stopId])).rows[0].code;
    const seen = [await call('/api/me', 'GET', null, 'cash_tok'), await call('/api/me/visits', 'GET', null, 'cash_tok'), await call('/api/track/' + code, 'GET')];
    ok('the customer sees none of it: not in My Yard, the visit list or the truck link', seen.every((x) => !/cash_due|"cash"/.test(JSON.stringify(x.d))), seen.map((x) => x.status));
    ok('and no text or email is written for it', !(await db.query("select 1 from public.messages where customer_id = $1 and body ilike '%cash%'", [steve])).rows.length);
  }
  Date.now = now0;
}

/* The full audit (Dec 21, 2026). The Schedule says how many leads wait and when the evening run is late, the Texts log can
   show only the replies or only what did not send, and the truck link does not promise a spray to a no spray customer. */
if (!OLD) {
  console.log('\nThe audit of Dec 21, 2026');
  const day0 = new Date(Date.now() - 7 * 3600e3).toISOString().slice(0, 10);
  const open = async (build) => (await call('/api/office/day?date=' + day0 + (build ? '&build=1' : ''), 'GET', null, owner)).d;
  const ran = (hours) => db.query(`insert into public.settings (key, value) values ('night_before_ran_at', $1) on conflict (key) do update set value = excluded.value`, [new Date(Date.now() - hours * 3600e3).toISOString()]);
  const n0 = (await db.query(`select count(*)::int as n from public.leads where status = 'new'`)).rows[0].n;
  await db.query(`insert into public.leads (name, phone, status, kind) values ('Audit Lead', '6235550990', 'new', 'signup_request')`);
  let d = await open(true);
  ok('the Schedule says how many new leads wait', d.newLeads === n0 + 1, [d.newLeads, n0]);
  ok('a plain refresh does not look again (it runs every few seconds)', (await open(false)).newLeads === undefined);
  await db.query(`delete from public.settings where key = 'night_by_hand'`);
  await ran(3); ok('an evening run three hours ago is on time', (await open(true)).nightLate === false);
  await ran(30); ok('no evening run in 30 hours is late', (await open(true)).nightLate === true);
  { const k = env.TWILIO_ACCOUNT_SID; delete env.TWILIO_ACCOUNT_SID; ok('with texts off nothing is late', (await open(true)).nightLate === false); env.TWILIO_ACCOUNT_SID = k; }
  const byHand = await call('/api/office/night-before', 'POST', {}, owner);
  ok('sent by hand with nothing left: the red box is gone for today, and the evening run still counts as late in Health', byHand.d.left === 0 && (await open(true)).nightLate === false
    && Date.now() - Date.parse((await db.query(`select value from public.settings where key = 'night_before_ran_at'`)).rows[0].value) > 26 * 3600e3, byHand.d);
  await db.query(`update public.settings set value = '2026-01-01' where key = 'night_by_hand'`);
  ok('the next day it shows again if the evening run is still off', (await open(true)).nightLate === true);
  await ran(1);
  const cu = (await db.query(`select id from public.customers where email = 'cap0@example.com'`)).rows[0].id;
  await db.query(`insert into public.messages (customer_id, kind, channel, to_addr, body, status) values ($1, 'reply', 'sms', '6235553010', 'Audit reply', 'received'), ($1, 'done', 'sms', '6235553010', 'Audit failed', 'failed')`, [cu]);
  const log = async (show) => (await call('/api/office/texts' + (show ? '?show=' + show : ''), 'GET', null, owner)).d.log;
  const all = await log(''), rep = await log('replies'), bad = await log('failed'), odd = await log('nope');
  ok('the Texts log: Replies shows only replies', rep.length > 0 && rep.every((x) => x.status === 'received') && rep.some((x) => x.body === 'Audit reply'), rep.length);
  ok('Did not send shows only what failed', bad.length > 0 && bad.every((x) => x.status === 'failed') && bad.some((x) => x.body === 'Audit failed'), bad.length);
  ok('All shows both, and a made up filter is All', all.some((x) => x.body === 'Audit reply') && all.some((x) => x.body === 'Audit failed') && odd.length === all.length, [all.length, odd.length]);
  // A reply someone took care of: both owners see it, and it can go back on the list.
  const rep1 = (await db.query(`select id from public.messages where body = 'Audit reply'`)).rows[0].id, repOf = async () => (await call('/api/office/texts?show=replies', 'GET', null, owner)).d.log.find((x) => x.id === rep1);
  ok('a new reply has nobody on it', (await repOf()).sent_by === null);
  r = await call('/api/office/text', 'POST', { id: rep1, status: 'answered' }, owner);
  ok('answered: it keeps its place in the log and says who took it', r.status === 200 && (await repOf()).status === 'received' && !!(await repOf()).sent_by, await repOf());
  await call('/api/office/text', 'POST', { id: rep1, status: 'answered', open: true }, owner);
  ok('and it can go back on the list', (await repOf()).sent_by === null);
  ok('a scooper cannot mark one answered', (await call('/api/crew/text', 'POST', { id: rep1, status: 'answered' }, mt)).status === 400);
  // The truck link for a visit happening now.
  const rt = (await db.query(`insert into public.routes (day, staff_id, status) values ($1, $2, 'live') on conflict (day, staff_id) do update set status = 'live' returning id`, [day0, maria.id])).rows[0].id;
  await db.query('delete from public.stops where route_id = $1', [rt]);
  const vis = (await db.query(`insert into public.stops (route_id, day, customer_id, position, status, code, arrived_at) values ($1, $2, $3, 1, 'here', 'AUD123', now()) returning id`, [rt, day0, cu])).rows[0].id;
  r = await call('/api/track/AUD123', 'GET');
  ok('truck link, in the yard: nothing about spray for most customers', r.d.status === 'here' && r.d.noSpray === undefined, r.d);
  await db.query('update public.customers set skip_spray = true where id = $1', [cu]);
  r = await call('/api/track/AUD123', 'GET');
  ok('a no spray customer: the page knows not to say we spray', r.d.noSpray === true, r.d);
  await db.query(`update public.stops set status = 'done', done_at = now() - interval '9 days' where id = $1`, [vis]);
  r = await call('/api/track/AUD123', 'GET');
  ok('an old link says where the photos are', r.d.expired === true && /My Yard/.test(r.d.message) && !/has ended/.test(r.d.message), r.d);
}

console.log('\n' + pass + ' passed, ' + failN + ' failed');
await db.end();
globalThis.fetch = realFetch;
process.exit(failN ? 1 : 0);
