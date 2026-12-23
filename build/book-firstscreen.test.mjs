// The /book first screen (Joe, Dec 22, 2026: "Make it super simple"): every visit opens on the city, the dogs and how
// often. "Who is this for?" is gone, and a community taps a line at the top. Runs the built page (dist/book/) in jsdom.
// Run `npm run build` first. Checks the first screen, links that carry a plan, the My community link, the city pick, the
// Back button, and the events (GA4 through gtag, Meta custom events).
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

async function open(search, referrer) {
  const html = fs.readFileSync(path.join(DIST, 'book/index.html'), 'utf8');
  const fbq = [];
  const dom = new JSDOM(html, {
    url: 'https://arizonapetwaste.com/book/' + search, referrer: referrer || undefined, runScripts: 'dangerously', resources: new Disk(), pretendToBeVisual: true,
    beforeParse(w) {
      w.dataLayer = [];
      w.fbq = function () { fbq.push(Array.from(arguments)); };
      w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() { }, removeEventListener() { }, addListener() { }, removeListener() { } }));
      w.scrollTo = () => { };
      w.fetch = () => Promise.resolve({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => ({}), text: async () => '{}' });
    }
  });
  await wait(900);
  const d = dom.window.document, w = dom.window;
  const text = () => d.querySelector('.bk-body') ? d.querySelector('.bk-body').textContent.replace(/\s+/g, ' ') : '';
  const h1 = () => (d.querySelector('.bk-body .bh1') || {}).textContent;
  const click = async (re, root) => {
    const b = Array.from((root || d).querySelectorAll('button')).find((x) => re.test(x.textContent));
    if (!b) throw new Error('no button ' + re);
    b.click(); await wait(150);
  };
  const back = async () => { d.querySelector('.bk-top .ibtn[aria-label="Go back"]').click(); await wait(150); };
  // The page defines its own gtag(), which pushes its arguments on dataLayer: read the gtag events back from there.
  const list = () => w.dataLayer.filter((e) => e && typeof e === 'object' && typeof e.length === 'number' && !Array.isArray(e) && !e.event).map((e) => Array.from(e)).filter((a) => a[0] === 'event');
  const names = () => list().map((a) => a[1]);
  return { dom, d, gtag: { some: (f) => list().some(f), filter: (f) => list().filter(f), toJSON: () => list() }, fbq, text, h1, click, back, names, w: dom.window };
}

console.log('/book first screen');
{
  const p = await open('');
  ok('plain visit: opens on the city, the dogs and how often, with nothing to tap first', p.h1() === 'Where is your yard?' && /How many dogs\?/.test(p.text()) && /How often\?/.test(p.text()) && !/Who is this for/.test(p.text()), p.text().slice(0, 200));
  ok('plain visit: no Back button, since this is the first screen', !p.d.querySelector('.bk-top .ibtn[aria-label="Go back"]'));
  ok('plain visit: no my_home_auto event', !p.names().includes('my_home_auto'), p.names());
  ok('plain visit: the My community link is on the screen', Array.from(p.d.querySelectorAll('.bk-com button')).some((b) => b.textContent === 'My community'));
  ok('begin_checkout and InitiateCheckout do not fire before a city is picked', !p.w.dataLayer.some((e) => e && e.event === 'begin_checkout') && !p.fbq.some((a) => a[1] === 'InitiateCheckout'));
  await p.click(/Continue/);
  ok('Continue with no city: stays and says "Tap your city."', /Tap your city\./.test(p.text()) && p.h1() === 'Where is your yard?', p.text().slice(0, 120));
  await p.click(/^Goodyear$/);
  ok('city pick: Goodyear is selected and we stay on the same screen', p.d.querySelector('.bk-cc[aria-checked="true"]').textContent === 'Goodyear' && p.h1() === 'Where is your yard?');
  ok('city pick sends city_pick (GA4) and CityPick (Meta) with the city name only', p.gtag.some((a) => a[1] === 'city_pick' && a[2].city === 'goodyear' && Object.keys(a[2]).join() === 'city') && p.fbq.some((a) => a[1] === 'CityPick' && a[2].city === 'goodyear'), p.gtag);
  ok('city pick fires begin_checkout and InitiateCheckout once (same meaning as before)', p.w.dataLayer.filter((e) => e && e.event === 'begin_checkout').length === 1 && p.fbq.filter((a) => a[1] === 'InitiateCheckout').length === 1);
  await p.click(/Continue/);
  ok('Continue with a city goes to "How long since the last cleanup?"', p.h1() === 'How long has it been since the last cleanup?', p.h1());
  const lead = p.d.querySelector('.bk-prog .bk-step');
  ok('progress still reads Step 2 of 4 there', lead && /Step 2 of 4/.test(lead.textContent), lead && lead.textContent);
  p.w.close();
}
for (const [label, search, ref, via] of [['fbclid', '?fbclid=test123456789', '', 'fbclid'], ['gclid', '?gclid=abc123', '', 'gclid'], ['utm_source', '?utm_source=facebook&utm_medium=paid', '', 'utm'], ['external referrer', '', 'https://www.google.com/', 'referrer'], ['Instagram referrer', '', 'https://l.instagram.com/?u=x', 'referrer']]) {
  const p = await open(search, ref);
  ok(label + ': opens on the same first screen', p.h1() === 'Where is your yard?' && /How many dogs\?/.test(p.text()), p.text().slice(0, 150));
  ok(label + ': small My community link is on the screen', Array.from(p.d.querySelectorAll('.bk-com button')).some((b) => b.textContent === 'My community'));
  ok(label + ': my_home_auto (GA4) and MyHomeAuto (Meta) fire once, with how it was detected', p.names().filter((n) => n === 'my_home_auto').length === 1 && p.gtag.some((a) => a[1] === 'my_home_auto' && a[2].via === via) && p.fbq.filter((a) => a[1] === 'MyHomeAuto').length === 1, { g: p.gtag, f: p.fbq });
  p.w.close();
}
{
  const p = await open('?fbclid=test123456789');
  await p.click(/My community/, p.d.querySelector('.bk-com'));
  ok('fbclid visit: My community link opens the community form', p.h1() === 'Tell us about your community.', p.h1());
  ok('My community link sends my_community (GA4) and MyCommunity (Meta)', p.gtag.some((a) => a[1] === 'my_community' && a[2].via === 'link') && p.fbq.some((a) => a[1] === 'MyCommunity'), p.gtag);
  p.w.close();
}
{
  const p = await open('');
  await p.click(/My community/);
  ok('plain visit: My community opens the community form and sends my_community', p.h1() === 'Tell us about your community.' && p.gtag.some((a) => a[1] === 'my_community' && a[2].via === 'link'));
  await p.back();
  ok('Back from the community form goes to the first screen, with no Back button there', p.h1() === 'Where is your yard?' && !p.d.querySelector('.bk-top .ibtn[aria-label="Go back"]'), p.h1());
  p.w.close();
}
{
  // A link that carries the plan (the text we send for one time cleanups) shows it as picked and asks only what is left.
  const p = await open('?plan=once');
  ok('one time link: the plan is shown as picked, and the list of plans is not on the screen', /Just once\$30 an hour/.test(p.d.querySelector('.bk-picked').textContent) && !p.d.querySelector('.bk-plan') && /How many dogs\?/.test(p.text()), p.text().slice(0, 300));
  ok('one time link: says in three lines how it works and what it costs', p.d.querySelectorAll('.bk-how li').length === 3 && /Save a card\. You pay \$0 today\./.test(p.text()) && /\$30 for each hour/.test(p.text()) && /paid invoice/.test(p.text()), p.text().slice(0, 900));
  await p.click(/^Change$/);
  ok('one time link: Change opens the list with Just once picked', /^Just once/.test(p.d.querySelector('.bk-plan[aria-checked="true"] .nm').textContent) && !p.d.querySelector('.bk-picked'), p.text().slice(0, 300));
  p.w.close();
}
{
  // Same site referrers and deep links are not "outside".
  const p = await open('', 'https://arizonapetwaste.com/pooper-scooper/buckeye-az/');
  ok('referrer from our own site: the same first screen, and no my_home_auto event', p.h1() === 'Where is your yard?' && !p.names().includes('my_home_auto'), [p.h1(), p.names()]);
  p.w.close();
  const q = await open('?plan=week&dogs=3', 'https://www.google.com/');
  // Dec 21, 2026: a link with the dogs AND the plan (the quote on the home page) only asks the city, and tapping it moves on.
  ok('plan and dogs link: skips the question and says what was picked', q.h1() === 'Where is your yard?' && /Weekly, 3 dogs\$115 a month/.test(q.d.querySelector('.bk-picked').textContent), q.text().slice(0, 160));
  ok('plan and dogs link: does not ask dogs or how often again, and has no Continue button', !/How many dogs\?|How often\?/.test(q.text()) && !q.d.querySelector('.bk-bar'));
  ok('a plan link from an outside site is a plain deep link, not counted as the ad skip', !q.names().includes('my_home_auto'), q.names());
  await q.click(/^Change$/);
  ok('Change opens the full screen with the same dogs and plan picked', q.d.querySelector('.bk-dog[aria-checked="true"]').textContent === '3' && /^Weekly/.test(q.d.querySelector('.bk-plan[aria-checked="true"] .nm').textContent), q.text().slice(0, 160));
  q.w.close();
  const qc = await open('?plan=week&dogs=3');
  await qc.click(/^Goodyear$/);
  ok('plan and dogs link: tapping the city goes on to the last cleanup question', qc.h1() === 'How long has it been since the last cleanup?', qc.h1());
  ok('plan and dogs link: city_pick and begin_checkout fire once each', qc.names().filter((n) => n === 'city_pick').length === 1 && qc.w.dataLayer.filter((e) => e && e.event === 'begin_checkout').length === 1 && qc.fbq.filter((a) => a[1] === 'InitiateCheckout').length === 1, qc.names());
  await qc.click(/3\+ months/);
  // The one time fee for an overdue yard is off (Joe, Dec 21, 2026), so 3+ months costs what every answer costs.
  ok('3+ months adds no fee: the bar has the month price alone', /\$115 a month/.test(qc.d.querySelector('.bk-bar').textContent) && !/\$175|today|fee/.test(qc.d.querySelector('.bk-bar').textContent), qc.d.querySelector('.bk-bar').textContent);
  qc.w.close();
  const d = await open('?dogs=3');
  ok('a link with the dogs only (the price card) still asks how often', /How often\?/.test(d.text()) && d.d.querySelector('.bk-dog[aria-checked="true"]').textContent === '3');
  d.w.close();
  const z = await open('?zip=85338');
  ok('ZIP link: skips the question, shows Goodyear picked, Continue works with no extra tap', z.h1() === 'Where is your yard?' && z.d.querySelector('.bk-cc[aria-checked="true"]').textContent === 'Goodyear');
  await z.click(/Continue/);
  ok('ZIP link: Continue goes on to the last cleanup question', z.h1() === 'How long has it been since the last cleanup?', z.h1());
  z.w.close();
  const c = await open('?for=community&fbclid=test123456789');
  ok('for=community wins over the ad skip', c.h1() === 'Tell us about your community.', c.h1());
  c.w.close();
}
{
  const p = await open('?fbclid=test123456789');
  await p.click(/My city is not here/);
  ok('"My city is not here" opens the waitlist screen', p.h1() === 'Where is your yard?' && /We are not in your city yet/.test(p.text()), p.text().slice(0, 200));
  await p.click(/^Buckeye/, p.d.querySelector('.bk-body'));
  ok('picking a city there goes back to the dogs and plan screen', /How many dogs\?/.test(p.text()));
  p.w.close();
}
{
  const p = await open('?fbclid=test123456789');
  await p.click(/^Goodyear$/); await p.click(/Continue/); await p.click(/1 to 4 weeks/);
  await p.back();
  ok('Back from about you goes to the last cleanup question', p.h1() === 'How long has it been since the last cleanup?', p.h1());
  await p.back();
  ok('Back again goes to the first screen, with the city still picked', p.h1() === 'Where is your yard?' && p.d.querySelector('.bk-cc[aria-checked="true"]').textContent === 'Goodyear', p.h1());
  p.w.close();
}
{
  // The money and the booking events are not touched.
  const apw = fs.readFileSync(path.join(ROOT, 'src/runtime/apw.js'), 'utf8');
  ok('StartTrial and Subscribe are still the booking events', /booked: \['sign_up', 'StartTrial'\]/.test(apw) && /fbq\('track', 'Subscribe'/.test(apw));
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
