/* Site behaviour. No build step: everything happens in the browser.
   - .tiles                  section titles stretched to fill their rectangles
   - [data-include="f.md"]   renders one Markdown file inside an ordinary page
   - [data-projects]         project list, read from content/projects.json
   - [data-courses="f.md"]   teaching table with a blurb per course
   - [data-filter]           tag links that narrow a listing
   - [data-about="a,b"]      random text from content/about/, plus a random link elsewhere
   - [data-tabs]             tab links that show the matching [data-panel]
   - [data-listing="slug"]   blog listing for one category, read from content/posts.json
   - [data-markdown="dir"]   renders dir/<?p=slug>.md  (needs marked.min.js first)        */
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

  /* ---------- title tiles ---------- */
  // One stretched line per word: each SVG's viewBox is the exact ink box of the word.
  function fitTiles(nav) {
    var font = '800 100px "JetBrains Mono"';
    var ready = document.fonts ? document.fonts.load(font) : Promise.resolve();
    ready.catch(function () {}).then(function () {
      var ctx = document.createElement("canvas").getContext("2d");
      ctx.font = font + ", monospace";
      var NS = "http://www.w3.org/2000/svg";

      nav.querySelectorAll("a").forEach(function (a) {
        var name = a.textContent.trim().replace(/\s+/g, " ");
        a.setAttribute("aria-label", name);
        a.replaceChildren.apply(a, name.toLowerCase().split(" ").map(function (word) {
          var m = ctx.measureText(word);
          var svg = document.createElementNS(NS, "svg");
          svg.setAttribute("viewBox", [
            -m.actualBoundingBoxLeft,
            -m.actualBoundingBoxAscent,
            m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
            m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
          ].join(" "));
          svg.setAttribute("preserveAspectRatio", "none");
          svg.setAttribute("aria-hidden", "true");
          var text = document.createElementNS(NS, "text");
          text.textContent = word;
          svg.appendChild(text);
          return svg;
        }));
      });
    });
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

  /* ---------- courses ---------- */
  // "## semester", "### course title", then the blurb. The blurb opens to the right
  // of the table, or under the tapped row on narrow screens.
  function courses(root) {
    var url = root.getAttribute("data-courses");
    load(url).then(function (src) {
      var rows = [], semester = "", course = null;
      src.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/).forEach(function (line) {
        var s = line.match(/^##\s+(.*)$/), c = line.match(/^###\s+(.*)$/);
        if (c) { course = { semester: semester, title: c[1].trim(), body: [] }; rows.push(course); }
        else if (s) { semester = s[1].trim(); course = null; }
        else if (course) course.body.push(line);
      });

      var table = el("table", "course-table");
      var head = table.createTHead().insertRow();
      head.append(el("th", null, "semester"), el("th", null, "course"));
      var tbody = table.createTBody();
      var panel = el("div", "course-blurb");
      panel.id = "course-blurb";
      panel.setAttribute("aria-live", "polite");
      var narrow = window.matchMedia("(max-width: 700px)");
      var open = null;   // the button of the course being shown

      function place() {
        var old = tbody.querySelector(".course-detail");
        if (old) old.remove();
        if (narrow.matches && open) {
          var tr = el("tr", "course-detail");
          var td = el("td");
          td.colSpan = 2;
          td.appendChild(panel);
          tr.appendChild(td);
          open.closest("tr").after(tr);
        } else {
          root.appendChild(panel);
          panel.hidden = narrow.matches;
          return;
        }
        panel.hidden = false;
      }

      rows.forEach(function (r) {
        var tr = tbody.insertRow();
        var button = el("button", "course-name", r.title);
        button.type = "button";
        button.setAttribute("aria-expanded", "false");
        button.setAttribute("aria-controls", panel.id);
        var cell = el("td");
        cell.appendChild(button);
        tr.append(el("td", "course-semester", r.semester), cell);

        button.addEventListener("click", function () {
          var closing = open === button;
          if (open) open.setAttribute("aria-expanded", "false");
          open = closing ? null : button;
          if (closing) {
            panel.replaceChildren(el("p", "text-dim", "Select a course."));
          } else {
            button.setAttribute("aria-expanded", "true");
            var body = el("div");
            body.innerHTML = marked.parse(r.body.join("\n"));
            panel.replaceChildren(el("h3", null, r.title), el("p", "course-when", r.semester), body);
          }
          place();
        });
      });

      panel.appendChild(el("p", "text-dim", "Select a course."));
      root.replaceChildren(table);
      place();
      narrow.addEventListener("change", place);
    }).catch(function (err) { fail(root, err); });
  }
  /* ---------- markdown ---------- */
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
      extensions: [{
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

  function markdownPage(target) {
    var dir = target.getAttribute("data-markdown");
    var slug = new URLSearchParams(location.search).get("p") || "";
    if (!/^[\w-]+$/.test(slug)) {
      fail(target, new Error("add ?p=file-name to the address (letters, numbers, - and _ only)"));
      return;
    }
    var url = dir + "/" + slug + ".md";

    load(url).then(function (src) {
      var doc = frontMatter(src);
      var meta = doc.meta;
      target.innerHTML = render(doc.body);
      noteLinks(target);

      // image paths in a .md file are relative to that file
      var base = new URL(url, location.href);
      target.querySelectorAll("img[src]").forEach(function (img) {
        img.src = new URL(img.getAttribute("src"), base).href;
      });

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
        hero.src = new URL(meta.hero, base).href;
        hero.hidden = false;
      }

      var current = meta.category && document.querySelector('.tiles a[href="' + meta.category + '.html"]');
      if (current) current.setAttribute("aria-current", "page");
    }).catch(function (err) { fail(target, err); });
  }

  /* ---------- markdown blocks inside an ordinary page ---------- */
  function include(target, i) {
    var url = target.getAttribute("data-include");
    load(url).then(function (src) {
      target.innerHTML = render(frontMatter(src).body, "b" + i + "-");
      noteLinks(target);
      var base = new URL(url, location.href);
      target.querySelectorAll("img[src]").forEach(function (img) {
        img.src = new URL(img.getAttribute("src"), base).href;
      });
    }).catch(function (err) { fail(target, err); });
  }

  /* ---------- project list ---------- */
  function projects(list) {
    load("content/projects.json").then(function (text) {
      var items = JSON.parse(text).sort(function (a, b) { return String(b.year).localeCompare(String(a.year)); });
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
  // any item except the one showing now
  function another(items, current) {
    var pool = items.filter(function (x) { return x !== current; });
    if (!pool.length) pool = items;
    return pool[Math.floor(Math.random() * pool.length)];
  }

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
        box.innerHTML = marked.parse(src);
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
      list("content/projects.json", function () { return true; }, function (p) {
        return { kind: "project", title: p.title, href: "project.html?p=" + encodeURIComponent(p.slug) };
      }),
      list("content/posts.json", function (p) { return p.category === "readings"; }, function (p) {
        return { kind: "reading", title: p.title, href: "post.html?p=" + encodeURIComponent(p.slug) };
      })
    ]).then(function (found) {
      found.push(["teaching", "students guided", "research group", "publications"].map(function (t) {
        return { kind: "work", title: t, href: "work.html#" + t.replace(/ /g, "-") };
      }));
      groups = found.filter(function (g) { return g.length; });
      elsewhere();
    });

    button.addEventListener("click", function () { text(); elsewhere(); });
    text();
  }

  document.querySelectorAll("[data-about]").forEach(about);
  document.querySelectorAll("[data-include]").forEach(include);
  document.querySelectorAll("[data-courses]").forEach(courses);
  document.querySelectorAll("[data-projects]").forEach(projects);
  document.querySelectorAll("[data-tabs]").forEach(tabs);
  document.querySelectorAll(".tiles").forEach(fitTiles);
  document.querySelectorAll("[data-listing]").forEach(listing);
  document.querySelectorAll("[data-markdown]").forEach(markdownPage);
})();
