/* =====================================================================
   PiVisen AI: buttons of the 3D town on the home page
   ---------------------------------------------------------------------
   The three sentences ("You just write it"), the status lines under them,
   and the six places. town.js draws the town and answers with events.
   ===================================================================== */
(function () {
  "use strict";
  var town = document.querySelector("[data-town]");
  if (!town) return;
  var all = function (q) { return Array.prototype.slice.call(town.querySelectorAll(q)); };
  var asks = all("[data-rule]"), places = all("[data-place]"), lines = all("[data-watching] p"), seen = town.querySelector("[data-seen]");
  var press = function (list, on) { list.forEach(function (b) { b.setAttribute("aria-pressed", String(b === on)); }); };
  var tell = function (name, detail) { town.dispatchEvent(new CustomEvent(name, { detail: detail })); };

  // step 0 watching, 1 someone is there, 2 checked again, 3 alert sent
  function show(step) {
    lines.forEach(function (p, i) {
      p.classList.toggle("is-done", i <= step && i < 3);
      p.classList.toggle("is-alert", i === 3 && step >= 3);
    });
  }
  asks.forEach(function (b) {
    b.addEventListener("click", function () {
      press(asks, b);
      seen.textContent = b.dataset.rule === "2" ? "Smoke at the wall" : "Someone is there";
      show(0);
      tell("town:play", { rule: Number(b.dataset.rule) });
    });
  });
  town.addEventListener("town:step", function (e) { show(e.detail.step); });

  // press a place to go there, press it again to see the whole town
  places.forEach(function (b) {
    b.addEventListener("click", function () {
      var back = b.getAttribute("aria-pressed") === "true";
      press(places, back ? null : b);
      tell("town:place", { place: back ? 0 : Number(b.dataset.place) });
    });
  });
})();
