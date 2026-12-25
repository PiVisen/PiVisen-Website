/* The roll (home): a wheel of pictures that turns by itself, faster while the page is scrolled, and follows a finger or the mouse.
   Without JavaScript, or when the visitor wants less motion, the pictures stay a plain row that can be swiped. */
(function () {
  "use strict";
  var root = document.querySelector("[data-roll]"); if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  var stage = root.querySelector("[data-roll-stage]"), ring = root.querySelector("[data-roll-ring]"), words = root.querySelector("[data-roll-words]"), btn = root.querySelector("[data-roll-pause]");
  var cards = [].slice.call(ring.children), n = cards.length, step = 360 / n, list = words.firstElementChild, copy = list.cloneNode(true);
  var turn = 0, speed = 0, goal = null, slide = 0, wide = 1, frame = 0, last = 0, seen = false, stopped = false, slowed = false, met = false, drag = null, moved = 0, lastY = window.scrollY, shade = [];
  copy.setAttribute("aria-hidden", "true"); copy.removeAttribute("aria-label"); words.appendChild(copy); root.classList.add("is-rolling"); btn.hidden = false;
  cards.forEach(function (c, i) { c.style.setProperty("--at", i * step + "deg"); shade.push(-1); });
  function measure() { wide = list.getBoundingClientRect().width || 1; }
  function near(v) { return v - Math.round(v / 360) * 360; }
  function place() {
    ring.style.transform = "translateZ(calc(var(--r) * -1)) rotateY(" + turn.toFixed(3) + "deg)";
    cards.forEach(function (c, i) { var a = Math.abs(near(i * step + turn)), v = Math.min(1, Math.max(0.12, 1.12 - Math.pow(a / 82, 1.5))), h = a > 88 ? 0 : Math.round(v * 100) / 100; if (h !== shade[i]) { shade[i] = h; c.style.opacity = h; c.style.visibility = h ? "" : "hidden"; } });
    words.style.transform = "translate3d(" + (-(((slide % wide) + wide) % wide)).toFixed(2) + "px,0,0)";
  }
  function tick(now) {
    frame = 0; if (!seen || document.hidden) return; var dt = Math.min(now - last, 60) / 1000, y = window.scrollY, pull = (y - lastY) / Math.max(dt, 0.004); last = now; lastY = y;
    var calm = stopped ? 0 : slowed && !drag ? -1.2 : -7, push = stopped ? 0 : Math.max(-60, Math.min(60, pull * 0.022));
    if (goal !== null) { var d = near(goal - turn); turn += d * (1 - Math.exp(-dt * 7)); speed = 0; if (Math.abs(d) < 0.05) { turn = goal; goal = null; } }
    else if (!drag) { speed += (calm - push - speed) * (1 - Math.exp(-dt * (Math.abs(speed) > 20 ? 1.7 : 3.2))); turn += speed * dt; }
    if (!stopped) slide += (-46 - Math.min(0, speed + 7) * 0.5 - Math.abs(push) * 7) * dt;
    place(); if (!stopped || drag || goal !== null || Math.abs(speed) > 0.02) wake();
  }
  function wake() { if (!frame && seen) { frame = requestAnimationFrame(tick); } }
  function start() { last = performance.now(); lastY = window.scrollY; wake(); }
  new IntersectionObserver(function (e) { seen = e[e.length - 1].isIntersecting; if (!seen) return; measure(); if (!met) { met = true; turn = 92; speed = -190; place(); } start(); }, { rootMargin: "60px 0px" }).observe(stage);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) start(); }); window.addEventListener("resize", function () { measure(); start(); });
  // the hand
  stage.addEventListener("pointerdown", function (e) { if (e.button) return; drag = { id: e.pointerId, x: e.clientX, t: performance.now(), v: 0 }; moved = 0; goal = null; start(); });
  window.addEventListener("pointermove", function (e) {
    if (!drag || e.pointerId !== drag.id) return; var dx = e.clientX - drag.x, now = performance.now(), r = ring.offsetWidth * 2; if (!dx) return; moved += Math.abs(dx); if (moved > 6 && !root.classList.contains("is-held")) { root.classList.add("is-held"); try { stage.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ } }
    var a = dx / r * 57.3; turn += a; drag.v = drag.v * 0.6 + a / Math.max(now - drag.t, 4) * 1000 * 0.4; drag.x = e.clientX; drag.t = now; wake();
  });
  function drop(e) { if (!drag || e.pointerId !== drag.id) return; speed = performance.now() - drag.t > 90 ? 0 : Math.max(-260, Math.min(260, drag.v)); drag = null; root.classList.remove("is-held"); start(); }
  window.addEventListener("pointerup", drop); window.addEventListener("pointercancel", drop);
  stage.addEventListener("click", function (e) { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } moved = 0; }, true); stage.addEventListener("dragstart", function (e) { e.preventDefault(); });
  if (window.matchMedia("(hover: hover)").matches) { stage.addEventListener("pointerenter", function () { slowed = true; }); stage.addEventListener("pointerleave", function () { slowed = false; }); }
  // the keyboard: the picture that has the focus comes to the front and stays there
  stage.addEventListener("focusin", function (e) { var c = e.target.closest(".roll-card"), i = cards.indexOf(c); if (i < 0 || !e.target.matches(":focus-visible")) return; stage.scrollLeft = 0; goal = -i * step; slowed = true; start(); });
  stage.addEventListener("focusout", function () { slowed = false; });
  btn.addEventListener("click", function () { stopped = !stopped; btn.setAttribute("aria-pressed", String(stopped)); btn.querySelector("span").textContent = stopped ? "Play the roll" : "Pause the roll"; start(); });
  place();
})();
