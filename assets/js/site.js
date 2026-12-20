/* Site behaviour. No build step: everything happens in the browser.
   - [data-chitur="f.json"]  rows of words and images drifting sideways; a click opens details from Markdown
   - [data-landing="f.md"]   landing text sized to fill its pane; a link shows its page in the preview
   - [data-tip="text"]       tooltip on any element (Markdown: {word|text})
   - [data-tabs]             tab links that show the matching [data-panel]
   - [data-include="f.md"]   renders one Markdown file inside an ordinary page
   - [data-courses="f.md"]   teaching table, a blurb per course
   - [data-bookmarks="f.md"] bookmarks table, a blurb per bookmark
   - [data-settings]         font and size settings, read from content/fonts.json
   - [data-about="a,b"]      random text from content/about/, plus a random link elsewhere
   - [data-projects]         project list, read from content/projects.json
   - [data-listing="slug"]   blog listing for one category, read from content/posts.json
   - [data-filter]           tag links that narrow a listing
   - [data-markdown="dir"]   renders dir/<?p=slug>.md  (needs marked.min.js first)
   Saved font settings are applied by prefs.js, which every page loads in its head. */
(function () {
  "use strict";

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function load(url) {
    return fetch(url, { cache: "no-cache" }).then(function (res) {
      if (!res.ok) throw new Error(url + " returned " + res.status);
      return res.text();
    });
  }

  function fail(target, err) {
    var msg = location.protocol === "file:"
      ? "Browsers block loading files from disk. Run serve.ps1 and open http://localhost:8000/"
      : "Could not load this page: " + err.message;
    target.replaceChildren(el("p", "empty", msg));
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // any item except the one showing now
  function another(items, current) {
    var pool = items.filter(function (x) { return x !== current; });
    if (!pool.length) pool = items;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /* ---------- tooltips ---------- */
  function tooltips() {
    var tip = el("div", "tooltip");
    tip.id = "tooltip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    document.body.appendChild(tip);
    var target = null;

    function place() {
      if (!target) return;
      var r = target.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, m = 8;
      var left = Math.max(m, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - m));
      var top = r.top - h - 8;
      if (top < m) top = r.bottom + 8;   // no room above
      tip.style.left = left + "px";
      tip.style.top = top + "px";
    }
    function show(t) {
      if (target) target.removeAttribute("aria-describedby");
      target = t;
      tip.textContent = t.getAttribute("data-tip");
      tip.hidden = false;
      t.setAttribute("aria-describedby", "tooltip");
      place();
    }
    function hide() {
      if (target) target.removeAttribute("aria-describedby");
      target = null;
      tip.hidden = true;
    }

    document.addEventListener("mouseover", function (e) {
      var t = e.target.closest && e.target.closest("[data-tip]");
      if (t) show(t); else if (target) hide();
    });
    document.addEventListener("focusin", function (e) {
      var t = e.target.closest && e.target.closest("[data-tip]");
      if (t) show(t);
    });
    document.addEventListener("focusout", hide);
    // touch screens: a tap shows it, a tap elsewhere hides it
    document.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-tip]");
      if (t) show(t); else hide();
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") hide(); });
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", hide);
  }

  // make tooltip words reachable by keyboard
  function enhance(root) {
    root.querySelectorAll("[data-tip]").forEach(function (n) {
      if (!n.hasAttribute("tabindex")) n.setAttribute("tabindex", "0");
    });
  }

  /* ---------- markdown ---------- */
  // {word|explanation} -> a tooltip
  var tipExtension = {
    name: "tip",
    level: "inline",
    start: function (s) { var i = s.indexOf("{"); return i < 0 ? undefined : i; },
    tokenizer: function (s) {
      var m = /^\{([^{}|]+)\|([^{}]+)\}/.exec(s);
      if (m) return { type: "tip", raw: m[0], word: m[1].trim(), tip: m[2].trim() };
    },
    renderer: function (token) {
      return '<span class="tip" tabindex="0" data-tip="' + escapeHtml(token.tip) + '">' + escapeHtml(token.word) + "</span>";
    }
  };

  // plain Markdown, with tooltips
  function parseMarkdown(src) {
    return new marked.Marked({ gfm: true }).use({ extensions: [tipExtension] }).parse(src);
  }

  // "key: value" lines between two --- lines at the top of the file
  function frontMatter(src) {
    var meta = {};
    var m = src.match(/^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/);
    if (!m) return { meta: meta, body: src };
    m[1].split(/\r?\n/).forEach(function (line) {
      var i = line.indexOf(":");
      if (i > 0) meta[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
    });
    return { meta: meta, body: src.slice(m[0].length) };
  }

  // Pull "[^id]: note text" definitions out of the text (but not out of code fences).
  // Indented lines directly below a definition belong to it.
  function takeNotes(src) {
    var notes = {}, out = [], fence = null, open = null;
    src.split(/\r?\n/).forEach(function (line) {
      var f = line.match(/^\s*(`{3,}|~{3,})/);
      if (fence) {
        if (f && f[1][0] === fence[0] && f[1].length >= fence.length) fence = null;
        out.push(line);
        return;
      }
      if (open && /^(\s{2,}|\t)\S/.test(line)) { notes[open] += " " + line.trim(); return; }
      open = null;
      var d = line.match(/^\[\^([^\]\s]+)\]:\s*(.*)$/);
      if (d) { open = d[1]; notes[open] = d[2]; return; }
      if (f) fence = f[1];
      out.push(line);
    });
    return { notes: notes, body: out.join("\n") };
  }

  // [^id]  -> numbered note      [^~id] -> unnumbered note
  // Each note is written twice: in the margin (wide) and in a list at the end (narrow).
  function render(src, prefix) {
    var parts = takeNotes(src);
    var md = new marked.Marked({ gfm: true });
    var used = [], number = 0, inNote = false;
    md.use({
      extensions: [tipExtension, {
        name: "note",
        level: "inline",
        start: function (s) { var i = s.indexOf("[^"); return i < 0 ? undefined : i; },
        tokenizer: function (s) {
          if (inNote) return;
          var m = /^\[\^([^\]\s]+)\]/.exec(s);
          if (m && Object.prototype.hasOwnProperty.call(parts.notes, m[1])) {
            return { type: "note", raw: m[0], id: m[1] };
          }
        },
        renderer: function (token) {
          var plain = token.id.charAt(0) === "~";
          var label = plain ? "*" : String(++number);
          var k = (prefix || "") + (used.length + 1);
          inNote = true;
          var html = md.parseInline(parts.notes[token.id]);
          inNote = false;
          used.push({ k: k, label: label, html: html });

          var ref = '<a class="note-ref' + (plain ? " note-ref--star" : "") + '" id="ref-' + k +
            '" href="#end-' + k + '" data-note="' + k + '" aria-label="Note ' + (plain ? "" : label) + '">' + label + "</a>";
          var back = plain ? "" : '<a class="note-back" href="#ref-' + k + '" data-back="' + k + '">' + label + ".</a>";
          return ref + '<span class="' + (plain ? "marginnote" : "sidenote") + ' has-endnote" id="side-' + k + '">' + back + html + "</span>";
        }
      }]
    });

    var out = md.parse(parts.body);
    if (used.length) {
      out += '<section class="endnotes"><h2>notes</h2><ul>' + used.map(function (n) {
        return '<li id="end-' + n.k + '"><a class="note-back" href="#ref-' + n.k + '" data-back="' + n.k +
          '" aria-label="Back to the text">' + n.label + (n.label === "*" ? "" : ".") + "</a>" + n.html + "</li>";
      }).join("") + "</ul></section>";
    }
    return out;
  }

  function highlight(node) {
    document.querySelectorAll(".is-highlighted").forEach(function (n) { n.classList.remove("is-highlighted"); });
    node.classList.add("is-highlighted");
    setTimeout(function () { node.classList.remove("is-highlighted"); }, 2500);
  }

  function noteLinks(target) {
    var narrow = window.matchMedia("(max-width: 900px)");
    var from = {};   // where the reader was when they opened each note

    target.addEventListener("click", function (e) {
      var ref = e.target.closest("[data-note]");
      var back = e.target.closest("[data-back]");
      if (!ref && !back) return;
      e.preventDefault();

      if (ref) {
        var k = ref.dataset.note;
        from[k] = { y: window.scrollY, width: window.innerWidth };
        var note = document.getElementById((narrow.matches ? "end-" : "side-") + k);
        note.scrollIntoView({ block: narrow.matches ? "start" : "nearest" });
        highlight(note);
      } else {
        var id = back.dataset.back;
        var saved = from[id];
        var anchor = document.getElementById("ref-" + id);
        // the saved position is only good if the layout has not changed since
        if (saved && saved.width === window.innerWidth) window.scrollTo(0, saved.y);
        else (anchor.offsetParent ? anchor : anchor.parentNode).scrollIntoView({ block: "center" });
        delete from[id];
        highlight(anchor);
      }
    });
  }

  // image paths in a .md file are relative to that file
  function fixImages(target, url) {
    var base = new URL(url, location.href);
    target.querySelectorAll("img[src]").forEach(function (img) {
      img.src = new URL(img.getAttribute("src"), base).href;
    });
  }

  function markdownPage(target) {
    var dir = target.getAttribute("data-markdown");
    var slug = new URLSearchParams(location.search).get("p") || "";
    if (!/^[\w-]+$/.test(slug)) {
      fail(target, new Error("add ?p=file-name to the address (letters, numbers, - and _ only)"));
      return;
    }
    var url = dir + "/" + slug + ".md";

    // an unpublished project stays hidden even from someone who has its address
    var allowed = dir !== "content/projects" ? Promise.resolve() :
      load("content/projects.json").then(function (text) {
        if (JSON.parse(text).some(function (p) { return p.slug === slug && !published(p); })) {
          throw new Error("this project is not published");
        }
      });

    allowed.then(function () { return load(url); }).then(function (src) {
      var doc = frontMatter(src);
      var meta = doc.meta;
      target.innerHTML = render(doc.body);
      noteLinks(target);
      enhance(target);
      fixImages(target, url);

      if (meta.title) document.title = meta.title;
      document.querySelectorAll("[data-meta]").forEach(function (n) {
        var value = meta[n.getAttribute("data-meta")];
        if (value) n.textContent = value;
        n.hidden = !value;
      });

      var tags = document.querySelector("[data-tags]");
      if (tags && meta.tags) {
        meta.tags.split(",").forEach(function (t) { tags.appendChild(el("span", "tag", t.trim())); });
      }

      // project pages: every front-matter key listed in data-spec becomes a cell
      var spec = document.querySelector("[data-spec]");
      if (spec) {
        spec.getAttribute("data-spec").split(",").forEach(function (key) {
          if (!meta[key]) return;
          var cell = el("div");
          cell.append(el("dt", null, key), el("dd", null, meta[key]));
          spec.appendChild(cell);
        });
      }

      var hero = document.querySelector("[data-hero]");
      if (hero && meta.hero) {
        hero.src = new URL(meta.hero, new URL(url, location.href)).href;
        hero.hidden = false;
      }
    }).catch(function (err) { fail(target, err); });
  }

  /* ---------- markdown blocks inside an ordinary page ---------- */
  function include(target, i) {
    var url = target.getAttribute("data-include");
    load(url).then(function (src) {
      target.innerHTML = render(frontMatter(src).body, "b" + i + "-");
      noteLinks(target);
      enhance(target);
      fixImages(target, url);
    }).catch(function (err) { fail(target, err); });
  }

  /* ---------- tables with a blurb ---------- */
  // rows: { lead, label, title, sub, body }. The blurb opens to the right of the table,
  // or under the tapped row on narrow screens.
  var detailCount = 0;
  function detailTable(root, headers, rows, hint) {
    var table = el("table", "detail-table");
    var head = table.createTHead().insertRow();
    headers.forEach(function (h) { head.appendChild(el("th", null, h)); });
    var tbody = table.createTBody();
    var panel = el("div", "detail-blurb");
    panel.id = "detail-blurb-" + (++detailCount);
    panel.setAttribute("aria-live", "polite");
    var narrow = window.matchMedia("(max-width: 700px)");
    var open = null;   // the button of the row being shown

    function place() {
      var old = tbody.querySelector(".detail-row");
      if (old) old.remove();
      if (narrow.matches && open) {
        var tr = el("tr", "detail-row");
        var td = el("td");
        td.colSpan = headers.length;
        td.appendChild(panel);
        tr.appendChild(td);
        open.closest("tr").after(tr);
        panel.hidden = false;
      } else {
        root.appendChild(panel);
        panel.hidden = narrow.matches;
      }
    }

    rows.forEach(function (r) {
      var tr = tbody.insertRow();
      var button = el("button", "detail-name", r.label);
      button.type = "button";
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", panel.id);
      var cell = el("td");
      cell.appendChild(button);
      if (r.lead != null) tr.appendChild(el("td", "detail-lead", r.lead));
      tr.appendChild(cell);

      button.addEventListener("click", function () {
        var closing = open === button;
        if (open) open.setAttribute("aria-expanded", "false");
        open = closing ? null : button;
        if (closing) {
          panel.replaceChildren(el("p", "text-dim", hint));
        } else {
          button.setAttribute("aria-expanded", "true");
          var body = el("div");
          body.innerHTML = parseMarkdown(r.body.join("\n"));
          enhance(body);
          panel.replaceChildren(el("h3", null, r.title), el("p", "detail-when", r.sub), body);
        }
        place();
      });
    });

    panel.appendChild(el("p", "text-dim", hint));
    root.replaceChildren(table);
    place();
    narrow.addEventListener("change", place);
  }

  // "## semester", "### course title", then the blurb
  function courses(root) {
    load(root.getAttribute("data-courses")).then(function (src) {
      var rows = [], semester = "", course = null;
      src.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/).forEach(function (line) {
        var s = line.match(/^##\s+(.*)$/), c = line.match(/^###\s+(.*)$/);
        if (c) {
          course = { lead: semester, label: c[1].trim(), title: c[1].trim(), sub: semester, body: [] };
          rows.push(course);
        } else if (s) { semester = s[1].trim(); course = null; }
        else if (course) course.body.push(line);
      });
      detailTable(root, ["semester", "course"], rows, "Select a course.");
    }).catch(function (err) { fail(root, err); });
  }

  // "### who | what | when | where", then the blurb
  function bookmarks(root) {
    load(root.getAttribute("data-bookmarks")).then(function (src) {
      var rows = [], current = null;
      src.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/).forEach(function (line) {
        var h = line.match(/^###\s+(.*)$/);
        if (h) {
          var p = h[1].split("|").map(function (s) { return s.trim(); });
          var who = p[0] || "", what = p[1] || "", when = p[2] || "", where = p[3] || "";
          current = {
            label: [who, what, when, where].filter(Boolean).join(" · "),
            title: what || who,
            sub: [who && what ? "who: " + who : "", when && "when: " + when, where && "where: " + where].filter(Boolean).join(" · "),
            body: []
          };
          rows.push(current);
        } else if (current) current.body.push(line);
      });
      detailTable(root, ["link"], rows, "Select a bookmark.");
    }).catch(function (err) { fail(root, err); });
  }

  /* ---------- font settings ---------- */
  function settings(root) {
    var prefs = window.SitePrefs;
    if (!prefs) return;
    load("content/fonts.json").then(function (text) {
      var cfg = JSON.parse(text);
      var saved = prefs.read();

      function byName(list, name) { return list.filter(function (f) { return f.name === name; })[0] || list[0]; }
      function option(f) { var o = el("option", null, f.name); o.value = f.name; return o; }
      function field(label, control, extra) {
        var cell = el("div", "cell");
        var l = el("label", null, label);
        l.appendChild(control);
        cell.appendChild(l);
        if (extra) cell.appendChild(extra);
        return cell;
      }

      var preset = el("select"), heading = el("select"), reading = el("select");
      cfg.presets.forEach(function (p) { preset.appendChild(option(p)); });
      cfg.heading.forEach(function (f) { heading.appendChild(option(f)); });
      cfg.reading.forEach(function (f) { reading.appendChild(option(f)); });
      var size = el("input"), sizeOut = el("output");
      var leading = el("input"), leadingOut = el("output");
      [[size, cfg.size], [leading, cfg.leading]].forEach(function (pair) {
        pair[0].type = "range";
        pair[0].min = pair[1].min; pair[0].max = pair[1].max; pair[0].step = pair[1].step;
      });
      var reset = el("button", "btn", "reset to default");
      reset.type = "button";

      function show(state) {
        preset.value = state.preset || "";
        heading.value = state.heading; reading.value = state.reading;
        size.value = state.size; sizeOut.textContent = state.size + " pt";
        leading.value = state.leading; leadingOut.textContent = String(state.leading);
      }
      function url(f) {
        return f.google ? "https://fonts.googleapis.com/css2?family=" + f.google + "&display=swap" : "";
      }
      function commit(state, custom) {
        var h = byName(cfg.heading, state.heading), r = byName(cfg.reading, state.reading);
        show({ preset: custom ? "" : state.preset, heading: h.name, reading: r.name, size: state.size, leading: state.leading });
        var p = {
          preset: custom ? "" : state.preset,
          heading: { name: h.name, stack: h.stack, url: url(h) },
          reading: { name: r.name, stack: r.stack, url: url(r) },
          size: Number(state.size), leading: Number(state.leading)
        };
        prefs.write(p);
        prefs.apply(p);
      }
      function current() {
        return { heading: heading.value, reading: reading.value, size: size.value, leading: leading.value };
      }

      var first = cfg.presets[0];
      show(saved.heading ? {
        preset: saved.preset, heading: saved.heading.name, reading: saved.reading.name, size: saved.size, leading: saved.leading
      } : { preset: first.name, heading: first.heading, reading: first.reading, size: first.size, leading: first.leading });

      preset.addEventListener("change", function () {
        var p = byName(cfg.presets, preset.value);
        commit({ preset: p.name, heading: p.heading, reading: p.reading, size: p.size, leading: p.leading }, false);
      });
      [heading, reading, size, leading].forEach(function (c) {
        c.addEventListener("input", function () { commit(current(), true); });
      });
      reset.addEventListener("click", function () {
        prefs.write(null);
        prefs.apply({});
        show({ preset: first.name, heading: first.heading, reading: first.reading, size: first.size, leading: first.leading });
      });

      root.replaceChildren(
        field("preset", preset),
        field("headings and interface", heading),
        field("reading text", reading),
        field("reading size", size, sizeOut),
        field("line spacing", leading, leadingOut),
        (function () { var c = el("div", "cell"); c.appendChild(reset); return c; })()
      );
    }).catch(function (err) { fail(root, err); });
  }

  /* ---------- project list ---------- */
  // "published": false in content/projects.json hides a project
  function published(p) { return p.published !== false; }

  function projects(list) {
    load("content/projects.json").then(function (text) {
      var items = JSON.parse(text).filter(published)
        .sort(function (a, b) { return String(b.year).localeCompare(String(a.year)); });
      if (!items.length) {
        list.replaceChildren(el("li", "empty", "Nothing here yet."));
        return;
      }
      list.replaceChildren.apply(list, items.map(function (p) {
        var li = el("li", "entry");
        var a = el("a");
        a.href = "project.html?p=" + encodeURIComponent(p.slug);
        var body = el("span", "entry-body");
        body.appendChild(el("span", "entry-title", p.title));
        if (p.summary) body.appendChild(el("span", "entry-summary", p.summary));
        a.append(el("span", "entry-date", p.year), body);
        li.appendChild(a);
        return li;
      }));
    }).catch(function (err) { fail(list, err); });
  }

  /* ---------- tabs ---------- */
  // <nav data-tabs><a href="#name">  shows the [data-panel="name"] section
  function tabs(nav) {
    var links = Array.prototype.slice.call(nav.querySelectorAll("a"));
    function show() {
      var wanted = links.filter(function (a) { return a.hash === location.hash; })[0] || links[0];
      links.forEach(function (a) {
        var on = a === wanted;
        if (on) a.setAttribute("aria-current", "true");
        else a.removeAttribute("aria-current");
        document.querySelector('[data-panel="' + a.hash.slice(1) + '"]').hidden = !on;
      });
    }
    window.addEventListener("hashchange", show);
    show();
  }

  /* ---------- about: a random text and a random place to go ---------- */
  function about(box) {
    var names = box.getAttribute("data-about").split(",");
    var button = document.querySelector("[data-know-more]");
    var card = document.querySelector("[data-elsewhere]");
    var name = null, place = null, groups = [];

    function text() {
      name = another(names, name);
      var wanted = name;
      load("content/about/" + wanted + ".md").then(function (src) {
        if (wanted !== name) return;   // a newer click has taken over
        box.innerHTML = parseMarkdown(src);
        enhance(box);
      }).catch(function (err) { fail(box, err); });
    }

    // pick the kind first, then the item, so one long list cannot crowd out the rest
    function elsewhere() {
      var all = [].concat.apply([], groups);
      if (!card || !all.length) return;
      var group = another(groups, groups.filter(function (g) { return g.indexOf(place) >= 0; })[0]);
      place = another(group, place);
      card.href = place.href;
      card.replaceChildren(el("span", "elsewhere-kind", "elsewhere: " + place.kind), el("span", "elsewhere-title", place.title));
      card.hidden = false;
    }

    function list(url, keep, make) {
      return load(url).then(function (t) { return JSON.parse(t).filter(keep).map(make); })
        .catch(function () { return []; });
    }

    Promise.all([
      list("content/projects.json", published, function (p) {
        return { kind: "project", title: p.title, href: "project.html?p=" + encodeURIComponent(p.slug) };
      }),
      list("content/posts.json", function (p) { return p.category === "readings"; }, function (p) {
        return { kind: "reading", title: p.title, href: "post.html?p=" + encodeURIComponent(p.slug) };
      })
    ]).then(function (found) {
      found.push(["teaching", "research group", "publications"].map(function (t) {
        return { kind: "work", title: t, href: "work.html#" + t.replace(/ /g, "-") };
      }));
      groups = found.filter(function (g) { return g.length; });
      elsewhere();
    });

    button.addEventListener("click", function () { text(); elsewhere(); });
    text();
  }

  /* ---------- listing ---------- */
  // With a [data-filter] nav on the page, #tag in the address narrows the list.
  function listing(list) {
    var category = list.getAttribute("data-listing");
    var filter = document.querySelector("[data-filter]");

    function entry(p) {
      var li = el("li", "entry");
      var a = el("a");
      a.href = "post.html?p=" + encodeURIComponent(p.slug);
      var date = el("time", "entry-date", p.date);
      date.dateTime = p.date;
      var body = el("span", "entry-body");
      body.appendChild(el("span", "entry-title", p.title));
      if (p.summary) body.appendChild(el("span", "entry-summary", p.summary));
      if (p.tags && p.tags.length) {
        var tags = el("span", "tags");
        p.tags.forEach(function (t) { tags.appendChild(el("span", "tag", t)); });
        body.appendChild(tags);
      }
      a.append(date, body);
      li.appendChild(a);
      return li;
    }

    load("content/posts.json").then(function (text) {
      var posts = JSON.parse(text)
        .filter(function (p) { return p.category === category; })
        .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });

      function draw() {
        var tag = filter ? decodeURIComponent(location.hash.slice(1)) : "";
        var shown = posts.filter(function (p) { return !tag || (p.tags || []).indexOf(tag) >= 0; });
        if (filter) {
          filter.querySelectorAll("a").forEach(function (a) {
            if (a.hash === "#" + tag) a.setAttribute("aria-current", "true");
            else a.removeAttribute("aria-current");
          });
        }
        if (!shown.length) list.replaceChildren(el("li", "empty", "Nothing here yet."));
        else list.replaceChildren.apply(list, shown.map(entry));
      }

      if (filter) {
        window.addEventListener("hashchange", draw);
        // clicking the active tag again clears the filter
        filter.addEventListener("click", function (e) {
          var a = e.target.closest("a");
          if (!a || a.hash !== location.hash) return;
          e.preventDefault();
          history.pushState(null, "", location.pathname + location.search);
          draw();
        });
        window.addEventListener("popstate", draw);
      }
      draw();
    }).catch(function (err) { fail(list, err); });
  }

  /* ---------- landing page ---------- */
  // The text fills its pane, whatever its length. A click on one of its links shows that page in the preview pane.
  function landing(root) {
    var pane = root.querySelector(".landing-text");
    var copy = root.querySelector(".landing-copy");
    var frame = root.querySelector(".preview-frame");
    var bar = root.querySelector(".preview-bar");
    var note = root.querySelector(".preview-note");
    var title = root.querySelector(".preview-title");
    var open = root.querySelector(".preview-open");
    var close = root.querySelector(".preview-close");
    var preview = root.querySelector(".landing-preview");
    var current = null, queued = false;
    var foot = el("p", "landing-note");   // a last paragraph starting with * is set small at the bottom, outside the fitted text
    pane.appendChild(foot);

    // The largest font size at which the whole text fits inside the pane. A bigger size can fit when
    // it wraps into fewer lines, so search downward from the top instead of halving.
    function fit() {
      var s = getComputedStyle(pane);
      var w = pane.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      var h = pane.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom);
      if (!foot.hidden) h -= foot.offsetHeight;   // its top margin is auto, so only its own height counts
      if (w <= 0 || h <= 0) return;
      function fits(px) {
        copy.style.fontSize = px + "px";
        return copy.scrollHeight <= h && copy.scrollWidth <= w + 1;
      }
      var min = 11, step = 0.97, px = h;
      while (px > min && !fits(px)) px *= step;
      if (px <= min) {
        px = min;
        if (!fits(px)) return;   // a great deal of text: stay small and let the pane scroll
      }
      for (var up = px * 1.005; up < px / step; up *= 1.005) if (fits(up)) px = up;
      copy.style.fontSize = px + "px";
    }
    function refit() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; fit(); });
    }

    function show(a) {
      if (current) current.removeAttribute("aria-current");
      current = a;
      a.setAttribute("aria-current", "page");
      var label = a.textContent.trim();
      title.textContent = label;
      open.href = a.href;
      frame.title = "Preview: " + label;
      note.hidden = a.origin === location.origin;   // other sites may refuse to be shown here
      bar.hidden = false;
      preview.classList.add("is-open");
      frame.hidden = false;
      frame.src = a.href;
      history.replaceState(null, "", "#" + encodeURIComponent(a.getAttribute("href")));
    }
    function hide() {
      if (current) current.removeAttribute("aria-current");
      current = null;
      frame.hidden = true;
      frame.src = "about:blank";
      bar.hidden = true;
      note.hidden = true;
      preview.classList.remove("is-open");
      history.replaceState(null, "", location.pathname + location.search);
    }

    copy.addEventListener("click", function (e) {
      var a = e.target.closest("a[href]");
      if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!/^https?:$/.test(a.protocol) || a.getAttribute("href").charAt(0) === "#") return;
      e.preventDefault();
      show(a);
    });
    close.addEventListener("click", hide);

    var url = root.getAttribute("data-landing");
    var wordsUrl = root.getAttribute("data-words");
    // {{word}} in the text becomes one phrase picked at random from the words file, once per page load
    function pickWord(from) {
      if (!from) return Promise.resolve("");
      return load(from).then(function (text) {
        var words = JSON.parse(text);
        return words.length ? String(words[Math.floor(Math.random() * words.length)]) : "";
      }).catch(function () { return ""; });
    }
    // {{symbol}} works the same way, from the symbols file. Each entry is {char, name, use, history}; the symbol
    // shows those as a tooltip. A plain string works too, just without the tooltip.
    function pickSymbol() {
      var from = root.getAttribute("data-symbols");
      if (!from) return Promise.resolve(null);
      return load(from).then(function (text) {
        var list = JSON.parse(text);
        var one = list.length ? list[Math.floor(Math.random() * list.length)] : null;
        return typeof one === "string" ? { char: one } : one;
      }).catch(function () { return null; });
    }
    var tip = null;
    function tipFor(span, s) {
      if (!tip) {
        tip = el("div", "symbol-tip");
        tip.setAttribute("role", "tooltip");
        tip.hidden = true;
        document.body.appendChild(tip);
        document.addEventListener("click", function (e) { if (!e.target.closest(".symbol")) tip.hidden = true; });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape") tip.hidden = true; });
        window.addEventListener("scroll", function () { tip.hidden = true; }, true);
        window.addEventListener("resize", function () { tip.hidden = true; });
      }
      function row(label, text) {
        if (!text) return;
        var p = el("p", "symbol-tip-row");
        p.appendChild(el("b", "", label + " "));
        p.appendChild(document.createTextNode(text));
        tip.appendChild(p);
      }
      function open() {
        tip.textContent = "";
        tip.appendChild(el("p", "symbol-tip-name", s.name));
        row("Use.", s.use);
        row("History.", s.history);
        tip.hidden = false;
        var r = span.getBoundingClientRect(), t = tip.getBoundingClientRect(), m = 8;
        var left = Math.max(m, Math.min(r.left, innerWidth - t.width - m));
        var top = r.bottom + m + t.height > innerHeight && r.top - m - t.height > 0 ? r.top - m - t.height : r.bottom + m;
        tip.style.left = left + "px";
        tip.style.top = Math.max(m, top) + "px";
        span.setAttribute("aria-describedby", "symbol-tip");
      }
      tip.id = "symbol-tip";
      function close() { tip.hidden = true; }
      span.addEventListener("mouseenter", open);
      span.addEventListener("mouseleave", close);
      span.addEventListener("focus", open);
      span.addEventListener("blur", close);
      span.addEventListener("click", function () { tip.hidden ? open() : close(); });   // a tap, where there is no hover
    }
    Promise.all([load(url), pickWord(wordsUrl), pickSymbol()]).then(function (got) {
      var sym = got[2];
      var src = got[0].split("{{word}}").join(got[1] || "…").split("{{symbol}}").join("@@symbol@@");
      copy.innerHTML = parseMarkdown(src);
      copy.innerHTML = copy.innerHTML.split("@@symbol@@").join(sym && sym.name ? '<span class="symbol" tabindex="0"></span>' : escapeHtml(sym ? sym.char : ""));
      var mark = copy.querySelector(".symbol");
      if (mark) { mark.textContent = sym.char; tipFor(mark, sym); }
      var last = copy.lastElementChild;
      foot.hidden = !(last && last.tagName === "P" && /^\*\S/.test(last.textContent));
      if (!foot.hidden) foot.innerHTML = last.innerHTML, last.remove();
      enhance(copy);
      fixImages(copy, url);
      // every different link gets its own colour from the site palette
      var tones = ["--tone-1", "--tone-2", "--tone-3", "--tone-4", "--tone-5"], seen = {}, n = 0;
      copy.querySelectorAll("a[href]").forEach(function (a) {
        var key = a.getAttribute("href");
        if (!(key in seen)) seen[key] = n++;
        a.style.setProperty("--accent", "var(" + tones[seen[key] % tones.length] + ")");
      });
      // the symbol wears the colour of the first link, the "I"
      var first = copy.querySelector("a[href]");
      if (mark && first) mark.style.color = first.style.getPropertyValue("--accent");
      refit();
      // an address such as index.html#about.html opens that link's preview
      var want = decodeURIComponent(location.hash.slice(1));
      if (want) {
        var links = copy.querySelectorAll("a[href]");
        for (var i = 0; i < links.length; i++) {
          if (links[i].getAttribute("href") === want) { show(links[i]); break; }
        }
      }
    }).catch(function (err) { fail(copy, err); refit(); });

    if (window.ResizeObserver) new ResizeObserver(refit).observe(pane);
    else window.addEventListener("resize", refit);
    if (document.fonts) {
      document.fonts.ready.then(refit);
      document.fonts.addEventListener("loadingdone", refit);
    }
  }
  /* ---------- chitur-pitur ---------- */
  // Words and images packed over the whole screen, overlapping like graffiti. A click opens the Markdown written for that item.
  function chitur(root) {
    var rowsBox = root.querySelector(".chitur-rows");
    var dialog = document.querySelector(".chitur-dialog");
    var card = dialog.querySelector(".chitur-card");
    var subject = dialog.querySelector(".chitur-subject");
    var details = dialog.querySelector(".chitur-details");
    var closeButton = dialog.querySelector(".chitur-close");
    var dir = root.getAttribute("data-details");   // folder of the Markdown files
    var items = [], byId = {}, width = 0, height = 0, shown = null, trigger = null, closing = 0;

    // every phrase has its own grey, and its own weight (semi-bold to bold) and width, a little apart from its
    // neighbours; fixed per item, so each copy of it in the rows looks the same
    var TONES = ["--gray-1", "--gray-2", "--gray-3", "--gray-4", "--gray-5", "--gray-6"];   // greys only; neighbours in the list differ most
    var LIGHT = { "--gray-2": true, "--gray-4": true, "--gray-6": true };   // lighter than mid grey: no outline; only the dark greys, near the black ground, keep the white stroke
    function look(node, item) {
      var tone = TONES[item.n % TONES.length];
      node.style.setProperty("--tone", "var(" + tone + ")");
      if (LIGHT[tone]) node.style.setProperty("--stroke", "0");   // white stroke only on a grey near the black ground
      node.style.fontWeight = item.weight;
      node.style.fontStretch = item.width + "%";
    }

    function itemNode(item, hidden) {
      var b = el("button", "chitur-item chitur-" + item.type);
      b.type = "button";
      b.dataset.id = item.id;
      if (item.type === "image") {
        var img = el("img");
        img.src = item.src;
        img.alt = "";
        img.draggable = false;
        b.appendChild(img);
        b.setAttribute("aria-label", item.alt || item.id);
      } else {
        b.textContent = item.text;
        look(b, item);
      }
      if (hidden) { b.tabIndex = -1; b.setAttribute("aria-hidden", "true"); }
      return b;
    }

    // The arrangement is searched for once, and remembered in this browser (the seed of the winning try, per
    // screen shape). It is searched for again only when a page is added or removed, so a visit costs one cut, not thousands.
    var STORE = "chitur-layout";
    function listHash() {
      var h = 0, s = items.map(function (i) { return i.id; }).join("|");
      for (var c = 0; c < s.length; c++) h = (h * 31 + s.charCodeAt(c)) >>> 0;
      return String(h);
    }
    function remembered(shape) {
      try { var o = JSON.parse(localStorage.getItem(STORE)); return o && o.list === listHash() && typeof o[shape] === "number" ? o[shape] : null; }
      catch (e) { return null; }
    }
    function remember(shape, ts) {
      try {
        var o = JSON.parse(localStorage.getItem(STORE));
        if (!o || o.list !== listHash()) o = { list: listHash() };
        o[shape] = ts;
        localStorage.setItem(STORE, JSON.stringify(o));
      } catch (e) { /* private mode: it is searched again next time */ }
    }

    // A small repeatable random generator.
    function prng(seed) {
      return function () {
        seed = (seed + 0x6D2B79F5) | 0;
        var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    // Tile the screen below the ribbon with the items, each exactly once and none over another. That area is cut into one
    // rectangle per item (the bigger an item's size factor, the bigger its rectangle), the cut being chosen,
    // out of a few thousand random tries, so that each item fits its rectangle as fully as it can. A word is
    // then set as large as its rectangle allows, a picture as large as fits.
    function build() {
      var vw = window.innerWidth, vh = window.innerHeight;
      width = vw; height = vh;
      rowsBox.replaceChildren();
      var BORDER = 5;   // the white border of a picture, in pixels (0.32rem - 0.4pt)
      // natural shape of each item: a word is measured at 100px, a picture from its file
      var shape = items.map(function (item) {
        var node = itemNode(item, false);
        if (item.type === "image") {
          var img = node.querySelector("img");
          return { item: item, aspect: (img.naturalWidth || 4) / (img.naturalHeight || 3) };
        }
        node.style.fontSize = "100px";
        rowsBox.appendChild(node);
        var s = { item: item, w: node.offsetWidth, h: node.offsetHeight * 0.7 };   // letters fill ~70% of the line's height
        node.remove();
        return s;
      });

      // how well does this item fill a rectangle W by H? (the area it covers)
      function covered(s, W, H) {
        if (s.item.type === "image") {
          var ih = Math.max(1, Math.min(H - 2 * BORDER, (W - 2 * BORDER) / s.aspect));
          return ih * ih * s.aspect;
        }
        var k = Math.min(W / s.w, H / s.h);
        return k * k * s.w * s.h;
      }
      function cut(list, x, y, W, H, rnd, out) {
        if (list.length === 1) { out.push({ s: list[0], x: x, y: y, W: W, H: H }); return; }
        var sum = list.reduce(function (n, s) { return n + s.item.size * s.item.size; }, 0), run = 0, at = 1;
        var target = sum * (0.25 + rnd() * 0.5);
        for (var i = 0; i < list.length - 1; i++) { run += list[i].item.size * list[i].item.size; at = i + 1; if (run >= target) break; }
        var first = list.slice(0, at), rest = list.slice(at);
        var share = first.reduce(function (n, s) { return n + s.item.size * s.item.size; }, 0) / sum;
        var across = W / H * (0.7 + rnd() * 0.6) > 1;           // cut the longer side, usually
        if (across) { cut(first, x, y, W * share, H, rnd, out); cut(rest, x + W * share, y, W * (1 - share), H, rnd, out); }
        else { cut(first, x, y, W, H * share, rnd, out); cut(rest, x, y + H * share, W, H * (1 - share), rnd, out); }
      }
      var ribbon = root.querySelector(".chitur-intro");
      var top = ribbon ? Math.ceil(ribbon.getBoundingClientRect().bottom) : 0;   // the items start below the ribbon
      // one try: shuffle the items and cut the area, all from one seed
      function attempt(ts) {
        var rnd = prng(ts), list = shape.slice(), out = [];
        for (var q = list.length - 1; q > 0; q--) { var z = Math.floor(rnd() * (q + 1)), tmp = list[q]; list[q] = list[z]; list[z] = tmp; }
        cut(list, 0, top, vw, vh - top, rnd, out);
        return out;
      }
      var orient = vw >= vh ? "l" : "p", best = null, ts = remembered(orient);
      if (ts !== null) best = attempt(ts);
      else {
        var bestScore = -1, start = Math.floor(Math.random() * 4294967296);
        for (var tries = 0; tries < 3000; tries++) {
          var out = attempt((start + tries * 2654435761) >>> 0);
          var score = out.reduce(function (n, c) { return n + Math.sqrt(covered(c.s, c.W, c.H)); }, 0);   // square root, so no item is left tiny for the others' sake
          if (score > bestScore) { bestScore = score; best = out; ts = (start + tries * 2654435761) >>> 0; }
        }
        if (!document.fonts || document.fonts.status === "loaded") remember(orient, ts);   // not before the fonts are in: the words' shapes would still change
      }

      best.forEach(function (c) {
        var item = c.s.item, node = itemNode(item, false);
        rowsBox.appendChild(node);
        if (item.type === "image") {
          node.style.height = Math.max(1, Math.min(c.H - 2 * BORDER, (c.W - 2 * BORDER) / c.s.aspect)) + "px";
        } else {
          node.style.fontSize = 100 * Math.min(c.W / c.s.w, c.H / c.s.h) * 0.96 + "px";
        }
        node.style.left = c.x + (c.W - node.offsetWidth) / 2 + "px";
        node.style.top = c.y + (c.H - node.offsetHeight) / 2 + "px";
      });
    }
    function open(item, from) {
      clearTimeout(closing);
      shown = item;
      trigger = from;
      subject.replaceChildren();
      if (item.type === "image") {
        var img = el("img");
        img.src = item.src;
        img.alt = item.alt || "";
        subject.appendChild(img);
      } else {
        var big = el("p", "chitur-big", item.text);
        look(big, item);
        subject.appendChild(big);
      }
      details.textContent = "";
      dialog.setAttribute("aria-label", item.type === "image" ? (item.alt || item.id) : item.text);
      dialog.hidden = false;
      root.inert = true;
      document.documentElement.classList.add("chitur-open");
      void dialog.offsetWidth;   // so the fade starts from transparent
      dialog.classList.add("is-open");
      card.scrollTop = 0;
      closeButton.focus();

      if (item.body.trim()) {
        details.innerHTML = render(item.body, "c-");
        noteLinks(details);
        enhance(details);
        fixImages(details, item.url);
      } else {
        details.textContent = "Nothing has been written about this one yet.";
      }
    }

    function close() {
      if (!shown) return;
      shown = null;
      dialog.classList.remove("is-open");
      root.inert = false;
      document.documentElement.classList.remove("chitur-open");
      if (trigger && trigger.isConnected) trigger.focus();
      closing = setTimeout(function () { dialog.hidden = true; }, 320);
    }

    rowsBox.addEventListener("click", function (e) {
      var b = e.target.closest(".chitur-item");
      if (b && byId[b.dataset.id]) open(byId[b.dataset.id], b);
    });
    closeButton.addEventListener("click", close);
    dialog.addEventListener("click", function (e) { if (e.target === dialog) close(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });

    // Each Markdown file in the folder is one item: its "title" is the word shown in the scrolling list (or, with an
    // "image" line, the picture is shown instead), and its text is the details. On the live site the folder is
    // listed through the GitHub API, so adding a file is enough; elsewhere (or if that fails) the names come from
    // the list file, which update-chitur.ps1 writes.
    function fileNames() {
      var fallback = function () { return load(root.getAttribute("data-chitur")).then(JSON.parse); };
      if (!/\.github\.io$/.test(location.hostname)) return fallback();
      var api = "https://api.github.com/repos/" + location.hostname.split(".")[0] + "/" + location.hostname + "/contents/" + dir;
      return fetch(api, { headers: { Accept: "application/vnd.github+json" } }).then(function (res) {
        if (!res.ok) throw new Error(res.status);
        return res.json();
      }).then(function (files) {
        var names = files.filter(function (f) { return f.type === "file" && /\.md$/i.test(f.name); }).map(function (f) { return f.name; });
        if (!names.length) throw new Error("empty");
        return names;
      }).catch(fallback);
    }
    fileNames().then(function (names) {
      names = names.slice().sort();   // always the same order, whichever way the list arrived
      return Promise.all(names.map(function (name) {
        var url = dir + "/" + name;
        return load(url).then(function (src) {
          var fm = frontMatter(src), id = name.replace(/\.md$/i, "");
          var item = { id: id, url: url, body: fm.body, text: fm.meta.title || id, alt: fm.meta.alt || fm.meta.title || id, type: "word" };
          if (fm.meta.image) { item.type = "image"; item.src = new URL(fm.meta.image, new URL(url, document.baseURI)).href; }
          return item;
        }).catch(function () { return null; });   // a file that cannot be read is skipped
      }));
    }).then(function (list) {
      items = list.filter(Boolean);
      items.forEach(function (item, n) {
        var h = 0;
        for (var c = 0; c < item.id.length; c++) h = (h * 31 + item.id.charCodeAt(c)) >>> 0;
        item.n = n;
        item.weight = 400 + (h % 401);          // regular (400) to extra-bold (800)
        item.width = 90 + ((h >>> 7) % 21);     // 90% to 110%
        item.size = 0.55 + ((h >>> 13) % 101) / 100 * 1.1;   // some phrases small (0.55x), some large (1.65x)
        byId[item.id] = item;
      });
      if (!items.length) { rowsBox.textContent = "Nothing here yet."; return; }
      // build once every image is known, so the rows have their real widths
      return Promise.all(items.filter(function (i) { return i.type === "image"; }).map(function (i) {
        return new Promise(function (done) { var im = new Image(); im.onload = im.onerror = done; im.src = i.src; });
      })).then(build);
    }).catch(function (err) { fail(rowsBox, err); });

    var resizing = 0;
    window.addEventListener("resize", function () {
      clearTimeout(resizing);
      resizing = setTimeout(function () {
        if (items.length && (window.innerWidth !== width || Math.abs(window.innerHeight - height) > 40)) build();
      }, 250);
    });
    // The words change size as each font arrives, and the fonts arrive in a different order from one visit to the next.
    // Pack again once they have settled, so the result depends only on the fonts and never on that timing.
    var settling = 0;
    function settle() { clearTimeout(settling); settling = setTimeout(function () { if (items.length) build(); }, 200); }
    if (document.fonts) {
      document.fonts.ready.then(settle);
      document.fonts.addEventListener("loadingdone", settle);
    }
  }  // links that leave the site, and links inside written content, open in a new tab.
  // Decided at click time, so it also covers text loaded from .md files.
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[href]");
    if (!a || a.getAttribute("href").charAt(0) === "#" || !/^https?:$/.test(a.protocol)) return;
    if (a.origin !== location.origin || a.closest(".prose, .detail-blurb, .elsewhere, .chitur-details")) {
      a.target = "_blank";
      a.rel = "noopener";
    }
  }, true);

  tooltips();
  enhance(document);
  document.querySelectorAll("[data-landing]").forEach(landing);
  document.querySelectorAll("[data-chitur]").forEach(chitur);
  document.querySelectorAll("[data-tabs]").forEach(tabs);
  document.querySelectorAll("[data-about]").forEach(about);
  document.querySelectorAll("[data-include]").forEach(include);
  document.querySelectorAll("[data-courses]").forEach(courses);
  document.querySelectorAll("[data-bookmarks]").forEach(bookmarks);
  document.querySelectorAll("[data-settings]").forEach(settings);
  document.querySelectorAll("[data-projects]").forEach(projects);
  document.querySelectorAll("[data-listing]").forEach(listing);
  document.querySelectorAll("[data-markdown]").forEach(markdownPage);
})();
