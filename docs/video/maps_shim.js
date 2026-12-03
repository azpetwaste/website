// A stand in for the Google Maps script, for the training video only (docs/video/shots.py serves it in place of
// maps.googleapis.com). A cloud session cannot reach Google, so the real map never loaded there and the video
// could not be rebuilt. This draws the same dots, numbers and lines the crew app asks for, on a plain dark map
// with a faint one mile street grid (the West Valley is laid out on one). It is never shipped to the site.
(function () {
  var MILE = 1 / 69.05;
  function ll(p) { return { lat: typeof p.lat === 'function' ? p.lat() : +p.lat, lng: typeof p.lng === 'function' ? p.lng() : +p.lng }; }
  function Bounds() { this.pts = []; }
  Bounds.prototype.extend = function (p) { this.pts.push(ll(p)); return this; };
  Bounds.prototype.isEmpty = function () { return !this.pts.length; };
  function Map(el, o) {
    this.el = el; this.items = []; this.fit = null; this.pad = 30;
    el.style.position = 'relative'; el.style.overflow = 'hidden'; el.style.background = (o && o.backgroundColor) || '#0b0d14';
    this.c = document.createElement('canvas'); this.c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%';
    el.appendChild(this.c); this.draw();
  }
  Map.prototype.fitBounds = function (b, pad) { this.fit = b.pts.slice(); if (pad != null) this.pad = pad; this.draw(); };
  Map.prototype.setCenter = Map.prototype.setZoom = Map.prototype.panTo = Map.prototype.setOptions = function () { };
  Map.prototype.addListener = function () { return { remove: function () { } }; };
  Map.prototype.draw = function () { var me = this; if (me.q) return; me.q = true; requestAnimationFrame(function () { me.q = false; me.paint(); }); };
  Map.prototype.paint = function () {
    var w = this.el.clientWidth, hgt = this.el.clientHeight, k = window.devicePixelRatio || 1, c = this.c, g = c.getContext('2d');
    if (!w || !hgt) return;
    c.width = w * k; c.height = hgt * k; g.setTransform(k, 0, 0, k, 0, 0);
    g.fillStyle = '#0b0d14'; g.fillRect(0, 0, w, hgt);
    var pts = this.fit && this.fit.length ? this.fit : [];
    if (!pts.length) this.items.forEach(function (it) { if (it.pos) pts.push(it.pos); (it.path || []).forEach(function (q) { pts.push(q); }); });
    if (!pts.length) return;
    var a = 90, b = -90, cc = 180, d = -180; pts.forEach(function (p) { a = Math.min(a, p.lat); b = Math.max(b, p.lat); cc = Math.min(cc, p.lng); d = Math.max(d, p.lng); });
    var lat0 = (a + b) / 2, cos = Math.cos(lat0 * Math.PI / 180), pad = this.pad + 10;
    var sw = Math.max((d - cc) * cos, 0.004), sh = Math.max(b - a, 0.004), s = Math.min((w - 2 * pad) / sw, (hgt - 2 * pad) / sh);
    var X = function (lng) { return w / 2 + (lng - (cc + d) / 2) * cos * s; }, Y = function (lat) { return hgt / 2 - (lat - lat0) * s; };
    // the street grid: a line each mile, a lighter one each half mile when the map is close in
    var step = s * MILE > 70 ? MILE / 2 : s * MILE < 14 ? MILE * 4 : MILE;
    var la0 = lat0 - hgt / 2 / s, la1 = lat0 + hgt / 2 / s, ln0 = (cc + d) / 2 - w / 2 / s / cos, ln1 = (cc + d) / 2 + w / 2 / s / cos, i, v;
    g.lineWidth = 1;
    for (i = Math.floor(la0 / step); i <= Math.ceil(la1 / step); i++) { v = Y(i * step); g.strokeStyle = i % 2 ? '#151a27' : '#1d2334'; g.beginPath(); g.moveTo(0, v); g.lineTo(w, v); g.stroke(); }
    var stx = step / cos;
    for (i = Math.floor(ln0 / stx); i <= Math.ceil(ln1 / stx); i++) { v = X(i * stx); g.strokeStyle = i % 2 ? '#151a27' : '#1d2334'; g.beginPath(); g.moveTo(v, 0); g.lineTo(v, hgt); g.stroke(); }
    this.items.filter(function (it) { return it.path; }).forEach(function (it) {
      g.globalAlpha = it.o.strokeOpacity == null ? 1 : it.o.strokeOpacity; g.strokeStyle = it.o.strokeColor || '#fff'; g.lineWidth = it.o.strokeWeight || 2; g.lineJoin = 'round';
      g.beginPath(); it.path.forEach(function (q, n) { if (n) g.lineTo(X(q.lng), Y(q.lat)); else g.moveTo(X(q.lng), Y(q.lat)); }); g.stroke(); g.globalAlpha = 1;
    });
    this.items.filter(function (it) { return it.pos; }).sort(function (p, q) { return (p.o.zIndex || 0) - (q.o.zIndex || 0); }).forEach(function (it) {
      var x = X(it.pos.lng), y = Y(it.pos.lat), ic = it.o.icon || {}, sq = typeof ic.path === 'string', r = sq ? (parseFloat((ic.path.match(/L (\d+)/) || [0, 8])[1])) : (ic.scale || 6);
      g.fillStyle = ic.fillColor || '#FF4A1C'; g.strokeStyle = ic.strokeColor || '#0b0d14'; g.lineWidth = ic.strokeWeight || 1;
      g.beginPath(); if (sq) g.rect(x - r, y - r, 2 * r, 2 * r); else g.arc(x, y, r, 0, 6.2832); g.fill(); g.stroke();
      var lb = it.o.label; if (lb && lb.text) { g.fillStyle = lb.color || '#000'; g.font = (lb.fontWeight || '700') + ' ' + (lb.fontSize || '12px') + ' system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lb.text, x, y + 0.5); }
    });
  };
  function Marker(o) { this.o = o; this.pos = ll(o.position); if (o.map) { o.map.items.push(this); o.map.draw(); } }
  Marker.prototype.setMap = Marker.prototype.setPosition = function () { };
  function Polyline(o) { this.o = o; this.path = (o.path || []).map(ll); if (o.map) { o.map.items.push(this); o.map.draw(); } }
  Polyline.prototype.setMap = function () { };
  function decodePath(str) { var i = 0, lat = 0, lng = 0, out = [], b, sh, r; while (i < str.length) { sh = r = 0; do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); lat += r & 1 ? ~(r >> 1) : r >> 1; sh = r = 0; do { b = str.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); lng += r & 1 ? ~(r >> 1) : r >> 1; out.push({ lat: lat / 1e5, lng: lng / 1e5 }); } return out; }
  window.google = { maps: { Map: Map, Marker: Marker, Polyline: Polyline, LatLngBounds: Bounds, SymbolPath: { CIRCLE: 0 },
    importLibrary: function (n) { return Promise.resolve(n === 'maps' ? { Map: Map } : n === 'geometry' ? { encoding: { decodePath: decodePath } } : { Marker: Marker }); } } };
  var cb = (document.currentScript && (document.currentScript.src.match(/callback=([^&]+)/) || [])[1]) || '__apwWk';
  setTimeout(function () { if (window[cb]) window[cb](); }, 0);
})();
