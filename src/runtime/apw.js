/* Arizona Pet Waste site glue: starts the page, keeps the look in sync, runs sign in, the sign up sheet and Stripe. */
(function () {
  'use strict';
  var APW = window.APW = window.APW || {};
  var root = document.documentElement;
  var boards = APW.boards || (APW.boards = {});

  APW.live = false;
  APW.cfg = Object.assign({ firstVisitFrom: '2026-11-20', scheduleDays: 7 }, APW.cfg || {});
  APW.comps = [];

  /* ---------- look ---------- */
  function storedTheme() {
    return 'dark'; // one look only since Nov 2026
  }
  APW.setTheme = function (dark) {
    try { localStorage.setItem('apw.theme', dark ? 'dark' : 'light'); } catch (e) { }
    root.classList.toggle('dark', !!dark);
    APW.comps.forEach(function (c) { c.setState({ dark: !!dark }); });
  };
  function wire(comp) {
    var orig = comp._themeVals;
    if (orig) {
      comp._themeVals = function () {
        var v = orig.call(comp);
        v.toggleTheme = function () { APW.setTheme(!comp.state.dark); };
        return v;
      };
    }
    APW.comps.push(comp);
  }

  /* ---------- server calls ---------- */
  function fail(status, message, code) {
    var e = new Error(message);
    e.status = status;
    e.code = code;
    return e;
  }
  APW.msg = function (e) {
    if (!e) return 'Something went wrong. Please try again.';
    if (e.name === 'TypeError') return 'We could not reach our server. Check your connection and try again.';
    return e.message || 'Something went wrong. Please try again.';
  };
  async function call(method, path, body, auth) {
    var headers = { 'content-type': 'application/json' };
    if (auth) {
      var t = await APW.auth.token();
      if (!t) throw fail(401, 'Please sign in again.');
      headers.authorization = 'Bearer ' + t;
    }
    var r = await fetch(path, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined });
    var data = null;
    try { data = await r.json(); } catch (e) { data = null; }
    if (!r.ok) throw fail(r.status, (data && data.error) || 'Something went wrong. Please try again.', data && data.code);
    return data || {};
  }
  APW.post = function (path, body, auth) { return call('POST', path, body, auth); };
  APW.get = function (path, auth) { return call('GET', path, null, auth); };

  /* ---------- ad tracking: Google Tag Manager (dataLayer) and the Meta Pixel ----------
     One call, APW.track(step, data), feeds both. It never carries a name, email, phone, address or gate code: only
     the plan, the dog count, the month price and an event id. The server sends the sign up and the leads to Meta too
     (Conversions API) with the same event id, so Meta counts each one once. My Yard loads no tags and sends nothing. */
  var TRACK_ON = !/^\/account\//.test(location.pathname);
  var STEPS = {
    start: ['begin_checkout', 'InitiateCheckout'], // picked a city on the sign up form
    view: ['view_item', 'ViewContent'], // opened the pricing page or a city page (Evie audit, Dec 1, 2026)
    card: ['add_payment_info', 'AddPaymentInfo'], // the card step opened
    booked: ['sign_up', 'StartTrial'], // card saved, plan started: the booking
    request: ['generate_lead', 'Lead'], // sign up sent to us to call back (online checkout off)
    waitlist: ['generate_lead', 'Lead'], // joined the waitlist for a town we do not serve yet
    call: ['contact', 'Contact'], // tapped a call link
    text: ['contact', 'Contact'] // tapped a text link
  };
  var sent = {};
  // Steps that must never fire twice for one card form, kept in the browser (localStorage, else sessionStorage).
  var PERSIST = { booked: 1 }, SENT_KEY = 'apw.sent';
  function store() { try { localStorage.setItem('apw.t', '1'); localStorage.removeItem('apw.t'); return localStorage; } catch (e) { try { return sessionStorage; } catch (e2) { return null; } } }
  function sentList() { var s = store(); try { var l = JSON.parse((s && s.getItem(SENT_KEY)) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function seenId(id) { return sentList().indexOf(id) >= 0; }
  function rememberId(id) { var s = store(); if (!s) return; try { var l = sentList(); l.push(id); s.setItem(SENT_KEY, JSON.stringify(l.slice(-30))); } catch (e) { } }
  function cookie(n) { var m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; }
  APW.eventId = function (step) { return (step || 'ev') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); };
  // Meta's browser id and ad click id, for the server's copy of an event. Empty when the pixel is off.
  APW.adIds = function () {
    if (!TRACK_ON || !APW.cfg.metaPixel) return {};
    return { fbp: cookie('_fbp').slice(0, 200), fbc: cookie('_fbc').slice(0, 300) };
  };
  APW.track = function (step, d) {
    var ev = STEPS[step];
    if (!TRACK_ON || !ev) return;
    d = d || {};
    var id = d.id || APW.eventId(step);
    if (sent[id]) return;
    // The booking is counted once per card form, even after a reload or Back (Joe, Dec 8, 2026). Its id is bk_ plus the
    // Stripe card form id, the same one the server sends Meta (metaBooked), so this guard is keyed to the Stripe session.
    // The page remembers the ids it already sent in this browser. Only for an id that came from a card form.
    if (PERSIST[step] && d.id && seenId(d.id)) return;
    sent[id] = 1;
    if (PERSIST[step] && d.id) rememberId(d.id);
    var g = { event: ev[0], apw_step: step, event_id: id };
    if (d.value > 0) { g.value = d.value; g.currency = 'USD'; }
    if (d.plan) g.plan = d.plan;
    if (d.dogs) g.dogs = d.dogs;
    if (step === 'request' || step === 'waitlist') g.lead_type = step;
    if (step === 'call' || step === 'text') g.method = step === 'call' ? 'phone' : 'text';
    try { (window.dataLayer = window.dataLayer || []).push(g); } catch (e) { }
    if (APW.cfg.metaPixel && typeof window.fbq === 'function') {
      var m = {};
      if (d.value > 0) { m.value = d.value; m.currency = 'USD'; }
      if (d.plan) m.content_name = d.plan;
      if (d.dogs) m.num_items = d.dogs;
      try { window.fbq('track', ev[1], m, { eventID: id }); } catch (e) { }
      // The booking is also Meta's Subscribe, worth the same month price, with the same event id. The server sends
      // its own Subscribe with that id (metaBooked), so Meta counts it once. The ads still optimize on StartTrial.
      if (step === 'booked') { try { window.fbq('track', 'Subscribe', m, { eventID: id }); } catch (e) { } }
    }
  };
  // First screen taps on /book (Joe, Dec 8, 2026): my_home, my_community, city_pick, and my_home_auto (an ad or outside visit
  // skipped "Who is this for?"). GA4 gets them straight from gtag (the GTM container only forwards its five funnel events
  // to GA4, so a plain dataLayer event would never arrive). Meta gets custom events (MyHome, MyCommunity, CityPick,
  // MyHomeAuto). Only the city name or where the tap was: never a name, email, phone, address or gate code. The sign up
  // and booking events above are not touched.
  // The instant quote on the home page (Joe, Dec 15, 2026) adds quote_dogs (the first tap on a dog count) and quote_book
  // (Book now on the quote). They carry the dog count and the plan id, nothing about the person.
  var UI = { my_home: 'MyHome', my_community: 'MyCommunity', city_pick: 'CityPick', my_home_auto: 'MyHomeAuto', quote_dogs: 'QuoteDogs', quote_book: 'QuoteBook' };
  APW.trackUi = function (name, d) {
    if (!TRACK_ON || !UI[name]) return;
    d = d || {};
    var p = {};
    if (d.city && /^[a-z]{3,20}$/.test(d.city)) p.city = d.city;
    if (d.source && /^[a-z]{3,20}$/.test(d.source)) p.via = d.source;
    if (d.dogs >= 1 && d.dogs <= 6) p.dogs = Math.floor(d.dogs);
    if (/^(week|twice|eow|once)$/.test(d.plan || '')) p.plan = d.plan;
    var id = APW.eventId(name);
    try {
      if (typeof window.gtag === 'function') window.gtag('event', name, p);
      else (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: name }, p));
    } catch (e) { }
    if (APW.cfg.metaPixel && typeof window.fbq === 'function') {
      try { window.fbq('trackCustom', UI[name], p, { eventID: id }); } catch (e) { }
    }
  };
  if (TRACK_ON) {
    // A visit from a Facebook or Instagram ad carries fbclid. The pixel keeps it in the _fbc cookie. When an ad blocker
    // stops the pixel, keep it ourselves (Meta's own format), so the server's copy of a sign up still names the ad.
    try {
      var fbclid = new URLSearchParams(location.search).get('fbclid');
      if (APW.cfg.metaPixel && fbclid && /^[\w-]{10,500}$/.test(fbclid) && !cookie('_fbc')) {
        document.cookie = '_fbc=' + encodeURIComponent('fb.1.' + Date.now() + '.' + fbclid) + '; max-age=7776000; path=/; SameSite=Lax; Secure';
      }
    } catch (e) { }
    // One ViewContent per page view on the pages that show the price (Evie audit, Dec 1, 2026). Browser only, with
    // its own event id like every other event. 89 is the "starting at" month price those pages show.
    try {
      var vp = location.pathname;
      if (/^\/pricing\/?$/.test(vp) || /^\/pooper-scooper\/[a-z-]+-az\/(verrado\/)?$/.test(vp)) {
        APW.track('view', { plan: /^\/pricing/.test(vp) ? 'pricing' : vp.split('/')[2] + (/verrado/.test(vp) ? '-verrado' : ''), value: 89 });
      }
    } catch (e) { }
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest && e.target.closest('a[href^="tel:"],a[href^="sms:"]');
      if (a) APW.track(/^tel:/.test(a.getAttribute('href')) ? 'call' : 'text');
    }, true);
  }

  /* ---------- sign in with an email code (Supabase Auth) ---------- */
  var KEY = 'apw.session';
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  async function gotrue(path, body, token) {
    var c = APW.cfg;
    var r = await fetch(c.supabaseUrl + '/auth/v1' + path, {
      method: 'POST',
      headers: Object.assign({ 'content-type': 'application/json', apikey: c.supabaseAnonKey },
        token ? { authorization: 'Bearer ' + token } : /^eyJ/.test(c.supabaseAnonKey || '') ? { authorization: 'Bearer ' + c.supabaseAnonKey } : {}),
      body: JSON.stringify(body || {})
    });
    var data = null;
    try { data = await r.json(); } catch (e) { data = null; }
    if (!r.ok) {
      var raw = (data && (data.msg || data.error_description || data.message || data.error)) || '';
      var m = /after (\d+) seconds/.exec(raw);
      if (r.status === 429 || m) throw fail(429, m ? 'Please wait ' + m[1] + ' seconds, then try again.' : 'Too many tries. Please wait a minute and try again.');
      throw fail(r.status, 'That did not work. Please check your email address and try again.');
    }
    return data || {};
  }
  function keep(d) {
    var s = {
      access_token: d.access_token,
      refresh_token: d.refresh_token,
      expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
      email: d.user && d.user.email,
      user_id: d.user && d.user.id
    };
    save(s);
    return s;
  }

  /* ---------- bot check (Cloudflare Turnstile). Off until TURNSTILE_SITE_KEY is set in Cloudflare. ---------- */
  function botCheck(key) {
    if (!key) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var done = false, box = document.createElement('div');
      box.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:9999';
      function end(t) { if (done) return; done = true; resolve(t || null); setTimeout(function () { box.remove(); }, 300); }
      function draw() {
        document.body.appendChild(box);
        try { window.turnstile.render(box, { sitekey: key, appearance: 'interaction-only', callback: end, 'error-callback': function () { end(null); } }); } catch (e) { end(null); }
      }
      setTimeout(end, 30000);
      if (window.turnstile) return draw();
      var s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.onload = draw; s.onerror = function () { end(null); };
      document.head.appendChild(s);
    });
  }
  // The bot check token the server asks for when sign up has no email code (empty when the check is off).
  // Only asked for when the server will check it (cfg.botCheck), so sign up never waits on a check nobody reads.
  APW.botToken = function () { return APW.cfg && APW.cfg.botCheck ? botCheck(APW.cfg.turnstileKey) : Promise.resolve(null); };
  APW.auth = {
    session: function () { var s = load(); return s && s.refresh_token ? s : null; },
    sendCode: function (email) {
      return botCheck(APW.cfg.turnstileKey).then(function (t) {
        return gotrue('/otp', Object.assign({ email: email, create_user: true }, t ? { gotrue_meta_security: { captcha_token: t } } : {}));
      });
    },
    verifyCode: async function (email, code) { return keep(await gotrue('/verify', { type: 'email', email: email, token: code })); },
    // A session the server made: at sign up for a new customer (no code), or from the My Yard link in the welcome email.
    use: function (d) { return d && d.access_token && d.refresh_token ? keep(d) : null; },
    token: async function () {
      var s = load();
      if (!s || !s.refresh_token) return null;
      if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
      try { return keep(await gotrue('/token?grant_type=refresh_token', { refresh_token: s.refresh_token })).access_token; }
      catch (e) { if (e.status === 400 || e.status === 401) APW.auth.signOut(); return null; }
    },
    signOut: function () {
      var s = load();
      try { localStorage.removeItem(KEY); } catch (e) { }
      if (s && s.access_token && APW.live) gotrue('/logout', {}, s.access_token).catch(function () { });
    }
  };

  /* ---------- Stripe (loaded only when checkout is live) ---------- */
  APW.stripe = function () {
    if (APW._stripe) return APW._stripe;
    APW._stripe = new Promise(function (resolve, reject) {
      function ready() { resolve(window.Stripe(APW.cfg.stripeKey)); }
      if (window.Stripe) return ready();
      var s = document.createElement('script');
      s.src = 'https://js.stripe.com/endive/stripe.js';
      s.async = true;
      s.onload = ready;
      s.onerror = function () { APW._stripe = null; reject(fail(0, 'The card form did not load. Check your connection and try again.')); };
      document.head.appendChild(s);
    });
    return APW._stripe;
  };

  /* ---------- config from the server (missing on a static preview = demo mode) ---------- */
  function config() {
    var timeout = new Promise(function (resolve) { setTimeout(resolve, 3000, null); });
    var req = fetch('/api/config', { headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
    return Promise.race([req, timeout]).then(function (c) {
      if (c && typeof c === 'object') {
        Object.keys(c).forEach(function (k) { if (c[k] !== null && c[k] !== undefined) APW.cfg[k] = c[k]; });
        APW.live = !!(c.live && c.supabaseUrl && c.supabaseAnonKey && c.stripeKey);
      }
      // Stripe test keys on the real domain: the public gets the "we call you" sign up, so nobody types a real card into
      // test mode. Staff open /book/?test=1 once to run a test sign up in that tab.
      if (APW.live && /^pk_test_/.test(String(c && c.stripeKey || '')) && /(^|\.)arizonapetwaste\.com$/.test(location.hostname)) {
        var t = false;
        try { if (/[?&]test=1(&|$)/.test(location.search)) sessionStorage.setItem('apw.test', '1'); t = sessionStorage.getItem('apw.test') === '1'; } catch (e) { }
        if (!t) APW.live = false;
      }
      // On the real domain, never pretend: until the keys are in, sign up says to call or text.
      APW.closed = !APW.live && /(^|\.)arizonapetwaste\.com$/.test(location.hostname);
      root.classList.toggle('demo', !APW.live && !APW.closed);
      return APW.live;
    });
  }

  /* ---------- sign up: a full screen sheet on phones, a centered window on computers ---------- */
  function intent() {
    var p = APW.page && APW.page.state;
    var o = {};
    if (!p) return o;
    if (p.plan) o.plan = p.plan;
    if (p.dogs) o.dogs = p.dogs;
    if (p.zip && /^\d{5}$/.test(p.zip)) o.zip = p.zip;
    return o;
  }
  APW.openBook = function (o) {
    var b = APW.book;
    var dock = document.getElementById('book-dock');
    if (!b) { location.href = '/book/'; return; }
    b.open(o || {});
    if (!dock) return;
    if (APW.page && APW.page.state && APW.page.state.menu) APW.page.setState({ menu: false });
    if (!root.classList.contains('book-open')) {
      APW._back = document.activeElement;
      root.classList.add('book-open');
      deep = 0;
      try { history.pushState({ apwBook: 1, n: 0 }, ''); APW._pushed = true; } catch (e) { APW._pushed = false; }
    }
    setTimeout(function () {
      var h = dock.querySelector('.bh1');
      if (h) { try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
    }, 60);
  };
  function closed() {
    root.classList.remove('book-open');
    var el = APW._back;
    APW._back = null;
    if (el && el.focus && document.contains(el)) { try { el.focus({ preventScroll: true }); } catch (e) { } }
  }
  // The Back button of the phone (or a swipe) goes one screen back inside sign up. Before this it closed the whole form,
  // or left the site from /book/, with the form half filled in. Each screen forward adds one history entry that holds how
  // many screens deep it is (`n`), so a page that is loaded again still knows. The Back arrow in the form uses the same road.
  var deep = 0;
  try { deep = (history.state && history.state.apwBook && history.state.n) || 0; } catch (e) { }
  APW.bookStep = function () {
    try { history.pushState({ apwBook: 1, n: deep + 1 }, ''); deep++; } catch (e) { }
  };
  APW.bookBack = function (b) { if (deep > 0) history.back(); else b.goBack(); };
  APW.closeBook = function () {
    if (!root.classList.contains('book-open')) return;
    var n = deep;
    deep = 0;
    closed();
    if (APW._pushed) { APW._pushed = false; history.go(-(n + 1)); }
  };
  window.addEventListener('popstate', function (e) {
    var open = root.classList.contains('book-open'), b = APW.book, was = deep;
    if (!open && !(b && b === APW.page)) return;
    deep = (e.state && e.state.apwBook && e.state.n) || 0;
    // was 0: this Back leaves the form's first screen. The sheet closes. The page /book/ is left by the browser itself.
    if (was > deep && b.canGoBack()) { b.goBack(); return; }
    if (deep > was) return; // the Forward button: nothing to do, the form moves on when it is filled in
    // Booked (or nothing to go back to): close the sheet, or leave the page, and take the used up entries along.
    var left = deep;
    deep = 0;
    if (open) { APW._pushed = false; closed(); if (was > 0) history.go(-(left + 1)); }
    else if (was > 0) history.go(-(left + 1));
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && root.classList.contains('book-open')) APW.closeBook();
  });
  // on a computer, a click on the dark area around the window closes it
  document.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'book-dock' && root.classList.contains('book-open')) APW.closeBook();
  });
  // Jump links scroll to their spot and the address bar stays clean: no # is ever left in the URL.
  function cleanUrl() {
    try { history.replaceState(history.state, '', location.pathname + location.search); } catch (err) { }
  }
  function jumpTo(id) {
    var el = id && document.getElementById(id);
    if (!el) return false;
    el.scrollIntoView({ block: 'start' });
    if (el.tabIndex < 0 && !/^(A|BUTTON|INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) el.setAttribute('tabindex', '-1');
    try { el.focus({ preventScroll: true }); } catch (err) { }
    return true;
  }
  function samePath(a, b) {
    return a.replace(/(index\.html)?$/, '').replace(/\/$/, '') === b.replace(/(index\.html)?$/, '').replace(/\/$/, '');
  }
  // same page links (#prices, or /this-page/#prices) scroll here, even when a <base> tag points somewhere else
  document.addEventListener('click', function (e) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href*="#"]');
    if (!a) return;
    var raw = a.getAttribute('href'), id;
    if (raw.charAt(0) === '#') id = raw.slice(1);
    else {
      var u;
      try { u = new URL(raw, location.href); } catch (err) { return; }
      if (u.origin !== location.origin || !samePath(u.pathname, location.pathname) || u.search !== location.search) return;
      id = u.hash.slice(1);
    }
    try { id = decodeURIComponent(id); } catch (err) { }
    if (!jumpTo(id)) return;
    e.preventDefault();
    cleanUrl();
  });
  // a link from another page (or an old bookmark) that lands here with a # scrolls to the spot, then the # is dropped
  function landed() {
    var id = location.hash.slice(1);
    if (!id) return;
    try { id = decodeURIComponent(id); } catch (err) { }
    if (id === 'start') { cleanUrl(); return; }
    if (!/^[A-Za-z][\w-]*$/.test(id) || !document.getElementById(id)) return;
    jumpTo(id);
    cleanUrl();
  }
  window.addEventListener('hashchange', landed);
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || !APW.book || !document.getElementById('book-dock') || a.closest('#book-dock')) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (u.origin === location.origin && /\/book\/(index\.html)?$/.test(u.pathname)) {
      e.preventDefault();
      // The Book now button on the price card carries its dog count (/book/?dogs=3), so sign up opens with that many
      // dogs. A link may carry a plan the same way (/book/?plan=twice). Sign up asks "Who is this for?" first:
      // /book/?for=community opens the community form, and /book/?for=home (or any plan or dog count) skips the question.
      var o = intent(), pl = u.searchParams.get('plan'), dg = parseInt(u.searchParams.get('dogs'), 10), who = u.searchParams.get('for');
      if (/^(week|twice|eow|month|once)$/.test(pl || '')) o.plan = pl;
      if (dg >= 1 && dg <= 6) o.dogs = dg;
      if (who === 'community' || who === 'home') o.who = who;
      APW.openBook(o);
    }
  });

  /* ---------- the price card: pick how many dogs, and the prices follow ---------- */
  // The card (PRICE_CARD in design/generator/parts.py) is plain HTML with the prices for 2 dogs. Its whole price
  // table rides along in data-rc: the numbers from src/prices.json. The two round buttons change the dog count, and
  // the month prices, the dog pictures and the Book now link follow. The count lives on the card
  // itself (data-rc-n), so a page with two cards, or a page that is drawn again, never gets it wrong.
  function drawCard(card, n) {
    var t;
    try { t = JSON.parse(card.getAttribute('data-rc')); } catch (err) { return; }
    card.setAttribute('data-rc-n', String(n));
    ['week', 'twice', 'eow'].forEach(function (k) {
      var m = t[k] && t[k][n - 1];
      if (!m) return;
      var mo = card.querySelector('[data-rc-mo="' + k + '"]');
      if (mo) mo.textContent = '$' + m;
    });
    var label = card.querySelector('[data-rc-label]');
    if (label) label.textContent = n === 1 ? '1 dog' : n + ' dogs';
    var box = card.querySelector('[data-rc-dogs]');
    if (box && box.firstElementChild) {
      var furs = (box.getAttribute('data-furs') || '').split(',');
      while (box.children.length > n) box.removeChild(box.lastElementChild);
      while (box.children.length < n) {
        var dog = box.firstElementChild.cloneNode(true);
        dog.style.color = furs[box.children.length % furs.length] || '';
        box.appendChild(dog);
      }
    }
    var less = card.querySelector('[data-rc-step="-1"]'), more = card.querySelector('[data-rc-step="1"]');
    if (less) less.setAttribute('aria-disabled', n <= 1 ? 'true' : 'false');
    if (more) more.setAttribute('aria-disabled', n >= 6 ? 'true' : 'false');
    var book = card.querySelector('[data-rc-book]');
    if (book) book.setAttribute('href', '/book/?dogs=' + n);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-rc-step]');
    var card = b && b.closest('[data-rc]');
    if (!card) return;
    var n = parseInt(card.getAttribute('data-rc-n'), 10) || 2;
    var next = Math.max(1, Math.min(6, n + (parseInt(b.getAttribute('data-rc-step'), 10) || 0)));
    if (next !== n) drawCard(card, next);
  });

  /* ---------- the instant free quote: tap a dog count and the price shows (home page, Joe, Dec 15, 2026) ---------- */
  // The quote (QUOTE in design/generator/parts.py) is plain HTML. Its price table rides along in data-qz: the numbers
  // from src/prices.json. Nothing shows a price until a dog count is tapped. Then the four choices show their price for
  // that many dogs, Weekly is picked to start, and Book now carries the dogs and the plan into sign up
  // (/book/?dogs=2&plan=week), which the click handler above opens as the sign up sheet. The count and the plan live
  // on the quote itself (data-qz-n, data-qz-pl), like the price card.
  function drawQuote(q) {
    var t;
    try { t = JSON.parse(q.getAttribute('data-qz')); } catch (err) { return; }
    var n = parseInt(q.getAttribute('data-qz-n'), 10) || 0, plan = q.getAttribute('data-qz-pl') || 'week';
    if (!(n >= 1 && n <= 6) || !t[plan]) return;
    var once = plan === 'once', each = function (sel, f) { Array.prototype.forEach.call(q.querySelectorAll(sel), f); };
    each('[data-qz-dogs]', function (b) {
      var v = b.getAttribute('data-qz-dogs');
      b.setAttribute('aria-pressed', (v === 'more' ? n >= 4 : parseInt(v, 10) === n) ? 'true' : 'false');
    });
    var more = q.querySelector('[data-qz-more]');
    if (more) more.hidden = n < 4;
    ['week', 'twice', 'eow'].forEach(function (k) {
      var el = q.querySelector('[data-qz-mo="' + k + '"]');
      if (el && t[k] && t[k][n - 1]) el.textContent = '$' + t[k][n - 1] + ' a month';
    });
    var name = '';
    each('[data-qz-plan]', function (b) {
      var on = b.getAttribute('data-qz-plan') === plan;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (on && b.firstElementChild) name = b.firstElementChild.textContent;
    });
    var price = q.querySelector('[data-qz-price]'), per = q.querySelector('[data-qz-per]'), what = q.querySelector('[data-qz-what]');
    if (price) price.textContent = '$' + (once ? t.once : t[plan][n - 1]);
    if (per) per.textContent = once ? 'an hour' : 'a month';
    if (what) what.textContent = name + ', ' + (n === 1 ? '1 dog' : n + ' dogs') + '.';
    each('[data-qz-for]', function (el) { el.hidden = (el.getAttribute('data-qz-for') === 'once') !== once; });
    var book = q.querySelector('[data-qz-book]');
    if (book) book.setAttribute('href', '/book/?dogs=' + n + '&plan=' + plan);
    each('[data-qz-res]', function (el) { el.hidden = false; });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-qz-dogs],[data-qz-plan],[data-qz-book]');
    var q = b && b.closest('[data-qz]');
    if (!q) return;
    var n = parseInt(q.getAttribute('data-qz-n'), 10) || 0, plan = q.getAttribute('data-qz-pl') || 'week';
    if (b.hasAttribute('data-qz-book')) { APW.trackUi('quote_book', { dogs: n, plan: plan }); return; }
    if (b.hasAttribute('data-qz-plan')) { q.setAttribute('data-qz-pl', b.getAttribute('data-qz-plan')); drawQuote(q); return; }
    var v = b.getAttribute('data-qz-dogs'), first = !n;
    // 4+ opens "How many is that?" with 4 dogs picked to start, the same as the sign up form.
    q.setAttribute('data-qz-n', v === 'more' ? String(n >= 4 ? n : 4) : v);
    drawQuote(q);
    if (!first) return;
    APW.trackUi('quote_dogs', { dogs: parseInt(q.getAttribute('data-qz-n'), 10) });
    // The price and Book now have just opened under the dog buttons. Bring them onto the screen, and move the page no
    // more than that takes: far enough to show the whole card, but never so far that "How many dogs?" goes under the top bar.
    var top = q.querySelector('.qz-q'), hdr = document.querySelector('.hdr');
    var need = q.getBoundingClientRect().bottom + 12 - window.innerHeight;
    var room = top ? top.getBoundingClientRect().top - (hdr ? hdr.offsetHeight : 0) - 10 : 0;
    var by = Math.min(need, room);
    if (by > 4) {
      var y = window.pageYOffset + by, calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      try { window.scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' }); } catch (err) { window.scrollTo(0, y); }
    }
  });

  /* ---------- start ---------- */
  function cls(name) {
    var def = boards[name];
    if (!def) return null;
    if (!def.Component) def.Component = def.C(window.DC.DCLogic);
    return def;
  }
  function mount(el, name, props, dock) {
    var def = cls(name);
    if (!def || !el) return null;
    var tpl = dock ? def.tpl.replace(/<(\/?)h1(?=[\s>])/g, '<$1h2') : def.tpl;
    return window.DC.mount(el, tpl, def.Component, props, wire);
  }
  function boot() {
    var theme = storedTheme();
    root.classList.toggle('dark', theme === 'dark');
    var app = document.getElementById('app');
    var name = app && app.getAttribute('data-board');
    var needsCfg = name === 'book' || name === 'account';
    var cfgReady = config();
    if (!needsCfg && name) APW.page = mount(app, name, { theme: theme, mode: 'page' });
    var dock = document.getElementById('book-dock');
    cfgReady.then(function (live) {
      if (needsCfg) {
        APW.page = mount(app, name, { theme: theme, mode: 'page' });
        if (name === 'book') APW.book = APW.page;
      }
      if (dock) APW.book = mount(dock, 'book', { theme: theme, mode: 'dock' }, true);
      if (live && (dock || name === 'book')) {
        var idle = window.requestIdleCallback || function (f) { setTimeout(f, 1500); };
        idle(function () { APW.stripe().catch(function () { }); });
      }
      if (location.hash === '#start' && dock) { cleanUrl(); APW.openBook(intent()); }
      else landed();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

// Christmas lights: the string across the top comes off at its end time, also on a page built before it.
(function () {
  var el = document.querySelector('.xl[data-until]');
  if (el && Date.now() >= Date.parse(el.getAttribute('data-until'))) document.documentElement.classList.add('xl-over');
})();

// Black Friday countdown: fills every [data-u] clock and hides the deal at the deadline.
(function () {
  var END = Date.parse('2026-12-01T06:59:59Z');
  var root = document.documentElement;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function tick() {
    var ms = END - Date.now();
    if (ms <= 0) { root.classList.add('bf-over'); return false; }
    var s = Math.floor(ms / 1000);
    var v = { d: String(Math.floor(s / 86400)), h: pad(Math.floor(s % 86400 / 3600)), m: pad(Math.floor(s % 3600 / 60)), s: pad(s % 60) };
    var els = document.querySelectorAll('[data-deal-end] [data-u]');
    for (var i = 0; i < els.length; i++) { var u = els[i].getAttribute('data-u'); if (v[u] != null && els[i].textContent !== v[u]) els[i].textContent = v[u]; }
    root.classList.add('bf-live');
    return true;
  }
  if (tick()) var t = setInterval(function () { if (!tick()) clearInterval(t); }, 1000);
})();
