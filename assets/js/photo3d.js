/* =====================================================================
   PiVisen AI: pictures with depth, on every page but the walk
   ---------------------------------------------------------------------
   <div class="pic" data-depth="card/vision"><img ... /></div>
     The picture is a real 3D place (flight.js). It turns a little with
     the pointer and while you scroll, and stands still otherwise.
     data-live         people live in it (people.js; with a pause button)
     data-marks        ... each in a frame with what he or she is doing
     data-boxes        marks the people of a still picture
   <div class="turn" data-turn="orb" data-count="15"><img ... /></div>
     The PiLENS box, photographed all around: drag it to turn it.
   The plain <img> stays where it is for visitors who prefer less motion,
   for browsers without WebGL2 and until the 3D picture has arrived.
   ===================================================================== */
(function () {
  "use strict";
  var PV = window.PV, all = function (q, el) { return Array.prototype.slice.call((el || document).querySelectorAll(q)); };
  var pics = all("[data-depth]"), turns = all("[data-turn]");
  if (!PV || !(pics.length || turns.length)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || (navigator.connection && navigator.connection.saveData) || !PV.supported() || PV.slow()) return;

  var clamp = PV.clamp, shapes = "", hover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var base = "/assets/scene/", version = document.body.dataset.v || "", end = version ? "?v=" + version : "";
  var data = {}, S, items = [], frame = 0, last = 0, mouse = { x: 0, y: 0, on: false }, sheet = document.createElement("canvas"), pace = PV.Pace(), scrolled = -1e9;

  // the square pictures are for phones and tablets held upright: a place takes the same file as the still picture that lies under it
  function square(el) { var s = el.querySelector('source[media]:not([media*="reduced"])'); return s ? window.matchMedia(s.media).matches : window.matchMedia("(max-width: 899px), (max-width: 1100px) and (orientation: portrait)").matches && el.clientWidth <= el.clientHeight; }
  function shape() { return pics.concat(turns).filter(function (e) { return !e.classList.contains("pic"); }).map(square).join(); }
  function json(name) { return fetch(base + name + end).then(function (r) { if (!r.ok) throw new Error(r.status + " " + name); return r.json(); }); }

  // the first picture tells whether the graphics card is fast enough; if not, the page keeps its still pictures (flight.js: PV.slow)
  var asked = Boolean(PV.walk), off = false;
  function tooSlow(t, name) { if (!asked) { asked = true; if (S.tooSlow(name || t.name, PV.pose(data[name || t.name]), t.c.width, t.c.height, PV.level() ? 14 : 8)) { if (!PV.level()) PV.level(1); stop(); } } return off; }
  function stop() { off = true; cancelAnimationFrame(frame); frame = 0; items.forEach(function (t) { t.el.classList.remove("is-drawn"); t.c.remove(); }); items = []; S.restart(false); }

  /* one picture --------------------------------------------------------- */
  function Item(el) {
    var c = document.createElement("canvas"), img = el.querySelector("img"); c.setAttribute("aria-hidden", "true"); el.insertBefore(c, img ? img.closest("picture") ? img.closest("picture").nextSibling : img.nextSibling : null);
    var t = { el: el, c: c, pen: c.getContext("2d"), name: el.dataset.depth || "", deck: el.closest(".deck-card"), turn: el.dataset.turn || "", big: !el.classList.contains("pic"), boxes: el.hasAttribute("data-boxes"), live: el.hasAttribute("data-live") && Boolean(PV.Crowd), marks: el.hasAttribute("data-marks"), x: 0, y: 0, near: 0, turned: {}, view: false, asked: false, drawn: "" };
    if (t.turn) setUpTurn(t);
    return t;
  }
  function size(t) {
    // point for point as sharp as the screen shows it
    var d = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2), w = t.el.clientWidth, h = t.el.clientHeight, k = Math.min(d, 3840 / Math.max(w, h, 1)); t.k = k;
    w = Math.max(2, Math.round(w * k)); h = Math.max(2, Math.round(h * k)); if (t.c.width !== w || t.c.height !== h) { t.c.width = w; t.c.height = h; t.drawn = ""; }
    // where words stand in front of the picture, no frame is drawn
    if (t.marks) { var o = t.el.getBoundingClientRect(); t.words = all(".hero-copy > *, .invite-copy > *", t.el.parentNode).map(function (e) { var g = document.createRange(), r; g.selectNodeContents(e); r = g.getBoundingClientRect(); return [r.left - o.left, r.top - o.top, r.right - o.left, r.bottom - o.top]; }); }
  }
  function ask(t) {
    if (t.asked) return; t.asked = true;
    if (t.turn) { askTurn(t); return; }
    if (!data[t.name]) return;
    S.load(t.name, square(t.el)).then(function () { if (tooSlow(t)) return; wake(); if (!t.live) return; var place = data[t.name].live || data[t.name].o; return crowd().load(place).then(function () { t.place = place; setUpPause(t); wake(); }); }).catch(function () {});
  }
  // the people of the places on this page
  function crowd() { return S.crowd || (S.crowd = PV.Crowd(S, { base: base, v: version, onload: function () { items.forEach(function (t) { if (t.place) t.drawn = ""; }); wake(); } })); }
  // where the eye is: it follows the pointer, and the page while it scrolls
  function aim(t) {
    var r = t.el.getBoundingClientRect(), H = window.innerHeight, W = window.innerWidth, sy = clamp(((r.top + r.height / 2) / H - 0.5) * 2, -1.3, 1.3), px = 0, py = 0;
    if (mouse.on) { px = clamp((mouse.x - (r.left + r.width / 2)) / (W * 0.5), -1, 1); py = clamp((mouse.y - (r.top + r.height / 2)) / (H * 0.5), -1, 1); }
    if (t.big) return { x: px * 0.9, y: -py * 0.45, near: clamp(-r.top / Math.max(1, r.height), 0, 1) };
    return { x: px * 1.1 + sy * 0.35, y: sy * 0.8 - py * 0.35, near: 0 };
  }
  function boxes(t, cam, zoom) {
    var p = t.pen, k = t.k, W = t.c.width, H = t.c.height;
    (data[t.name].b || []).forEach(function (b) {
      var a = S.spotUV(t.name, [b[0], b[1]], b[4], cam, zoom, W / H), z = S.spotUV(t.name, [b[2], b[3]], b[4], cam, zoom, W / H); if (!a || !z) return;
      PV.box(p, a[0] * W, a[1] * H, z[0] * W, z[1] * H, k * 0.92, "#3BE0B8", b[5] || "Person", 1, b[4]);
    });
    PV.names(p);
  }
  // the frames round the people who live in the place
  function frames(t, cam, zoom) {
    var p = t.pen, k = t.k, W = t.c.width, H = t.c.height;
    S.crowd.marks(t.place, cam, zoom, W / H).forEach(function (m) {
      var e = m.k; (t.words || []).forEach(function (r) { e *= PV.smooth(-4, 20, Math.max(m.x0 * W / k - r[2], r[0] - m.x1 * W / k, m.y0 * H / k - 26 - r[3], r[1] - m.y1 * H / k)); });
      if (e > 0.01) PV.box(p, m.x0 * W, m.y0 * H, m.x1 * W, m.y1 * H, k, S.crowd.colours[m.level], m.text, e, m.far - m.level * 100);
    });
    PV.names(p);
  }
  function paint(t, dt) {
    var W = t.c.width, H = t.c.height, d, cam, zoom, name = t.name, key;
    if (t.turn) { d = turned(t, dt); if (!d) return false; name = d.a; }
    else {
      if (!S.ready(name)) return false;
      var want = aim(t), e = 1 - Math.exp(-dt * 0.007); if (!t.drawn) e = 1; t.x += (want.x - t.x) * e; t.y += (want.y - t.y) * e; t.near += (want.near - t.near) * e;
      t.busy = Math.abs(want.x - t.x) + Math.abs(want.y - t.y) + Math.abs(want.near - t.near) > 0.002;
      if (t.place && !t.stopped) { S.crowd.time[t.place] = (S.crowd.time[t.place] || 0) + dt / 1000; t.busy = true; }
      key = [t.x.toFixed(3), t.y.toFixed(3), t.near.toFixed(3), W, H, t.place ? S.crowd.time[t.place] : 0].join(); if (key === t.drawn) return false;
      zoom = 1.05 + t.near * 0.12; cam = PV.pose(data[name]); if (S.pics[name].square) { var q = data[name].m.w; cam.win = [q[0], q[1], 0, 1]; } else if (data[name].who != null && W < H) S.follow(cam, name, t.turned, dt, W / H, zoom); var r = S.room(name) * (t.big ? 1 : 1.25); cam.j = S.hold(cam, name, [r * t.x, r * t.y], zoom, W / H); d = { a: name, cam: cam, zoom: zoom, vig: t.big ? 0.3 : 0.12 }; t.drawn = key;
    }
    if (sheet.width < W || sheet.height < H) { sheet.width = Math.max(sheet.width, W); sheet.height = Math.max(sheet.height, H); }
    d.w = W; d.h = H; S.draw(d); t.pen.drawImage(sheet, 0, sheet.height - H, W, H, 0, 0, W, H);
    if (t.boxes) boxes(t, d.cam, d.zoom); if (t.marks && t.place) frames(t, d.cam, d.zoom);
    if (!t.shown) { t.shown = true; t.el.classList.add("is-drawn"); }
    return true;
  }

  /* the box that turns --------------------------------------------------- */
  function setUpTurn(t) {
    var n = +t.el.dataset.count || 15, i; t.names = []; for (i = 0; i < n; i++) t.names.push(t.turn + (i < 10 ? "0" : "") + i);
    t.all = t.names; t.at = t.to = 0.5; t.push = 0; var range = t.el.querySelector("input"), hold = null;
    function show() { if (range) range.value = Math.round(t.to * 100); }
    // the box follows the hand while it is held, and rolls on for a moment when it is let go in full swing (push: part of the turn in a millisecond)
    t.el.addEventListener("pointerdown", function (e) { if (e.button) return; hold = t.hold = { x: e.clientX, from: t.to, at: e.timeStamp, v: 0 }; t.push = 0; });
    window.addEventListener("pointermove", function (e) {
      if (!hold) return; if (Math.abs(e.clientX - hold.x) > 4) t.own = true; if (!t.own) return;
      var to = clamp(hold.from + (e.clientX - hold.x) / Math.max(320, t.el.clientWidth) * 1.15, 0, 1), ms = e.timeStamp - hold.at;
      if (ms > 0) { hold.v = hold.v * 0.5 + (to - t.to) / ms * 0.5; hold.at = e.timeStamp; } t.to = to; t.el.classList.add("was-turned"); show(); wake();
    }, { passive: true });
    function drop(e) { if (!hold) return; if (t.own && e.type === "pointerup" && e.timeStamp - hold.at < 90) t.push = clamp(hold.v, -0.0012, 0.0012); hold = t.hold = null; wake(); }
    window.addEventListener("pointerup", drop); window.addEventListener("pointercancel", drop);
    if (range) { range.hidden = false; range.step = 100 / (n - 1); range.addEventListener("input", function () { t.own = true; t.to = range.value / 100; t.el.classList.add("was-turned"); wake(); }); }
  }
  // the front first, then left and right of it in turn
  function askTurn(t) {
    t.names = t.names.filter(function (n) { return data[n]; }); if (t.names.length < 3) return;
    t.way = { names: t.names, path: PV.path(t.names.map(function (n) { return data[n]; })) };
    var m = (t.names.length - 1) / 2, list = t.names.map(function (n, i) { return [Math.abs(i - m) % 2 * 0.01 + Math.abs(i - m), n]; }).sort(function (a, b) { return a[0] - b[0]; }), i = 0;
    function next() { if (off) return; if (i < list.length) S.load(list[i++][1], square(t.el)).then(function () { if (tooSlow(t, list[0][1])) return; t.drawn = ""; wake(); }).then(next, next); } next(); next(); next();
  }
  function turned(t, dt) {
    if (!t.way || !t.names.some(S.ready)) return null;
    var n = t.way.names.length - 1, r;
    if (!t.own) { r = t.el.getBoundingClientRect(); r = clamp(0.5 + ((r.top + r.height / 2) / window.innerHeight - 0.5) * 0.75, 0.04, 0.96); t.rest = r === t.seen ? t.rest + dt : 0; t.seen = r; t.to = r; }
    else if (t.push && !t.hold) { t.to = clamp(t.to + t.push * dt, 0, 1); t.push *= Math.exp(-dt * 0.005); if (Math.abs(t.push) < 0.00004) t.push = 0; }
    // at rest the box stands exactly where a photograph was taken
    if (t.own ? !t.hold && !t.push : t.rest > 140) t.to = Math.round(t.to * n) / n;
    t.at += (t.to - t.at) * (1 - Math.exp(-dt * 0.008)); t.busy = Math.abs(t.to - t.at) > 0.0002 || t.push && !t.hold || !t.own && t.rest <= 140; if (!t.busy) t.at = t.to;
    var key = [t.at.toFixed(4), t.c.width, t.c.height].join(); if (key === t.drawn) return null; t.drawn = key;
    var e = S.between(t.way, t.at); return { a: e.a, b: e.b, c: e.c, p: e.p, cam: t.way.path.at(t.at), zoom: 1.02, vig: 0.2 };
  }

  /* people in a page hero: they can be stopped ------------------------------ */
  // one button may stand for all living pictures of a section (data-pause-all)
  function setUpPause(t) {
    var part = t.el.closest("section"), b = t.el.parentNode.querySelector("[data-pause]") || part && part.querySelector("[data-pause-all]"); if (!b || t.pause) return; t.pause = b;
    if (b.pics) { b.pics.push(t); t.stopped = b.pics[0].stopped; return; } b.pics = [t]; b.hidden = false; var word = b.querySelector("span");
    b.addEventListener("click", function () {
      var stop = !b.pics[0].stopped; b.pics.forEach(function (p) { p.stopped = stop; }); b.setAttribute("aria-pressed", String(stop));
      if (word) word.textContent = stop ? "Play the scenes" : "Pause the scenes"; else b.setAttribute("aria-label", stop ? "Play the moving picture" : "Pause the moving picture"); wake();
    });
  }

  /* the clock: it runs only while something moves ---------------------------- */
  function tick(ms) {
    frame = 0; if (off) return; var dt = clamp(ms - last, 1, 64), moving = S.moving = ms - scrolled < 160, busy = false, list, room = 0, all = 0, n = 0, gap; last = ms; if (S.lost) return;
    list = items.filter(function (t) { return t.view && !document.hidden && !(t.deck && t.deck.classList.contains("is-under")); });
    list.forEach(function (t) { t.wait = Math.min(120, (t.wait || 0) + dt); all += t.c.width * t.c.height; });
    // several pictures share one graphics card: they take turns, so that every frame of the page comes in time. Where all of them together take longer, people move 30 times a second, as in a film
    gap = S.cost ? pace.ask(S.cost, all) : 28;
    list.sort(function (a, b) { return b.wait - a.wait; }).forEach(function (t) {
      var need = S.cost * t.c.width * t.c.height / 1e6; if (t.shown && (n && (S.cost ? room + need > 9 : moving || n > 1) || t.wait < gap)) { busy = true; return; }
      t.busy = false; if (paint(t, t.wait)) { n++; room += need; } t.wait = 0; if (t.busy) busy = true;
    });
    if (busy || moving) frame = requestAnimationFrame(tick);
  }
  // the graphics card keeps only the photographs near the screen; the others are fetched again before they come back
  function keep() { if (S.lost) return; var names = []; items.forEach(function (t) { if (t.close) names = names.concat(t.turn ? t.names : [t.name]); }); S.keep(names); }
  function wake() { if (!frame && S && !off) { last = performance.now() - 16; frame = requestAnimationFrame(tick); } }

  // a phone was turned: the other set of pictures
  function turnedPhone() {
    shapes = shape(); S.restart(false);
    items.forEach(function (t) { t.asked = t.shown = false; t.place = t.way = null; t.drawn = ""; t.el.classList.remove("is-drawn"); if (t.turn) t.names = t.all; if (t.close) ask(t); });
  }
  function begin() {
    shapes = shape();
    S = PV.Scene(sheet, { data: data, base: base, v: version, home: document.body, onback: function () { items.forEach(function (t) { t.drawn = ""; }); wake(); }, onload: function (n) { items.forEach(function (t) { if (t.name === n || t.turn && t.names.indexOf(n) >= 0) t.drawn = ""; }); wake(); } });
    S.rank = function (n) { var H = window.innerHeight, best = 9e9; items.forEach(function (t, i) { if (t.name !== n && !(t.turn && t.names.indexOf(n) >= 0)) return; var r = t.el.getBoundingClientRect(), far = Math.max(0, r.top - H, -r.bottom); best = Math.min(best, far + i * 0.01 + (t.turn ? Math.abs(t.names.indexOf(n) - t.names.length / 2) : 0)); }); return best; };
    items = pics.concat(turns).map(Item); items.forEach(size);
    PV.photos = { items: items, S: S, step: function (dt) { items.forEach(function (t) { t.view = true; paint(t, dt); }); }, ask: function () { items.forEach(ask); }, mouse: mouse };
    var near = new IntersectionObserver(function (list) { list.forEach(function (e) { var t = items.filter(function (i) { return i.el === e.target; })[0]; if (!t) return; t.close = e.isIntersecting; if (t.close) { size(t); ask(t); } }); clearTimeout(tidy); tidy = setTimeout(keep, 250); }, { rootMargin: "110% 0px" }), tidy = 0;
    var seen = new IntersectionObserver(function (list) { list.forEach(function (e) { items.forEach(function (i) { if (i.el === e.target) i.view = e.isIntersecting; }); }); wake(); }, { rootMargin: "4% 0px" });
    items.forEach(function (t) { near.observe(t.el); seen.observe(t.el); });
    window.addEventListener("scroll", function () { scrolled = performance.now(); wake(); }, { passive: true }); window.addEventListener("resize", function () { items.forEach(size); if (shape() !== shapes) turnedPhone(); wake(); }); document.addEventListener("visibilitychange", wake);
    if (hover) { window.addEventListener("pointermove", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; wake(); }, { passive: true }); document.documentElement.addEventListener("pointerleave", function () { mouse.on = false; wake(); }); }
  }
  var cards = pics.some(function (e) { return e.dataset.depth.indexOf("card/") === 0; }), places = turns.length || pics.some(function (e) { return e.dataset.depth.indexOf("card/") !== 0; });
  Promise.all([places ? json("scene.json") : {}, cards ? json("card/cards.json") : {}]).then(function (a) {
    Object.keys(a[0]).forEach(function (n) { data[n] = a[0][n]; }); Object.keys(a[1]).forEach(function (n) { data["card/" + n] = a[1][n]; }); return PV.walk || true; }).then(function (fast) { if (fast) begin();
  }).catch(function (e) { if (window.console) console.warn("The 3D pictures could not start:", e); });
})();
