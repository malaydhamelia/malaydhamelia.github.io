/* The calendar in the Schedule section of the about page: a month shaded by how busy each day is,
   with the hours free for a meeting. site.js puts it where a page or .md file has <div data-calendar></div>.
   The figures are in busy.json, which scripts/update-busy.mjs rewrites every hour. */
(function () {
  "use strict";

  var LEGEND = ["light", "full", "overloaded", "busiest"];   // the shades heat-1 to heat-4
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function button(text, label, run) {
    var b = el("button", "btn", text);
    b.type = "button";
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", run);
    return b;
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function key(y, m, d) { return y + "-" + pad(m + 1) + "-" + pad(d); }

  // today in India, where the calendar is kept
  function today() {
    var o = {};
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(new Date()).forEach(function (p) { o[p.type] = p.value; });
    return o.year + "-" + o.month + "-" + o.day;
  }

  function minutes(t) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); }
  function hours(slots) {
    return slots.reduce(function (n, s) { return n + minutes(s[1]) - minutes(s[0]); }, 0) / 60;
  }
  // ["14:00", "18:00"] -> "2\u20136 pm"
  function range(s) {
    function part(t) {
      var h = Number(t.slice(0, 2)), m = t.slice(3);
      return { text: (h % 12 || 12) + (m === "00" ? "" : ":" + m), half: h < 12 ? " am" : " pm" };
    }
    var a = part(s[0]), b = part(s[1]);
    return a.text + (a.half === b.half ? "" : a.half) + "\u2013" + b.text + b.half;
  }

  function build() {
    var now = today(), data = null, failed = false, selected = now;
    var y = Number(now.slice(0, 4)), m = Number(now.slice(5, 7)) - 1;

    var root = el("div", "schedule");
    var month = el("p", "calendar-month");
    month.setAttribute("aria-live", "polite");
    var controls = el("div", "calendar-controls");
    controls.setAttribute("role", "group");
    controls.setAttribute("aria-label", "Change month");
    controls.append(
      button("prev", "Previous month", function () { shift(-1); }),
      button("today", null, function () { y = Number(now.slice(0, 4)); m = Number(now.slice(5, 7)) - 1; selected = now; draw(); }),
      button("next", "Next month", function () { shift(1); })
    );
    var bar = el("div", "calendar-bar");
    bar.append(month, controls);

    var names = el("div", "calendar");
    names.setAttribute("aria-hidden", "true");
    WEEKDAYS.forEach(function (d) { names.appendChild(el("span", "weekday", d.slice(0, 3))); });
    var grid = el("div", "calendar");

    var legend = el("div", "legend");
    LEGEND.forEach(function (name, i) { legend.appendChild(el("span", "legend-key heat-" + (i + 1), name)); });
    var free = el("span", "legend-free");
    free.append(el("b", null, "4h"), " free for meetings (India time)");
    legend.appendChild(free);

    var detail = el("p", "calendar-detail");
    detail.setAttribute("aria-live", "polite");
    root.append(bar, names, grid, detail, legend);

    function slotsOn(k) { return (k > now && data && data.free && data.free[k]) || []; }

    function shift(n) {
      var t = new Date(Date.UTC(y, m + n, 1));
      y = t.getUTCFullYear(); m = t.getUTCMonth();
      selected = now.slice(0, 7) === key(y, m, 1).slice(0, 7) ? now : null;
      draw();
    }

    function draw() {
      month.replaceChildren(MONTHS[m] + " ", el("span", "text-dim", String(y)));
      grid.replaceChildren();
      grid.classList.toggle("busy", !data);
      var lead = new Date(Date.UTC(y, m, 1)).getUTCDay(), n = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(), i;
      for (i = 0; i < lead; i++) grid.appendChild(el("span", "day day--outside"));
      for (i = 1; i <= n; i++) {
        var k = key(y, m, i), known = data && k >= data.from && k <= data.to;
        var level = (known && data.heat && data.heat[k]) || 0, slots = slotsOn(k), h = hours(slots);
        var b = el("button", "day " + (known ? "heat-" + level : "day--off") + (k < now ? " day--past" : "") + (k === now ? " day--today" : ""));
        b.type = "button";
        b.dataset.day = k;
        b.setAttribute("aria-label", i + " " + MONTHS[m] + (k === now ? ", today" : "") +
          (known ? (level ? ", " + LEGEND[level - 1] : "") + (h ? ", " + h + " hours free for meetings" : "") : ""));
        b.appendChild(el("span", null, String(i)));
        if (h) {
          var box = el("span", "day-free");
          box.appendChild(el("b", null, h + "h"));
          slots.forEach(function (s) { box.appendChild(el("span", null, range(s))); });
          b.appendChild(box);
        }
        grid.appendChild(b);
      }
      select(selected);
    }

    function select(k) {
      selected = k;
      grid.querySelectorAll("[data-day]").forEach(function (b) {
        b.classList.toggle("day--selected", b.dataset.day === k);
        b.setAttribute("aria-pressed", String(b.dataset.day === k));
      });
      if (failed) detail.textContent = "Could not load the calendar.";
      else if (!data || !k) detail.textContent = "\u00a0";   // keeps its line, so nothing moves
      else {
        var d = new Date(k + "T00:00:00Z"), slots = slotsOn(k);
        detail.replaceChildren(el("b", null, WEEKDAYS[d.getUTCDay()] + " " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()]),
          k > now ? ": " + (slots.length ? "free " + slots.map(range).join(", ") : "no free hours") : "");
      }
    }

    grid.addEventListener("click", function (e) {
      var b = e.target.closest("[data-day]");
      if (b) select(b.dataset.day);
    });
    root.addEventListener("keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      e.preventDefault();
      shift(e.key === "ArrowLeft" ? -1 : 1);
    });

    draw();
    fetch("/busy.json", { cache: "no-cache" }).then(function (res) {
      if (!res.ok) throw new Error(res.status);
      return res.json();
    }).then(function (j) { data = j; }).catch(function () { failed = true; }).then(draw);
    return root;
  }

  var made = null;   // kept, so that drawing the text again does not reset the month
  window.SiteCalendar = function (place) {
    made = made || build();
    place.replaceChildren(made);
  };
})();
