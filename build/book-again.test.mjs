// Nobody gets sent around in a circle (Joe, Dec 21, 2026). A customer booked a one time cleanup, opened the link we
// texted, got the empty form again, and sent it three times: "The link just keeps bringing me back to the initial
// request form." This runs the built /book page and the sign up sheet on the home page in jsdom, books, and then opens
// the link again the way a customer does: a new tab on the same phone. Run `npm run build` first. Nothing is sent.
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM, ResourceLoader } from 'jsdom';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
let pass = 0, fail = 0;
const ok = (name, cond, extra) => { if (cond) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' ' + JSON.stringify(extra) : '')); } };
class Disk extends ResourceLoader {
  fetch(url) {
    const f = path.join(DIST, new URL(url).pathname);
    return Promise.resolve(fs.existsSync(f) && fs.statSync(f).isFile() ? fs.readFileSync(f) : Buffer.from(''));
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const CONFIG = { live: true, supabaseUrl: 'https://db.example', supabaseAnonKey: 'anon', stripeKey: 'pk_live_pretend', freeMonth: false, visit2: true };
const DAY = 864e5;

// One tab. `phone` is what the phone remembers (localStorage), so it is handed from tab to tab. sessionStorage starts empty.
async function tab(where, phone, opts = {}) {
  const posts = [];
  const dom = new JSDOM(fs.readFileSync(path.join(DIST, where.split('?')[0], 'index.html'), 'utf8'), {
    url: 'https://arizonapetwaste.com/' + where, runScripts: 'dangerously', resources: new Disk(), pretendToBeVisual: true,
    beforeParse(w) {
      w.dataLayer = [];
      w.fbq = () => { };
      w.matchMedia = () => ({ matches: false, addEventListener() { }, removeEventListener() { }, addListener() { }, removeListener() { } });
      w.scrollTo = () => { };
      w.IntersectionObserver = w.IntersectionObserver || class { observe() { } unobserve() { } disconnect() { } };
      // The card form Stripe draws. "Pay" is a call to done().
      w.Stripe = () => ({ createEmbeddedCheckoutPage: async (o) => { w.pay = o.onComplete; return { mount() { }, destroy() { } }; } });
      w.fetch = async (u, o) => {
        const p = String(u).replace('https://arizonapetwaste.com', ''), body = o && o.body ? JSON.parse(o.body) : null;
        if (body) posts.push({ p, body });
        const out = p === '/api/config' ? Object.assign({}, CONFIG, opts.config) : p === '/api/checkout' && opts.checkout ? opts.checkout : p === '/api/request' ? (opts.request || { ok: true }) : p === '/api/checkout' ? { session: 'cs_live_a1', clientSecret: 'x', free: true, line: '$0 today. Free initial cleanup. First bill on visit 2. Then $99 a month.' } : p === '/api/checkout/done' ? { booked: true } : {};
        return { ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => out, text: async () => JSON.stringify(out) };
      };
      for (const k of Object.keys(phone)) w.localStorage.setItem(k, phone[k]);
    }
  });
  await wait(700);
  const w = dom.window, d = w.document;
  const box = () => d.querySelector('#book-dock .apw.bk') || d.querySelector('#app .apw.bk') || d.querySelector('.apw.bk');
  const t = {
    w, d, posts,
    h1: () => ((box() && box().querySelector('.bh1')) || {}).textContent,
    text: () => (box() ? box().textContent.replace(/\s+/g, ' ') : ''),
    step: () => ((box() && box().querySelector('.bk-step')) || {}).textContent,
    on: (sel) => (box().querySelector(sel + '[aria-checked="true"]') || {}).textContent,
    async tap(re) { const b = [...box().querySelectorAll('button')].find((x) => re.test(x.textContent.trim())); if (!b) throw new Error('no button ' + re + ' on: ' + t.text().slice(0, 200)); b.click(); await wait(120); },
    async link(href) { const a = d.createElement('a'); a.href = href; d.body.appendChild(a); a.click(); await wait(200); },
    async type(id, v) { const i = box().querySelector('#' + id); i.value = v; i.dispatchEvent(new w.Event('input', { bubbles: true })); i.dispatchEvent(new w.Event('change', { bubbles: true })); await wait(30); },
    async about() { await t.type('b-name', 'Pat Test'); await t.type('b-phone', '6235550123'); await t.type('b-email', 'pat@example.com'); await t.type('b-addr', '1 N Test St'); if (/Which ZIP code/.test(t.text())) await t.tap(/^85338$/); },
    leave() { const out = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); out[k] = w.localStorage.getItem(k); } w.close(); return out; }
  };
  return t;
}
const shift = (phone, key, days) => { const n = JSON.parse(phone[key]); n.at -= days * DAY; return Object.assign({}, phone, { [key]: JSON.stringify(n) }); };

// With the settings row once_card = off a one time cleanup books with no card, the way it did before Dec 22, 2026.
const NOCARD = { config: { onceCard: false } };
console.log('a one time cleanup with the card turned off is booked, and the link never starts over');
let phone;
{
  const p = await tab('book/?plan=once', {}, NOCARD);
  await p.tap(/^Goodyear$/); await p.tap(/^3$/);
  ok('one time: the first screen says step 1 of 3, since there is no card step', p.step() === 'Step 1 of 3', p.step());
  await p.tap(/^Continue$/); await p.tap(/1 to 4 weeks/);
  ok('one time: about you is the last step, 3 of 3', p.step() === 'Step 3 of 3', p.step());
  await p.about(); await p.tap(/Book my cleanup/);
  const sent = p.posts.find((x) => x.p === '/api/request');
  ok('the booking reaches the server with the plan, dogs and address', !!sent && sent.body.plan === 'once' && sent.body.dogs === 3 && sent.body.zip === '85338', p.posts);
  ok('the last screen says "You are booked!" and that they do not need to do it again', p.h1() === 'You are booked!' && /You do not need to fill this out again\./.test(p.text()) && /3 dogs, \$30 an hour/.test(p.text()), p.text());
  const sms = [...p.d.querySelectorAll('a[href^="sms:"]')].map((a) => a.getAttribute('href')).find((x) => /body=/.test(x));
  ok('one tap texts us to pick the day, with the words filled in', !!sms && decodeURIComponent(sms) === 'sms:+16233096104?&body=Hi, I booked a one time cleanup for 3 dogs. What day can you come?', sms);
  ok('it counts as one lead', p.w.dataLayer.filter((e) => e && e.event === 'generate_lead').length === 1);
  phone = p.leave();
  ok('the phone keeps no name, number, email or address', !/Pat|6235550123|example\.com|Test St/.test(JSON.stringify(phone)), phone);
}
for (const [what, where] of [['the plain booking link', 'book/'], ['the one time link', 'book/?plan=once'], ['the link with ad tags', 'book/?utm_source=sms']]) {
  const p = await tab(where, phone, NOCARD);
  ok(what + ', opened again in a new tab: "You are already booked!", not the empty form', p.h1() === 'You are already booked!' && /We call or email you/.test(p.text()), p.h1());
  p.w.close();
}
{
  const p = await tab('book/?plan=week&dogs=2', phone);
  ok('a link for a weekly plan still opens the form', p.h1() === 'Where is your yard?', p.h1());
  p.w.close();
  const q = await tab('book/', phone, NOCARD);
  await q.tap(/Book something else/);
  ok('"Book something else" opens the form on Weekly, step 1 of 4', q.h1() === 'Where is your yard?' && /Weekly/.test(q.on('.bk-plan')) && q.step() === 'Step 1 of 4', [q.h1(), q.step()]);
  q.w.close();
  const r = await tab('book/', shift(phone, 'apw.once', 15), NOCARD);
  ok('after two weeks the link opens the form again', r.h1() === 'Where is your yard?', r.h1());
  r.w.close();
  const h = await tab('', phone, NOCARD);
  await h.link('/book/');
  ok('home page, Book now after a one time booking: "You are already booked!"', h.h1() === 'You are already booked!', h.h1());
  await h.link('/book/?dogs=2&plan=week');
  ok('home page, the quote for a weekly plan goes on to the form with that plan', h.h1() === 'Where is your yard?' && /Weekly, 2 dogs/.test(h.text()), h.text().slice(0, 200));
  h.w.close();
  const s = await tab('book/?plan=once', {}, { request: { ok: true, again: true }, config: NOCARD.config });
  await s.tap(/^Goodyear$/); await s.tap(/^Continue$/); await s.tap(/1 to 4 weeks/); await s.about(); await s.tap(/Book my cleanup/);
  ok('another browser: the server knows them, so the page says they are already booked and counts no second lead', s.h1() === 'You are already booked!' && !s.w.dataLayer.some((e) => e && e.event === 'generate_lead'), s.h1());
  s.w.close();
}

// Joe, Dec 22, 2026: "They've got to put a card on file, and then we charge them how many hours it was."
console.log('a one time cleanup with a card on file');
const CARD = { session: 'cs_live_b2', clientSecret: 'x', free: false, line: '$0 today. We charge your card after the visit, $30 an hour.' };
const walk = async (p, dogs = /^3$/) => { await p.tap(/^Goodyear$/); await p.tap(dogs); await p.tap(/^Continue$/); await p.tap(/1 to 4 weeks/); await p.about(); };
{
  const p = await tab('book/?plan=once&card=1', {}, { checkout: CARD });
  ok('the link opens on the city and dogs with Just once picked, step 1 of 4', p.h1() === 'Where is your yard?' && /Just once\$30 an hour/.test(p.d.querySelector('.bk-picked').textContent) && p.step() === 'Step 1 of 4', [p.h1(), p.step()]);
  ok('it says a card is saved, $0 today, then the charge and the paid invoice', /Save a card\. You pay \$0 today\./.test(p.text()) && /Then we charge your card, \$30 for each hour it took\. We email you a paid invoice\./.test(p.text()), p.text().slice(0, 900));
  await walk(p); await p.tap(/^Continue$/); await wait(200);
  const c = p.posts.find((x) => x.p === '/api/checkout');
  ok('about you goes on to the card, and the server is asked for a card form', p.h1() === 'Save your card to book.' && !!c && c.body.plan === 'once' && c.body.card === true && c.body.dogs === 3, [p.h1(), c]);
  ok('the card step: $0 today, the hold, the price an hour, and no plan words', /\$0 today\. We charge your card after the visit, \$30 an hour\./.test(p.text()) && /A hold is not a charge/.test(p.text()) && !/a month|Cancel anytime|Start your/.test(p.text()), p.text());
  await p.w.pay(); await wait(200);
  ok('the card is saved: "You are booked!", and nothing was charged', p.h1() === 'You are booked!' && /Your card is saved\. Nothing was charged\./.test(p.text()) && /After the visit, we charge your card and email you a paid invoice\./.test(p.text()) && !p.posts.some((x) => x.p === '/api/request'), p.text());
  const lead = p.w.dataLayer.filter((e) => e && e.event === 'generate_lead');
  ok('it counts as one lead, and not as a sale', lead.length === 1 && !p.w.dataLayer.some((e) => e && e.event === 'purchase'), p.w.dataLayer.filter((e) => e && e.event).map((e) => e.event));
  const left = p.leave();
  ok('the phone keeps no name, number, email or address', !/Pat|6235550123|example\.com|Test St/.test(JSON.stringify(left)), left);
  const q = await tab('book/?plan=once&card=1', left);
  ok('the same link again: "You are already booked!"', q.h1() === 'You are already booked!' && /Your card is saved/.test(q.text()), q.text());
  q.w.close();
  // The customer who sent the request with no card before the card step was there gets the form, not "already booked".
  const r = await tab('book/?plan=once&card=1', phone);
  ok('someone who booked with no card before can still open the link and save a card', r.h1() === 'Where is your yard?', r.h1());
  r.w.close();
}
{
  const p = await tab('book/?plan=once&card=1', {}, { checkout: { again: true } });
  await walk(p); await p.tap(/^Continue$/); await wait(200);
  ok('another phone, booked before: no second card form', p.h1() === 'You are already booked!', p.h1());
  p.w.close();
  const q = await tab('book/?plan=once&card=1', {}, { checkout: { request: true } });
  await walk(q); await q.tap(/^Continue$/); await wait(300);
  ok('when the server cannot take a card, it books as a request and nobody is stuck', q.h1() === 'You are booked!' && q.posts.some((x) => x.p === '/api/request') && !/Your card is saved/.test(q.text()), [q.h1(), q.text()]);
  q.w.close();
  const r = await tab('book/', {}, { checkout: CARD });
  await r.tap(/Just once/); await walk(r); await r.tap(/^Continue$/); await wait(200);
  ok('Just once on the plain Book now form asks for the card too', r.h1() === 'Save your card to book.' && !r.posts.some((x) => x.p === '/api/request'), r.h1());
  r.w.close();
}

console.log('a sign up that was not finished picks up where it stopped');
{
  const p = await tab('book/', {});
  await p.tap(/^Goodyear$/); await p.tap(/^3$/); await p.tap(/Every other week/); await p.tap(/^Continue$/); await p.tap(/1 to 4 weeks/);
  ok('a plan still has four steps, and about you is step 3 of 4', p.step() === 'Step 3 of 4', p.step());
  await p.about(); await p.tap(/^Continue$/); await wait(200);
  ok('the card step opens "Free initial cleanup."', p.h1() === 'Free initial cleanup.', p.h1());
  const left = p.leave();
  ok('the phone keeps only what they tapped: no name, number, email or address', !!left['apw.pick'] && !/Pat|6235550123|example\.com|Test St/.test(JSON.stringify(left)), left);
  const q = await tab('book/', left);
  ok('the link opens on about you with their picks, not on the first question', q.h1() === 'Tell us about you.' && /Welcome back\. We kept your picks: Every other week, 3 dogs\./.test(q.text()), q.text().slice(0, 200));
  await q.about(); await q.tap(/^Continue$/); await wait(200);
  const c = q.posts.find((x) => x.p === '/api/checkout');
  ok('and goes on to the card with those picks', !!c && c.body.plan === 'eow' && c.body.dogs === 3 && c.body.zip === '85338' && c.body.last === '1to4w', c);
  await q.w.pay(); await wait(200);
  ok('the card goes through: "You are booked!"', q.h1() === 'You are booked!' && q.posts.some((x) => x.p === '/api/checkout/done'), q.h1());
  const done = q.leave();
  ok('nothing is kept after the booking', !done['apw.pick'] && !done['apw.once'], Object.keys(done));
  const h = await tab('', left);
  await h.link('/book/?dogs=1&plan=week');
  ok('a new pick on the home page quote wins over the kept one', h.h1() === 'Where is your yard?' && /Weekly, 1 dog\$/.test(h.text()), h.text().slice(0, 200));
  h.w.close();
  const l = await tab('book/?dogs=2&plan=week', left);
  ok('and a link with a plan does too', l.h1() === 'Where is your yard?' && /Weekly, 2 dogs/.test(l.text()), l.text().slice(0, 200));
  l.w.close();
  const com = await tab('book/?for=community', left);
  ok('the community link still opens the community form', com.h1() === 'Tell us about your community.', com.h1());
  com.w.close();
  const old = await tab('book/', shift(left, 'apw.pick', 8));
  ok('after a week the form starts fresh', old.h1() === 'Where is your yard?' && !old.on('.bk-cc') && !/Welcome back/.test(old.text()), old.h1());
  old.w.close();
  const bad = await tab('book/', { 'apw.pick': '{"at":' + Date.now() + ',"step":2,"zip":"99999","plan":"month"}', 'apw.once': 'not json' });
  ok('a broken note never blocks the form', bad.h1() === 'Where is your yard?', bad.h1());
  bad.w.close();
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
