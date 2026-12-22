/* The home page (Dec 22, 2026): everything that moves when you touch it. Markup and look: design/generator/home.py.
   Four small parts: the film beside the quote, the phone with the four steps, the two sliders (yard and gate), the three videos.
   Speed rules, keep them:
   - No video bytes until the page has finished loading and the browser is idle (the film), or the piece is on the screen (the rest).
   - Nothing plays off the screen, in a hidden tab or under the sign up form.
   - Nothing plays or moves on its own for a visitor who asked for less motion or less data, or who is on a slow link. They get stills and play buttons.
   - Every moving picture has a pause button or stops with a tap. The files have no sound track.
   The sliders take a finger or a mouse anywhere on them. The range input in each one is for the keyboard and the screen reader. */
(function () {
  'use strict';
  var doc = document, html = doc.documentElement;
  var calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function still() { return !!(calm && calm.matches); }
  function less() {
    var c = navigator.connection;
    return !!(still() || (c && (c.saveData || /(^|-)[23]g$/.test(c.effectiveType || ''))));
  }
  function all(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }

  // Runs f(on screen or not) for a piece. Hidden tab and an open sign up form count as off the screen.
  var watched = [];
  function busy() { return doc.hidden || html.classList.contains('book-open'); }
  function watch(el, share, f) {
    var w = { seen: false, f: f };
    watched.push(w);
    if (!('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (es) {
      var e = es[es.length - 1], h = Math.min(e.boundingClientRect.height, window.innerHeight || 9999) || 1;
      w.seen = e.isIntersecting && e.intersectionRect.height / h >= share;
      f(w.seen && !busy());
    }, { threshold: [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1] }).observe(el);
  }
  function again() { watched.forEach(function (w) { w.f(w.seen && !busy()); }); }
  doc.addEventListener('visibilitychange', again);
  if (window.MutationObserver) new MutationObserver(again).observe(html, { attributes: true, attributeFilter: ['class'] });

  // A silent video that sits on top of its still picture. Nothing is fetched until play() is called the first time.
  function film(box, src, loop) {
    var v = null, me = { on: false, user: false };
    me.play = function () {
      if (!v) {
        v = doc.createElement('video');
        v.muted = true; v.defaultMuted = true; v.loop = !!loop; v.playsInline = true; v.preload = 'auto';
        v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        v.setAttribute('disableremoteplayback', ''); v.setAttribute('aria-hidden', 'true'); v.setAttribute('tabindex', '-1');
        v.addEventListener('playing', function () { box.classList.add('is-live'); me.on = true; if (me.change) me.change(true); });
        v.addEventListener('pause', function () { me.on = false; if (me.change) me.change(false); });
        v.addEventListener('ended', function () { if (me.end) me.end(); });
        v.addEventListener('error', function () {
          box.classList.remove('is-live');
          if (v && v.parentNode) v.parentNode.removeChild(v);
          v = null; me.on = false; me.broken = true;
          if (me.change) me.change(false);
        });
        v.src = src;
        box.appendChild(v);
      }
      var p = v.play();
      if (p && p.catch) p.catch(function () { me.on = false; if (me.change) me.change(false); });
    };
    me.pause = function () { if (v && !v.paused) v.pause(); };
    me.reset = function () { if (v) { v.pause(); try { v.currentTime = 0; } catch (err) { } } };
    return me;
  }

  /* ---------- 1. the film beside the quote ---------- */
  function hero(el) {
    var btn = el.querySelector('.hv-pp'), ready = false, seen = true, user = false;
    // A phone held upright gets the small tall file. Everything else gets the wide file. One file is fetched, never both.
    var tall = window.matchMedia && window.matchMedia('(max-width: 699px) and (orientation: portrait)').matches;
    var f = film(el, el.getAttribute(tall ? 'data-tall' : 'data-wide'), true);
    function sync() {
      if (!ready || f.broken) { if (btn && f.broken) btn.hidden = true; return; }
      if (seen && !user) f.play(); else f.pause();
    }
    f.change = function (on) {
      if (!btn) return;
      if (on) btn.hidden = false;
      if (f.broken) btn.hidden = true;
      btn.classList.toggle('is-paused', !on);
      btn.setAttribute('aria-label', on ? 'Pause the video' : 'Play the video');
    };
    if (btn) btn.addEventListener('click', function () { user = f.on; seen = true; sync(); });
    watch(el, 0.1, function (on) { seen = on; sync(); });
    if (less()) return;
    var go = function () { ready = true; sync(); };
    var soon = function () { (window.requestIdleCallback || function (g) { setTimeout(g, 400); })(go, { timeout: 2500 }); };
    if (doc.readyState === 'complete') soon(); else window.addEventListener('load', soon);
  }

  /* ---------- one slider for the truck, the yard and the gate ---------- */
  // knob: how wide the handle is. pad: the room at each end of its track. The handle stays under the finger.
  function slider(box, o) {
    var input = box.querySelector('.hm-rng'), v = parseFloat(input.value) || 0, held = false, id = null, off = 0, raf = 0;
    function set(n, quiet) {
      v = Math.max(0, Math.min(100, n));
      box.style.setProperty('--v', String(Math.round(v * 10) / 10));
      input.value = String(Math.round(v));
      o.draw(v, quiet);
    }
    function at(e) {
      var r = box.getBoundingClientRect(), k = o.knob || 0, p = o.pad || 0;
      return (e.clientX - r.left - p - k / 2) / Math.max(1, r.width - 2 * p - k) * 100;
    }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
    // A finger that lands here may only want to scroll the page. So a touch waits until it moves sideways (a drag) or lifts
    // without moving (a tap). A scroll up or down never moves the slider: the browser takes it over and sends pointercancel.
    // A mouse grabs right away.
    var wait = null;
    function grab(e) {
      stop();
      held = true; wait = null;
      box.classList.add('is-drag');
      box.classList.remove('is-nudge');
      // A grab on a track moves the handle from where it is. On the yard picture the line comes to the finger.
      off = o.jump ? 0 : v - at(e);
      if (o.jump) set(at(e));
      if (o.touched) o.touched();
      try { box.setPointerCapture(id); } catch (err) { }
    }
    box.addEventListener('pointerdown', function (e) {
      if (e.button || (id !== null && (held || wait))) return;
      id = e.pointerId;
      wait = { x: e.clientX, y: e.clientY };
      if (e.pointerType === 'mouse' && o.jump) grab(e);
    });
    box.addEventListener('pointermove', function (e) {
      if (e.pointerId !== id) return;
      if (wait) {
        var dx = Math.abs(e.clientX - wait.x), dy = Math.abs(e.clientY - wait.y);
        if (dx < 5 || dx < dy) return;
        grab(e);
      }
      if (held) set(at(e) + off);
    });
    function up(e) {
      if (e.pointerId !== id) return;
      var tap = wait && e.type === 'pointerup', was = held;
      id = null; wait = null; held = false;
      box.classList.remove('is-drag');
      if (tap) {
        box.classList.remove('is-nudge');
        if (o.touched) o.touched();
        if (o.tap) o.tap(Math.max(0, Math.min(100, at(e))), v);
      } else if (was && o.done) o.done(v);
    }
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', up);
    input.addEventListener('input', function () { stop(); box.classList.remove('is-nudge'); set(parseFloat(input.value)); if (o.touched) o.touched(); });
    input.addEventListener('change', function () { if (o.done) o.done(v); });
    var me = {
      input: input,
      set: set,
      get: function () { return v; },
      held: function () { return held; },
      stop: stop,
      // slides to n in ms, then calls end
      to: function (n, ms, end) {
        stop();
        var a = v, t0 = 0;
        if (still() || ms <= 0) { set(n); if (end) end(); return; }
        raf = requestAnimationFrame(function step(t) {
          if (!t0) t0 = t;
          var x = Math.min(1, (t - t0) / ms), e = o.even ? x : 1 - Math.pow(1 - x, 3);
          set(a + (n - a) * e);
          if (x < 1) raf = requestAnimationFrame(step); else { raf = 0; if (end) end(); }
        });
      }
    };
    set(v, true);
    return me;
  }
  // The handle gives a small wave the first time it is on the screen, so people see that it moves.
  function wave(box, share) {
    var once = false;
    watch(box, share || 0.6, function (on) { if (on && !once) { once = true; if (!still()) box.classList.add('is-nudge'); } });
  }

  /* ---------- 2. the phone: four steps ---------- */
  function visit(el) {
    var DUR = { 1: 5200, 2: 9000, 3: 6200, 4: 5600 };
    var s = 1, auto = !less(), seen = false, timer = 0, left = 0, since = 0;
    var pp = el.querySelector('[data-visit-pp]'), work = el.querySelector('[data-loop]');
    var loop = work ? film(work, work.getAttribute('data-loop'), true) : null;

    // the truck on its road
    var box = el.querySelector('[data-drag="truck"]'), road = el.querySelector('[data-tk-road]'), truck = el.querySelector('[data-tk-truck]');
    var out = { who: el.querySelector('[data-tk-who]'), min: el.querySelector('[data-tk-min]'), unit: el.querySelector('[data-tk-unit]'), mi: el.querySelector('[data-tk-mi]') };
    var len = road && road.getTotalLength ? road.getTotalLength() : 0;
    function put(n, t) { if (n && n.textContent !== t) n.textContent = t; }
    var tk = slider(box, {
      knob: 44, even: true,
      draw: function (v) {
        var p = v / 100, min = Math.ceil(8 * (1 - p)), here = p > 0.985;
        if (len) { var q = road.getPointAtLength(len * p); truck.setAttribute('transform', 'translate(' + q.x.toFixed(1) + ' ' + q.y.toFixed(1) + ')'); }
        el.classList.toggle('is-here', here);
        put(out.who, here ? 'Juan is here' : 'Juan is on the way');
        put(out.min, here ? '0' : String(min));
        put(out.unit, 'min away');
        put(out.mi, (2.4 * (1 - p)).toFixed(1));
        box.querySelector('.hm-rng').setAttribute('aria-valuetext', here ? 'Juan is here' : min + (min === 1 ? ' minute away' : ' minutes away'));
      },
      touched: function () { mine(); },
      // A tap on the line sends the truck there. A tap on the truck button sends it all the way home (or starts over).
      tap: function (n, v) { var to = Math.abs(n - v) < 9 ? (v > 98 ? 0 : 100) : n; tk.to(to, 500 + 22 * Math.abs(to - v)); }
    });
    // You can grab the truck on the map too. It goes to the spot on the road that is closest to the finger.
    if (truck && len) {
      var map = truck.ownerSVGElement, grab = null;
      var spots = [];
      for (var i = 0; i <= 80; i++) { var q = road.getPointAtLength(len * i / 80); spots.push([q.x, q.y, i / 0.8]); }
      truck.addEventListener('pointerdown', function (e) { grab = e.pointerId; tk.stop(); mine(); try { truck.setPointerCapture(grab); } catch (err) { } e.preventDefault(); });
      truck.addEventListener('pointermove', function (e) {
        if (grab !== e.pointerId) return;
        var m = map.getScreenCTM();
        if (!m) return;
        var pt = map.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; pt = pt.matrixTransform(m.inverse());
        var best = null, d = 1e9;
        spots.forEach(function (a) { var x = Math.pow(a[0] - pt.x, 2) + Math.pow(a[1] - pt.y, 2); if (x < d) { d = x; best = a[2]; } });
        tk.set(best);
      });
      var drop = function () { grab = null; };
      truck.addEventListener('pointerup', drop);
      truck.addEventListener('pointercancel', drop);
    }

    function paint() {
      el.setAttribute('data-s', String(s));
      el.classList.toggle('is-play', auto && seen);
      el.style.setProperty('--t', DUR[s] + 'ms');
      all(el, '.hm-tabs [data-go]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-go') === String(s) ? 'true' : 'false'); });
      all(el, '.hm-steps li').forEach(function (li) { if (li.getAttribute('data-go') === String(s)) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
      if (pp) { pp.classList.toggle('is-paused', !auto); pp.setAttribute('aria-label', auto ? 'Pause the phone' : 'Play the phone'); }
      box.querySelector('.hm-rng').tabIndex = s === 2 ? 0 : -1;
      if (loop) { if (s === 3 && seen && (auto || loop.user) && !loop.broken) loop.play(); else loop.pause(); }
    }
    function run() {
      clearTimeout(timer);
      timer = 0;
      if (!auto || !seen) { if (tk && !tk.held()) tk.stop(); return; }
      since = Date.now();
      timer = setTimeout(function () { go(s % 4 + 1); }, left);
      if (s === 2) tk.to(100, Math.max(600, left - 1800));
    }
    function go(n, byHand) {
      s = n; left = DUR[s];
      if (byHand) { auto = false; if (loop) loop.user = s === 3; if (s === 2 && tk.get() > 98) tk.set(0); }
      else if (s === 2) tk.set(0);
      paint(); run();
      if (byHand && s === 2 && seen) { box.classList.remove('is-nudge'); void box.offsetWidth; if (!still()) box.classList.add('is-nudge'); }
    }
    // The visitor took over: stop moving things around under their finger.
    function mine() { if (!auto) return; auto = false; paint(); run(); }

    // After a tap on a step, the buttons and the whole phone are on the screen together. The page moves only if they are not.
    function fit() {
      var tabs = el.querySelector('.hm-tabs').getBoundingClientRect(), end = el.querySelector('.hm-stage').getBoundingClientRect().bottom;
      var bar = doc.querySelector('.hdr'), top = (bar ? bar.getBoundingClientRect().bottom : 0) + 8;
      if (tabs.top >= top - 2 && end <= window.innerHeight) return;
      window.scrollBy({ top: tabs.top - top, behavior: still() ? 'auto' : 'smooth' });
    }

    el.classList.add('is-js');
    left = DUR[1];
    all(el, '.hm-tabs [data-go]').forEach(function (b) { b.addEventListener('click', function () { go(parseInt(b.getAttribute('data-go'), 10), true); fit(); }); });
    all(el, '.hm-steps li').forEach(function (li) {
      li.addEventListener('click', function (e) { if (!e.target.closest('a')) go(parseInt(li.getAttribute('data-go'), 10), true); });
    });
    // A swipe on the phone goes to the next or the last step, like any phone.
    var stage = el.querySelector('.hm-stage'), sw = null;
    stage.addEventListener('pointerdown', function (e) {
      sw = e.pointerType === 'mouse' || e.target.closest('[data-drag], [data-tk-truck], button, a') ? null : { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    stage.addEventListener('pointerup', function (e) {
      if (!sw || sw.id !== e.pointerId) return;
      var dx = e.clientX - sw.x, dy = Math.abs(e.clientY - sw.y);
      sw = null;
      if (Math.abs(dx) > 36 && Math.abs(dx) > dy * 1.4) go(dx < 0 ? s % 4 + 1 : (s + 2) % 4 + 1, true);
    });
    stage.addEventListener('pointercancel', function () { sw = null; });
    if (pp) pp.addEventListener('click', function () { auto = !auto; if (auto) { left = DUR[s]; if (s === 2) tk.set(0); } paint(); run(); });
    watch(el.querySelector('.hm-stage'), 0.5, function (on) {
      if (on === seen) return;
      if (!on && timer) left = Math.max(1200, left - (Date.now() - since));
      seen = on; paint(); run();
    });
    paint();
  }

  /* ---------- 3. you try it: the yard ---------- */
  function yard(box) {
    var sl = slider(box, {
      jump: true,
      draw: function (v) {
        box.classList.toggle('no-a', v < 20);
        box.classList.toggle('no-b', v > 78);
        box.querySelector('.hm-rng').setAttribute('aria-valuetext', Math.round(v) + ' percent clean');
      },
      tap: function (n) { sl.to(n, 380); }
    });
    wave(box, 0.7);
  }

  /* ---------- 4. you try it: the gate ---------- */
  function gate(el) {
    var box = el.querySelector('[data-drag="gate"]'), leaf = el.querySelector('.hm-gt-g'), re = el.querySelector('[data-gate-open]'), opening = false;
    function shut() {
      el.classList.add('is-shut');
      sl.input.setAttribute('aria-valuetext', 'Shut and latched');
    }
    var sl = slider(box, {
      knob: 56, pad: 6,
      draw: function (v) {
        leaf.style.transform = 'rotateY(' + (74 * (1 - v / 100)).toFixed(2) + 'deg)';
        if (!el.classList.contains('is-shut')) box.querySelector('.hm-rng').setAttribute('aria-valuetext', v < 3 ? 'Open' : v > 97 ? 'Shut' : Math.round(v) + ' percent shut');
        if (v >= 99.5 && !opening && !el.classList.contains('is-shut') && sl) { sl.stop(); shut(); }
      },
      // Let go most of the way and it swings shut by itself. Let go early and it swings back open.
      touched: function () { opening = false; },
      // Many people tap a slider like a button. That shuts the gate too.
      tap: function () { if (!el.classList.contains('is-shut')) sl.to(100, 900); },
      done: function (v) { if (!el.classList.contains('is-shut')) sl.to(v > 55 ? 100 : 0, 420); }
    });
    if (re) re.addEventListener('click', function () {
      opening = true;
      el.classList.remove('is-shut');
      sl.to(0, 700, function () { opening = false; });
      sl.input.focus({ preventScroll: true });
    });
    wave(box, 0.9);
  }

  /* ---------- 5. the videos: one at a time, each one rolls into the next one on the screen ---------- */
  function clips(el) {
    var list = all(el, '.hm-clip').map(function (a) { return { a: a, f: film(a, a.getAttribute('href'), false), share: 0 }; });
    var cur = -1, auto = !less(), seen = false;
    function show(k) {
      if (cur !== k && list[cur]) { list[cur].f.reset(); list[cur].a.classList.remove('is-live', 'is-on'); }
      cur = k;
      if (list[k] && !list[k].f.broken) { list[k].a.classList.add('is-on'); list[k].f.play(); }
    }
    function next(from) {
      for (var i = 1; i <= list.length; i++) { var k = (from + i) % list.length; if (list[k].share >= 0.75 && !list[k].f.broken) return k; }
      return -1;
    }
    function sync() {
      if (!seen) { if (list[cur]) list[cur].f.pause(); return; }
      if (!auto) return;
      if (list[cur] && list[cur].share >= 0.75) { list[cur].a.classList.add('is-on'); list[cur].f.play(); return; }
      var k = next(cur < 0 ? list.length - 1 : cur);
      if (k >= 0) show(k);
    }
    list.forEach(function (c, i) {
      c.f.change = function (on) { c.a.classList.toggle('is-on', on); };
      c.f.end = function () { var k = next(i); if (k === i || k < 0) { c.f.reset(); c.f.play(); } else show(k); };
      c.a.addEventListener('click', function (e) {
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        seen = true;
        if (cur === i && c.f.on) { auto = false; c.f.pause(); } else { auto = true; show(i); }
      });
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) { c.share = es[es.length - 1].intersectionRatio; if (cur < 0 || c.share < 0.4 || !list[cur].f.on) sync(); }, { threshold: [0, 0.4, 0.76, 0.95] }).observe(c.a);
      }
    });
    watch(el, 0.5, function (on) { seen = on; sync(); });
  }

  function once(sel, f) { all(doc, sel).forEach(function (el) { if (!el.__hm) { el.__hm = true; f(el); } }); }
  function scan() {
    once('[data-hv]', hero);
    once('[data-visit]', visit);
    once('[data-drag="yard"]', yard);
    once('[data-gate]', gate);
    once('[data-clips]', clips);
  }
  // The page is drawn again by the browser when it is ready (dc.js), so wait for that before anything is wired.
  if (doc.readyState === 'loading' || doc.readyState === 'interactive') doc.addEventListener('DOMContentLoaded', scan);
  else scan();
  window.addEventListener('load', scan);
})();
