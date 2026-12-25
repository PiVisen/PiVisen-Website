/* =====================================================================
   PiVisen AI: the walk as a film, for computers whose graphics card is
   too slow for the live 3D (flight.js: PV.slow)
   ---------------------------------------------------------------------
   Every way between two stops, and every stop where people live, is a
   row of finished pictures (assets/scene/walk/, VP9 in small groups of
   pictures). The page asks for "picture 17 of way t0"; the decoder of
   the computer unpacks the group it is in, away from the page. So the
   page scrolls freely, whatever happens here, forwards and backwards.
   ===================================================================== */
(function () {
  "use strict";
  var PV = window.PV; if (!PV) return;
  PV.Film = function (canvas, opt) {
    var pen = canvas.getContext("2d", { alpha: false }), F = {}, list = {}, parts, group = 8, held = [], MOST = 4, job = null, wish = [], out = null, dec = null, stills = {}, shown = null, before = null, since = 0, kind = "";
    pen.imageSmoothingQuality = "high";
    function url(n) { return opt.base + "walk/" + n + opt.end; }
    // the file: a head of 32 bytes, then for every picture its length, twice a number, and the picture
    function unpack(buffer) { var v = new DataView(buffer), at = 32, a = []; while (at + 12 <= buffer.byteLength) { var n = v.getUint32(at, true); a.push(new Uint8Array(buffer, at + 12, n)); at += 12 + n; } return a; }
    F.has = function (n) { return Boolean(parts && parts[n]); };
    F.length = function (n) { return parts[n].n; };
    F.info = function (n) { return parts && parts[n]; };
    F.load = function (n) {
      if (!F.has(n)) return Promise.resolve(); if (list[n]) return list[n].wait; var p = list[n] = { data: null };
      return (p.wait = fetch(url(n + ".ivf")).then(function (r) { if (!r.ok) throw new Error(r.status + " " + n); return r.arrayBuffer(); }).then(function (b) { p.data = unpack(b); if (opt.onload) opt.onload(); }).catch(function () { delete list[n]; }));
    };
    // a still photograph of a stop, for the stops without a film
    F.still = function (name) {
      var s = stills[name]; if (s) return s.i; s = stills[name] = { i: null };
      fetch(opt.base + name + ".avif" + opt.end).then(function (r) { return r.blob(); }).then(createImageBitmap).catch(function () { return fetch(opt.base + name + ".webp" + opt.end).then(function (r) { return r.blob(); }).then(createImageBitmap); }).then(function (i) { s.i = i; if (opt.onload) opt.onload(); }).catch(function () {}); return null;
    };
    function start() {
      dec = new VideoDecoder({ output: function (f) { var o = out, k = o && o.n++; if (!o) { f.close(); return; } o.jobs.push(createImageBitmap(f).then(function (i) { f.close(); o.pics[k] = i; if (opt.onload) opt.onload(); }, function () { f.close(); })); }, error: function (e) { dec = null; if (out) out.fail(e); if (opt.onerror) opt.onerror(e); } });
      dec.configure({ codec: parts.codec, codedWidth: parts.w, codedHeight: parts.h, optimizeForLatency: true });
    }
    function find(n, g) { for (var i = 0; i < held.length; i++) if (held[i].name === n && held[i].g === g) return held[i]; return null; }
    function next() {
      if (job) return; var w; while ((w = wish.shift())) if (list[w[0]] && list[w[0]].data && !find(w[0], w[1])) break; if (!w) return;
      if (!dec || dec.state !== "configured") start();
      var d = list[w[0]].data, o = out = { name: w[0], g: w[1], pics: [], jobs: [], n: 0, used: performance.now() }; held.push(o);
      job = new Promise(function (ok, no) { o.fail = no; for (var i = o.g * group; i < Math.min(d.length, (o.g + 1) * group); i++) dec.decode(new EncodedVideoChunk({ type: i % group ? "delta" : "key", timestamp: i * 33333, data: d[i] })); dec.flush().then(ok, no); });
      job.then(function () { return Promise.all(o.jobs); }).catch(function () { held.splice(held.indexOf(o), 1); }).then(function () {
        job = null; while (held.length > MOST) { var old = 0; held.forEach(function (h, i) { if (h.used < held[old].used) old = i; }); held.splice(old, 1)[0].pics.forEach(function (i) { if (i && i !== shown && i !== before) i.close(); }); } next();
      });
    }
    // picture i of a part: the picture itself, or the nearest one that is unpacked; what comes next is unpacked meanwhile
    function picture(n, i, turn, round) {
      var c = parts[n].n, g = Math.floor(i / group), last = Math.ceil(c / group), more = g + (turn < 0 ? -1 : 1), h, j, best = null, far = 1e9; if (round) more = (more + last) % last;
      if (!list[n]) F.load(n); h = find(n, g); if (h) h.used = performance.now(); var m = find(n, more); if (m) m.used = performance.now() - 1;
      wish = []; if (!h) wish.push([n, g]); if (more >= 0 && more < last && !m) wish.push([n, more]); next();
      held.forEach(function (o) { if (o.name === n) for (j = 0; j < group; j++) if (o.pics[j] && Math.abs(o.g * group + j - i) < far) { far = Math.abs(o.g * group + j - i); best = o.pics[j]; } }); return far <= group * 2 || !shown ? best : null;
    }
    function put(i, k) { var W = canvas.width, H = canvas.height, s = Math.max(W / i.width, H / i.height), w = i.width * s, h = i.height * s; pen.globalAlpha = k; pen.drawImage(i, (W - w) / 2, (H - h) / 2, w, h); pen.globalAlpha = 1; }
    // what: { way: name, at: 0..1 } | { stop: name, still: photograph, time: seconds }. Answers whether something has been drawn; busy: one picture still melts into the next
    F.draw = function (what, turn, ms) {
      var i = null, key; if (what.way && F.has(what.way)) { key = what.way; i = picture(what.way, Math.max(0, Math.min(parts[what.way].n - 1, Math.floor(what.at * parts[what.way].n))), turn, false); }
      else if (F.has(what.stop) && list[what.stop] && list[what.stop].data) { key = what.stop; i = picture(what.stop, Math.floor(what.time * parts.fps) % parts[what.stop].n, 1, true); } else { if (F.has(what.stop)) F.load(what.stop); key = what.still; i = key ? F.still(key) : null; }
      F.busy = false; if (!i) { if (!shown) return false; i = shown; key = kind; }
      if (key !== kind) { before = shown; since = ms; kind = key; } shown = i; var k = before ? Math.min(1, (ms - since) / 320) : 1;
      if (k < 1) { try { put(before, 1); } catch (e) { k = 1; } } put(i, k * k * (3 - 2 * k)); if (k >= 1) before = null; else F.busy = true; return true;
    };
    F.start = function () { return fetch(url("walk.json")).then(function (r) { if (!r.ok) throw new Error(r.status + " walk.json"); return r.json(); }).then(function (j) { parts = j; group = j.group; return VideoDecoder.isConfigSupported({ codec: j.codec, codedWidth: j.w, codedHeight: j.h }); }).then(function (a) { if (!a.supported) throw new Error("no decoder for " + parts.codec); return F.load("t0"); }).then(function () { return j0(); }); };
    function j0() { return parts; }
    return F;
  };
  PV.Film.able = function () { return Boolean(window.VideoDecoder && window.EncodedVideoChunk && window.createImageBitmap); };
})();
