(function () {
  var D = window.GHG;
  var state = { era: null, region: null, age: null };
  var eraById = {}; D.eras.forEach(function (e) { eraById[e.id] = e; });
  var regionById = {}; D.regions.forEach(function (r) { regionById[r.id] = r; });
  var bandById = {}; D.ageBands.forEach(function (b) { bandById[b.id] = b; });

  // Restore filters from the address (?era=medieval&region=europe) so a parent can share a filtered link.
  try {
    var q = new URLSearchParams(location.search);
    if (eraById[q.get("era")]) state.era = q.get("era");
    if (regionById[q.get("region")]) state.region = q.get("region");
    if (bandById[q.get("age")]) state.age = q.get("age");
  } catch (e) {}

  var games = D.games.slice().sort(function (a, b) { return a.start - b.start; });

  function el(tag, attrs, children) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "html") n.innerHTML = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (children || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }

  function matches(g, s) {
    return (!s.era || g.era === s.era) && (!s.region || g.regions.indexOf(s.region) !== -1) &&
      (!s.age || D.agesOverlap(g.ages, bandById[s.age]));
  }

  var pin = '<svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true"><path d="M6 0a6 6 0 0 0-6 6c0 4.2 6 8 6 8s6-3.8 6-8a6 6 0 0 0-6-6Zm0 8.2A2.2 2.2 0 1 1 6 3.8a2.2 2.2 0 0 1 0 4.4Z" fill="currentColor"/></svg>';

  // Timeline: five era bands, each game placed as a dot by its middle year inside its band.
  var tl = document.getElementById("timeline");
  D.eras.forEach(function (era) {
    var track = el("span", { "class": "track", "aria-hidden": "true" });
    games.filter(function (g) { return g.era === era.id; }).forEach(function (g, i, arr) {
      var mid = (g.start + g.end) / 2;
      var pct = ((mid - era.from) / (era.to - era.from)) * 100;
      pct = Math.max(8, Math.min(92, pct));
      var dot = el("span", { "class": "dot", title: g.title });
      dot.style.left = pct + "%";
      dot.dataset.slug = g.slug;
      track.appendChild(dot);
    });
    var btn = el("button", { type: "button", "class": "era-btn era-" + era.id, "data-era": era.id, "aria-pressed": "false" }, [
      el("span", { "class": "era-text" }, [
        el("span", { "class": "era-name full", text: era.name }),
        el("span", { "class": "era-name short", text: era.short }),
        el("span", { "class": "era-dates", text: D.formatYear(era.from) + "–" + (era.to >= 2000 ? "today" : D.formatYear(era.to)) }),
        el("span", { "class": "era-count" })
      ]),
      track
    ]);
    btn.addEventListener("click", function () {
      state.era = state.era === era.id ? null : era.id;
      render();
    });
    tl.appendChild(btn);
  });

  // Region chips
  var chips = document.getElementById("regions");
  D.regions.forEach(function (r) {
    var b = el("button", { type: "button", "class": "chip", "data-region": r.id, "aria-pressed": "false" }, [
      el("span", { text: r.name }), el("span", { "class": "n" })
    ]);
    b.addEventListener("click", function () {
      state.region = state.region === r.id ? null : r.id;
      render();
    });
    chips.appendChild(b);
  });

  // Age chips
  var ageChips = document.getElementById("ages");
  D.ageBands.forEach(function (band) {
    var b = el("button", { type: "button", "class": "chip", "data-age": band.id, "aria-pressed": "false" }, [
      el("span", { text: band.name }), el("span", { "class": "n" })
    ]);
    b.addEventListener("click", function () {
      state.age = state.age === band.id ? null : band.id;
      render();
    });
    ageChips.appendChild(b);
  });

  function card(g) {
    var era = eraById[g.era];
    var href = "eras/" + g.era + "/?game=" + g.slug;
    var li = el("li", { "class": "card era-" + g.era }, [
      el("div", { "class": "card-top" }, [
        el("span", { "class": "stamp", text: D.formatRange(g) }),
        el("a", { "class": "era-tag", href: "eras/" + g.era + "/", text: era.name })
      ]),
      el("div", { "class": "card-body" }, [
        el("h2", {}, [el("a", { href: href, text: g.title })]),
        el("p", { "class": "place", html: pin + "<span></span>" }),
        el("p", { "class": "hook", text: g.hook }),
        el("ul", { "class": "manage", "aria-label": "What you manage" },
          g.manage.map(function (m) { return el("li", { text: m }); }))
      ]),
      el("div", { "class": "card-foot" }, [
        el("span", { "class": "foot-meta" }, [
          g.ages ? el("span", { "class": "ages", text: D.formatAges(g.ages) }) : null
        ]),
        el("a", { "class": "btn", href: href, text: "Play" })
      ])
    ]);
    li.querySelector(".place span").textContent = g.place;
    return li;
  }

  var grid = document.getElementById("grid");
  var empty = document.getElementById("empty");
  var summary = document.getElementById("summary");
  var clear = document.getElementById("clear");

  function clearAll() { state.era = null; state.region = null; state.age = null; render(); }
  clear.addEventListener("click", clearAll);
  document.getElementById("empty-clear").addEventListener("click", clearAll);

  function render() {
    // Era buttons: count games that match the current region choice.
    tl.classList.toggle("has-pick", !!state.era);
    tl.querySelectorAll(".era-btn").forEach(function (b) {
      var id = b.dataset.era;
      var n = games.filter(function (g) { return matches(g, { era: id, region: state.region, age: state.age }); }).length;
      b.setAttribute("aria-pressed", String(state.era === id));
      b.querySelector(".era-count").textContent = n + (n === 1 ? " game" : " games");
      b.querySelectorAll(".dot").forEach(function (d) {
        var g = games.filter(function (x) { return x.slug === d.dataset.slug; })[0];
        d.style.opacity = matches(g, state) ? "1" : "0.25";
      });
    });
    chips.querySelectorAll(".chip").forEach(function (c) {
      var id = c.dataset.region;
      var n = games.filter(function (g) { return matches(g, { era: state.era, region: id, age: state.age }); }).length;
      c.setAttribute("aria-pressed", String(state.region === id));
      c.querySelector(".n").textContent = n;
    });
    ageChips.querySelectorAll(".chip").forEach(function (c) {
      var id = c.dataset.age;
      var n = games.filter(function (g) { return matches(g, { era: state.era, region: state.region, age: id }); }).length;
      c.setAttribute("aria-pressed", String(state.age === id));
      c.querySelector(".n").textContent = n;
    });

    var shown = games.filter(function (g) { return matches(g, state); });
    grid.innerHTML = "";
    shown.forEach(function (g) { grid.appendChild(card(g)); });
    grid.hidden = shown.length === 0;
    empty.hidden = shown.length !== 0;

    var parts = [];
    if (state.era) parts.push(eraById[state.era].name);
    if (state.region) parts.push(regionById[state.region].name);
    if (state.age) parts.push(bandById[state.age].name);
    summary.innerHTML = "Showing <strong>" + shown.length + "</strong> of " + games.length + " journeys" +
      (parts.length ? ": <strong></strong>" : ", oldest first");
    if (parts.length) summary.querySelector("strong:last-child").textContent = parts.join(" · ");
    clear.hidden = parts.length === 0;
    var hubLink = document.getElementById("hub-link");
    if (state.era) {
      hubLink.href = "eras/" + state.era + "/";
      hubLink.textContent = "Open the " + eraById[state.era].name + " hub →";
    }
    hubLink.hidden = !state.era;

    try {
      var p = new URLSearchParams();
      if (state.era) p.set("era", state.era);
      if (state.region) p.set("region", state.region);
      if (state.age) p.set("age", state.age);
      var qs = p.toString();
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    } catch (e) {}
  }

  render();

  // Most visitors tap a game next. Once this page has loaded, fetch the game engine (Phaser,
  // about 310 KB, the biggest wait on a phone) and the hub's scripts into the browser cache,
  // so the game page opens quickly. Skipped when the phone asks to save data or is on 2G.
  window.addEventListener("load", function () {
    var c = navigator.connection;
    if (c && (c.saveData || /2g/.test(c.effectiveType || ""))) return;
    if (!window.fetch) return;
    setTimeout(function () {
      ["assets/vendor/phaser-3.80.1.min.js", "assets/sources.js", "assets/scene-kit.js",
        "assets/feedback.js", "assets/hub.js"].forEach(function (u) {
        try { fetch(u, { credentials: "same-origin", priority: "low" }).catch(function () {}); } catch (e) {}
      });
    }, 300);
  });
})();
