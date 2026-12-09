// The booking events (Dec 8, 2026): each real booking sends Meta StartTrial and Subscribe, and GA4 sign_up, once.
// The browser copy and the server copy (Conversions API) share one event id, bk_ plus the Stripe card form id, so Meta
// counts the pair once. The page also remembers the ids it sent, so a reload or Back never sends them again.
// Runs the built /book page in jsdom. Run `npm run build` first. Nothing is sent anywhere.
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM, ResourceLoader } from 'jsdom';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra ? ' ' + JSON.stringify(extra) : '')); } };
class Disk extends ResourceLoader {
  fetch(url) {
    const u = new URL(url);
    if (u.pathname.startsWith('/api/')) return Promise.resolve(Buffer.from('{}'));
    const f = path.join(DIST, u.pathname);
    return fs.existsSync(f) && fs.statSync(f).isFile() ? Promise.resolve(fs.readFileSync(f)) : Promise.resolve(Buffer.from(''));
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// A page load. `seed` is what localStorage already holds (a reload keeps it), `fbq` collects the pixel calls.
async function load(seed) {
  const html = fs.readFileSync(path.join(DIST, 'book/index.html'), 'utf8');
  const fbq = [];
  const dom = new JSDOM(html, {
    url: 'https://arizonapetwaste.com/book/', runScripts: 'dangerously', resources: new Disk(), pretendToBeVisual: true,
    beforeParse(w) {
      w.dataLayer = [];
      w.fbq = function () { fbq.push(Array.from(arguments)); };
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() { }, removeEventListener() { }, addListener() { }, removeListener() { } }));
      w.scrollTo = () => { };
      w.fetch = () => Promise.resolve({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({}), text: async () => '{}' });
      for (const k of Object.keys(seed || {})) w.localStorage.setItem(k, seed[k]);
    }
  });
  await wait(700);
  const w = dom.window;
  const booked = () => ({
    signUp: w.dataLayer.filter((e) => e && e.event === 'sign_up' && e.event_id),
    start: fbq.filter((a) => a[0] === 'track' && a[1] === 'StartTrial'),
    sub: fbq.filter((a) => a[0] === 'track' && a[1] === 'Subscribe')
  });
  return { w, fbq, booked };
}

console.log('booking events once per card form');
const ID = 'bk_cs_test_a1B2c3D4e5F6g7H8';
{
  const p = await load();
  p.w.APW.track('booked', { id: ID, plan: 'week', dogs: 2, value: 99 });
  let b = p.booked();
  ok('the booking sends GA4 sign_up, Meta StartTrial and Meta Subscribe once each', b.signUp.length === 1 && b.start.length === 1 && b.sub.length === 1, { s: b.signUp.length, t: b.start.length, u: b.sub.length });
  ok('all three carry the card form event id', b.signUp[0].event_id === ID && b.start[0][3].eventID === ID && b.sub[0][3].eventID === ID);
  p.w.APW.track('booked', { id: ID, plan: 'week', dogs: 2, value: 99 });
  b = p.booked();
  ok('the same card form again on the same page sends nothing more', b.signUp.length === 1 && b.start.length === 1 && b.sub.length === 1);
  ok('the id is remembered in the browser', JSON.parse(p.w.localStorage.getItem('apw.sent')).indexOf(ID) >= 0);
  const saved = p.w.localStorage.getItem('apw.sent');
  const q = await load({ 'apw.sent': saved });
  q.w.APW.track('booked', { id: ID, plan: 'week', dogs: 2, value: 99 });
  const c = q.booked();
  ok('after a reload (the id is remembered) the same booking sends nothing', c.signUp.length === 0 && c.start.length === 0 && c.sub.length === 0, { s: c.signUp.length, t: c.start.length, u: c.sub.length });
  q.w.APW.track('booked', { id: 'bk_cs_test_Zz9Yy8Xx7Ww6Vv5U', plan: 'eow', dogs: 1, value: 75 });
  const d = q.booked();
  ok('a different card form still counts (a second customer on the same phone)', d.signUp.length === 1 && d.start.length === 1 && d.sub.length === 1);
  p.w.close(); q.w.close();
}
{
  // Storage that throws (private mode) must not break the booking or send it twice on one page.
  const p = await load();
  Object.defineProperty(p.w, 'localStorage', { get() { throw new Error('blocked'); } });
  Object.defineProperty(p.w, 'sessionStorage', { get() { throw new Error('blocked'); } });
  p.w.APW.track('booked', { id: ID + 'x', plan: 'week', dogs: 2, value: 99 });
  p.w.APW.track('booked', { id: ID + 'x', plan: 'week', dogs: 2, value: 99 });
  const b = p.booked();
  ok('with storage blocked the booking still sends, once', b.signUp.length === 1 && b.start.length === 1 && b.sub.length === 1);
  p.w.close();
}
{
  // The other steps are not held back by the guard.
  const p = await load({ 'apw.sent': JSON.stringify([ID]) });
  p.w.APW.track('start', { plan: 'week', dogs: 2, value: 99 });
  p.w.APW.track('card', { plan: 'week', dogs: 2, value: 99 });
  ok('begin_checkout and add_payment_info are not affected', p.w.dataLayer.some((e) => e && e.event === 'begin_checkout') && p.w.dataLayer.some((e) => e && e.event === 'add_payment_info'));
  p.w.close();
}
{
  // One event id scheme for the page and the server (Conversions API).
  const tpl = fs.readFileSync(path.join(ROOT, 'design/generator/book.prod.tpl.html'), 'utf8');
  const wk = fs.readFileSync(path.join(ROOT, 'src/worker/worker.js'), 'utf8');
  ok("the page sends the booking with id 'bk_' + the Stripe card form id", /this\._t\('booked', Object\.assign\(\{ id: id \? 'bk_' \+ id : '' \}/.test(tpl));
  ok("the server sends StartTrial and Subscribe with 'bk_' + the same card form id", /metaEvent\(env, 'StartTrial', 'bk_' \+ session[^)]*\), metaEvent\(env, 'Subscribe', 'bk_' \+ session/.test(wk));
  ok('the page ignores a second "card form complete" for the same card form', /this\._paidFor === id\) return;/.test(tpl));
  ok('the server books (and so sends to Meta) only from the call that moves the row out of checkout', /patch\) ?;?|customers\?id=eq\.' \+ uid \+ '&status=eq\.checkout', patch/.test(wk) && /if \(!c\) return false;/.test(wk));
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
