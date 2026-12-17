/* Applies the visitor's saved font settings before the page paints.
   Loaded in the head of every page. The settings panel (about > colophon)
   is built by site.js and calls SitePrefs.write and SitePrefs.apply. */
(function () {
  "use strict";
  var KEY = "site-prefs";
  var root = document.documentElement;
  var linked = {};
  // a page shown inside another page (the landing preview) hides its way back home
  if (window.top !== window) root.classList.add("framed");

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || "null") || {}; } catch (e) { return {}; }
  }
  function write(p) {
    try {
      if (p) localStorage.setItem(KEY, JSON.stringify(p));
      else localStorage.removeItem(KEY);
    } catch (e) { /* storage blocked: the settings last for this visit only */ }
  }

  // only Google Fonts stylesheets are ever added; resolves when loaded or after 4 seconds
  function font(url) {
    if (!url || url.indexOf("https://fonts.googleapis.com/") !== 0) return Promise.resolve();
    if (linked[url]) return linked[url];
    linked[url] = new Promise(function (done) {
      var l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = url;
      l.onload = l.onerror = function () { done(); };
      document.head.appendChild(l);
      setTimeout(done, 4000);
    });
    return linked[url];
  }

  function apply(p) {
    function set(name, value) {
      if (value) root.style.setProperty(name, value);
      else root.style.removeProperty(name);
    }
    if (p.theme === "light") root.setAttribute("data-theme", "light");
    else root.removeAttribute("data-theme");
    set("--font", p.heading && p.heading.stack);
    set("--font-serif", p.reading && p.reading.stack);
    set("--text-read", p.size ? p.size + "pt" : "");
    set("--read-leading", p.leading ? String(p.leading) : "");
    Promise.all([font(p.heading && p.heading.url), font(p.reading && p.reading.url)]).then(function () {
      document.dispatchEvent(new Event("prefs-changed"));
    });
  }

  window.SitePrefs = { read: read, write: write, apply: apply };
  apply(read());
})();
