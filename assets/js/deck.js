/* The deck (home, "From first call ..."): each card comes up from below, tips upright, stops, and the next one stops on top of it.
   The stopping itself is CSS (position: sticky); this file only tips the cards, makes the ones below smaller and lets their pictures rest.
   Without JavaScript, on very low windows, or when the visitor wants less motion, the cards stay a plain list. */
(function () {
  "use strict";
  var deck = document.querySelector("[data-deck]"); if (!deck || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !(window.CSS && CSS.supports("position", "sticky"))) return;
  var items = [].slice.call(deck.children), cards = items.map(function (e) { return e.firstElementChild; }), n = items.length, at = [], pins = [], view = 0, on = false, frame = 0, was = [];
  deck.style.setProperty("--n", n); items.forEach(function (e, i) { e.style.setProperty("--i", i); });
  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function plain() { deck.classList.remove("is-deck"); on = false; was = []; cards.forEach(function (c) { c.style.transform = ""; c.style.removeProperty("--dim"); c.classList.remove("is-under"); }); }
  function measure() {
    view = window.innerHeight; deck.classList.add("is-deck"); on = true;
    // large letters or a low window: no text may be cut off
    if (view < 540 || cards.some(function (c) { var t = c.querySelector(".deck-copy"); return t.scrollHeight > t.clientHeight + 1 || t.offsetWidth === c.clientWidth && t.offsetHeight > c.clientHeight * 0.72; })) { plain(); return; }
    var y = 0; items.forEach(function (e, i) { var s = getComputedStyle(e); at[i] = y; pins[i] = parseFloat(s.top); y += e.offsetHeight + parseFloat(s.marginBottom); });
    was = []; place();
  }
  function place() {
    frame = 0; if (!on) return; var top = deck.getBoundingClientRect().top, come = at.map(function (y, i) { return clamp(1 - (top + y - pins[i]) / (view - pins[i])); }), deep = 0, i, key, e;
    for (i = n - 1; i >= 0; i--) {
      e = 1 - come[i]; key = e.toFixed(4) + "|" + deep.toFixed(4);
      if (key !== was[i]) { was[i] = key; cards[i].style.transform = "perspective(1600px) scale(" + ((1 - e * 0.08) * (1 - deep * 0.035)).toFixed(4) + ") rotateX(" + (-e * 24).toFixed(2) + "deg)"; cards[i].style.setProperty("--dim", Math.min(0.5, deep * 0.22).toFixed(3)); cards[i].classList.toggle("is-under", i < n - 1 && come[i + 1] > 0.985); }
      deep += come[i] * come[i] * (3 - 2 * come[i]);
    }
  }
  function wake() { if (!frame) frame = requestAnimationFrame(place); }
  measure(); window.addEventListener("scroll", wake, { passive: true }); window.addEventListener("resize", measure); if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
})();
