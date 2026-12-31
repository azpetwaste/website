// Builds the Arizona Pet Waste website into dist/.
// Every page is rendered to real HTML here (for Google, AI search and fast first paint), then the same templates run in the browser.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import * as BIZ from './biz.mjs';
import { loadPrices, syncPrices, monthOf, weekOf, usd } from './prices.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, process.env.OUT_DIR || 'dist');
const DC = vm.runInThisContext('(function(){var module={exports:{}};' + fs.readFileSync(path.join(SRC, 'runtime/dc.js'), 'utf8') + '\nreturn module.exports;})()');

const cfg = JSON.parse(fs.readFileSync(path.join(SRC, 'site.config.json'), 'utf8'));
const ORIGIN = (process.env.SITE_ORIGIN || cfg.origin).replace(/\/$/, '');
// The picture a shared link shows (Facebook, Messages, X). Joe, Nov 19, 2026: "just the logo on social media so its clean".
// It is the logo alone, in the middle, so a square cut of it (a Facebook comment) still shows the whole logo.
// design/share/make_og.py makes it. A new picture needs a new file name: Facebook and browsers keep the old one by its address.
const SHARE_IMG = '/assets/img/share-logo.png';
const TODAY = new Date().toISOString().slice(0, 10);
const board = (id) => JSON.parse(fs.readFileSync(path.join(SRC, 'boards', id + '.json'), 'utf8'));
const content = JSON.parse(fs.readFileSync(path.join(SRC, 'boards/content.json'), 'utf8'));
// Prices (Joe, Nov 18, 2026): one file, src/prices.json. The server carries a copy, written here on every build.
// Never type a price into this file or a content file. In words, write a tag and the build fills it in:
//   [[price:week:2]] is the month price ("$99"), [[week:week:2]] is that price by the week (unused in visible copy after Dec 1, 2026), [[price:once]] is
//   the one time cleanup in dollars an hour (Joe, Dec 14, 2026: "$30 an hour", not a flat visit price). The plans are week, twice and eow, and the number is how many dogs (1 to 6).
const PRICES = loadPrices();
if (syncPrices()) console.log('prices: wrote src/prices.json into src/worker/worker.js');
const mo = (plan, dogs) => monthOf(PRICES, plan, dogs === undefined ? 2 : dogs), wk = (plan, dogs) => weekOf(PRICES, plan, dogs === undefined ? 2 : dogs);
const pricex = (t) => t.replace(/\[\[(price|week):(week|twice|eow|once)(?::([1-6]))?\]\]/g, (m, kind, plan, dogs) => {
  if (plan === 'once') return usd(PRICES.once);
  return usd(kind === 'week' ? wk(plan, Number(dogs || 2)) : mo(plan, Number(dogs || 2)));
});
// "$75 to $189 a month": the lowest and the highest month price for a home with 1 or 2 dogs.
// The same range for the schema of a page: the three plans, from the lowest month price to the highest for 1 or 2 dogs.
const PLAN_RANGE = { '@type': 'AggregateOffer', lowPrice: Math.min(...['week', 'twice', 'eow'].map((k) => mo(k, 1))).toFixed(2), highPrice: Math.max(...['week', 'twice', 'eow'].map((k) => mo(k, 2))).toFixed(2), priceCurrency: 'USD', offerCount: 3 };
const PRICE_RANGE = usd(Math.min(...['week', 'twice', 'eow'].map((k) => mo(k, 1)))) + ' to ' + usd(Math.max(...['week', 'twice', 'eow'].map((k) => mo(k, 2)))) + ' a month';
// Black Friday sale switch. Copy is written as [[bf:during the sale||after the sale]] in boards, content files and this file.
// Every file the build writes goes through bfx(), so one date flips the whole site. DEAL_ON=1 or DEAL_ON=0 forces a side for testing.
const DEAL_END = '2026-12-01T06:59:59Z'; // midnight in Phoenix as November 30 ends
const DEAL_ON = process.env.DEAL_ON ? process.env.DEAL_ON === '1' : Date.now() < Date.parse(DEAL_END);
// The insurance has been in force since November 16, 2026. Copy says so in the present tense with no start date.
// The business license came in (Joe, Dec 22, 2026: "Yes, it came in. Say licensed"). The line is "Licensed, bonded and insured." No license number or city is written until Joe gives them
// The [[ins:before||after]] tag is retired and no file uses it. If one ever comes back, only its second half is written.
// Self serve switch (Joe, Nov 17, 2026). Customers do not change their card, see bills or cancel by themselves yet:
// they call or text the office. Copy is written as [[self:with self serve||call the office]]. "selfServe" in
// src/site.config.json picks the side, and SELF_SERVE in src/worker/worker.js must say the same (worker.test.mjs
// holds the two together). SELF_ON=1 or SELF_ON=0 forces a side for testing. A self tag may sit inside a bf tag,
// never the other way round, so it is filled in first.
const SELF_ON = process.env.SELF_ON ? process.env.SELF_ON === '1' : cfg.selfServe === true;
const selfx = (t) => t.replace(/\[\[self:([\s\S]*?)\|\|([\s\S]*?)\]\]/g, (m, on, off) => (SELF_ON ? on : off));
const bfx = (t) => selfx(t).replace(/\[\[bf:([\s\S]*?)\|\|([\s\S]*?)\]\]/g, (m, on, off) => (DEAL_ON ? on : off)).replace(/\[\[ins:([\s\S]*?)\|\|([\s\S]*?)\]\]/g, (m, before, after) => after);
// Meta Pixel switch: copy written as [[meta:with the pixel||without it]] shows the first half once "metaPixel" in
// src/site.config.json holds the pixel id. The privacy policy uses it, so it never names a tag the site does not load.
const META_PIXEL = /^\d{6,20}$/.test(String(cfg.metaPixel || '')) ? String(cfg.metaPixel) : '';
const metax = (t) => t.replace(/\[\[meta:([\s\S]*?)\|\|([\s\S]*?)\]\]/g, (m, on, off) => (META_PIXEL ? on : off));
const _write = fs.writeFileSync.bind(fs);
fs.writeFileSync = (p, data, ...rest) => _write(p, typeof data === 'string' ? metax(bfx(pricex(data))) : data, ...rest);
// Tags (Joe, Nov 16, 2026): ONE Google Tag Manager container, GTM-KPDVN8FQ, the one his Google Analytics made (it
// carries the GA4 tag G-E2N3R204ZH). Google Ads and every Google tag go inside that container, never as another
// container or a second Google tag on the page. The old container GTM-T8GX2H6D (Nov 10) is off the site for good.
// The install code is Google's current one, as Joe sent it: one async script and a gtag('js') line high in <head>, no
// noscript part. The Meta Pixel (src/site.config.json "metaPixel") rides on the same pages, and the server sends Meta
// the same sign up and lead events (Conversions API, worker.js) with the same event id, so each counts once.
// Tags are left off My Yard (/account/), where a signed in customer's own details are on screen.
const GTM_ID = 'GTM-KPDVN8FQ';
const gtmOn = (p) => !!(GTM_ID || META_PIXEL) && !/^\/account\//.test(p.route || '');
// Meta domain verification (Evie audit F4, Dec 1, 2026). Waiting on Joe: Business Settings > Brand safety > Domains >
// arizonapetwaste.com gives a code. Put only the code (the part after "facebook-domain-verification=") in
// src/site.config.json "metaDomainVerification", push, then click Verify. Empty: no tag. (A Cloudflare DNS TXT record
// with the full value works too, instead of this.)
const META_DOMAIN = /^[a-z0-9]{10,64}$/i.test(String(cfg.metaDomainVerification || '')) ? String(cfg.metaDomainVerification) : '';
const domainTag = META_DOMAIN ? `<meta name="facebook-domain-verification" content="${META_DOMAIN}" />
` : '';
const gtmHead = (p) => domainTag + (gtmOn(p) ? (GTM_ID ? `<!-- Google Tag Manager -->
<script async src="https://www.googletagmanager.com/gtm.js?id=${GTM_ID}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>
<!-- End Google Tag Manager -->
` : '') + (META_PIXEL ? `<!-- Meta Pixel Code -->
<script>
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${META_PIXEL}');
fbq('track', 'PageView');
</script>
<!-- End Meta Pixel Code -->
` : '') : '');
const gtmBody = (p) => (gtmOn(p) && META_PIXEL ? `<noscript><img height="1" width="1" style="display:none" alt="" src="https://www.facebook.com/tr?id=${META_PIXEL}&amp;ev=PageView&amp;noscript=1"></noscript>
` : '');
const readIf = (p, fallback) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : fallback);
const policyMeta = JSON.parse(readIf(path.join(ROOT, 'content/policies/meta.json'), '{}'));
const hoods = JSON.parse(readIf(path.join(ROOT, 'research/neighborhoods.json'), '{}'));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);
const ldjson = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// ---------- static files (images, icons) ----------
function copyDir(from, to) {
  if (!fs.existsSync(from)) return;
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) { fs.mkdirSync(b, { recursive: true }); copyDir(a, b); } else fs.copyFileSync(a, b);
  }
}
copyDir(path.join(ROOT, 'static'), DIST);

// ---------- script files with content hashes ----------
const assets = {};
function emit(name, code) {
  // The name is made from the code as it is written, with the sale tag and the self serve tag filled in. These files are
  // kept by browsers for a year, so a file whose words change when a switch flips must get a new name that day.
  // (Until Nov 17, 2026 the name came from the code before the tags were filled, so the December 1 build would have
  // kept the old names and returning visitors would have kept the sale words.)
  // Price tags are filled first, as in every other file the build writes, so a price tag inside a sale tag works here too.
  if (typeof code === 'string') code = metax(bfx(pricex(code)));
  const file = name.replace(/(\.js)$/, '.' + hash(code) + '$1');
  const out = path.join(DIST, 'assets', file);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, code);
  assets[name] = '/assets/' + file;
  return assets[name];
}
emit('dc.js', fs.readFileSync(path.join(SRC, 'runtime/dc.js'), 'utf8'));
const cfgForClient = { firstVisitFrom: cfg.firstVisitFrom, scheduleDays: cfg.scheduleDays, metaPixel: META_PIXEL };
emit('apw.js', 'window.APW=window.APW||{};window.APW.cfg=' + JSON.stringify(cfgForClient) + ';\n' + fs.readFileSync(path.join(SRC, 'runtime/apw.js'), 'utf8'));
// Everything that moves on the home page: the film, the phone, the sliders, the videos. Only a page with data-home in its body loads this file.
emit('home.js', fs.readFileSync(path.join(SRC, 'runtime/home.js'), 'utf8'));

// ---------- server side rendering ----------
const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>');
const doc = dom.window.document;
function componentClass(script) {
  const sandbox = { DCLogic: DC.DCLogic, console, Intl, URLSearchParams, setTimeout: () => 0, clearTimeout: () => { }, setInterval: () => 0, clearInterval: () => { } };
  return vm.runInNewContext(script + '\n;Component', sandbox);
}
const boardCache = {};
function useBoard(id, markupFix) {
  const b = board(id);
  const markup = markupFix ? markupFix(b.markup) : b.markup;
  const key = id + ':' + hash(markup);
  if (!boardCache[key]) {
    const code = '(window.APW=window.APW||{}).boards=window.APW.boards||{};window.APW.boards[' + JSON.stringify(id) + ']={tpl:' + JSON.stringify(markup) +
      ',C:function(DCLogic){' + b.script + '\nreturn Component;}};\n';
    boardCache[key] = { b, markup, js: emit('b/' + id + '.js', code), Component: componentClass(b.script) };
  }
  return boardCache[key];
}
function ssr(entry, props) {
  return DC.renderToString(doc, entry.markup, entry.Component, Object.assign({ theme: 'dark' }, props));
}

// ---------- slots the boards leave for the site ----------
// Brand logos are logo files, never drawn by us: static/assets/img/brands/<name>.svg or .png (see the README.txt there for where each came from).
// The social buttons in the footer (Joe, Nov 18, 2026: "put social media buttons on the bottom too, give them their color").
// A button shows when its logo file is in the folder AND its link is in site.config.json "social". One size for all: 48 px, 12 px corners.
// "bg" is the brand's own color behind a white mark. A brand with no "bg" has a full color mark that fills the button (Instagram).
const BRAND_DIR = path.join(ROOT, 'static/assets/img/brands');
const brandFile = (name) => { const k = name.toLowerCase().replace(/[^a-z0-9]+/g, '-'); for (const ext of ['svg', 'png', 'webp']) if (fs.existsSync(path.join(BRAND_DIR, k + '.' + ext))) return '/assets/img/brands/' + k + '.' + ext; return ''; };
// "dx" and "dy" move a mark inside its button, in whole px, so what the eye sees sits in the middle (Joe, Nov 24, 2026: "some look
// off centered"). Every file is centered by its edges, but two marks did not look it: the Yelp file has a tiny (R) at the far right
// that pushed the burst 1.2 px left, and the TikTok note has its weight low, so it sat 1 px low. The files themselves are not
// touched. Whole px only: Chrome rounds a part px here, and a whole one lands the same in every browser. Measured in a browser at
// 1, 2, 3 and 6 times size: the Yelp burst is within 0.25 px of the middle and the weight of the TikTok note within 0.1 px up and down.
const SOCIAL = [{ n: 'Facebook', bg: '#0866FF' }, { n: 'Instagram' }, { n: 'Yelp', bg: '#FF1A1A', dx: 1 }, { n: 'TikTok', bg: '#000000', dy: -1 }, { n: 'YouTube', bg: '#FF0000' }, { n: 'Nextdoor' }];
function socialHtml() {
  const urls = Object.fromEntries(cfg.social.map((x) => [x.name, x.url]));
  const items = SOCIAL.map((x) => Object.assign({}, x, { img: brandFile(x.n), url: urls[x.n] })).filter((x) => x.img && x.url);
  if (!items.length) return '';
  return '<div class="fsoc" role="group" aria-label="Arizona Pet Waste on social media">' + items.map((x) =>
    '<a' + (x.bg ? ' style="background: ' + x.bg + ';"' : ' class="fsoc-f"') + ' href="' + esc(x.url) + '" rel="noopener" target="_blank" aria-label="Arizona Pet Waste on ' + x.n + '">' +
    '<img src="' + x.img + '" alt="" width="' + (x.bg ? 26 : 48) + '" height="' + (x.bg ? 26 : 48) + '" loading="lazy"' +
    (x.dx || x.dy ? ' style="position: relative; left: ' + (x.dx || 0) + 'px; top: ' + (x.dy || 0) + 'px;"' : '') + '></a>').join('') + '</div>';
}
// The cards and wallets we take, as marks under Payment options in the footer (Joe, Nov 18, 2026: "Put the icons on there").
// Each mark is a logo file in static/assets/img/brands/ on a small white tile, like a card, so dark marks read on the navy footer.
// A mark shows when its file is there. [name people hear, height on the tile in px]
const PAY_MARKS = [['Visa', 16], ['Mastercard', 28], ['Amex', 32, 'American Express'], ['Discover', 8.4], ['Apple Pay', 20], ['Google Pay', 19.5]];
function payHtml() {
  const marks = PAY_MARKS.map((m) => ({ n: m[2] || m[0], h: m[1], img: brandFile(m[0]) })).filter((x) => x.img);
  if (!marks.length) return '';
  return '<ul class="fmarks" aria-label="Cards and wallets we take">' + marks.map((x) =>
    '<li><img src="' + x.img + '" alt="' + x.n + '" style="height: ' + x.h + 'px;" loading="lazy"></li>').join('') + '</ul>';
}
// The groups we belong to, as trust marks at the bottom of the footer of every page. Joe, Nov 18, 2026: first "put these
// nicely on the bottom of the footer to show more authority", then "take off proud member of... I just wanted a social
// proof, like trust proof. Maybe transparent with the website. It looks weird in boxes. I don't like the boxes."
// So: no heading and no box. Each logo is a one color file, white with a see through background, and sits straight on the
// dark blue. The shapes are the group's own (the files Joe sent). Only the color was changed, because two of the three
// are dark and would not show on the page. One entry for each in src/site.config.json "members":
//   "h"       how tall the mark shows on a phone, in px. They are not all the same height: a wide logo needs less.
//   "listing" is our own page in that group's member list. It is the proof, so the business data (memberOf) and llms.txt
//             name a group only when "listing" is filled in.
//   "link"    true makes the mark a link to the listing. Leave it false for a listing that shows a street address: we are a
//             service area business, the address is hidden on purpose, and we never link a page that shows one. The aPaws
//             listing showed the street on November 18, 2026, so its mark is not a link.
const MEMBERS = (cfg.members || []).map((m) => Object.assign({}, m, { img: brandFile(m.file || m.name) })).filter((m) => m.img);
const MEMBER_OF = MEMBERS.filter((m) => m.listing);
// Width and height of a logo file, so the page holds its place before the picture loads. WebP and PNG.
function imgSize(file) {
  const b = fs.readFileSync(file);
  if (b.toString('ascii', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [(n & 0x3FFF) + 1, ((n >> 14) & 0x3FFF) + 1]; }
    if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3FFF, b.readUInt16LE(28) & 0x3FFF];
  }
  return null;
}
function membersHtml(top) {
  if (!MEMBERS.length) return '';
  return '<ul class="fmem' + (top ? ' fmem-top' : '') + '" aria-label="Groups we are a member of">' + MEMBERS.map((m) => {
    const size = imgSize(path.join(ROOT, 'static', m.img));
    const img = '<img src="' + m.img + '" alt="' + esc(m.alt || m.name) + '"' + (size ? ' width="' + size[0] + '" height="' + size[1] + '"' : '') + ' loading="lazy">';
    return '<li style="--h:' + (Number(m.h) || 64) + '">' + (m.link && m.listing
      ? '<a href="' + esc(m.listing) + '" target="_blank" rel="noopener noreferrer" aria-label="See Arizona Pet Waste in the ' + esc(m.name) + ' member list">' + img + '</a>'
      : img) + '</li>';
  }).join('') + '</ul>';
}
// Every ZIP code in each town we serve, with the neighborhoods in it. The town copy (design/generator/longform.py) is the one list.
function townZips(area) {
  return ((content.cities[area] || {}).zips || []).filter((g) => g.names && g.names.length);
}
function zipsHtml(area, name) {
  const groups = townZips(area);
  if (!groups.length) return '';
  return '<div class="zipgs">' + groups.map((g) =>
    '<div class="zipg"><h3><span class="mono">ZIP ' + g.zip + '</span> ' + esc(g.label) + '</h3>' +
    '<ul class="hoods">' + g.names.map((n) => '<li>' + esc(n) + '</li>').join('') + '</ul></div>').join('') +
    '<p style="margin: 14px 0 0; font-size: 15px; line-height: 1.55; color: var(--ink2);">Not sure about your street? Call or text 623.309.6104 and we will tell you right away.</p></div>';
}
function hoodNames(area) {
  return townZips(area).flatMap((g) => g.names);
}
// Real Google reviews only. Each one is typed into src/site.config.json "reviews" from the live Google profile:
// { "name": "First name L.", "town": "Verrado", "stars": 5, "text": "their words", "url": "link to the review on Google" }.
// Nothing shows until a real review is in the list. Never write one.
// The star line in the home page hero (Joe, Nov 18, 2026: "put 5 stars with a little Google sign for reviews").
// It is our real rating on our Google profile, typed into src/site.config.json "googleRating" by hand:
// { "stars": 5, "count": 2, "checked": "2026-11-18" }. Look at the profile and update it when the rating or the count
// changes. Never type a rating the profile does not show. The line links to the profile, so anyone can check it.
// The count is written from 5 reviews up. The Google mark in front of the stars is static/assets/img/brands/google.svg
// (Joe sent the G on Nov 18, 2026). With no file there the line still shows, with the word Google only.
function ratingHtml() {
  const g = cfg.googleRating || {};
  const stars = Number(g.stars), count = Number(g.count) || 0;
  if (!GOOGLE || !(stars >= 1 && stars <= 5)) return '';
  const star = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#FBBC04" d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.500L12 17.500 6.100 20.600l1.200-6.500L2.500 9.500l6.600-.900z"></path></svg>';
  const mark = brandFile('Google');
  const num = stars.toFixed(1);
  const more = count >= 5 ? ', ' + count + ' reviews' : '';
  // the name starts with the words on the screen, so voice control finds it
  return '<a class="grs" href="' + esc(GOOGLE) + '" target="_blank" rel="noopener noreferrer" aria-label="' + num + ' on Google' + more + '. ' + num + ' out of 5 stars. Read our reviews.">' +
    (mark ? '<img class="grs-g" src="' + mark + '" alt="" width="22" height="22">' : '') +
    '<span class="grs-s" aria-hidden="true">' + star.repeat(Math.round(stars)) + '</span>' +
    '<span class="grs-t"><b>' + num + '</b> on Google' + more + '</span></a>';
}
function reviewsHtml() {
  const rs = (cfg.reviews || []).filter((r) => r && r.name && r.text && r.url && r.stars);
  if (!rs.length) return ratingHtml();
  const avg = (rs.reduce((n, r) => n + Number(r.stars), 0) / rs.length).toFixed(1);
  const star = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#FBBC04" d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.500L12 17.500 6.100 20.600l1.200-6.500L2.500 9.500l6.600-.900z"></path></svg>';
  const r = rs[0];
  const n = Math.round(Number(r.stars));
  return '<a class="grv" href="' + esc(cfg.googleProfile || r.url) + '" target="_blank" rel="noopener">' +
    '<span class="grv-s" role="img" aria-label="' + n + ' out of 5 stars">' + star.repeat(n) + '</span>' +
    '<span class="grv-t"><b>' + avg + '</b> on Google, ' + rs.length + (rs.length === 1 ? ' review' : ' reviews') + '</span>' +
    '<span class="grv-q">“' + esc(r.text) + '”</span><span class="grv-n">' + esc(r.name) + (r.town ? ', ' + esc(r.town) : '') + '</span></a>';
}
// "Find us on Google" in the footer of every page. It shows once "googleProfile" in src/site.config.json holds the link to our Google profile.
// Never link a page that shows a street address: we are a service area business and the address is hidden on purpose.
const G_PIN = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"></path><circle cx="12" cy="10" r="2.6"></circle></svg>';
function googleFooter() {
  return GOOGLE ? '<li><a href="' + esc(GOOGLE) + '" target="_blank" rel="noopener noreferrer">' + G_PIN + '<span>Find us on Google</span></a></li>' : '';
}
const slots = (m, extra) => {
  let out = m.replace('<!--REVIEWS-->', reviewsHtml()).replace('<!--MEMBERS-->', membersHtml()).replace('<!--MEMBERS_TOP-->', membersHtml(true)).replace('<!--SOCIAL-->', socialHtml()).replace('<!--PAYMARKS-->', payHtml()).replace('<!--GOOGLE-->', googleFooter());
  if (extra) out = extra(out);
  return out;
};

// ---------- page CSS ----------
const darkVars = (content.base_css.match(/\.apw\.dark\{([^}]*)\}/) || [])[1] || '';
const SITE_CSS = `html{background:#070B1B;-webkit-text-size-adjust:100%}
::selection{background:#FF4A1C;color:#0E1430}
body{margin:0;background:#070B1B}
html.dark .apw{${darkVars}}
[id]{scroll-margin-top:92px}
#book-dock{display:none}
html.book-open{overflow:hidden}
html.book-open #book-dock{display:block;position:fixed;inset:0;z-index:60;background:#070B1B}
#book-dock>.apw{height:100%}
@media (min-width:1024px){[id]{scroll-margin-top:104px}}
/* Sign up fills the screen on a phone. On a computer, a tablet held upright or any wide and tall screen it is a window
   in the middle, so the form is never stretched edge to edge. A wide but short screen (a phone on its side, an open
   folding phone with its bars showing) keeps the full screen, and the form sits in a column in the middle (.bk-body
   and its neighbors are 560px wide at most, see book.prod.tpl.html). */
.bookpage #app{height:100vh;height:100dvh}
@media (min-width:1024px),(min-width:700px) and (min-height:700px){
html.book-open #book-dock{display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(7,11,27,.72);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
#book-dock>.apw{width:460px!important;max-width:100%;height:min(880px,calc(100vh - 48px))!important;height:min(880px,calc(100dvh - 48px))!important;border-radius:26px;box-shadow:0 30px 80px rgba(0,0,0,.5);animation:dockIn .22s ease-out}
.bookpage #app{width:460px;height:min(900px,calc(100dvh - 48px));margin:24px auto;border-radius:26px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.5)}
}
@keyframes dockIn{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}
.apw .zipgs{margin-top:22px}
.apw .zipg{margin-top:20px}
.apw .zipg h3{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;margin:0;font-family:var(--f-head);font-stretch:88%;font-weight:750;font-size:21px;line-height:1.2;color:var(--ink)}
.apw .zipg h3 .mono{font-family:var(--f-text);font-size:15px;font-weight:700;color:var(--accent-text)}
.apw .hoods{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 20px;margin:12px 0 0;padding:0;list-style:none}
.apw .hoods li{font-size:16px;line-height:1.4;color:var(--ink2)}
.apw .zipgs>p{margin:16px 0 0;font-size:15px;line-height:1.55;color:var(--mute)}
.apw .doc{max-width:1280px;margin:0 auto;padding:30px 20px 72px;background:var(--bg);color:var(--ink)}
.apw .doc>*{max-width:760px}
.apw .doc>.dh1{max-width:1000px}
.apw .doc>.towns{max-width:none}
.apw .doc .dh1{margin:0;font-size:clamp(46px,13.4vw,66px)}
.apw .doc h2{margin:46px 0 0;font-family:var(--f-head);font-stretch:74%;font-weight:850;font-size:34px;line-height:1;color:var(--ink);text-wrap:balance}
.apw .doc h3{margin:26px 0 0;font-family:var(--f-head);font-stretch:88%;font-weight:750;font-size:22px;line-height:1.2;color:var(--ink)}
.apw .doc p,.apw .doc li{font-size:18px;line-height:1.6;color:var(--ink2)}
.apw .doc p{margin:14px 0 0}
.apw .doc ul,.apw .doc ol{margin:14px 0 0;padding-left:24px}
.apw .doc li{margin-top:8px}
.apw .doc li::marker{color:var(--accent);font-weight:700}
.apw .doc a{color:var(--ink);font-weight:700;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px;text-decoration-color:var(--accent)}
.apw .doc a:hover{text-decoration-color:currentColor}
.apw .doc strong{color:var(--ink)}
.apw .doc .crumb{margin:0 0 6px}
.apw .doc .crumb a{font-weight:700;text-decoration:none}
.apw .doc .updated,.apw .doc .meta{margin-top:14px;font-size:15px;color:var(--mute)}
.apw .doc .lead{margin-top:20px;font-size:21px;line-height:1.5;color:var(--ink)}
.apw .doc img{border-radius:6px}
.apw .doc .print-d{width:min(100%,400px);margin:30px 0 34px 6px;transform:rotate(-1.4deg)}
.apw .doc .print-d.print-w{width:min(100%,540px)}
.apw .doc{display:flow-root}
.apw .doc .pho{margin:28px 0 30px}
.apw .doc .pho:has(img[height="1250"]){max-width:420px}
.apw .doc>.pho-w{max-width:760px}
.apw .bxdoc .pho{max-width:760px;margin:26px 0 0}
@media (min-width:1140px){.apw .doc>.pho-r{float:right;clear:right;width:calc(100% - 816px);max-width:400px;margin:8px 0 34px 56px}}
.apw .doc .print img{border-radius:0}
.apw .doc .print-d .stamp{right:-4px;bottom:58px;font-size:20px}
.apw .doc .tocd{margin:22px 0 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.apw .doc .tocd summary{display:flex;align-items:center;min-height:52px;font-weight:700;font-size:17px;color:var(--ink);cursor:pointer}
.apw .doc .toc{display:grid;gap:2px;margin:0 0 14px;padding:0;list-style:none}
.apw .doc .toc li{margin:0}
.apw .doc .toc a{display:inline-flex;align-items:center;min-height:44px;font-size:16px;font-weight:400}
/* A link in a line of words is easy to tap: its tap area is 44px tall, and the line itself does not move. */
.apw .doc p a:not(.btn):not(.tl),.apw .doc li a:not(.btn):not(.tl){padding:14px 0;margin:-14px 0}
.apw .doc [tabindex="-1"]:focus{outline:none}
.apw .doc .facts{margin:20px 0 0;border-top:1px solid var(--line)}
.apw .doc .facts>div{padding:12px 0 14px;border-bottom:1px solid var(--line)}
.apw .doc .facts dt{font-size:15px;font-weight:700;line-height:1.5;color:var(--mute)}
.apw .doc .facts dd{margin:2px 0 0;font-size:18px;line-height:1.5;color:var(--ink);overflow-wrap:break-word}
.apw .doc .shot{margin:22px 0 0;max-width:400px}
.apw .doc .shot a{display:block;border:2px solid var(--field);border-radius:12px;overflow:hidden;background:#0A0F24}
.apw .doc .shot img{display:block;width:100%;height:auto;border-radius:0}
.apw .doc .shot figcaption{margin-top:10px;font-size:15px;line-height:1.5;color:var(--mute)}
.apw .doc .foldb .shot{margin-top:6px}
.apw .doc .facts+.fold-s{border-top:0}
@media (min-width:600px){.apw .doc .facts-2>div{display:grid;grid-template-columns:9.5em minmax(0,1fr);gap:0 20px;align-items:baseline}.apw .doc .facts-2 dd{margin:0}}
@media (min-width:1140px){.apw .doc>.shot{float:right;clear:right;width:calc(100% - 816px);max-width:400px;margin:8px 0 34px 56px}}
.apw .towns{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:0 56px;margin-top:30px;border-top:1px solid var(--line)}
.apw .town{display:flex;flex-direction:column;padding:24px 0 22px;border-bottom:1px solid var(--line)}
.apw .doc .town h2{margin:0;font-size:30px}
.apw .doc .town h2 a{display:block;padding:7px 0;margin:-7px 0;text-decoration:none}
.apw .doc .town h2 a:hover{text-decoration:underline;text-decoration-color:var(--accent)}
.apw .doc .town p{font-size:16px}
.apw .doc .town .tgo{display:inline-flex;align-items:center;min-height:44px;margin-top:auto;padding-top:8px;font-size:16px}
.apw .doc table.ziplist{width:100%;margin-top:18px;border-collapse:collapse;font-size:17px}
.apw .doc table.ziplist th,.apw .doc table.ziplist td{padding:13px 14px 13px 0;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;line-height:1.45;color:var(--ink2)}
.apw .doc table.ziplist th{font-size:15px;font-weight:700;color:var(--mute)}
.apw .doc table.ziplist td:first-child{font-weight:700;color:var(--ink)}
.apw .doc .hubcta{display:inline-flex;margin-top:26px;min-width:260px}
.apw .doc a.btn{text-decoration:none}.apw .doc a.btn-dot{color:var(--accent-ink)}
.skip{position:absolute;left:12px;top:-60px;z-index:100;padding:14px 16px;border-radius:10px;background:#FF4A1C;color:#0E1430;font:700 16px var(--f-text);text-decoration:none}
.skip:focus{top:12px}
@media (min-width:1024px){.apw .doc{padding:56px 40px 120px}.apw .doc .dh1{font-size:clamp(72px,6.8vw,96px)}.apw .doc h2{font-size:42px}}
@media (prefers-reduced-motion:reduce){#book-dock>.apw{animation:none}}`;

// ---------- structured data ----------
// The row of links at the top of a text page (Home › Pricing). It matches the BreadcrumbList data for the page.
const crumbNav = (trail) => '<nav aria-label="Breadcrumb" class="crumb">' + trail.map((t, i) => (i < trail.length - 1
  ? '<a href="' + t[1] + '">' + esc(t[0]) + '</a><span aria-hidden="true">›</span>' : '<span aria-current="page">' + esc(t[0]) + '</span>')).join('') + '</nav>';
// A real photo from static/assets/img/photos. Same markup as pic() in design/generator/parts.py.
function photo(name, alt, cap, cls) {
  const tall = /-tall$/.test(name) || name === 'team-portrait';
  const ws = tall ? [480, 720, 1000] : [640, 960, 1440];
  return '<figure class="pho ' + (cls || 'pho-r') + '"><img src="/assets/img/photos/' + name + '.jpg" srcset="' + ws.map((w) => '/assets/img/photos/' + name + '-' + w + '.webp ' + w + 'w').join(', ') +
    '" sizes="(min-width: 1140px) 400px, (min-width: 800px) 760px, 92vw" width="' + (tall ? 1000 : 1440) + '" height="' + (tall ? 1250 : 960) + '" loading="lazy" decoding="async" alt="' + alt + '">' +
    (cap ? '<figcaption>' + cap + '</figcaption>' : '') + '</figure>';
}
const docHead = (h1, trail) => crumbNav(trail) + '<h1 class="h1 dh1">' + esc(h1) + '</h1>';
const BIZ_ID = ORIGIN + '/#business';
const PLACES = {
  buckeye: { name: 'Buckeye', locality: 'Buckeye', zips: ['85326', '85396'], url: '/pooper-scooper/buckeye-az/' },
  goodyear: { name: 'Goodyear', locality: 'Goodyear', zips: ['85338', '85395'], url: '/pooper-scooper/goodyear-az/' },
  litchfield: { name: 'Litchfield Park', locality: 'Litchfield Park', zips: ['85340'], url: '/pooper-scooper/litchfield-park-az/' },
  citrus: { name: 'Citrus Park', locality: 'Waddell', zips: ['85355'], url: '/pooper-scooper/citrus-park-az/' },
  waddell: { name: 'Waddell', locality: 'Waddell', zips: ['85355'], url: '/pooper-scooper/waddell-az/' },
  verrado: { name: 'Verrado', locality: 'Buckeye', zips: ['85396'], url: '/pooper-scooper/buckeye-az/verrado/' },
  avondale: { name: 'Avondale', locality: 'Avondale', zips: ['85392', '85323'], url: '/book/' },
  tolleson: { name: 'Tolleson', locality: 'Tolleson', zips: ['85353'], url: '/book/' }
};
// Each ZIP code, the town on its mail, and the town pages for it. 85355 is Waddell. Citrus Park is its south part and has its own page.
const ALL_ZIPS = [['85326', 'Buckeye', 'buckeye'], ['85396', 'Buckeye', 'buckeye', 'verrado'], ['85338', 'Goodyear', 'goodyear'], ['85395', 'Goodyear', 'goodyear'], ['85340', 'Litchfield Park', 'litchfield'], ['85355', 'Waddell', 'waddell', 'citrus'], ['85392', 'Avondale', 'avondale'], ['85323', 'Avondale', 'avondale'], ['85353', 'Tolleson', 'tolleson']];
const zipPlace = (zip, locality) => ({ '@type': 'Place', name: locality + ', AZ ' + zip, address: { '@type': 'PostalAddress', addressLocality: locality, addressRegion: 'AZ', postalCode: zip, addressCountry: 'US' } });
const cityPlace = (p) => ({ '@type': 'City', name: p.name + ', AZ', containedInPlace: { '@type': 'State', name: 'Arizona' } });
const place = (p) => [cityPlace(p)].concat(p.zips.map((z) => zipPlace(z, p.locality)));
// Joe, Nov 16, 2026: the five towns we serve, always in this order. Verrado is part of Buckeye, so it is not its own town in a list.
// Its page stays live (/pooper-scooper/buckeye-az/verrado/), linked from the Buckeye page, the 85396 ZIP row and llms.txt.
const AREA_TOWNS = ['Buckeye', 'Goodyear', 'Litchfield Park', 'Citrus Park', 'Waddell'];
const TOWNS_TEXT = AREA_TOWNS.slice(0, -1).join(', ') + ' and ' + AREA_TOWNS[AREA_TOWNS.length - 1];
const SERVED = AREA_TOWNS.map((n) => ({ '@type': 'City', name: n, containedInPlace: { '@type': 'State', name: 'Arizona' } })).concat(ALL_ZIPS.map((z) => zipPlace(z[0], z[1])));
// The link to our Google profile (src/site.config.json "googleProfile"). It shows no street address. It feeds the footer, the contact page and the schema.
const GOOGLE = cfg.googleProfile || '';
const googleLink = (text) => (GOOGLE ? '<a href="' + esc(GOOGLE) + '" target="_blank" rel="noopener noreferrer">' + (text || 'Find us on Google') + '</a>' : '');
// The offers use the names on our Google profile (Joe's list, Nov 16, 2026), with no dashes: weekly, twice a week, every other week,
// one time pickup and the free deodorizing. Deodorizing is included free with every visit. There is no paid turf odor treatment.
// Joe, Nov 16, 2026, night: same day ($49) and one time cleanup ($95) are one service, the one time pickup.
// Joe, Dec 14, 2026: that service is $30 an hour, not a flat price. Same day is the same rate. A plan is booked at /book/.
// A one time pickup saves a card and charges nothing that day (Joe, Dec 22, 2026). The office tells them the price before the visit.
const SPRAY = 'Deodorizing is included free with every visit, on rock and turf yards alike.';
const SALE = '[[bf:First month free through November 30||No contract, cancel anytime]].';
const serviceOf = (name, type) => ({ '@type': 'Service', name, serviceType: type || 'Pet waste removal' });
const monthly = (name, item, price, desc) => ({
  '@type': 'Offer', name, description: desc, price: price.toFixed(2), priceCurrency: 'USD', url: ORIGIN + '/book/', availability: 'https://schema.org/InStock',
  priceSpecification: { '@type': 'UnitPriceSpecification', price: price.toFixed(2), priceCurrency: 'USD', unitText: 'MONTH', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'MON' } },
  itemOffered: serviceOf(item)
});
// The prices come from src/prices.json. On the weekly plan one dog costs less than two, so each has its own offer.
const addDog = (plan) => mo(plan, 3) - mo(plan, 2);
const OFFERS = [
  monthly('Weekly pickup, 1 dog', 'Weekly dog poop pickup', mo('week', 1), usd(mo('week', 1)) + ' a month, billed once a month. Includes haul away, deodorizing free every visit, an arrival window the night before, and a photo of your latched gate. Months with five visits cost the same as four. ' + SALE),
  monthly('Weekly pickup, 2 dogs', 'Weekly dog poop pickup', mo('week', 2), usd(mo('week', 2)) + ' a month, billed once a month. Three dogs are ' + usd(mo('week', 3)) + ' a month. Includes haul away, deodorizing free every visit, an arrival window the night before, and a photo of your latched gate. Months with five visits cost the same as four. ' + SALE),
  monthly('Twice a week pickup, 1 or 2 dogs', 'Twice a week dog poop pickup', mo('twice', 2), usd(mo('twice', 2)) + ' a month, billed once a month. Deodorizing free every visit, haul away, gate photo. Each dog after two adds ' + usd(addDog('twice')) + ' a month. ' + SALE),
  monthly('Every other week pickup, 1 or 2 dogs', 'Every other week dog poop pickup', mo('eow', 2), usd(mo('eow', 2)) + ' a month, billed once a month. Deodorizing free every visit, haul away, gate photo. Each dog after two adds ' + usd(addDog('eow')) + ' a month. ' + SALE),
  { '@type': 'Offer', name: 'One time pickup', description: 'One visit to pick up every pile, rake rock yards, deodorize for free, haul the waste away, and send a gate photo. One time cleanups are ' + usd(PRICES.once) + ' an hour. Same day when we have a spot, at the same rate. No plan required.',
    url: ORIGIN + '/one-time-dog-poop-cleanup/', priceCurrency: 'USD',
    priceSpecification: { '@type': 'UnitPriceSpecification', price: PRICES.once.toFixed(2), priceCurrency: 'USD', unitText: 'HOUR', referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'HUR' } }, itemOffered: serviceOf('One time dog poop pickup') },
  { '@type': 'Offer', name: 'Deodorizing (free every visit)', description: SPRAY + ' We spray the spots your dogs use most. It costs you nothing, on every plan and every cleanup.',
    price: '0.00', priceCurrency: 'USD', itemOffered: serviceOf('Deodorizing (free every visit)', 'Yard deodorizing') }
];
const business = {
  '@type': 'LocalBusiness', '@id': BIZ_ID, name: cfg.name, url: ORIGIN + '/',
  founder: { '@type': 'Person', name: 'Juan Gonzalez', jobTitle: 'Owner', homeLocation: { '@type': 'Place', name: 'Verrado, Buckeye, Arizona' } },
  description: 'Arizona Pet Waste is a family owned, licensed, bonded and insured dog poop pickup service for homes in ' + TOWNS_TEXT + '. Weekly, twice a week, or every other week plans, plus one time pickups, the same day when we have a spot. We haul the waste away and deodorize for free at every visit. A photo of your latched gate after every visit.',
  telephone: '+1-623-309-6104', email: cfg.email,
  // A service area business: we go to the customer, so there is no street here on purpose. Town, state and country only. Never add a street.
  address: { '@type': 'PostalAddress', addressLocality: 'Buckeye', addressRegion: 'AZ', postalCode: '85396', addressCountry: 'US' },
  openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], opens: '08:00', closes: '17:00' }],
  logo: ORIGIN + '/assets/img/icon-512.png', image: [ORIGIN + '/assets/img/og.jpg'].concat(['team-portrait', 'scoop-rock', 'spray-turf', 'latch-gate', 'shirt-qr'].map((n) => ORIGIN + '/assets/img/photos/' + n + '.jpg')),
  // The footer says credit cards, Apple Pay and Google Pay. This line says the same.
  priceRange: PRICE_RANGE, currenciesAccepted: 'USD', paymentAccepted: 'Credit card, Apple Pay, Google Pay',
  areaServed: SERVED,
  knowsAbout: ['Dog poop pickup', 'Pet waste removal', 'Pooper scooper service', 'Yard deodorizing'],
  slogan: 'Gate photo after every visit.',
  makesOffer: OFFERS
};
if (GOOGLE) business.hasMap = GOOGLE;
// Groups we belong to. Only the ones with a public listing we can point to (see MEMBERS).
if (MEMBER_OF.length) business.memberOf = MEMBER_OF.map((m) => ({ '@type': 'Organization', name: m.org || m.name, url: m.site }));
{ const same = (GOOGLE ? [GOOGLE] : []).concat(cfg.sameAs.filter((u) => u !== GOOGLE)); if (same.length) business.sameAs = same; }
const website = { '@type': 'WebSite', '@id': ORIGIN + '/#website', url: ORIGIN + '/', name: cfg.name, publisher: { '@id': BIZ_ID }, inLanguage: 'en-US' };
const faqLd = (url, items) => ({ '@type': 'FAQPage', '@id': url + '#faq', mainEntity: items.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) });
const crumbs = (url, trail) => ({ '@type': 'BreadcrumbList', '@id': url + '#breadcrumb', itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t[0], item: ORIGIN + t[1] })) });

// ---------- pages ----------
const FONTS_PRE = ''; // fonts are our own files in /assets/fonts/ (preloaded by each board), nothing comes from Google Fonts
const BF_BAR = `<a class="bf" href="/book/" data-deal-end="${DEAL_END}"><span class="bf-tag">Black Friday sale</span><span class="bf-t">First month free</span><span class="bf-d">Ends Mon, Nov 30</span><span class="bf-c" aria-hidden="true"><b data-u="d">00</b>d <b data-u="h">00</b>h <b data-u="m">00</b>m <b data-u="s">00</b>s</span><span class="bf-go">Get it</span></a>`;
const BF_SKIP = new Set(['/book/', '/account/']);
// Christmas lights (Joe, Dec 1, 2026: "some Christmas lights somewhere on the site... Nothing crazy, just like a little
// gimmick at the front or the top"). One string of lights across the very top of every public page but Book now and
// My Yard. It is a picture only: no words, no link, no script, and a screen reader skips it. The bulbs glow in two
// groups that take turns, and stand still for anyone who asked their device for less motion. It comes off on its own:
// a build after XMAS_END leaves it out, and apw.js hides it at that moment on a page built before (data-until).
const XMAS_END = '2027-01-01T07:00:00Z'; // midnight in Phoenix as December 31 ends
const XMAS_ON = process.env.XMAS_ON ? process.env.XMAS_ON === '1' : Date.now() < Date.parse(XMAS_END);
const xsvg = (inner) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='160' height='30' viewBox='0 0 160 30'>${inner}</svg>`)}")`;
const xbulb = (x, c) => `<circle cx='${x}' cy='18' r='10' fill='${c}' opacity='.22'/><rect x='${x - 2.5}' y='7.5' width='5' height='4.5' rx='1' fill='#8A93B8'/><ellipse cx='${x}' cy='18' rx='4.5' ry='6.5' fill='${c}'/><ellipse cx='${x - 1.5}' cy='15.5' rx='1.2' ry='2' fill='#fff' opacity='.55'/>`;
const XMAS_BAR = XMAS_ON ? `<div class="xl" aria-hidden="true" data-until="${XMAS_END}"></div>` : '';
const XMAS_CSS = XMAS_ON ? `.xl{position:relative;height:30px;overflow:hidden;background:#070B1B ${xsvg("<path d='M0 4Q40 16 80 4T160 4' fill='none' stroke='#5E6A96' stroke-width='1.5'/>")} repeat-x 50% 0/160px 30px;pointer-events:none}
.xl::before,.xl::after{content:"";position:absolute;inset:0;background:repeat-x 50% 0/160px 30px;animation:xl 2.8s ease-in-out infinite}
.xl::before{background-image:${xsvg(xbulb(20, '#FF3B30') + xbulb(100, '#34C759'))}}
.xl::after{background-image:${xsvg(xbulb(60, '#FFC83D') + xbulb(140, '#4AA8FF'))};animation-delay:-1.4s}
@keyframes xl{0%,100%{opacity:1}50%{opacity:.4}}
html.xl-over .xl{display:none}
html:not(.xl-over) .apw .xm{display:block}
@media (prefers-reduced-motion:reduce){.xl::before,.xl::after{animation:none}}
@media print{.xl{display:none}}` : '';
const BF_CSS = `.bf{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:2px 12px;min-height:44px;padding:9px 14px;background:#FF4A1C;color:#0E1430;text-decoration:none;font-family:var(--f-text);font-stretch:104%;font-size:15px;line-height:1.3;text-align:center}
.bf-tag{font-family:var(--f-head);font-stretch:86%;font-weight:800;font-size:17px;letter-spacing:.005em}
.bf-t{font-weight:700}
.bf-c{display:none;font-weight:700;font-variant-numeric:tabular-nums}
html.bf-live .bf-c{display:inline}
.bf-go{font-weight:700;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:3px}
.bf:focus-visible{outline:3px solid #0E1430;outline-offset:-3px}
@media (max-width:560px){.bf{gap:2px 10px;padding:8px 10px;font-size:15px}.bf-tag{font-size:16px}.bf-d,.bf-go{display:none}}
.bfd{margin:0 0 30px;padding:20px 20px 18px;border-radius:6px;background:#F6F4EF;color:#0E1430;font-family:var(--f-text);container-type:inline-size}
.bfd p{margin:0}
.bfd .bfd-tag{font-size:16px;font-weight:700;color:#B02A08}
.bfd .bfd-h{margin-top:6px;font-family:var(--f-head);font-stretch:68%;font-weight:850;font-size:clamp(38px,10vw,48px);letter-spacing:-.006em;line-height:.94;color:#0E1430}
.bfd .bfd-p{margin-top:10px;font-size:17px;line-height:1.45;color:#0E1430}
.bfd-when{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 18px;margin-top:16px;padding-top:14px;border-top:2px solid #0E1430}
.bfd .bfd-ends{font-size:16px;font-weight:700}
.bfd .bfd-clock{display:flex;gap:12px;font-size:15px;font-variant-numeric:tabular-nums}
.bfd-clock span{display:inline-flex;align-items:baseline;gap:4px}
.bfd-clock b{font-family:var(--f-head);font-stretch:84%;font-weight:800;font-size:22px;line-height:1}
.bfd-clock i{font-style:normal}
.bfd .bfd-fine{margin-top:14px;font-size:15px;line-height:1.5;color:#3E4668}
@container (min-width:860px){.bfd-in{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:56px;align-items:end}.bfd-when{margin-top:0}.bfd .bfd-h{font-size:64px}.bfd .bfd-fine{margin-top:12px}}
.bf-chip{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px;margin:14px 0 0;padding:10px 14px;border-radius:8px;background:#F6F4EF;color:#0E1430;font-size:15px;font-weight:700;line-height:1.3}
.bf-chip span{flex:0 0 auto;color:#B02A08;white-space:nowrap}
html.bf-over .bf,html.bf-over [data-deal-end]{display:none!important}`;
// Book, Call, Text. One bar fixed to the bottom of the town pages only (Joe, Nov 10: off everywhere else). Phones and tablets.
const DK_PHONE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"></path></svg>';
const DK_CHAT = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H10l-6 4z"></path></svg>';
const DOCK = `<nav class="dk" aria-label="Book, call or text"><div class="dk-r">
<a class="dk-b" href="/book/">Book now</a>
<a class="dk-i" href="tel:+16233096104" aria-label="Call 623.309.6104">${DK_PHONE}<span>Call</span></a>
<a class="dk-i" href="sms:+16233096104" aria-label="Text 623.309.6104">${DK_CHAT}<span>Text</span></a>
</div></nav>`;
const dockOn = (route) => /^\/pooper-scooper\//.test(route);
const DOCK_CSS = `.dk{position:fixed;left:0;right:0;bottom:0;z-index:35;padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px));background:#070B1B;border-top:1px solid rgba(255,255,255,.16);font-family:var(--f-head)}
.dk-r{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;max-width:600px;margin:0 auto}
.dk a{display:flex;align-items:center;justify-content:center;gap:8px;height:54px;border-radius:12px;font-stretch:88%;font-size:18px;font-weight:750;line-height:1;white-space:nowrap;text-decoration:none;-webkit-tap-highlight-color:transparent}
.dk-b{padding:0 22px;background:#FF4A1C;color:#0E1430;font-size:20px}
.dk-i{padding:0 18px;background:transparent;border:2px solid rgba(255,255,255,.34);color:#fff}
.dk-i svg{flex:0 0 auto}
.dk a:active{transform:translateY(1px)}
.dk a:focus-visible{outline:3px solid #fff;outline-offset:2px}
html.book-open .dk{display:none}
@media (max-width:1023px){body.has-dk{padding-bottom:calc(75px + env(safe-area-inset-bottom,0px))}}
@media (min-width:1024px){.dk{display:none}}
@media (max-width:374px){.dk{padding-left:10px;padding-right:10px}.dk-r{gap:6px}.dk-i{padding:0 12px}.dk-b{padding:0 12px}}
@media print{.dk{display:none}}
.apw .grv{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:4px 10px;margin:16px 0 0;padding:14px 0 0;border-top:1px solid var(--line);color:var(--ink);text-decoration:none}
.apw .grv-s{display:inline-flex;gap:1px}
.apw .grv-t{font-size:16px}
.apw .grv-q{grid-column:1/-1;font-size:16px;line-height:1.45;color:var(--ink2)}
.apw .grv-n{grid-column:1/-1;font-size:15px;font-weight:700;color:var(--mute)}
.apw .grs{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:4px 10px;min-height:44px;margin:8px 0 0;color:#F6F4EF;font-size:17px;line-height:1.2;text-decoration:none}
.apw .hero .grs{order:4}
.apw .grs-s{display:inline-flex;gap:1px}
.apw .grs-s svg{display:block}
.apw .grs-g{display:block;width:22px;height:22px}
.apw .grs-t{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:5px;text-decoration-color:#FF4A1C}
.apw .grs-t b{font-family:var(--f-head);font-stretch:90%;font-weight:750;font-size:1.12em}
.apw .grs:hover .grs-t{text-decoration-color:currentColor}
.apw .grs:focus-visible{outline:3px solid #F6F4EF;outline-offset:2px}
@media (min-width:1024px){.apw .hero .grs{grid-area:r;justify-content:flex-start;margin-top:10px;font-size:18px}}`;
// Proof of ownership tags for Google Search Console and Bing Webmaster Tools. Paste the code each one gives you
// into src/site.config.json "verify". They are public values, not keys.
const VERIFY = [['google-site-verification', (cfg.verify || {}).google], ['msvalidate.01', (cfg.verify || {}).bing]].filter((v) => v[1]).map((v) => `\n<meta name="${v[0]}" content="${esc(v[1])}">`).join('');
function page(p) {
  const dock = dockOn(p.route);
  const url = ORIGIN + p.route;
  const robots = p.index ? 'index, follow, max-image-preview:large, max-snippet:-1' : 'noindex, follow';
  // A page kept out of search can still say what it is: "canonical" adds the link tag and "ld" a small graph. The sign up page uses both,
  // since our Google profile sends people to /book/.
  const graph = p.index ? [website, business, { '@type': 'WebPage', '@id': url + '#webpage', url, name: p.title, description: p.description, isPartOf: { '@id': ORIGIN + '/#website' }, about: { '@id': BIZ_ID }, inLanguage: 'en-US', dateModified: TODAY }, ...(p.ld || [])]
    : (p.ld && p.ld.length ? p.ld : null);
  const css = p.css.join('\n') + '\n' + SITE_CSS + '\n' + BF_CSS + '\n' + XMAS_CSS + '\n' + DOCK_CSS + '\n.stf{display:block;width:max-content;margin:0 auto;padding:6px 10px 10px;font:11px/1 var(--f-text);letter-spacing:.08em;color:#7F88AE;text-decoration:none}.stf:hover,.stf:focus-visible{color:#fff}';
  const scripts = [assets['dc.js'], ...p.boards.map((b) => b.js), assets['apw.js']].concat(/ data-home[ >=]/.test(p.body) ? [assets['home.js']] : []);
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${gtmHead(p)}<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.description)}">
<meta name="robots" content="${robots}">
${p.index || p.canonical ? `<link rel="canonical" href="${url}">` : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(cfg.name)}">
<meta property="og:title" content="${esc(p.ogTitle || p.title)}">
<meta property="og:description" content="${esc(p.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ORIGIN}${SHARE_IMG}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The Arizona Pet Waste logo.">
<meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(p.ogTitle || p.title)}">
<meta name="twitter:description" content="${esc(p.description)}">
<meta name="twitter:image" content="${ORIGIN}${SHARE_IMG}">
<meta name="twitter:image:alt" content="The Arizona Pet Waste logo.">${VERIFY}
<meta name="theme-color" content="#0A0F24">
<meta name="format-detection" content="telephone=no">
<link rel="icon" href="/assets/img/icon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
${FONTS_PRE}
${p.fonts}
<script>document.documentElement.classList.add('dark')</script>
<style>${css}</style>
${graph ? `<script type="application/ld+json">${ldjson({ '@context': 'https://schema.org', '@graph': graph })}</script>` : ''}
</head>
<body${(p.bodyClass || dock) ? ` class="${[p.bodyClass, dock ? 'has-dk' : ''].filter(Boolean).join(' ')}"` : ''}>
${gtmBody(p)}<a class="skip" href="#app">Skip to content</a>
${BF_SKIP.has(p.route) ? '' : '[[bf:' + BF_BAR + '||]]'}${BF_SKIP.has(p.route) ? '' : XMAS_BAR}
<div id="app" data-board="${p.board}">${p.body}</div>
<a class="stf" href="/crew/" rel="nofollow">staff</a>
${dock ? DOCK : ''}
${p.dock ? `<div id="book-dock" role="dialog" aria-modal="true" aria-label="[[bf:Start your free month||Book now]]">${p.dock}</div>` : ''}
<noscript><style>#book-dock{display:none!important}</style></noscript>
${scripts.map((s) => `<script src="${s}" defer></script>`).join('\n')}
</body>
</html>
`;
  const out = p.route.endsWith('.html') ? path.join(DIST, p.route) : path.join(DIST, p.route, 'index.html');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, html);
  return { route: p.route, bytes: Buffer.byteLength(html), index: p.index };
}

const built = [];
const bookDock = useBoard('book', (m) => m.replace(/<(\/?)h1(?=[\s>])/g, '<$1h2'));
const dockHtml = ssr(bookDock, { mode: 'dock' });

// The three videos on the home page (Watch us work). The clip list and the words on the page are in design/generator/home.py (_CLIPS).
// Files are in static/assets/video: NAME-sale-v1.mp4 plays through the Black Friday sale, NAME-v1.mp4 after it (free month captions cut out).
// Google only gives video results to a page where one video is the main thing, so this data is here to say what the videos are, not to win a video result.
const VIDEO_DAY = '2026-11-15T19:30:00-07:00';
const VIDEOS = [
  { file: 'dog-poop-pickup', secs: [10, 7], name: 'Your dog poops every day. We pick it up.',
    text: 'Real video of an Arizona Pet Waste scooper at work: in through the side gate, picking up dog poop on turf and rock, and out again. We serve ' + TOWNS_TEXT + ', AZ.' },
  { file: 'gate-photo', secs: [15, 10], name: 'Gate photo after every visit',
    text: 'After every dog poop pickup visit, Arizona Pet Waste sends you a photo of your latched gate.' },
  { file: 'free-spray', secs: [15, 10], name: 'Free deodorizer spray at every visit',
    text: 'Yard smells like a kennel? Arizona Pet Waste sprays deodorizer on the spots your dogs use most. It is free at every dog poop pickup visit.' },
  { file: 'black-friday', secs: [15, 0], sale: true, name: 'Black Friday sale: your first month of dog poop pickup is free',
    text: 'Sign up for dog poop pickup by November 30, 2026 and your first month is free. No long term contract.' }
].filter((v) => DEAL_ON || !v.sale);
const videoUrl = (v) => ORIGIN + '/assets/video/' + v.file + (DEAL_ON ? '-sale' : '') + '-v1.mp4';
const videoLd = (pageUrl) => VIDEOS.map((v) => Object.assign({
  '@type': 'VideoObject', '@id': pageUrl + '#video-' + v.file, name: v.name, description: v.text,
  thumbnailUrl: ORIGIN + '/assets/video/' + v.file + '.jpg', uploadDate: VIDEO_DAY, duration: 'PT' + v.secs[DEAL_ON ? 0 : 1] + 'S',
  contentUrl: videoUrl(v), publisher: { '@id': BIZ_ID }, inLanguage: 'en-US'
}, v.sale ? { expires: DEAL_END } : {}));

// home
{
  const e = useBoard('main', (m) => slots(m));
  const url = ORIGIN + '/';
  built.push(page({
    route: '/', board: 'main', index: true,
    title: 'Pooper Scooper in the West Valley, AZ | Arizona Pet Waste',
    ogTitle: 'Dog poop pickup in the West Valley, AZ | Arizona Pet Waste',
    description: 'Pooper scooper service in ' + TOWNS_TEXT + ', AZ. Weekly dog poop pickup starting at [[price:week:1]]/mo, no contract.',
    fonts: e.b.fonts, css: [e.b.css, bookDock.b.css.replace(content.base_css, '')], boards: [e, bookDock],
    body: ssr(e), dock: dockHtml,
    ld: [faqLd(url, content.faq.home || content.faq.main), {
      '@type': 'Service', '@id': url + '#service', name: 'Dog poop pickup', serviceType: 'Pet waste removal', provider: { '@id': BIZ_ID },
      areaServed: SERVED, offers: PLAN_RANGE
    }, ...videoLd(url)]
  }));
}

// towns
const TOWNS = [
  { area: 'buckeye', board: 'city-buckeye', route: '/pooper-scooper/buckeye-az/', title: 'Pooper Scooper in Buckeye, AZ | Arizona Pet Waste',
    description: 'Pooper scooper and dog poop removal for every home in Buckeye, AZ 85326 and 85396, Verrado to Sundance. [[bf:First month free||Starting at [[price:week:1]]/mo]], free spray and a gate photo.' },
  { area: 'goodyear', board: 'city-goodyear', route: '/pooper-scooper/goodyear-az/', title: 'Pooper Scooper in Goodyear, AZ | Arizona Pet Waste',
    description: 'Pooper scooper and dog poop removal for every home in Goodyear, AZ 85338 and 85395, Estrella to PebbleCreek. [[bf:First month free||Starting at [[price:week:1]]/mo]] and free deodorizer spray.' },
  { area: 'litchfield', board: 'city-litchfield', route: '/pooper-scooper/litchfield-park-az/', title: 'Pooper Scooper in Litchfield Park, AZ | Arizona Pet Waste',
    description: 'Pooper scooper and dog poop removal for every home in Litchfield Park, AZ 85340. [[bf:First month free||Starting at [[price:week:1]]/mo]], free deodorizer spray and a photo of your latched gate.' },
  { area: 'citrus', board: 'city-citrus', route: '/pooper-scooper/citrus-park-az/', title: 'Pooper Scooper in Citrus Park, AZ | Arizona Pet Waste',
    description: 'Pooper scooper and dog poop removal for every home in Citrus Park, AZ, in Waddell ZIP 85355. [[bf:First month free||Starting at [[price:week:1]]/mo]], free spray and a photo of your latched gate.' },
  { area: 'waddell', board: 'city-waddell', route: '/pooper-scooper/waddell-az/', title: 'Pooper Scooper in Waddell, AZ | Arizona Pet Waste',
    description: 'Pooper scooper and dog poop removal for every home in Waddell, AZ 85355, White Tank Foothills to Cortessa. [[bf:First month free||Starting at [[price:week:1]]/mo]], free spray and a gate photo.' },
  { area: 'verrado', board: 'city-verrado', route: '/pooper-scooper/buckeye-az/verrado/', title: 'Pooper Scooper in Verrado, Buckeye AZ | Arizona Pet Waste',
    description: 'Pooper scooper and dog poop removal for Verrado homes in Buckeye, AZ 85396. [[bf:First month free||Starting at [[price:week:1]]/mo]], free deodorizer spray and a photo of your latched gate.' }
];
for (const t of TOWNS) {
  const c = content.cities[t.area];
  const e = useBoard(t.board, (m) => slots(m, (x) => x.replace('<!--HOODS-->', zipsHtml(t.area, c.name))));
  const url = ORIGIN + t.route;
  built.push(page({
    route: t.route, board: t.board, index: true, title: t.title, description: t.description,
    fonts: e.b.fonts, css: [e.b.css, bookDock.b.css.replace(content.base_css, '')], boards: [e, bookDock],
    body: ssr(e), dock: dockHtml,
    ld: [faqLd(url, c.faq), crumbs(url, [['Home', '/'], ['Areas we serve', '/pooper-scooper/']].concat(t.area === 'verrado' ? [['Buckeye', '/pooper-scooper/buckeye-az/']] : []).concat([[c.name, t.route]])), {
      '@type': 'Service', '@id': url + '#service', name: 'Pooper scooper service in ' + c.name, serviceType: 'Pet waste removal', provider: { '@id': BIZ_ID },
      areaServed: place(PLACES[t.area]).concat(hoodNames(t.area).map((n) => ({ '@type': 'Place', name: n + ', AZ' }))), description: c.intro, offers: PLAN_RANGE
    }]
  }));
}

// areas we serve: one page that lists every town and every ZIP code (designed layout from build/biz.mjs)
{
  const route = '/pooper-scooper/';
  const url = ORIGIN + route;
  // The five towns in the order of Joe's list. Each card opens that town's own page. Verrado is linked from the 85396 row.
  const order = ['buckeye', 'goodyear', 'litchfield', 'citrus', 'waddell'];
  const blurbs = {
    buckeye: 'North Buckeye by the White Tank Mountains, and the rest of Buckeye from Sundance to downtown.',
    goodyear: 'All of Goodyear, from PebbleCreek and Palm Valley down to Estrella Mountain Ranch.',
    litchfield: 'Every 85340 home, inside the city and out, from The Wigwam to Dreaming Summit.',
    citrus: 'All of Citrus Park, from big irrigated lots to horse properties.',
    waddell: 'Every Waddell 85355 home, from White Tank Foothills and Zanjero Pass to the big lots by the mountains.',
    verrado: 'Every Verrado district, at the foot of the White Tank Mountains in Buckeye.'
  };
  const placeOf = (a) => PLACES[a];
  const hoodsOf = (a) => hoodNames(a).filter((n) => n !== PLACES[a].name);
  const cards = '<div class="bxtowns bxtowns-g">' + order.map((a) => {
    const p = placeOf(a);
    const names = hoodsOf(a).slice(0, 6);
    return '<a class="bxtown" href="' + p.url + '"><span class="bxtown-n">' + esc(p.name) + '</span>' +
      '<span class="bxzips">' + p.zips.map((z) => '<i>' + z + '</i>').join('') + '</span>' +
      '<span class="bxtown-p">' + esc(blurbs[a]) + '</span><span class="bxtown-h">' + esc(names.join(', ')) + '</span>' +
      '<span class="bxgo">Pooper scooper in ' + esc(p.name) + '</span></a>';
  }).join('') + '</div>';
  const rows = ALL_ZIPS.map((z) => '<tr><td>' + z[0] + '</td><td>' + esc(z[1]) + '</td><td>' + z.slice(2).map((a) => '<a href="' + PLACES[a].url + '">' + esc(PLACES[a].name) + ' page</a>').join(' and ') + '</td></tr>').join('');
  const sec = (id, k, h, lead, inner, alt) => '<section class="bxs' + (alt ? ' bxalt' : '') + '" id="' + id + '"><div class="bxw">' + BIZ.h2(id + '-h', h, k) + (lead ? '<p class="bxl">' + lead + '</p>' : '') + inner + '</div></section>';
  const book = '<div class="bxh-cta"><a class="btn btn-dot" href="/book/">[[bf:Start your free month||Book now]]</a><a class="btn btn-line-n" href="#zip-codes">See every ZIP code</a></div>';
  const pg = {
    eyebrow: 'Every home in 9 ZIP codes', h1: 'Pooper scooper service areas',
    hero: {
      lead: 'Arizona Pet Waste is a service area dog poop pickup company for homes in ' + TOWNS_TEXT + ', plus Avondale and Tolleson. If your yard is in one of our ZIP codes (85326, 85396, 85338, 85395, 85340, 85355, 85392, 85323 or 85353), we come to you. You do not need to visit an office.' + (GOOGLE ? ' ' + googleLink() + '.' : ''),
      ctaHtml: book, side: BIZ.mapBox(content.svcmap.res), trust: 'No sign up fee. [[bf:No long term contract.||No contract.]]',
      stats: [['9', 'ZIP codes', 'We scoop every home in all nine'], ['7', 'towns', 'From Buckeye to Tolleson'], ['$0', 'today', '[[bf:Black Friday sale. First month free||Free initial cleanup. First bill on visit 2]]']]
    }
  };
  const inner = BIZ.hero(pg, [['Home', '/'], ['Areas we serve', route]]) +
    sec('towns', 'Pick your town', 'Towns we serve', 'Each town page shows the neighborhoods we cover, local dog poop rules and answers to common questions.', cards) +
    sec('zip-codes', 'ZIP codes', 'Every ZIP code we serve', 'If your address is in one of these ZIP codes, we come to you.',
      '<div class="bxtable-wrap"><table class="bxtable bxzipt"><thead><tr><th scope="col">ZIP</th><th scope="col">Town</th><th scope="col">Page</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="bxnote">Not sure about your street? Call or text 623.309.6104 and we will tell you right away.</p>', true) +
    sec('not-listed', 'Coming soon', 'Not on the list? Join the waitlist', 'We don’t come to you yet? Tap the button, type your ZIP, and add your name, phone and address. We will tell you when we start in your area.',
      '<ul class="bxsoon">' + ['Surprise', 'Peoria', 'Glendale', 'Laveen'].map((x) => '<li>' + x + '</li>').join('') + '</ul>' +
      '<div class="bxh-cta"><a class="btn btn-dot" href="/book/">Join the waitlist</a></div>') +
    sec('commercial', 'HOAs and businesses', 'Need it for an HOA or a business', 'We also service pet waste stations and common areas for HOAs, apartments, dog parks and businesses in ' + TOWNS_TEXT + '.',
      BIZ.townsStrip() + '<p class="bxnote"><a href="' + BIZ.HUB + '">See commercial pet waste removal</a></p>', true) +
    '<section class="bxcta"><div class="bxw"><div class="bxcta-in"><div><h2 id="get-started">[[bf:Start your free month||Book now]]</h2>' +
    '<p>Sign up in about 2 minutes. You pay $0 today, and we text you your day and time.</p></div>' +
    '<div class="bxh-cta"><a class="btn btn-dot" href="/book/">Book now</a><a class="btn btn-line-n" href="tel:+16233096104">' + BIZ.ICONS.phone + 'Call ' + BIZ.PHONE + '</a></div></div></div></section>';
  const e = useBoard('doc', (mk) => slots(mk).replace('class="doc"', 'class="doc bxdoc"').replace('@@DOC@@', inner));
  built.push(page({
    route, board: 'doc', index: true, title: 'Pooper Scooper Areas in the West Valley AZ | Arizona Pet Waste',
    description: 'Dog poop pickup for every home in Buckeye, Goodyear, Litchfield Park, Waddell, Avondale and Tolleson. Nine ZIP codes. Book online.',
    fonts: e.b.fonts, css: [e.b.css, BIZ.BIZ_CSS, content.svcmap.css], boards: [e], body: ssr(e),
    ld: [crumbs(url, [['Home', '/'], ['Areas we serve', route]]),
      { '@type': 'ItemList', '@id': url + '#towns', name: 'Towns Arizona Pet Waste serves', itemListElement: order.map((a, i) => ({ '@type': 'ListItem', position: i + 1, name: placeOf(a).name, url: ORIGIN + placeOf(a).url })) },
      { '@type': 'Service', '@id': url + '#service', name: 'Dog poop pickup in the West Valley', serviceType: 'Pet waste removal', provider: { '@id': BIZ_ID }, areaServed: SERVED,
        offers: PLAN_RANGE }]
  }));
}

// real pages for the header links: how it works, pricing, FAQ
{
  const pages = [
    { slug: 'how-it-works', h1: 'How our pooper scooper service works', title: 'How Our Pooper Scooper Service Works | Arizona Pet Waste',
      description: 'See every step of our pooper scooper visits: a text the night before, free deodorizer spray and a photo of your latched gate.' },
    { slug: 'pricing', h1: 'Pooper scooper prices', title: 'Pooper Scooper Prices, West Valley AZ | Arizona Pet Waste',
      description: 'Pooper scooper prices: [[price:week:2]] a month for weekly visits with 2 dogs, [[price:week:1]] a month for 1 dog. Free initial cleanup. $0 today. First bill on visit 2.' }
  ];
  for (const pg of pages) {
    const route = '/' + pg.slug + '/';
    const url = ORIGIN + route;
    const inner = docHead(pg.h1, [['Home', '/'], [pg.crumb || pg.h1, route]]) +
      fs.readFileSync(path.join(ROOT, 'content/pages', pg.slug + '.html'), 'utf8').replace('<!--PRICE_CARD-->', content.pricecard || '').replace('<!--PRICE_LINES-->', content.pricelines || '');
    const e = useBoard('doc', (mk) => slots(mk).replace('class="doc"', 'class="doc docw"').replace('@@DOC@@', inner));
    const ld = [crumbs(url, [['Home', '/'], [pg.h1, route]])];
    if (pg.slug === 'pricing') ld.push({ '@type': 'Service', '@id': url + '#service', name: 'Pooper scooper service', serviceType: 'Pet waste removal', provider: { '@id': BIZ_ID }, areaServed: SERVED,
      // the same six offers as the business node, under the same names (the service is this node, so each offer leaves its own item out)
      offers: OFFERS.map((o) => { const x = Object.assign({}, o); delete x.itemOffered; return x; }) });
    built.push(page({ route, board: 'doc', index: true, title: pg.title, description: pg.description, fonts: e.b.fonts, css: [e.b.css], boards: [e], body: ssr(e), ld }));
  }
  // FAQ: every question from the home page plus the questions every town page answers
  const route = '/faq/';
  const url = ORIGIN + route;
  const groups = [['General questions', content.faq.main], ['More questions', content.faq.common]];
  const seen = new Set();
  const all = [];
  let body = '';
  for (const [h, list] of groups) {
    const items = list.filter((x) => !seen.has(x.q) && seen.add(x.q));
    all.push(...items);
    body += '<h2>' + esc(h) + '</h2>' + items.map((x) => '<h3>' + esc(x.q) + '</h3><p>' + esc(x.a) + '</p>').join('');
  }
  const inner = docHead('Pooper scooper FAQ', [['Home', '/'], ['FAQ', route]]) +
    '<p class="lead">Answers to the questions people ask us most. Still wondering? Call or text <a href="tel:+16233096104">623.309.6104</a>.</p>' +
    photo('at-gate', 'A scooper from Arizona Pet Waste holds a side gate open, with his rake and bin') + body +
    '<a class="btn btn-dot hubcta" href="/book/">[[bf:Start your free month||Book now]]</a>';
  const e = useBoard('doc', (mk) => slots(mk).replace('class="doc"', 'class="doc docw"').replace('@@DOC@@', inner));
  built.push(page({ route, board: 'doc', index: true, title: 'Pooper Scooper FAQ | Arizona Pet Waste',
    description: 'Pooper scooper questions answered: prices, monthly billing, set routes, same day pickup, gate codes, turf, rock yards, skips, pauses and canceling.',
    fonts: e.b.fonts, css: [e.b.css], boards: [e], body: ssr(e), ld: [crumbs(url, [['Home', '/'], ['FAQ', route]]), faqLd(url, all)] }));
}

// file pages: every HTML fragment under content/site/ becomes a page at the same path
// (content/site/commercial-pet-waste-removal/index.html -> /commercial-pet-waste-removal/, content/site/blog/x.html -> /blog/x/).
// Each file starts with a JSON header in a comment: <!--{"title","description","h1","type":"service|blog|page","date","crumbs":[[name,route]],"faq":[[q,a]],"area"}-->
const FILE_PAGES = [];
{
  const base = path.join(ROOT, 'content/site');
  const walk = (d) => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? walk(path.join(d, x.name)) : x.name.endsWith('.html') ? [path.join(d, x.name)] : [])) : []);
  for (const f of walk(base).sort()) {
    const rel = path.relative(base, f).split(path.sep).join('/');
    const route = '/' + rel.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '/');
    const raw = fs.readFileSync(f, 'utf8');
    const m = raw.match(/^<!--([\s\S]*?)-->/);
    if (!m) throw new Error('no JSON header in ' + rel);
    const meta = JSON.parse(m[1]);
    FILE_PAGES.push(Object.assign({ route, html: raw.slice(m[0].length).trim(), file: rel }, meta));
  }
  const posts = FILE_PAGES.filter((x) => x.type === 'blog').sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (posts.length && !FILE_PAGES.some((x) => x.route === '/blog/')) {
    FILE_PAGES.push({ route: '/blog/', type: 'blogindex', h1: 'Dog care blog', title: 'Dog Care Blog for West Valley Dog Owners | Arizona Pet Waste',
      description: 'Tips for West Valley dog owners: yard care, dog health and safety in the Arizona heat, turf odor, local poop laws and more from Arizona Pet Waste.',
      html: '<p class="lead">Tips for dog owners in ' + TOWNS_TEXT + '. Clean yards, healthy dogs, and life in the Arizona heat.</p>' +
        photo('walk-sprayer', 'Our scooper walks across a turf yard with a deodorizer sprayer', '', 'pho-w') +
        '<div class="towns">' + posts.map((x) => '<article class="town"><h2><a href="' + x.route + '">' + esc(x.h1) + '</a></h2><p>' + esc(x.description) + '</p>' +
          '<p class="meta">' + esc(fmtDate(x.date)) + '</p><a class="tgo" href="' + x.route + '">Read it</a></article>').join('') + '</div>',
      posts });
  }
  for (const pg of FILE_PAGES) {
    const url = ORIGIN + pg.route;
    const trail = [['Home', '/']].concat(pg.crumbs || []).concat(pg.type === 'blog' ? [['Blog', '/blog/']] : []).concat([[pg.crumb || pg.h1, pg.route]]);
    if (pg.layout === 'biz') {
      const inner = BIZ.bizInner(pg, trail, { comMap: content.svcmap.com });
      const e = useBoard('doc', (mk) => slots(mk).replace('class="doc"', 'class="doc bxdoc"').replace('@@DOC@@', inner));
      const ld = [crumbs(url, trail)];
      if (pg.faq && pg.faq.length) ld.push(faqLd(url, pg.faq.map(([q, a]) => ({ q, a }))));
      const svc = { '@type': 'Service', '@id': url + '#service', name: pg.service || pg.h1, serviceType: pg.serviceType || 'Commercial pet waste removal', provider: { '@id': BIZ_ID },
        areaServed: pg.area && PLACES[pg.area] ? place(PLACES[pg.area]) : SERVED, description: pg.description, url,
        audience: { '@type': 'BusinessAudience', name: pg.audience || 'HOAs, property managers and businesses' } };
      if (pg.catalog) svc.hasOfferCatalog = { '@type': 'OfferCatalog', name: 'Commercial pet waste services', itemListElement: BIZ.SERVICES.filter((s) => !s.href.includes('#')).map((s) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.go, url: ORIGIN + s.href, provider: { '@id': BIZ_ID } } })) };
      ld.push(svc);
      built.push(page({ route: pg.route, board: 'doc', index: true, title: pg.title, description: pg.description, fonts: e.b.fonts, css: [e.b.css, BIZ.BIZ_CSS, content.svcmap.css], boards: [e], body: ssr(e), ld }));
      continue;
    }
    let inner = docHead(pg.h1, trail);
    if (pg.type === 'blog') inner += '<p class="meta">' + esc(fmtDate(pg.date)) + '. ' + Math.max(2, Math.round(pg.html.replace(/<[^>]+>/g, ' ').split(/\s+/).length / 200)) + ' minute read.</p>';
    // <!--GOOGLE--> in a page file becomes the "Find us on Google" line once the link is set (the contact page has one)
    inner += pg.html.replace('<!--GOOGLE-->', GOOGLE ? '<p>' + googleLink() + '.</p>' : '');
    if (pg.faq && pg.faq.length) inner += '<h2 id="questions">Questions</h2>' + pg.faq.map(([q, a]) => '<h3>' + esc(q) + '</h3><p>' + esc(a) + '</p>').join('');
    if (!/href="\/book\/"|href="tel:/.test(pg.html) && pg.type !== 'blogindex') inner += '<a class="btn btn-dot hubcta" href="/book/">[[bf:Start your free month||Book now]]</a>';
    const e = useBoard('doc', (mk) => slots(mk).replace('class="doc"', 'class="doc docw"').replace('@@DOC@@', inner));
    const ld = [crumbs(url, trail)];
    if (pg.faq && pg.faq.length) ld.push(faqLd(url, pg.faq.map(([q, a]) => ({ q, a }))));
    if (pg.type === 'service') ld.push({ '@type': 'Service', '@id': url + '#service', name: pg.service || pg.h1, serviceType: pg.serviceType || 'Pet waste removal', provider: { '@id': BIZ_ID },
      areaServed: pg.area && PLACES[pg.area] ? place(PLACES[pg.area]) : SERVED, description: pg.description });
    if (pg.type === 'blog') ld.push({ '@type': 'BlogPosting', '@id': url + '#post', headline: pg.h1, description: pg.description, datePublished: pg.date, dateModified: pg.updated || pg.date,
      author: { '@type': 'Organization', name: 'Arizona Pet Waste', url: ORIGIN + '/' }, publisher: { '@id': BIZ_ID }, mainEntityOfPage: url, image: ORIGIN + '/assets/img/og.jpg', inLanguage: 'en-US' });
    if (pg.type === 'blogindex') ld.push({ '@type': 'Blog', '@id': url + '#blog', name: 'Arizona Pet Waste dog care blog', publisher: { '@id': BIZ_ID },
      blogPost: pg.posts.map((x) => ({ '@type': 'BlogPosting', headline: x.h1, url: ORIGIN + x.route, datePublished: x.date })) });
    built.push(page({ route: pg.route, board: 'doc', index: true, title: pg.title, description: pg.description, fonts: e.b.fonts, css: [e.b.css], boards: [e], body: ssr(e), ld }));
  }
}
function fmtDate(iso) { return iso ? new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : ''; }

// policies
const POLICIES = [['privacy', 'Privacy Policy'], ['terms', 'Terms of Service'], ['texts', 'Text Message Terms'], ['accessibility', 'Accessibility']];
for (const [slug, fallbackH1] of POLICIES) {
  const m = policyMeta[slug] || {};
  const frag = readIf(path.join(ROOT, 'content/policies', slug + '.html'), '<p class="lead">This page is being written.</p>');
  const toc = [...frag.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].map((x) => '<li><a href="#' + x[1] + '">' + x[2].replace(/<[^>]+>/g, '') + '</a></li>').join('');
  const h1 = m.h1 || fallbackH1;
  // The date and the one line summary read first, then the list of sections.
  const tocd = toc ? '<details class="tocd"><summary>On this page</summary><ul class="toc">' + toc + '</ul></details>' : '';
  const top = (frag.match(/^\s*(?:<p class="(?:updated|lead)">[\s\S]*?<\/p>\s*)+/) || [''])[0];
  const inner = docHead(h1, [['Home', '/'], [h1, '/' + slug + '/']]) + top + tocd + frag.slice(top.length);
  const e = useBoard('doc', (mk) => slots(mk).replace('@@DOC@@', inner));
  const route = '/' + slug + '/';
  built.push(page({
    route, board: 'doc', index: true, title: /Arizona Pet Waste/.test(m.title || '') ? m.title.replace(/\s*[·|]\s*Arizona Pet Waste.*$/, '') + ' | Arizona Pet Waste' : (m.title || h1) + ' | Arizona Pet Waste', description: m.description || h1 + ' for Arizona Pet Waste.',
    fonts: e.b.fonts, css: [e.b.css], boards: [e], body: ssr(e),
    ld: [crumbs(ORIGIN + route, [['Home', '/'], [h1, route]])]
  }));
}

// sign up and My Yard (not for search results)
{
  const e = useBoard('book');
  built.push(page({
    route: '/book/', board: 'book', index: false, bodyClass: 'bookpage', title: '[[bf:Start Your Free Month||Book Now]] | Arizona Pet Waste',
    description: 'Sign up for dog poop pickup in ' + TOWNS_TEXT + ', AZ. [[bf:Black Friday sale: sign up by November 30 and your first month is free.||Starting at [[price:week:1]]/mo. No contract, cancel anytime.]]',
    fonts: e.b.fonts, css: [e.b.css], boards: [e], body: ssr(e, { mode: 'page' }),
    // Our Google profile's Book button opens this page. It stays out of search (Joe's call), with its own address as the canonical
    // and a small note of what it is and whose it is. No street here either.
    canonical: true,
    ld: [{ '@type': 'WebPage', '@id': ORIGIN + '/book/#webpage', url: ORIGIN + '/book/', name: 'Sign up for dog poop pickup', isPartOf: { '@id': ORIGIN + '/#website' }, about: { '@id': BIZ_ID }, inLanguage: 'en-US' },
      { '@type': 'LocalBusiness', '@id': BIZ_ID, name: cfg.name, url: ORIGIN + '/', telephone: '+1-623-309-6104', priceRange: PRICE_RANGE,
        address: { '@type': 'PostalAddress', addressLocality: 'Buckeye', addressRegion: 'AZ', postalCode: '85396', addressCountry: 'US' } }]
  }));
  const a = useBoard('account');
  built.push(page({
    route: '/account/', board: 'account', index: false, title: 'My Yard | Arizona Pet Waste',
    description: '[[self:Sign in to My Yard to see your visits, skip, pause, see your bills and manage your card.||Sign in to My Yard to see your visits and gate photos, skip a visit or pause.]]',
    fonts: a.b.fonts, css: [a.b.css], boards: [a], body: ssr(a)
  }));
  const nf = useBoard('doc', (mk) => slots(mk).replace('@@DOC@@', '<h1 class="h1 dh1">We could not find that page</h1>' +
    '<p class="lead">The link may be old. These pages can help.</p><ul><li><a href="/">Home</a></li><li><a href="/book/">[[bf:Start your free month||Book now]]</a></li><li><a href="/pooper-scooper/">Areas we serve</a></li><li><a href="/pooper-scooper/buckeye-az/">Buckeye</a></li><li><a href="/pooper-scooper/goodyear-az/">Goodyear</a></li><li><a href="/pooper-scooper/litchfield-park-az/">Litchfield Park</a></li><li><a href="/pooper-scooper/citrus-park-az/">Citrus Park</a></li><li><a href="/pooper-scooper/waddell-az/">Waddell</a></li></ul>'));
  built.push(page({
    route: '/404.html', board: 'doc', index: false, title: 'Page Not Found | Arizona Pet Waste', description: 'We could not find that page.',
    fonts: nf.b.fonts, css: [nf.b.css], boards: [nf], body: ssr(nf)
  }));
}

// ---------- search and AI files ----------
const indexed = built.filter((b) => b.index);
const priority = (r) => (r === '/' ? '1.0' : ['/privacy/', '/terms/', '/texts/', '/accessibility/'].includes(r) ? '0.3' : '0.9');
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  indexed.map((b) => `  <url><loc>${ORIGIN}${b.route}</loc><lastmod>${TODAY}</lastmod><priority>${priority(b.route)}</priority></url>`).join('\n') + '\n</urlset>\n');
fs.writeFileSync(path.join(DIST, 'robots.txt'), `# Search engines and AI assistants are welcome to read this site.
User-agent: *
User-agent: Googlebot
User-agent: Bingbot
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Google-Extended
User-agent: Applebot
User-agent: Applebot-Extended
User-agent: DuckAssistBot
Allow: /
Disallow: /api/

Sitemap: ${ORIGIN}/sitemap.xml
`);
// IndexNow (Bing, and through Bing the ChatGPT and Copilot search). The key is a public value: the file below proves the site is ours,
// and .github/workflows/indexnow.yml sends Bing the page list after each push. https://www.indexnow.org/documentation
if (cfg.indexNowKey) fs.writeFileSync(path.join(DIST, cfg.indexNowKey + '.txt'), cfg.indexNowKey);
const faqText = content.faq.main.map((x) => `- ${x.q} ${x.a}`).join('\n');
fs.writeFileSync(path.join(DIST, 'llms.txt'), `# Arizona Pet Waste

> Dog poop pickup (pet waste removal) for homes in ${TOWNS_TEXT}, Avondale and Tolleson, Arizona, from a local, family owned company that is licensed, bonded and insured. We scoop every home in nine ZIP codes: 85326, 85396, 85338, 85395, 85340, 85355, 85392, 85323 and 85353. Weekly, twice a week or every other week. [[bf:First month free through November 30||Starting at [[price:week:1]]/mo]]. ${SPRAY} A photo of your latched gate after every visit. We haul the waste away. [[bf:No long term contract.||No contract.]]

## Prices (per month)
- Weekly pickup: ${[1, 2, 3, 4, 5, 6].map((n) => n + (n === 1 ? ' dog ' : ' dogs ') + usd(mo('week', n)) + ' a month').join(', ')}.
- Twice a week pickup, 1 or 2 dogs: ${usd(mo('twice', 2))} a month. Each dog after two adds ${usd(addDog('twice'))}.
- Every other week pickup, 1 or 2 dogs: ${usd(mo('eow', 2))} a month. Each dog after two adds ${usd(addDog('eow'))}.
- These prices were set on November 18, 2026. A customer who signed up before that day keeps the price they signed up at.
- One time pickup: ${usd(PRICES.once)} an hour. Book online by saving a card. Nothing is charged that day. We tell you the price before the visit, charge the card after it for the hours it took, and email a paid invoice. Same day when we have a spot, at the same rate. For a customer on a plan it is added to the next bill.
- Deodorizing (free every visit): included free with every visit, on rock and turf yards alike. It costs nothing on any plan or cleanup.
- Billing: each customer is billed the full month price once a month, on their own bill day. There are no part month or prorated charges. [[bf:During the Black Friday sale (sign up by November 30, 2026) the first month is free. A card is saved at sign up and nothing is charged that day. The free month runs one month from the sign up day. The first charge is the full month price on the day the free month ends, and that day of the month is the bill day from then on.||Free initial cleanup. A card is saved at sign up and nothing is charged that day. The first bill is the full month price on visit 2, and that day of the month is the bill day from then on.]] If a payment fails, the customer is emailed that day and visits are on hold until the bill is paid.
[[bf:- Black Friday sale: sign up by Monday, November 30, 2026 and the first month is free. The sale ends at midnight on November 30. There is no charge for canceling. [[self:Canceling is done online in My Yard, with no phone call.||To cancel, a customer calls or texts 623.309.6104.]]||- Offer: free initial cleanup. You pay $0 today. First bill on visit 2. Weekly plans start at [[price:week:1]] a month. No contract, cancel anytime.]]

## Service area (every home in these ZIP codes)
- [Buckeye, AZ 85326 and 85396](${ORIGIN}/pooper-scooper/buckeye-az/). Neighborhoods: ${hoodNames('buckeye').join(', ')}.
- [Verrado, Buckeye AZ 85396](${ORIGIN}/pooper-scooper/buckeye-az/verrado/). Districts: ${hoodNames('verrado').join(', ')}.
- [Goodyear, AZ 85338 and 85395](${ORIGIN}/pooper-scooper/goodyear-az/). Neighborhoods: ${hoodNames('goodyear').join(', ')}.
- [Litchfield Park, AZ 85340](${ORIGIN}/pooper-scooper/litchfield-park-az/). Neighborhoods: ${hoodNames('litchfield').join(', ')}.
- [Citrus Park, AZ 85355](${ORIGIN}/pooper-scooper/citrus-park-az/), the south part of the Waddell ZIP code, plus Citrus Park homes with Litchfield Park 85340 addresses. Neighborhoods: ${hoodNames('citrus').join(', ')}.
- [Waddell, AZ 85355](${ORIGIN}/pooper-scooper/waddell-az/). Every home with a Waddell 85355 address. Waddell is a place name and a mailing address, not a city. Neighborhoods: ${hoodNames('waddell').join(', ')}.
- Avondale, AZ 85392 and 85323. Book at ${ORIGIN}/book/.
- Tolleson, AZ 85353. Book at ${ORIGIN}/book/.
- Full list: [Areas we serve](${ORIGIN}/pooper-scooper/).
- Coming soon, with no start date yet: Surprise, Peoria, Glendale and Laveen. Anyone outside our ZIP codes can join the waitlist, and we tell them when we start in their area.

## Commercial pet waste removal (HOAs, apartments, dog parks, businesses)
- What: dog waste pickup in common areas plus pet waste station service (empty the can, new liner, refill bags, wipe and check the station, photo report after every visit). Any brand of station. Bags and liners included.
- Who: HOAs and master planned communities, apartment and build to rent communities, HOA and private dog parks, offices, vet clinics, groomers, boarding, hotels, property managers and events.
- Where: ${TOWNS_TEXT}.
- How often: most HOA common areas need one visit a week; dog parks and busy stations often need two; apartment relief areas two or three.
- Price: quoted after a free site walk, based on stations, ground to scoop, visits a week and drive time. Written quote within one business day. Month to month with 30 days notice. One bill on the 1st. Events quoted by the job.
- New stations: small station jobs under $1,000. Arizona Pet Waste is not a licensed contractor, so bigger installs go to a licensed contractor.
- Pages: [Commercial pet waste removal](${ORIGIN}/commercial-pet-waste-removal/), [HOAs](${ORIGIN}/commercial-pet-waste-removal/hoa/), [Apartments](${ORIGIN}/commercial-pet-waste-removal/apartments/), [Dog parks](${ORIGIN}/commercial-pet-waste-removal/dog-parks/), [Pet waste stations](${ORIGIN}/commercial-pet-waste-removal/pet-waste-stations/), [Events](${ORIGIN}/commercial-pet-waste-removal/events/).

## How a visit works
- Customers do not pick a day. We set each yard's day for them. We run set routes, and that keeps prices down. After sign up, our team reaches out to set the day and time. A weekend sign up hears from us on Monday. The customer gets a text and an email when the time is set.
- We text the night before with an arrival window: morning (8 AM to 12 PM) or afternoon (1 PM to 4 PM). We do not promise a clock time. We text when we are on our way.
- We shut the gate, pick up every pile front to back, and spray deodorizer where dogs go most. We bag the waste and haul it away.
- We latch the gate, pull on it, and send a photo.
- Something off? Tap "Something's off" in My Yard and we come back free within 24 hours.

## Videos of our work (real video, shot in November 2026, no sound)
${VIDEOS.map((v) => '- [' + v.name + '](' + videoUrl(v) + '): ' + v.text).join('\n')}
- They play on the home page, in the How it works section: ${ORIGIN}/

## Local dog poop rules (plain summary)
- Buckeye (including Verrado): city code says animal waste cannot be left in an unsanitary way on public or private land, including your own yard. Verrado HOA rules say dog poop must be picked up right away anywhere in Verrado.
- Goodyear: city code says droppings must be removed from yards at least twice a week, and pets cannot cause flies, odor or piled up droppings. Up to four household pets per home.
- Litchfield Park: city code says dog owners must pick up poop right away in parks, on public land and on land they do not own, and put it in a closed bag in the trash.
- Unincorporated Maricopa County (most of Waddell, Citrus Park and county parts of 85340): dogs must be fenced or on a leash of 6 feet or less, and the county health code treats animal waste as refuse that must not breed insects.
- Waddell homes inside the City of Glendale (Zanjero Pass is one): Glendale city code says animal waste must be removed from yards at least twice a week.
- Everywhere: bag dog poop, tie the bag, and put it in the trash cart. Never in the recycle cart or a storm drain. Storm drain water is not treated.

## Before you hire a pooper scooper (our answers)
- Licensed, bonded and insured: yes. $50,000 business service bond from American Contractors Indemnity Company (Tokio Marine HCC), November 9, 2026 to November 9, 2027. General liability insurance of $1,000,000 / $2,000,000 from Certain Underwriters at Lloyd's, London, through Pet Care Insurance, November 16, 2026 to November 16, 2027. Coverage summary: ${ORIGIN}/bonded-and-insured/ (the certificate is sent on request)
- Background checks: every team member must pass a background check before working in a yard.
${MEMBER_OF.length ? '- Member of: ' + MEMBER_OF.map((m) => (m.org || m.name) + ' (' + m.site + ')').join(', ') + '.\n' : ''}- Business license: yes, the company has its business license (December 2026). It is not a contractor license.
- Owner: Juan Gonzalez, owner and operator, who lives in Verrado (Buckeye, AZ) with his wife and their six kids. The three standards he runs the company by: do what you say you are going to do, take pride in the details, never stop improving.
- Sign up fee: none. [[bf:The first month is free only with the Black Friday sale, for sign ups through November 30, 2026.||]]
- Price: weekly service is ${usd(mo('week', 2))} a month for 2 dogs and ${usd(mo('week', 1))} a month for 1 dog. Prices are billed once a month, on the customer's own bill day.
- Deodorizing: included free with every visit, on rock and turf yards alike. We spray the spots dogs use most. It is not an extra.
- Proof: a text the night before and a photo of the latched gate after every visit.
- Missed pile: free return within 24 hours.
- Waste: we bag it and haul it away. Nothing is left in the customer’s trash can.
- Tools: boots and tools cleaned after every yard.
- Contract: [[bf:no long term contract.||none.]] 4 free skips a year. After the first 60 days, pause up to 120 days. [[self:Cancel in My Yard.||Cancel any time by calling or texting 623.309.6104.]][[bf: One free month per home.||]]
- My Yard: the customer account at ${ORIGIN}/account/. Sign in with an email code, no password. [[self:See next visits, skip a visit, pause, see bills and gate photos, change the card, or cancel. No phone call needed.||See next visits and gate photos, skip a visit or pause. On visit day it has a See our truck button. To change the card, see a bill or cancel, the customer calls or texts 623.309.6104 and the office does it.]]
- Payment: secure checkout by Stripe. Arizona Pet Waste never sees or stores card numbers.

## Common questions
${faqText}

## Pages
${FILE_PAGES.filter((x) => x.type !== 'blogindex').map((x) => '- [' + x.h1 + '](' + ORIGIN + x.route + '): ' + x.description).join('\n')}${FILE_PAGES.length ? '\n' : ''}- [Home](${ORIGIN}/): plans, prices, how a visit works, service map
- [How it works](${ORIGIN}/how-it-works/): every step of a visit
- [About us](${ORIGIN}/about/): who we are, where we work, our bond and insurance
- [Our promise](${ORIGIN}/our-promise/): a photo of the latched gate after every visit, free return in 24 hours, [[self:cancel online||cancel any time with one call or text]]
- [Contact](${ORIGIN}/contact/): call, text or email
- [Pricing](${ORIGIN}/pricing/): plans, extras and how billing works
- [FAQ](${ORIGIN}/faq/): all of our answers
- [[[bf:Start your free month||Book now]]](${ORIGIN}/book/): sign up online in about 2 minutes
- [Areas we serve](${ORIGIN}/pooper-scooper/): every town and ZIP code we scoop
- [Buckeye](${ORIGIN}/pooper-scooper/buckeye-az/), [Goodyear](${ORIGIN}/pooper-scooper/goodyear-az/), [Litchfield Park](${ORIGIN}/pooper-scooper/litchfield-park-az/), [Citrus Park](${ORIGIN}/pooper-scooper/citrus-park-az/), [Waddell](${ORIGIN}/pooper-scooper/waddell-az/): town pages
- [Privacy Policy](${ORIGIN}/privacy/)
- [Terms of Service](${ORIGIN}/terms/)
- [Text Message Terms](${ORIGIN}/texts/)
- [Accessibility](${ORIGIN}/accessibility/)

## Contact
- Call or text: 623.309.6104
- Office hours: 8 am to 5 pm, every day of the week (Arizona time)
- Email: ${cfg.email}${GOOGLE ? '\n- Google profile: ' + GOOGLE : ''}
`);
// The version of the staff app. It changes only when the page changes. An open page reads /crew/version.json and loads
// itself again when it is behind (see "the newest app, on its own" in static/crew/index.html).
const crewFile = path.join(DIST, 'crew/index.html'), crewPage = fs.readFileSync(crewFile, 'utf8');
if (!crewPage.includes('<meta name="apw-version" content="dev">')) throw new Error('static/crew/index.html has no apw-version line');
const CREW_VERSION = crypto.createHash('sha256').update(crewPage, 'utf8').digest('hex').slice(0, 12);
fs.writeFileSync(crewFile, crewPage.replace('<meta name="apw-version" content="dev">', '<meta name="apw-version" content="' + CREW_VERSION + '">'));
fs.writeFileSync(path.join(DIST, 'crew/version.json'), JSON.stringify({ v: CREW_VERSION }) + '\n');
// The staff app keeps a signed in session in the browser, so it gets the strictest script rule on the site.
// Only the app's own script may run. It is named by its hash, which is worked out here on every build, so the rule
// always matches the file. What that script loads itself (Google Maps, the Cloudflare bot check) may run too.
// Nothing else: a script slipped into a customer name, a lead or a note cannot run, and so cannot take a session.
// 'unsafe-inline' and https: are only read by old browsers that do not know hashes or 'strict-dynamic'.
// If you add a second <script> to static/crew/index.html it is picked up here. Never load one from another site by a tag.
const crewScripts = [...fs.readFileSync(path.join(ROOT, 'static/crew/index.html'), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((m) => "'sha256-" + crypto.createHash('sha256').update(m[1], 'utf8').digest('base64') + "'");
if (!crewScripts.length) throw new Error('static/crew/index.html has no inline script to allow');
const CREW_CSP = [
  "default-src 'self'",
  'script-src ' + crewScripts.join(' ') + " 'strict-dynamic' 'unsafe-inline' https:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self'",
  "connect-src 'self' https://*.googleapis.com https://*.gstatic.com https://*.google.com data: blob:",
  'frame-src https://challenges.cloudflare.com https://*.google.com',
  "worker-src 'self' blob:", // 'self': /crew/sw.js keeps a copy of the page for a phone with no signal
  "form-action 'self'"
].join('; ');
fs.writeFileSync(path.join(DIST, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(self), microphone=(), geolocation=(self), payment=(self "https://js.stripe.com" "https://checkout.stripe.com" "https://*.stripe.com")
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Frame-Options: DENY
  Content-Security-Policy: frame-ancestors 'none'; base-uri 'self'; object-src 'none'
/assets/*
  Cache-Control: public, max-age=31536000, immutable
/book/*
  X-Robots-Tag: noindex
/account/*
  X-Robots-Tag: noindex
/pay/*
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-cache
/crew/*
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-cache
  Content-Security-Policy: ${CREW_CSP}
/t/*
  X-Robots-Tag: noindex, nofollow
  Cache-Control: no-cache
  Referrer-Policy: no-referrer
/staff-73d752e4/*
  X-Robots-Tag: noindex, nofollow, noarchive
  Referrer-Policy: no-referrer
`);
fs.writeFileSync(path.join(DIST, '_redirects'), `/staff /crew/ 301
/login /account/ 301
/login/ /account/ 301
/start/login /account/ 301
/my-yard /account/ 301
/signup /book/ 301
/start /book/ 301
/buckeye /pooper-scooper/buckeye-az/ 301
/buckeye/ /pooper-scooper/buckeye-az/ 301
/goodyear /pooper-scooper/goodyear-az/ 301
/goodyear/ /pooper-scooper/goodyear-az/ 301
/litchfield-park /pooper-scooper/litchfield-park-az/ 301
/litchfield-park/ /pooper-scooper/litchfield-park-az/ 301
/citrus-park /pooper-scooper/citrus-park-az/ 301
/citrus-park/ /pooper-scooper/citrus-park-az/ 301
/verrado /pooper-scooper/buckeye-az/verrado/ 301
/verrado/ /pooper-scooper/buckeye-az/verrado/ 301
/pooper-scooper/verrado-az /pooper-scooper/buckeye-az/verrado/ 301
/pooper-scooper/verrado-az/ /pooper-scooper/buckeye-az/verrado/ 301
/areas-we-serve /pooper-scooper/ 301
/areas-we-serve/ /pooper-scooper/ 301
/areas /pooper-scooper/ 301
/service-areas /pooper-scooper/ 301
/where-we-scoop /pooper-scooper/ 301
/estrella /pooper-scooper/goodyear-az/ 301
/sundance /pooper-scooper/buckeye-az/ 301
/waddell /pooper-scooper/waddell-az/ 301
/waddell/ /pooper-scooper/waddell-az/ 301
/waddell-az /pooper-scooper/waddell-az/ 301
/waddell-az/ /pooper-scooper/waddell-az/ 301
/same-day-dog-poop-pickup /one-time-dog-poop-cleanup/ 301
/same-day-dog-poop-pickup/ /one-time-dog-poop-cleanup/ 301
/turf-odor-treatment /pricing/ 301
/turf-odor-treatment/ /pricing/ 301
/prices /pricing/ 301
/price /pricing/ 301
/how /how-it-works/ 301
/faqs /faq/ 301
/commercial /commercial-pet-waste-removal/ 301
/commercial/ /commercial-pet-waste-removal/ 301
/commercial-dog-waste-removal /commercial-pet-waste-removal/ 301
/commercial-dog-waste-removal/ /commercial-pet-waste-removal/ 301
/commercial-dog-waste-removal/pet-waste-stations/ /commercial-pet-waste-removal/pet-waste-stations/ 301
/commercial-dog-waste-removal/buckeye-az/ /commercial-pet-waste-removal/buckeye-az/ 301
/commercial-dog-waste-removal/goodyear-az/ /commercial-pet-waste-removal/goodyear-az/ 301
/commercial-dog-waste-removal/litchfield-park-az/ /commercial-pet-waste-removal/litchfield-park-az/ 301
/commercial-dog-waste-removal/citrus-park-az/ /commercial-pet-waste-removal/citrus-park-az/ 301
/commercial-dog-waste-removal/* /commercial-pet-waste-removal/:splat 301
/hoa-pet-waste-removal /commercial-pet-waste-removal/hoa/ 301
/pet-waste-stations /commercial-pet-waste-removal/pet-waste-stations/ 301
/dog-park-cleaning /commercial-pet-waste-removal/dog-parks/ 301
/questions /faq/ 301
`);
fs.copyFileSync(path.join(SRC, 'worker/worker.js'), path.join(DIST, '_worker.js'));
fs.writeFileSync(path.join(DIST, '_routes.json'), JSON.stringify({ version: 1, include: ['/api/*', '/t/*'], exclude: ['/t/'] }));
fs.writeFileSync(path.join(DIST, 'site.webmanifest'), JSON.stringify({
  name: cfg.name, short_name: 'AZ Pet Waste', start_url: '/', display: 'standalone', background_color: '#0A0F24', theme_color: '#0A0F24',
  icons: [{ src: '/assets/img/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/assets/img/icon-512.png', sizes: '512x512', type: 'image/png' }]
}, null, 1));

for (const b of built) console.log(`${b.index ? 'index  ' : 'noindex'} ${b.route.padEnd(18)} ${(b.bytes / 1024).toFixed(0).padStart(4)} KB`);
console.log('assets:', Object.values(assets).length, 'files. Output:', DIST);
