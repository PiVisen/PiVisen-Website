/* =====================================================================
   PiVisen AI: the walk on the home page
   ---------------------------------------------------------------------
   The page scrolls as usual. This file reads how far the visitor is and
   moves the camera through the 3D pictures of assets/scene/ (flight.js
   draws them): from the street into the shop, up to its camera, through
   the lens, to the PiLENS box, and on to the other places. The people
   in them are alive: people.js draws them into the same picture. Only
   the smoke in the warehouse is a short film (scene/film/).
   Without WebGL, without this script, or when the visitor prefers less
   motion, every part of the walk shows its still picture instead.
   ===================================================================== */
(function () {
  "use strict";
  var root = document.querySelector("[data-flight]"), PV = window.PV;
  if (!root || !PV) return;
  // these visitors get the still pictures: less motion wanted, saving data, or a browser without WebGL 2
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches || Boolean(navigator.connection && navigator.connection.saveData), stillOnly = calm || !PV.supported() || PV.slow();
  // a graphics card that is too slow for the live 3D shows the same walk as a film (film.js), on every screen that is not upright
  var reel = null, filmed = stillOnly && !calm;

  var clamp = PV.clamp, mix = PV.mix, smooth = PV.smooth, soft = PV.soft;
  var stage = root.querySelector(".flight-stage"), canvas = root.querySelector(".flight-view"), marks = root.querySelector(".flight-marks"), pen = marks.getContext("2d");
  // tall: the words stand below the picture (phones and tablets held upright). small: phones get the square pictures
  function screenIs(q) { return window.matchMedia(q + " and (orientation: portrait)").matches; }
  var tall = screenIs("(max-width: 1100px)"), small = screenIs("(max-width: 599px)"), touch = !window.matchMedia("(hover: hover)").matches;
  var version = document.body.dataset.v || "", base = "/assets/scene/", data, S, ways = {}, shots = [], now = 0, want = 0, t0 = performance.now(), clock = 0, last = 0, frame = 0, visible = true, paused = false, started = false;
  var look = { x: 0, y: 0, wx: 0, wy: 0 };
  // on a tall screen the place fills everything while the visitor flies, and the upper part (0..1) while there are words to read:
  // at most this part (phone, tablet), and less where the words start higher
  var PART = { hero: [0.66, 0.80], camera: [0.72, 0.82], view: [0.62, 0.76], box: [0.50, 0.64], rule: [0.50, 0.60], places: [0.62, 0.70] }, upper = 1;

  /* the parts of the walk --------------------------------------------- */
  var RULES = [
    { pic: "night", still: "nightin", shut: "nightshut", tag: "Person", note: "Someone is in the store room" },
    { pic: "gate", still: "gatein", tag: "Person", note: "Someone is at the school gate" },
    { pic: "clean", still: "smoke", tag: "Smoke", note: "Smoke at the warehouse" }
  ];
  // picture: film that belongs to it (the smoke, a computed flow of warm air)
  var FILMS = { clean: "smoke" }, films = {}, crowd = null, inShop = false, inStore = false;
  var PLACES = ["k2", "pharmacy", "office", "home", "hall", "soft"];
  // the still pictures of those that have people in them
  var STILLS = { k2: "k2in", pharmacy: "pharmacyin", office: "officein", hall: "hallin" };
  // these places have people of their own (scene/live/)
  var LIVE = ["world", "night", "gate", "hall", "pharmacy", "office"];
  var LENS_CAMERA = [4.3353, 11.2925, 2.9416], LENS_BOX = [1.7166, 9.5079, 1.068];
  var rule = { now: 0, from: 0, t: 1, since: 0, open: -9999 }, place = { now: 1, from: 1, t: 1, since: 0 };

  function stop() {
    // the page gets shorter: the visitor stays at the same part of the walk
    var here = root.classList.contains("is-live") && shots.length ? shots[Math.round(where())] : null; root.classList.remove("is-live", "is-film"); if (here && window.scrollY > 60 && window.scrollY < (root.end || 0)) here.el.scrollIntoView({ block: "start", behavior: "instant" }); answer(false); cancelAnimationFrame(frame); frame = 0; stillOnly = true; if (S && !S.lost) S.restart(small);
    showStill("rule", RULES[rule.now].still || RULES[rule.now].pic, asks[rule.now]); showStill("places", STILLS[PLACES[place.now]] || PLACES[place.now], picks[place.now]); }
  // the live 3D is not for this computer: the film, and where that does not run either, the still pictures
  function fail() {
    if (reel || filmed || calm) { reel = null; stop(); return; } cancelAnimationFrame(frame); frame = 0; pace.misses = 0; PV.level(PV.level() + 1); if (S && !S.lost) S.restart(small);
    root.classList.remove("is-drawn"); started = false; crowd = null; films = {}; kept = ""; var c = canvas.cloneNode(false); canvas.replaceWith(c); canvas = c;
    if (PV.slow()) { filmed = true; answer(false); rollFilm().catch(stop); } else walk().catch(stop);
  }
  // the other 3D pictures of the page wait for what the walk finds out about the graphics card (photo3d.js)
  var answer; PV.walk = new Promise(function (ok) { answer = ok; }); if (stillOnly) answer(!PV.slow());
  // still pictures: a chosen sentence or place shows its own one
  function showStill(shot, name, button) {
    var pic = root.querySelector('[data-shot="' + shot + '"] .shot-still'), img = pic && pic.querySelector("img"), end = version ? "?v=" + version : ""; if (!img) return;
    Array.prototype.forEach.call(pic.querySelectorAll("source"), function (s) { s.srcset = s.getAttribute("srcset").replace(/scene\/[\w]+?(-m)?\.(\w+).*$/, "scene/" + name + "$1.$2" + end); });
    img.src = base + name + ".webp" + end; if (button && button.dataset.alt) img.alt = button.dataset.alt;
  }

  /* sizes --------------------------------------------------------------- */
  // how often the picture is drawn, so that the page runs evenly (flight.js: PV.Pace)
  var pace = PV.Pace(), moving = false, count = 0, rested = 0, drawnAt = -1e9;
  // drawn point for point as sharp as the screen shows it, up to 4K, and never with fewer points
  function measure() {
    var r = { width: canvas.clientWidth, height: canvas.clientHeight }, own = window.devicePixelRatio || 1, d = Math.min(own, 2), w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)), k = Math.min(1, (tall ? 1900 : PV.level() ? 1920 : 3840) / Math.max(w, h));
    var cw = Math.round(w * k), ch = Math.round(h * k); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; drawnAt = -1e9; } marks.width = w; marks.height = h; marks.k = d; var bar = document.querySelector(".site-header, header"); marks.top = bar ? bar.getBoundingClientRect().height : 72;
    var y = window.scrollY, H = window.innerHeight;
    shots.forEach(function (s) { var b = s.el.getBoundingClientRect(); s.a = b.top + y; s.b = Math.max(s.a, b.bottom + y - H); s.part = 1; if (tall) partOf(s, H); else s.el.style.removeProperty("--cut"); s.text = tall ? [] : wordsOf(s.copy); });
    var b = root.getBoundingClientRect(); root.top = b.top + y; root.end = b.bottom + y;
  }

  // where the words of a stop stand on the screen, so that no mark is drawn under them
  function wordsOf(copy) {
    var o = copy.getBoundingClientRect(), g = document.createRange();
    return Array.prototype.map.call(copy.querySelectorAll("h1, h2, .lead, .shot-more, .shot-note, .shot-facts, .asks, .watching"), function (el) { g.selectNodeContents(el); var r = el.matches("h1, h2, p") ? g.getBoundingClientRect() : el.getBoundingClientRect(); return [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top]; });
  }
  function partOf(s, H) {
    var words = s.copy.querySelector("h1, h2"), top = words ? (words.getBoundingClientRect().top - s.copy.getBoundingClientRect().top) / H : 1;
    s.part = clamp(top + 0.12, 0.36, PART[s.name][small ? 0 : 1]); s.el.style.setProperty("--cut", (s.part * 100).toFixed(1) + "svh");
  }

  /* pictures: the first one first, the others in the order of the walk --- */
  function loadAll() {
    var order = ["k1", "k2", "k3"].concat(ways.street.names, ways.shop.names, ["o1", "k3a", "k3b", "k1c2", "k1b", "night", "nightshut", "gate", "clean"], PLACES, ways.street.more, ways.lens.more, ways.shop.more), seen = {}, list = order.filter(function (n) { if (seen[n] || !data[n]) return false; seen[n] = 1; return true; }), i = 0;
    // while walking, the next pictures of the way come first; those that only fill gaps come after the ones the view flies through
    function turn(n) { return near(n) + (data[n].way ? 0.5 : 0); }
    function next() {
      if (i >= list.length) return; var best = 0, k;
      for (k = 1; k < list.length - i; k++) if (turn(list[i + k]) < turn(list[i + best])) best = k;
      var n = list.splice(i + best, 1)[0]; list.splice(i, 0, n); i++; if (S.plain && data[n].way) { next(); return; } // a browser that cannot read AVIF does without these
      S.load(n).then(function () { film(n); if (crowd && LIVE.indexOf(data[n].o) >= 0) crowd.load(data[n].o).catch(function () {}); }).then(next, next);
    }
    for (var k = 0; k < (small ? 3 : 4); k++) next();
  }
  // only the pictures round the visitor stay on the graphics card
  var kept = "";
  function keepNear() {
    var list = Object.keys(S.pics); if (list.length < 8) return; var at = where();
    list = list.map(function (n) { var x = near(n); return [x > 3 ? x - 3 : x, n]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (a) { return a[1]; });
    function nearest(more, count) { return list.filter(function (n) { return Boolean(data[n].way) === more; }).slice(0, count); }
    list = nearest(false, small ? 8 : 11).concat(nearest(true, small ? 3 : 4));
    if (at > 3.4 && at < 4.6) list.push(RULES[rule.now].pic, RULES[rule.from].pic, "nightshut"); if (at > 4) list.push(PLACES[place.now], PLACES[place.from], PLACES[(place.now + 1) % PLACES.length]);
    var key = list.slice().sort().join(); if (key !== kept) { kept = key; S.keep(list); }
  }
  // the film of a picture is fetched as soon as the picture is there; the people of a place come with its first picture
  function film(name) {
    if (!FILMS[name] || films[name]) return; films[name] = { k: 0 };
    return S.people(name, FILMS[name]).then(function (f) { if (f) { films[name] = f; f.k = 0; wake(); } }, function () {});
  }
  // only the film in view runs; k is how clearly its people are seen
  function cast(name, k) { var f = films[name]; if (f && f.v) { f.want = k; f.used = true; } }
  // a place starts again, so that the person comes in at the right moment
  function restart(name) { var f = films[name]; if (crowd && data[name] && LIVE.indexOf(data[name].o) >= 0) { crowd.time[data[name].o] = 0; turns[data[name].o] = null; } if (f && f.v && f.v.readyState > 0) { try { f.v.currentTime = 0; f.time = 0; } catch (e) { /* not ready yet */ } } }
  function runFilms() {
    Object.keys(films).forEach(function (n) {
      var f = films[n]; if (!f.v) return; var on = f.used && f.want > 0.004 && !paused && visible; f.k = f.used ? f.want : 0; f.used = false;
      if (on && f.v.paused && !f.busy) { f.busy = true; var go = f.v.play(); if (go) go.then(function () { f.busy = false; f.runs = true; }, function () { f.busy = false; f.blocked = true; }); }
      if (!on && !f.v.paused && !f.busy) f.v.pause();
      if (f.blocked && !f.runs) f.k = 0;
    });
  }
  // the picture of a sentence. Where the browser lets no film run, the smoke is part of the photograph
  function picOf(n) {
    var r = RULES[n], f = films[r.pic]; if (!r.still || !f || !f.blocked || f.runs) return r.pic;
    if (S.ready(r.still)) return r.still; if (!S.pics[r.still]) S.load(r.still).then(wake, function () {}); return r.pic;
  }
  function near(name) {
    var at = spot(), o = { s0: 0, k1: 1, k1c: 1.1, k1c2: 1.12, k1d: 1.15, k1b: 1.2, k2: 2, k3: 3, k3a: 3.1, k3b: 3.2, o1: 2.4, night: 4, nightshut: 4, gate: 4.4, clean: 4.7 }, j = ways.street.names.indexOf(name), k = ways.shop.names.indexOf(name), x;
    if (name in o) x = o[name]; else if (data[name] && data[name].way) x = { street: 0, lens: 1, shop: 2 }[data[name].way] + data[name].at * (data[name].way === "lens" ? 0.25 : 1); else if (j >= 0) x = ways.street.path.marks[j]; else if (k >= 0) x = 2 + ways.shop.path.marks[k]; else x = 5;
    var d = x - at; return d < -0.05 ? 3 + Math.abs(d) : d;
  }

  // where the view itself is. On the two long ways it sets off slowly, arrives slowly, and glides on to a photograph when the visitor stops
  function spot() { var at = where(), i = Math.floor(at), way = i === 0 ? ways.street : i === 2 ? ways.shop : null; return way && at > i && way.now != null ? i + way.now : at; }
  /* where the visitor is: 0 = first stop, 0.5 = halfway to the second ... */
  function where() {
    var y = now, i, n = shots.length;
    for (i = 0; i < n - 1; i++) { if (y < shots[i].b) return i; if (y < shots[i + 1].a) return i + clamp((y - shots[i].b) / Math.max(1, shots[i + 1].a - shots[i].b), 0, 0.99999); }
    return n - 1;
  }

  function idle(cam, name, k) {
    if (!name) return cam; var r = S.room(name), t = clock * 0.001; // (no name: none of the pictures of this way is here yet)
    if (tall) cam.q = upper; cam.j = S.hold(cam, name, [r * k * (look.x * 0.9 + Math.sin(t * 0.42) * 0.30), r * k * (-look.y * 0.55 + Math.sin(t * 0.31 + 1) * 0.18)]); return cam;
  }
  // on a phone the view turns to what the owner is told about
  var turn = 0; function aside(cam, k) { if (tall && turn) cam.pan = (cam.pan || 0) + turn * k; return cam; }
  // ... and with the person a place is about, from the moment in which the place begins
  var turns = {};
  function along(cam, name) { var o = data[name].o, t = turns[o] || (turns[o] = {}); cam.q = upper; S.follow(cam, name, t, last - (t.ms || last)); t.ms = last; return cam; }
  function still(name, k) { var cam = aside(PV.pose(data[name]), name === "k2" ? 1 : 0); if (tall && data[name].who != null) along(cam, name); return idle(cam, name, k == null ? 1 : k); }
  // the next photograph of the way shows what is hidden behind a thing when the eye moves aside
  function beside(name) { var l = { s0: ["s0b"], k1: ["a5", "a3b"], k2: ["b2"], k3: ["s2b"] }[name] || [], i; for (i = 0; i < l.length; i++) if (S.ready(l[i])) return l[i]; return null; }
  // who stops between two stops of the walk stands in a real photograph after a moment: the camera glides to the nearest one
  var glide = { x: 0, since: 0, busy: false };
  function stand(way, x) {
    var m = way.path.marks, best = 0, i, to; for (i = 1; i < m.length; i++) if (Math.abs(m[i] - x) < Math.abs(m[best] - x)) best = i;
    var on = now === want && glide.since > 120; to = on ? m[best] - x : 0; glide.x += (to - glide.x) * (1 - Math.exp(-glide.dt * (on ? 0.0045 : 0.011)));
    glide.busy = on && Math.abs(to - glide.x) > 0.00005; if (!glide.busy && on) glide.x = to; return (way.now = reach(way, clamp(x + glide.x, 0, 1)));
  }
  // On a slow connection the camera waits at the last photograph that is here, and flies on as soon as the next one has come:
  // it never shows a place that nobody has photographed yet
  var hold = { way: null, x: 0, lag: 0 }, leap = null;
  function reach(way, x) {
    var n = way.names, m = way.path.marks, j = 0, a, b, lo, hi;
    if (n.length < 2) return x; if (hold.way !== way) { hold.way = way; hold.x = x > 0.5 ? 1 : 0; hold.lag = hold.x - x; }
    while (j < n.length - 1 && m[j + 1] <= hold.x + 1e-6) j++;
    a = j; b = hold.x - m[j] < 1e-6 ? j : j + 1; lo = hi = hold.x;
    if (S.ready(n[b])) { while (b < n.length - 1 && S.ready(n[b + 1])) b++; hi = m[b]; }
    if (S.ready(n[a])) { while (a > 0 && S.ready(n[a - 1])) a--; lo = m[a]; }
    hold.lag *= Math.exp(-glide.dt * 0.005); if (Math.abs(hold.lag) < 0.0002) hold.lag = 0;
    hold.x = clamp(x + hold.lag, lo, hi); hold.lag = hold.x - x; if (hold.lag) glide.busy = true; return hold.x;
  }
  // the stop is reached while the camera still waited on the way: a wave of light leads there
  function arrive(d) {
    if (hold.way) { if (Math.abs(hold.lag) > 0.04) { var n = hold.way.names, m = hold.way.path.marks, i, k = -1; for (i = 0; i < n.length; i++) if (S.ready(n[i]) && (k < 0 || Math.abs(m[i] - hold.x) < Math.abs(m[k] - hold.x))) k = i; if (k >= 0 && n[k] !== d.a) leap = { from: n[k], t: performance.now() }; } hold.way = null; }
    if (!leap) return d; if (!S.ready(leap.from) || leap.from === d.a) { leap = null; return d; }
    if (!S.ready(d.a)) { leap.t = performance.now(); return { a: leap.from, cam: still(leap.from), away: true }; }
    var x = (performance.now() - leap.t) / 700; if (x >= 1) { leap = null; return d; }
    glide.busy = true; x = wave(leap.from, d.a, x); x.away = true; return x;
  }
  // Life goes on in every place, all the time. When the visitor arrives behind the camera of the shop, the minute begins in which everything happens
  function live(dt) {
    var at = where(); if (!crowd) return; Object.keys(crowd.time).forEach(function (n) { crowd.time[n] += dt / 1000; });
    if (at > 1.5 && at < 2.5 && !inShop) { inShop = true; crowd.time.world = -1.2; } if (at < 1.45 || at > 3.4) inShop = false;
    // and when the lens of the box opens, somebody comes into the store room
    if (at > 3.5 && at < 4.95 && !inStore) { inStore = true; restart(RULES[rule.now].pic); } if (at < 3.45 || at > 4.98) inStore = false;
  }

  // the walk as a film: which picture of it belongs to this place
  function roll(ms) {
    var at = where(), i = Math.floor(at), t = at - i, n = i, still = null, what; rule.t = place.t = 1;
    if (t > 0.001) what = { way: "t" + i, at: t };
    else { var here = shots[i].name; if (here === "rule") { n = i + "." + rule.now; still = RULES[rule.now].still; } else if (here === "places") { n = i + "." + place.now; still = STILLS[PLACES[place.now]] || PLACES[place.now]; } else still = { hero: "s0", camera: "k1", view: "k2in", box: "k3" }[here];
      if (reel.stop !== n) { reel.stop = n; reel.from = clock; } what = { stop: "l" + n, still: still, time: (clock - reel.from) / 1000 }; }
    if (t > 0.001) reel.stop = null; if (reel.draw(what, want - now, ms) && !started) { started = true; root.classList.add("is-drawn"); }
    [t > 0.4 ? i + 1 : i - 1, i, i + 1].forEach(function (k) { reel.load("t" + k); }); ["l" + i, "l" + (i + 1), "l" + n, "l" + (i + 1) + ".0"].forEach(function (k) { reel.load(k); });
  }
  function rollFilm() {
    if (!PV.Film || !PV.Film.able() || tall) return Promise.reject(new Error("no film here"));
    crowd = null; data = data || {};
    var f = PV.Film(canvas, { base: base, end: version ? "?v=" + version : "", onload: function () { if (reel) wake(); }, onerror: function () { if (reel) { reel = null; stop(); } } });
    return f.start().then(function () { reel = f; stillOnly = false; root.classList.add("is-film"); S = { pics: {}, lost: false, cost: 0, keep: function () {}, restart: function () {}, ready: function () { return false; } }; begin(); });
  }
  function draw() {
    var at = where(), i = Math.floor(at), t = at - i, d = null, cam, x, e, box = [];
    var names = shots.map(function (s) { return s.name; }), here = names[i]; if (!(t > 0)) glide.x = 0;
    if (t > 0 && here === "hero") { x = stand(ways.street, soft(t)); cam = ways.street.path.at(x); e = S.between(ways.street, x); idle(cam, e.b && e.p > 0.5 ? e.b : e.a, (1 - smooth(0, 0.08, x)) + smooth(0.94, 1, x)); d = { a: e.a, b: e.b, c: e.c, e: e.e, p: e.p, cam: cam }; }
    else if (t > 0 && here === "view") { x = stand(ways.shop, soft(t)); cam = aside(ways.shop.path.at(x), 1 - smooth(0, 0.3, x)); e = S.between(ways.shop, x); idle(cam, e.b && e.p > 0.5 ? e.b : e.a, (1 - smooth(0, 0.08, x)) + smooth(0.94, 1, x)); d = x < 0.3 ? { a: e.a, b: e.b, c: e.e || e.c, p: e.p, cam: cam } : { a: e.a, b: e.b, c: e.c, e: e.e, p: e.p, cam: cam }; }
    else if (t > 0 && here === "camera") d = lens(ways.lens, stand(ways.lens, soft(clamp(t / 0.62, 0, 1))), smooth(0.50, 1, t), LENS_CAMERA, "k2");
    else if (t > 0 && here === "box") d = lens(ways.push, stand(ways.push, soft(clamp(t / 0.62, 0, 1))), smooth(0.50, 1, t), LENS_BOX, picOf(rule.now));
    else if (t > 0 && here === "rule") { x = soft(t); var A = picOf(rule.now), B = PLACES[place.now]; d = wave(A, B, x); }
    else if (here === "rule") { d = change(rule, picOf); if (d.a === "night" && !d.b && S.ready("nightshut") && clock - rule.open < 800) d = { a: "nightshut", b: "night", p: smooth(120, 760, clock - rule.open), cam: d.cam }; }
    else if (here === "places") d = change(place, function (n) { return PLACES[n]; });
    else { x = { hero: "s0", camera: "k1", view: "k2", box: "k3" }[here]; d = arrive({ a: x, c: beside(x), cam: still(x) }); }
    if (!d.mode && !d.away && !d.e) d.e = here === "view" ? "o1" : here === "hero" ? "e13" : null; if (t > 0) leap = null;
    if ((here === "box" && t > 0.4) || here === "rule") { cast(RULES[rule.now].pic, 1); if (rule.t < 1) cast(RULES[rule.from].pic, 1); }
    runFilms();
    if (!d || !S.ready(d.a)) { if (S.ready("s0") && !started) d = { a: "s0", cam: still("s0") }; else return; }
    if (tall) { d.cam.q = upper; if (d.camB) d.camB.q = upper; }
    d.time = clock * 0.001; S.draw(d); paint(d, here, t);
    if (!started) { started = true; S.hurry = false; root.classList.add("is-drawn"); }
  }
  // through a lens: the camera moves up to the glass, then the picture behind it opens like an iris
  function lens(way, x, open, point, to) {
    var cam = way.path.at(x); if (tall) cam.q = upper; var e = S.between(way, x), c = S.spot(point, cam) || [0.5, 0.5], b = S.ready(to) ? to : null, a = canvas.width / canvas.height, full = Math.hypot(Math.max(c[0], 1 - c[0]) * a, Math.max(c[1], 1 - c[1])) + 0.25;
    if (open <= 0 || !b) return { a: e.a, b: e.b, c: e.c, e: e.e, p: e.p, cam: cam };
    // the first picture is joined only while the glass is still closed
    return { a: e.p > 0.5 && e.b ? e.b : e.a, b: b, c: e.p > 0.5 && e.b ? e.a : e.b, e: e.e, p: 1, mode: 1, cam: cam, camB: still(b, smooth(0.6, 1, open)), zoomB: mix(1.42, 1.04, open), info: [c[0], 1 - c[1], Math.pow(open, 1.7) * full, 0.05 + 0.10 * open] };
  }
  // a wave of light runs through the room and leaves the next place behind it
  function wave(a, b, x) {
    if (!S.ready(b)) return { a: a, cam: still(a) }; if (!S.ready(a)) return { a: b, cam: still(b) };
    var f = data[b], n = f.n, far = Math.max(f.d * 3.2, n * 6), w = Math.max(0.6, far * 0.22);
    return { a: a, b: b, p: x, mode: 2, cam: still(a), camB: still(b), info: [mix(n - w * 0.2, far * 1.25, x * x * 0.6 + x * 0.4), w, 0, 0] };
  }
  function change(s, name) {
    var a = name(s.from), b = name(s.now);
    if (s.t < 1 && a !== b) { s.t = clamp((clock - s.since) / 1500, 0, 1); return wave(a, b, smooth(0, 1, s.t)); }
    return { a: S.ready(b) ? b : a, cam: still(S.ready(b) ? b : a) };
  }

  /* marks on the picture ------------------------------------------------- */
  // a box given in the photograph (0..1) with its distance, seen with the camera of this moment; the sixth number says how much of the person can be seen
  function boxOn(name, b, cam, col, label, k, text) {
    var p = S.spotUV(name, [b[0], b[1]], b[4], cam), q = S.spotUV(name, [b[2], b[3]], b[4], cam), W = marks.width, H = marks.height, d = marks.k; if (b[5] != null) k *= smooth(0.25, 0.8, b[5]); if (!p || !q || k <= 0) return;
    // somebody who walks behind the words loses the box until the words are free again
    (text || []).forEach(function (r) { k *= smooth(-4, 20, Math.max(p[0] * W / d - r[2], r[0] - q[0] * W / d, p[1] * H / d - 26 - r[3], r[1] - q[1] * H / d)); });
    // a tall box ends under the menu (or the message below it), with room for its label
    var top = Math.max(p[1] * H, (marks.roof + 30) * d); if (k > 0.01 && q[1] * H - top > 24 * d) PV.box(pen, p[0] * W, top, q[0] * W, q[1] * H, d, col, label, k, b[4]);
  }
  function textOf(name) { for (var i = 0; i < shots.length; i++) if (shots[i].name === name) return shots[i].text; return []; }
  // the boxes of a film: where its people, or the smoke, are at this moment
  function boxesOf(name) {
    var list = [], f = films[name]; if (!f || !f.i || !f.seen || f.k < 0.3) return list; var t = f.callback && f.time != null ? f.time : f.v.currentTime, n = Math.floor(t * f.i.fps + 0.05) % f.i.n;
    f.i.ways.forEach(function (w) { var b = w[n]; if (b) list.push([b[5], b[6], b[7], b[8], b[4], b[9]]); }); return list;
  }
  // the frames round the people of a place, each with what he or she is doing. Whoever walks behind the words loses the frame until the words are free again
  function frames(name, cam, k, text, plain) {
    var W = marks.width, H = marks.height, d = marks.k, list = crowd ? crowd.marks(data[name].o, cam) : [];
    list.forEach(function (m, i) {
      var e = clamp(k * (list.length * 0.5 + 1) - i * 0.5, 0, 1) * m.k, room = m.y0 * H / d - marks.roof - 30, low = tall && m.y1 * H / d + 34 < H / d * upper ? 1 - smooth(-10, 4, room) : 0, top = Math.max(m.y0 * H, (marks.roof + 30 - 24 * low) * d);
      (text || []).forEach(function (r) { e *= smooth(-4, 20, Math.max(m.x0 * W / d - r[2], r[0] - m.x1 * W / d, m.y0 * H / d - 26 - r[3], r[1] - m.y1 * H / d)); });
      if (e > 0.01 && m.y1 * H - top > 24 * d) PV.box(pen, m.x0 * W, top, m.x1 * W, m.y1 * H, d, plain || crowd.colours[m.level], m.text, e, m.far - m.level * 100, low);
    });
  }
  function paint(d, here, t) {
    pen.clearRect(0, 0, marks.width, marks.height);
    // the names stay clear of the menu and, on an upright screen, of the message to the owner
    var card = !tall ? null : here === "rule" ? toast : here === "view" ? alarm : null, roof = marks.top + (card && card.classList.contains("is-on") ? 7 + card.offsetHeight : 0); marks.roof = mix(marks.roof || roof, roof, 1 - Math.exp(-(glide.dt || 16) * 0.012));
    var amber = "#FFB347", show = d.away ? 0 : here === "view" ? 1 - smooth(0, 0.10, t) : here === "camera" ? smooth(0.90, 1, t) : 0;
    if (show > 0 && data.k2) frames("k2", d.mode === 1 ? d.camB : d.cam, show, textOf("view"));
    if (here === "rule" && t < 0.12 && rule.t >= 1) {
      var r = RULES[rule.now], age = (clock - rule.since) / 1000, k = clamp((age - 1.6) / 0.4, 0, 1) * (1 - smooth(0, 0.12, t));
      if (k > 0 && r.pic !== "clean") frames(d.a, d.cam, k, textOf("rule"), amber);
      if (k > 0) boxesOf(d.a).forEach(function (b) { boxOn(d.a, b, d.cam, amber, r.tag, k, textOf("rule")); });
    }
    PV.names(pen);
  }

  /* words: they fade while the camera flies ------------------------------- */
  function words() {
    var y = now, H = window.innerHeight, less = 0;
    shots.forEach(function (s, i) {
      var into = i === 0 ? 1 : smooth(s.a - H * 0.42, s.a - H * 0.04, y), out = i === shots.length - 1 ? 1 : 1 - smooth(s.b + H * 0.05, s.b + H * 0.40, y), k = Math.min(into, out);
      if (Math.abs(k - s.k) > 0.004 || (k !== s.k && (k === 0 || k === 1))) { s.k = k; s.copy.style.opacity = k.toFixed(3); s.copy.style.visibility = k < 0.01 ? "hidden" : "visible"; s.el.classList.toggle("is-here", k > 0.5); }
      less = Math.max(less, k * (1 - s.part));
    });
    upper = 1 - less;
    var at = Math.round(where() + 0.0); if (dots.length) dots.forEach(function (a, i) { if (i === at) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current"); });
    var sh = shots[ruleShot]; if (sh && y >= sh.a - H * 0.3 && y <= sh.b + H * 0.3) { var part = clamp(Math.floor((y - sh.a) / Math.max(1, sh.b - sh.a) * RULES.length), 0, RULES.length - 1); if (part !== rule.now && !rule.hold) setRule(part); }
    if (rule.hold && clock > rule.hold) rule.hold = 0;
  }
  var dots = [], ruleShot = -1, viewShot = -1;

  /* rules and places ------------------------------------------------------- */
  var asks = Array.prototype.slice.call(root.querySelectorAll("[data-rule]")), steps = Array.prototype.slice.call(root.querySelectorAll("[data-watching] li")), seenLine = root.querySelector("[data-seen]"), toast = root.querySelector("[data-toast]"), toastText = toast && toast.querySelector("[data-toast-text]");
  function setRule(n) {
    if (n === rule.now) return; rule.from = rule.now; rule.now = n; rule.t = 0; rule.since = rule.open = clock; if (stillOnly) showStill("rule", RULES[n].still || RULES[n].pic, asks[n]); else restart(RULES[n].pic); asks.forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === n)); });
    if (seenLine) seenLine.textContent = n === 2 ? "Smoke is rising" : "Someone is there";
  }
  asks.forEach(function (b, i) {
    b.addEventListener("click", function () { if (stillOnly) { setRule(i); return; } var s = shots[ruleShot], y = s.a + (s.b - s.a) * (i + 0.5) / RULES.length; rule.hold = clock + 1600; if (i === rule.now) { rule.since = rule.open = clock; restart(RULES[i].pic); } else setRule(i); window.scrollTo({ top: y, behavior: "smooth" }); });
  });
  function tellSteps() {
    var age = (clock - rule.since) / 1000, k = age < 1.6 ? 1 : age < 2.8 ? 2 : age < 4.0 ? 3 : 4;
    if (k !== rule.steps) { rule.steps = k; steps.forEach(function (li, i) { li.classList.toggle("is-done", i < k); });
      // the message keeps clear of what the camera saw: it comes in at the top, and below the smoke
      if (toast) { if (k === 4) { if (toastText) toastText.textContent = RULES[rule.now].note; toast.classList.toggle("is-low", rule.now === 2); } toast.classList.toggle("is-on", k === 4); }
    }
  }
  // the shop: what the camera has just noted, and the message to the owner when it is theft or violence
  var noted = Array.prototype.slice.call(root.querySelectorAll("[data-noted] li")), alarm = root.querySelector("[data-alarm]"), told = "", rung = "";
  function tellShop(on) {
    var list = crowd && on ? crowd.noted("world", noted.length) : [], a = crowd && on ? crowd.alert("world") : null, key = list.map(function (n) { return n.text + n.level; }).join("|");
    if (key !== told && list.length) { told = key; noted.forEach(function (li, i) { var n = list[i]; li.textContent = n ? n.text : ""; li.className = n ? "is-level" + n.level : "is-empty"; }); if (noted[0]) { noted[0].classList.remove("is-new"); void noted[0].offsetWidth; noted[0].classList.add("is-new"); } }
    if (alarm && (a ? a[2] : "") !== rung) { rung = a ? a[2] : ""; if (a) { alarm.querySelector("b").textContent = a[2]; alarm.querySelector("span").textContent = a[3]; } alarm.classList.toggle("is-on", Boolean(a)); }
  }
  var picks = Array.prototype.slice.call(root.querySelectorAll("[data-place]"));
  function setPlace(n) { if (n === place.now) return; place.from = place.now; place.now = n; place.t = 0; place.since = clock; if (stillOnly) showStill("places", STILLS[PLACES[n]] || PLACES[n], picks[n]); picks.forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === n)); }); }
  picks.forEach(function (b, i) { b.addEventListener("click", function () { place.own = true; setPlace(i); if (!stillOnly) wake(); }); });

  /* the clock --------------------------------------------------------------- */
  function tick(ms) {
    frame = 0; var dt = Math.max(0, Math.min(64, ms - last || 16)); last = ms;
    if (!paused) { clock += dt; live(dt); }
    var k = 1 - Math.exp(-dt * 0.0085); now += (want - now) * k; if (Math.abs(want - now) < 0.4) now = want; glide.dt = dt; glide.since = now === want ? glide.since + dt : 0; glide.busy = false;
    look.x += (look.wx - look.x) * 0.06; look.y += (look.wy - look.y) * 0.06;
    words(); if (shots[ruleShot] && shots[ruleShot].k > 0.5) { if (!rule.steps && !paused) rule.since = clock; tellSteps(); } else if (rule.steps && !paused) { rule.since = clock; rule.steps = 0; }
    if (shots[viewShot] && !reel) tellShop(shots[viewShot].k > 0.5 && where() > 1.93);
    if (tall && data.k2) { var owner = crowd && (shots[Math.floor(where())] || {}).name === "view" ? crowd.alert("world") : null, to = owner && owner[4] != null ? owner[4] - (data.k2.pan || 0) : 0; turn += (to - turn) * (1 - Math.exp(-dt * 0.0016)); if (Math.abs(to - turn) < 0.0004) turn = to; } else turn = 0;
    var pl = shots[shots.length - 1]; if (pl.k > 0.8 && !place.own && !paused && place.t >= 1 && clock - place.since > 5200) setPlace((place.now + 1) % PLACES.length); if (pl.k < 0.5) place.since = clock;
    // the page itself never waits for the picture: that is drawn in every frame, or evenly in every second one
    rested = now !== want || glide.busy || rule.t < 1 || place.t < 1 ? 0 : rested + dt; moving = S.moving = rested < 160; count++;
    if (!started || ms < drawnAt || ms - drawnAt >= pace.ask(S.cost, canvas.width * canvas.height) || !moving && paused) { drawnAt = ms; if (reel) { roll(ms); glide.busy = glide.busy || reel.busy; } else draw(); } if (count % 8 === 0 || !kept) keepNear(); pace.frame(dt, now !== want && started && dt < 64 + 1);
    if (pace.misses > 1) { if (reel || PV.level()) pace.misses = 0; else { fail(); return; } } // far too slow, all the time: the light live 3D. The people stay alive on every graphics card
    if (visible && (!paused || moving || now !== want || glide.busy || rule.t < 1 || place.t < 1)) frame = requestAnimationFrame(tick);
  }
  // the visitor has gone on to the rest of the page: the graphics card needs its room there. The photographs of this place stay
  function leave() { if (visible || !S || S.lost) return; var at = Object.keys(S.pics).map(function (n) { return [near(n), n]; }).sort(function (a, b) { return a[0] - b[0]; }).slice(0, 5).map(function (a) { return a[1]; }); kept = ""; S.keep(at); }
  function wake() { if (!frame && visible && !S.lost && !stillOnly) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  var begun = false;
  function begin() {
    PV.home = { S: S, set: function (y, c, to) { now = y; want = to == null ? y : to; if (c != null) clock = c; }, state: function () { return { at: where(), now: now, rule: rule, place: place, shots: shots.map(function (s) { return [s.name, s.a, s.b]; }) }; }, step: function (ms) { cancelAnimationFrame(frame); frame = 0; last = last || ms; drawnAt = -1e9; tick(ms); cancelAnimationFrame(frame); frame = 0; }, setRule: setRule, setPlace: setPlace, setClock: function (c) { clock = c; }, look: look };
    root.classList.add("is-live"); measure(); want = now = window.scrollY;
    if (!begun) { begun = true;
    window.addEventListener("resize", function () {
      var was = small; tall = screenIs("(max-width: 1100px)"); small = screenIs("(max-width: 599px)"); measure(); want = now = window.scrollY;
      if (reel) { if (tall) { reel = null; stop(); return; } wake(); return; } if (was !== small) { root.classList.remove("is-drawn"); started = false; S.restart(small); films = {}; loadAll(); } // a phone was turned: the other set of pictures
      wake();
    });
    window.addEventListener("load", measure); if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    window.addEventListener("scroll", function () { want = window.scrollY; wake(); }, { passive: true });
    if (!touch) window.addEventListener("pointermove", function (e) { look.wx = (e.clientX / window.innerWidth - 0.5) * 2; look.wy = (e.clientY / window.innerHeight - 0.5) * 2; }, { passive: true });
    new IntersectionObserver(function (e) { visible = e[e.length - 1].isIntersecting && !document.hidden; if (visible) wake(); else setTimeout(leave, 1200); }, { rootMargin: "40% 0px" }).observe(root);
    document.addEventListener("visibilitychange", function () { visible = !document.hidden && root.getBoundingClientRect().bottom > 0; if (visible) wake(); });
    var btn = root.querySelector("[data-flight-pause]"); if (btn) { btn.hidden = false; btn.addEventListener("click", function () { paused = !paused; btn.setAttribute("aria-pressed", String(paused)); root.classList.toggle("is-paused", paused); btn.setAttribute("aria-label", paused ? "Play the moving picture" : "Pause the moving picture"); root.classList.toggle("is-paused", paused); wake(); }); }
    } wake(); if (reel) return; if (crowd) crowd.load("world").catch(function () {}); loadAll();
  }

  /* start ------------------------------------------------------------------- */
  Array.prototype.forEach.call(root.querySelectorAll("[data-shot]"), function (el, i) { shots.push({ el: el, name: el.dataset.shot, copy: el.querySelector(".shot-copy"), k: -1, a: 0, b: 0, part: 1 }); if (el.dataset.shot === "rule") ruleShot = i; if (el.dataset.shot === "view") viewShot = i; });
  dots = Array.prototype.slice.call(root.querySelectorAll("[data-dot]"));
  if (filmed) rollFilm().catch(stop); if (stillOnly) return;
  walk().catch(function (e) { if (window.console) console.warn("The 3D walk could not start:", e); fail(); });
  function walk() { return fetch(base + "scene.json" + (version ? "?v=" + version : "")).then(function (r) { return r.json(); }).then(function (j) {
    data = j;
    S = PV.Scene(canvas, { data: data, base: base, v: version, small: small, home: stage, onlost: function () { root.classList.remove("is-drawn"); }, onback: function () { started = false; wake(); }, onload: function () { wake(); } });
    // very fine screens get the stops of the walk in 4K
    S.hurry = true; S.rank = near;
    S.fine = !small && Math.max(window.innerWidth, window.innerHeight) * Math.min(window.devicePixelRatio || 1, 2) > 2700;
    var street = ["s0", "s0b", "s0d", "s0e2", "a1", "a2", "a3b", "a5", "k1"].filter(function (n) { return data[n]; }), shop = ["k2", "b2", "s2d", "s2b", "k3"].filter(function (n) { return data[n]; });
    if (PV.Crowd) { crowd = S.crowd = PV.Crowd(S, { base: base, v: version, onload: function () { wake(); } }); LIVE.forEach(function (n) { crowd.time[n] = n === "world" ? 33.5 : 0; }); }
    function way(names, extra) { return { names: names, path: PV.path(names.map(function (n) { return data[n]; }).concat(extra || [])) }; }
    ways.street = way(street); ways.shop = way(shop); ways.lens = way(["k1", "k1c2", "k1b"].filter(function (n) { return data[n]; }));
    // pictures that lie between those of a way (scene.json: way, at). Nobody stops in them: they show what the others do not see there, like
    // the floor behind a plant or the wall behind the counter, and only those parts of them are sharp
    ["street", "lens", "shop"].forEach(function (w) { ways[w].more = Object.keys(data).filter(function (n) { return data[n].way === w; }); });
    // from the box into its lens; while the close pictures are missing, the camera still moves up to the glass
    var k = data.k3, push = ["k3", "k3a", "k3b"].filter(function (n) { return data[n]; }), f = PV.vec.unit([0, 1, 2].map(function (o) { return LENS_BOX[o] - k.p[o]; })), r = PV.vec.unit(PV.vec.cross(f, [0, 0, 1])), u = PV.vec.cross(r, f);
    ways.push = way(push, push.length > 1 ? null : [{ p: [0, 1, 2].map(function (o) { return LENS_BOX[o] - f[o] * 0.12; }), r: r, u: u, f: f, fx: k.fx, d: 0.12, pan: 0 }]);
    return S.load("s0").then(function () {
      var d = Math.min(window.devicePixelRatio || 1, 2), w = window.innerWidth * d, h = window.innerHeight * d, k = Math.min(1, (tall ? 1900 : PV.level() ? 1920 : 3840) / Math.max(w, h));
      S.fine = S.fine && !PV.level(); if (!PV.level() && S.tooSlow("s0", still("s0"), Math.round(w * k), Math.round(h * k), 11)) { fail(); return; } answer(true); begin();
    });
  }); }
})();
