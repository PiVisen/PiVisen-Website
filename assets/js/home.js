/* =====================================================================
   PiVisen AI: the walk on the home page
   ---------------------------------------------------------------------
   The page scrolls as usual. This file reads how far the visitor is and
   moves the camera through the 3D pictures of assets/scene/ (flight.js
   draws them): from the street into the shop, up to its camera, through
   the lens, to the PiLENS box, and on to the other places. The people
   who walk there are short films of the same 3D places (scene/film/).
   Without WebGL, without this script, or when the visitor prefers less
   motion, every part of the walk shows its still picture instead.
   ===================================================================== */
(function () {
  "use strict";
  var root = document.querySelector("[data-flight]"), PV = window.PV;
  if (!root || !PV) return;
  // these visitors get the still pictures: less motion wanted, saving data, or a browser without WebGL 2
  var stillOnly = window.matchMedia("(prefers-reduced-motion: reduce)").matches || Boolean(navigator.connection && navigator.connection.saveData) || !PV.supported();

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
  // picture: film of the people who walk in it (and of the smoke, a computed flow of warm air)
  var FILMS = { s0: "hero", k2: "shop", night: "night", gate: "gate", clean: "smoke", hall: "hall" }, films = {};
  // what the people do: those who stand in the photograph, and those of the film with the second from which it is true
  var DOES = { k2: ["Looking at the table", "Choosing a shirt", "Resting"] }, MOVES = { k2: [[[0, "Walking by"], [2.6, "Walking in"], [5.4, "Looking around"], [10.8, "Going to the counter"]], [[0, "Leaving"], [3.4, "Walking by"], [7.5, "Walking"]]] };
  var PLACES = ["k2", "pharmacy", "office", "home", "hall", "soft"];
  var LENS_CAMERA = [4.3353, 11.2925, 2.9416], LENS_BOX = [1.7166, 9.5079, 1.068];
  var rule = { now: 0, from: 0, t: 1, since: 0 }, place = { now: 1, from: 1, t: 1, since: 0 };

  function fail() { root.classList.remove("is-live"); cancelAnimationFrame(frame); frame = 0; stillOnly = true; showStill("rule", RULES[rule.now].still || RULES[rule.now].pic, asks[rule.now]); showStill("places", PLACES[place.now], picks[place.now]); }
  // still pictures: a chosen sentence or place shows its own one
  function showStill(shot, name, button) {
    var pic = root.querySelector('[data-shot="' + shot + '"] .shot-still'), img = pic && pic.querySelector("img"), source = pic && pic.querySelector("source"), end = version ? "?v=" + version : ""; if (!img) return;
    if (source) source.srcset = base + name + "-m.webp" + end; img.src = base + name + ".webp" + end; if (button && button.dataset.alt) img.alt = button.dataset.alt;
  }

  /* sizes --------------------------------------------------------------- */
  // drawn point for point as sharp as the screen shows it. Screens with very small points (phones, new laptops) may get a little less on slow machines, never fewer points than an ordinary screen has
  var fine = 2;
  function measure() {
    var r = { width: canvas.clientWidth, height: canvas.clientHeight }, own = window.devicePixelRatio || 1, d = Math.min(own, 2), w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)), k = Math.min(1, (tall ? 1900 : 2880) / Math.max(w, h), Math.max(1, Math.min(own, fine)) / d);
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); marks.width = w; marks.height = h; marks.k = d; var bar = document.querySelector(".site-header, header"); marks.top = bar ? bar.getBoundingClientRect().height : 72;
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
    var order = ["k1", "k2", "k3"].concat(ways.street.names, ways.shop.names, ["k3a", "k3b", "k1c", "k1c2", "k1d", "k1b", "night", "nightshut", "gate", "clean"], PLACES), seen = {}, list = order.filter(function (n) { if (seen[n] || !data[n]) return false; seen[n] = 1; return true; }), i = 0;
    // while walking, the next pictures of the way come first
    function next() {
      if (i >= list.length) return; var best = 0, k;
      for (k = 1; k < list.length - i; k++) if (near(list[i + k]) < near(list[i + best])) best = k;
      var n = list.splice(i + best, 1)[0]; list.splice(i, 0, n); i++;
      S.load(n).then(function () { film(n); }).then(next, next);
    }
    for (var k = 0; k < (small ? 3 : 4); k++) next();
  }
  // only the pictures round the visitor stay on the graphics card
  var kept = "";
  function keepNear() {
    var list = Object.keys(S.pics); if (list.length < 10) return; var at = where();
    list = list.map(function (n) { var x = near(n); return [x > 3 ? x - 3 : x, n]; }).sort(function (a, b) { return a[0] - b[0]; }).slice(0, 10).map(function (a) { return a[1]; });
    if (at > 3.4 && at < 4.6) list.push(RULES[rule.now].pic, RULES[rule.from].pic, "nightshut"); if (at > 4) list.push(PLACES[place.now], PLACES[place.from], PLACES[(place.now + 1) % PLACES.length]);
    var key = list.slice().sort().join(); if (key !== kept) { kept = key; S.keep(list); }
  }
  // the film of a picture is fetched as soon as the picture is there
  function film(name) {
    if (!FILMS[name] || films[name]) return; films[name] = { k: 0 };
    return S.people(name, FILMS[name]).then(function (f) { if (f) { films[name] = f; f.k = 0; wake(); } }, function () {});
  }
  // only the film in view runs; k is how clearly its people are seen
  function cast(name, k) { var f = films[name]; if (f && f.v) { f.want = k; f.used = true; } }
  // a film starts again, so that the person comes in at the right moment
  function restart(name) { var f = films[name]; if (f && f.v && f.v.readyState > 0) { try { f.v.currentTime = 0; f.time = 0; } catch (e) { /* not ready yet */ } } }
  function runFilms() {
    Object.keys(films).forEach(function (n) {
      var f = films[n]; if (!f.v) return; var on = f.used && f.want > 0.004 && !paused && visible; f.k = f.used ? f.want : 0; f.used = false;
      if (on && f.v.paused && !f.busy) { f.busy = true; var go = f.v.play(); if (go) go.then(function () { f.busy = false; f.runs = true; }, function () { f.busy = false; f.blocked = true; }); }
      if (!on && !f.v.paused && !f.busy) f.v.pause();
      if (f.blocked && !f.runs) f.k = 0;
    });
  }
  // the picture of a sentence. Where the browser lets no film run, the person or the smoke is part of the photograph
  function picOf(n) {
    var r = RULES[n], f = films[r.pic]; if (!r.still || !f || !f.blocked || f.runs) return r.pic;
    if (S.ready(r.still)) return r.still; if (!S.pics[r.still]) S.load(r.still).then(wake, function () {}); return r.pic;
  }
  function near(name) {
    var at = where(), o = { s0: 0, k1: 1, k1c: 1.1, k1c2: 1.12, k1d: 1.15, k1b: 1.2, k2: 2, k3: 3, k3a: 3.1, k3b: 3.2, night: 4, nightshut: 4, gate: 4.4, clean: 4.7 }, j = ways.street.names.indexOf(name), k = ways.shop.names.indexOf(name), x;
    if (name in o) x = o[name]; else if (j >= 0) x = j / (ways.street.names.length - 1); else if (k >= 0) x = 2 + k / (ways.shop.names.length - 1); else x = 5;
    var d = x - at; return d < -0.05 ? 3 + Math.abs(d) : d;
  }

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
  function still(name, k) { return idle(PV.pose(data[name]), name, k == null ? 1 : k); }
  // the next photograph of the way shows what is hidden behind a thing when the eye moves aside
  function beside(name) { var l = { s0: ["s0a", "s0b", "s0c"], k1: ["a5", "a4", "a3b"], k2: ["b1", "b2", "s3"], k3: ["s2a1", "s2a", "s2b"] }[name] || [], i; for (i = 0; i < l.length; i++) if (S.ready(l[i])) return l[i]; return null; }
  // who stops between two stops of the walk stands in a real photograph after a moment: the camera glides to the nearest one
  var glide = { x: 0, since: 0, rest: 0, first: false, busy: false };
  function stand(way, x) {
    var m = way.path.marks, best = 0, i, to; for (i = 1; i < m.length; i++) if (Math.abs(m[i] - x) < Math.abs(m[best] - x)) best = i;
    var on = now === want && glide.since > 120, k = 1 - Math.exp(-glide.dt * (on ? 0.0045 : 0.011)); to = on ? m[best] - x : 0; glide.x += (to - glide.x) * k; glide.rest += ((on ? 1 : 0) - glide.rest) * k; if (on) glide.first = best === 0;
    glide.busy = on && (Math.abs(to - glide.x) > 0.00005 || glide.rest < 0.995); if (!glide.busy && on) glide.x = to; return clamp(x + glide.x, 0, 1);
  }
  // the people of the first photograph go while the camera leaves it, and stay when it comes back to it
  function around(a, b, t) { return mix(1 - smooth(a, b, t), glide.first ? 1 : 0, t > 0 ? glide.rest : 0); }

  function draw() {
    var at = where(), i = Math.floor(at), t = at - i, d = null, cam, x, e, box = [];
    var names = shots.map(function (s) { return s.name; }), here = names[i]; if (!(t > 0)) glide.x = glide.rest = 0;
    if (t > 0 && here === "hero") { x = stand(ways.street, soft(t)); cam = ways.street.path.at(x); e = S.between(ways.street, x); idle(cam, e.b && e.p > 0.5 ? e.b : e.a, (1 - smooth(0, 0.08, x)) + smooth(0.94, 1, x)); d = { a: e.a, b: e.b, c: e.c, p: e.p, cam: cam }; }
    else if (t > 0 && here === "view") { x = stand(ways.shop, soft(t)); cam = ways.shop.path.at(x); e = S.between(ways.shop, x); idle(cam, e.b && e.p > 0.5 ? e.b : e.a, (1 - smooth(0, 0.08, x)) + smooth(0.94, 1, x)); d = { a: e.a, b: e.b, c: e.c, p: e.p, cam: cam }; }
    else if (t > 0 && here === "camera") d = lens(ways.lens, stand(ways.lens, soft(clamp(t / 0.62, 0, 1))), smooth(0.50, 1, t), LENS_CAMERA, "k2");
    else if (t > 0 && here === "box") d = lens(ways.push, stand(ways.push, soft(clamp(t / 0.62, 0, 1))), smooth(0.50, 1, t), LENS_BOX, picOf(rule.now));
    else if (t > 0 && here === "rule") { x = soft(t); var A = picOf(rule.now), B = PLACES[place.now]; d = wave(A, B, x); }
    else if (here === "rule") { d = change(rule, picOf); if (d.a === "night" && !d.b && S.ready("nightshut") && clock - rule.since < 800) d = { a: "nightshut", b: "night", p: smooth(120, 760, clock - rule.since), cam: d.cam }; }
    else if (here === "places") d = change(place, function (n) { return PLACES[n]; });
    else { x = { hero: "s0", camera: "k1", view: "k2", box: "k3" }[here]; d = { a: x, c: beside(x), cam: still(x) }; }
    if (here === "hero") cast("s0", around(0.06, 0.24, t)); if ((here === "camera" && t > 0.4) || here === "view") cast("k2", here === "view" ? around(0.05, 0.22, t) : 1);
    if ((here === "box" && t > 0.4) || here === "rule") { var rp = RULES[rule.now].pic; cast(rp, rp === "night" ? smooth(500, 800, clock - rule.since) : 1); if (rule.t < 1) cast(RULES[rule.from].pic, 1); }
    if (here === "places" || (here === "rule" && t > 0)) { cast(PLACES[place.now], 1); if (place.t < 1) cast(PLACES[place.from], 1); }
    runFilms();
    if (!d || !S.ready(d.a)) { if (S.ready("s0") && !started) d = { a: "s0", cam: still("s0") }; else return; }
    if (tall) { d.cam.q = upper; if (d.camB) d.camB.q = upper; }
    d.time = clock * 0.001; S.draw(d); paint(d, here, t);
    if (!started) { started = true; root.classList.add("is-drawn"); }
  }
  // through a lens: the camera moves up to the glass, then the picture behind it opens like an iris
  function lens(way, x, open, point, to) {
    var cam = way.path.at(x); if (tall) cam.q = upper; var e = S.between(way, x), c = S.spot(point, cam) || [0.5, 0.5], b = S.ready(to) ? to : null, a = canvas.width / canvas.height, full = Math.hypot(Math.max(c[0], 1 - c[0]) * a, Math.max(c[1], 1 - c[1])) + 0.25;
    if (open <= 0 || !b) return { a: e.a, b: e.b, c: e.c, p: e.p, cam: cam };
    // the first picture is joined only while the glass is still closed
    return { a: e.p > 0.5 && e.b ? e.b : e.a, b: b, p: 1, mode: 1, cam: cam, camB: still(b, smooth(0.6, 1, open)), zoomB: mix(1.42, 1.04, open), info: [c[0], 1 - c[1], Math.pow(open, 1.7) * full, 0.05 + 0.10 * open] };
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
    // a tall box ends under the menu, with room for its label
    var top = Math.max(p[1] * H, (marks.top + 30) * d); if (k > 0.01 && q[1] * H - top > 24 * d) PV.box(pen, p[0] * W, top, q[0] * W, q[1] * H, d, col, label, k, b[4]);
  }
  function textOf(name) { for (var i = 0; i < shots.length; i++) if (shots[i].name === name) return shots[i].text; return []; }
  // the boxes of a picture: people who stand still are part of the picture, walking people take theirs from the film
  function boxesOf(name) {
    var list = ((data[name] && data[name].b) || []).map(function (b, i) { var c = b.slice(0, 5); c[6] = DOES[name] && DOES[name][i]; return c; }), f = films[name];
    if (f && f.i && f.seen && f.k > 0.3) { var t = f.callback && f.time != null ? f.time : f.v.currentTime, n = Math.floor(t * f.i.fps + 0.05) % f.i.n; f.i.ways.forEach(function (w, j) { var b = w[n]; if (b) list.push([b[5], b[6], b[7], b[8], b[4], b[9], says(name, j, t)]); }); }
    return list;
  }
  function says(name, j, t) { var w = ""; ((MOVES[name] || [])[j] || []).forEach(function (m) { if (t >= m[0]) w = m[1]; }); return w; }
  function paint(d, here, t) {
    pen.clearRect(0, 0, marks.width, marks.height);
    var green = "#3BE0B8", amber = "#FFB347", show = here === "view" ? 1 - smooth(0, 0.10, t) : here === "camera" ? smooth(0.90, 1, t) : 0;
    if (show > 0 && data.k2) { var bb = boxesOf("k2"), text = textOf("view"); bb.forEach(function (b, i) { boxOn("k2", b, d.mode === 1 ? d.camB : d.cam, green, b[6] || "Person", clamp(show * (bb.length * 0.5 + 1) - i * 0.5, 0, 1), text); }); }
    if (here === "rule" && t < 0.12 && rule.t >= 1) {
      var r = RULES[rule.now], age = (clock - rule.since) / 1000, k = clamp((age - 1.6) / 0.4, 0, 1) * (1 - smooth(0, 0.12, t));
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
  var dots = [], ruleShot = -1;

  /* rules and places ------------------------------------------------------- */
  var asks = Array.prototype.slice.call(root.querySelectorAll("[data-rule]")), steps = Array.prototype.slice.call(root.querySelectorAll("[data-watching] li")), seenLine = root.querySelector("[data-seen]"), toast = root.querySelector("[data-toast]"), toastText = toast && toast.querySelector("[data-toast-text]");
  function setRule(n) {
    if (n === rule.now) return; rule.from = rule.now; rule.now = n; rule.t = 0; rule.since = clock; if (stillOnly) showStill("rule", RULES[n].still || RULES[n].pic, asks[n]); else restart(RULES[n].pic); asks.forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === n)); });
    if (seenLine) seenLine.textContent = n === 2 ? "Smoke is rising" : "Someone is there";
  }
  asks.forEach(function (b, i) {
    b.addEventListener("click", function () { if (stillOnly) { setRule(i); return; } var s = shots[ruleShot], y = s.a + (s.b - s.a) * (i + 0.5) / RULES.length; rule.hold = clock + 1600; if (i === rule.now) { rule.since = clock; restart(RULES[i].pic); } else setRule(i); window.scrollTo({ top: y, behavior: "smooth" }); });
  });
  function tellSteps() {
    var age = (clock - rule.since) / 1000, k = age < 1.6 ? 1 : age < 2.8 ? 2 : age < 4.0 ? 3 : 4;
    if (k !== rule.steps) { rule.steps = k; steps.forEach(function (li, i) { li.classList.toggle("is-done", i < k); });
      // the message keeps clear of what the camera saw: it comes in at the top, and below the smoke
      if (toast) { if (k === 4) { if (toastText) toastText.textContent = RULES[rule.now].note; toast.classList.toggle("is-low", rule.now === 2); } toast.classList.toggle("is-on", k === 4); }
    }
  }
  var picks = Array.prototype.slice.call(root.querySelectorAll("[data-place]"));
  function setPlace(n) { if (n === place.now) return; place.from = place.now; place.now = n; place.t = 0; place.since = clock; if (stillOnly) showStill("places", PLACES[n], picks[n]); picks.forEach(function (b, i) { b.setAttribute("aria-pressed", String(i === n)); }); }
  picks.forEach(function (b, i) { b.addEventListener("click", function () { place.own = true; setPlace(i); if (!stillOnly) wake(); }); });

  /* the clock --------------------------------------------------------------- */
  var times = [], slow = 0;
  function tick(ms) {
    frame = 0; var dt = Math.max(0, Math.min(64, ms - last || 16)); last = ms;
    if (!paused) clock += dt;
    var k = 1 - Math.exp(-dt * 0.0085); now += (want - now) * k; if (Math.abs(want - now) < 0.4) now = want; glide.dt = dt; glide.since = now === want ? glide.since + dt : 0; glide.busy = false;
    look.x += (look.wx - look.x) * 0.06; look.y += (look.wy - look.y) * 0.06;
    words(); if (shots[ruleShot] && shots[ruleShot].k > 0.5) tellSteps(); else if (rule.steps && !paused) { rule.since = clock; rule.steps = 0; restart(RULES[rule.now].pic); }
    var pl = shots[shots.length - 1]; if (pl.k > 0.8 && !place.own && !paused && place.t >= 1 && clock - place.since > 5200) setPlace((place.now + 1) % PLACES.length); if (pl.k < 0.5) place.since = clock;
    draw(); keepNear(); measureSpeed(dt);
    if (visible && (!paused || now !== want || glide.busy || rule.t < 1 || place.t < 1)) frame = requestAnimationFrame(tick);
  }
  function measureSpeed(dt) {
    if (now === want || !started) return; times.push(dt); if (times.length < 40) return;
    var late = PV.late(times); times.length = 0;
    if (late && slow < 2) { slow++; fine = slow === 1 ? 1.4 : 1; measure(); }
  }
  function wake() { if (!frame && visible && !S.lost) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  function begin() {
    PV.home = { S: S, set: function (y, c) { want = now = y; if (c != null) clock = c; }, state: function () { return { at: where(), now: now, rule: rule, place: place, shots: shots.map(function (s) { return [s.name, s.a, s.b]; }) }; }, step: function (ms) { cancelAnimationFrame(frame); frame = 0; last = last || ms; tick(ms); cancelAnimationFrame(frame); frame = 0; }, setRule: setRule, setPlace: setPlace, setClock: function (c) { clock = c; }, look: look };
    root.classList.add("is-live"); measure(); want = now = window.scrollY;
    window.addEventListener("resize", function () {
      var was = small; tall = screenIs("(max-width: 1100px)"); small = screenIs("(max-width: 599px)"); measure(); want = now = window.scrollY;
      if (was !== small) { root.classList.remove("is-drawn"); started = false; S.restart(small); films = {}; loadAll(); } // a phone was turned: the other set of pictures
      wake();
    });
    window.addEventListener("load", measure); if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    window.addEventListener("scroll", function () { want = window.scrollY; wake(); }, { passive: true });
    if (!touch) window.addEventListener("pointermove", function (e) { look.wx = (e.clientX / window.innerWidth - 0.5) * 2; look.wy = (e.clientY / window.innerHeight - 0.5) * 2; }, { passive: true });
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting && !document.hidden; if (visible) wake(); }).observe(root);
    document.addEventListener("visibilitychange", function () { visible = !document.hidden && root.getBoundingClientRect().bottom > 0; if (visible) wake(); });
    var btn = root.querySelector("[data-flight-pause]"); if (btn) { btn.hidden = false; btn.addEventListener("click", function () { paused = !paused; btn.setAttribute("aria-pressed", String(paused)); btn.setAttribute("aria-label", paused ? "Play the moving picture" : "Pause the moving picture"); root.classList.toggle("is-paused", paused); wake(); }); }
    wake(); loadAll();
  }

  /* start ------------------------------------------------------------------- */
  Array.prototype.forEach.call(root.querySelectorAll("[data-shot]"), function (el, i) { shots.push({ el: el, name: el.dataset.shot, copy: el.querySelector(".shot-copy"), k: -1, a: 0, b: 0, part: 1 }); if (el.dataset.shot === "rule") ruleShot = i; });
  dots = Array.prototype.slice.call(root.querySelectorAll("[data-dot]"));
  if (stillOnly) return;
  fetch(base + "scene.json" + (version ? "?v=" + version : "")).then(function (r) { return r.json(); }).then(function (j) {
    data = j;
    S = PV.Scene(canvas, { data: data, base: base, v: version, small: small, home: stage, onlost: function () { root.classList.remove("is-drawn"); }, onback: function () { started = false; wake(); }, onload: function () { wake(); } });
    var street = ["s0", "s0a", "s0b", "s0b2", "s0c", "s0c2", "s0d", "s0d1", "s0d2", "s0e", "s0e2", "a1", "a2", "a3", "a3b", "a4", "a5", "k1"].filter(function (n) { return data[n]; }), shop = ["k2", "b1", "b2", "s3", "s2d", "s2c", "s2b", "s2a", "s2a1", "k3"].filter(function (n) { return data[n]; });
    function way(names, extra) { return { names: names, path: PV.path(names.map(function (n) { return data[n]; }).concat(extra || [])) }; }
    ways.street = way(street); ways.shop = way(shop); ways.lens = way(["k1", "k1c", "k1c2", "k1d", "k1b"].filter(function (n) { return data[n]; }));
    // from the box into its lens; while the close pictures are missing, the camera still moves up to the glass
    var k = data.k3, push = ["k3", "k3a", "k3b"].filter(function (n) { return data[n]; }), f = PV.vec.unit([0, 1, 2].map(function (o) { return LENS_BOX[o] - k.p[o]; })), r = PV.vec.unit(PV.vec.cross(f, [0, 0, 1])), u = PV.vec.cross(r, f);
    ways.push = way(push, push.length > 1 ? null : [{ p: [0, 1, 2].map(function (o) { return LENS_BOX[o] - f[o] * 0.12; }), r: r, u: u, f: f, fx: k.fx, d: 0.12, pan: 0 }]);
    return S.load("s0").then(begin);
  }).catch(function (e) { if (window.console) console.warn("The 3D walk could not start:", e); fail(); });
})();
