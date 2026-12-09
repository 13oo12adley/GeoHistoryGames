/*
  Era hub: lists the games in one era and launches each as a Phaser scene in one shared canvas.
  Expects <body data-era="..."> and a <div id="game"> stage. Load order:
  phaser -> games.js -> sources.js -> scene-kit.js -> feedback.js -> hub.js
*/
(function () {
  var D = window.GHG;
  var eraId = document.body.dataset.era;
  var era = D.eras.filter(function (e) { return e.id === eraId; })[0];
  var games = D.games.filter(function (g) { return g.era === eraId; }).sort(function (a, b) { return a.start - b.start; });
  var bySlug = {}; games.forEach(function (g) { bySlug[g.slug] = g; });
  var current = null;

  document.body.classList.add("era-" + eraId);
  document.title = era.name + " · Geo History Games";
  document.getElementById("era-title").textContent = era.name;
  document.getElementById("era-dates").textContent =
    D.formatYear(era.from) + "–" + (era.to >= 2000 ? "today" : D.formatYear(era.to)) + " · " +
    games.length + (games.length === 1 ? " journey" : " journeys");

  // Era tabs
  var tabs = document.getElementById("era-tabs");
  D.eras.forEach(function (e) {
    var a = document.createElement("a");
    a.href = "../" + e.id + "/";
    a.textContent = e.name;
    a.className = "era-tab era-" + e.id;
    if (e.id === eraId) a.setAttribute("aria-current", "page");
    tabs.appendChild(a);
  });

  // ---------- Phaser ----------
  class HubIdle extends Phaser.Scene {
    constructor() { super("hub-idle"); }
    create(data) {
      var W = D.WIDTH, H = D.HEIGHT;
      var eraColor = D.color("era-" + eraId, 0x56646e);
      this.add.rectangle(0, 0, W, H, D.color("band", 0x1c2a35)).setOrigin(0);
      // a faint route line across the era, one stop per game
      var g = this.add.graphics();
      g.lineStyle(3, eraColor, 0.6);
      var pts = games.map(function (gm, i) {
        return { x: 120 + (i * (W - 240)) / Math.max(1, games.length - 1), y: H * 0.62 + (i % 2 ? -40 : 40) };
      });
      if (pts.length === 1) pts[0].x = W / 2;
      for (var i = 1; i < pts.length; i++) g.lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
      var self = this;
      pts.forEach(function (p, i) {
        var dot = self.add.circle(p.x, p.y, 12, eraColor).setInteractive({ useHandCursor: true });
        dot.on("pointerup", function () { launch(games[i].slug); });
        self.add.text(p.x, p.y + 22, games[i].title, {
          fontFamily: D.FONT_BODY, fontSize: "17px", color: D.css("band-fg", "#eef2ee"), align: "center",
          wordWrap: { width: 200 }
        }).setOrigin(0.5, 0);
      });
      var heading = data && data.finished ? "Journey complete" : era.name;
      var sub = data && data.finished
        ? (data.summary ? data.summary + (/[.!?]$/.test(data.summary) ? " " : ". ") : "") + "Play it again or pick another journey."
        : "Pick a journey to begin.";
      this.add.text(W / 2, 110, heading, {
        fontFamily: D.FONT_DISPLAY, fontSize: "50px", fontStyle: "bold", color: D.css("band-fg", "#eef2ee")
      }).setOrigin(0.5);
      this.add.text(W / 2, 170, sub, {
        fontFamily: D.FONT_BODY, fontSize: "21px", color: D.css("band-muted", "#a9b7bf"), align: "center",
        wordWrap: { width: W - 160 }
      }).setOrigin(0.5);
    }
  }

  var phaser = new Phaser.Game({
    type: Phaser.AUTO,
    parent: "game",
    width: D.WIDTH,
    height: D.HEIGHT,
    backgroundColor: D.css("band", "#1c2a35"),
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: [HubIdle]
  });

  phaser.events.on("ghg:finish", function (key, result) {
    stopCurrent();
    phaser.scene.start("hub-idle", { finished: !(result && result.cancelled), summary: result && result.summary });
    if (D.feedback && result && !result.cancelled) D.feedback.ask();
    current = null;
    renderList();
  });

  function stopCurrent() {
    phaser.scene.getScenes(true).forEach(function (s) { phaser.scene.stop(s.scene.key); });
  }

  var loading = {};
  function loadModule(slug, done) {
    if (D.scenes[slug]) return done();
    if (loading[slug]) return loading[slug].push(done);
    loading[slug] = [done];
    var s = document.createElement("script");
    // A game hosted elsewhere (e.g. its own repo on the same github.io site) sets sceneUrl in games.js.
    s.src = (bySlug[slug] && bySlug[slug].sceneUrl) || ("../../games/" + slug + "/scene.js");
    s.onload = function () { loading[slug].forEach(function (f) { f(); }); delete loading[slug]; };
    s.onerror = function () {
      D.registerScene(slug, D.makePlaceholderScene());
      loading[slug].forEach(function (f) { f(); }); delete loading[slug];
    };
    document.head.appendChild(s);
  }

  function launch(slug) {
    var g = bySlug[slug];
    if (!g) return;
    loadModule(slug, function () {
      stopCurrent();
      if (!phaser.scene.getScene(slug)) phaser.scene.add(slug, D.scenes[slug], false);
      phaser.scene.start(slug, { game: g });
      current = slug;
      renderList();
      renderInfo(g);
      if (D.feedback) D.feedback.show(g);
      try { history.replaceState(null, "", location.pathname + "?game=" + slug); } catch (e) {}
    });
    if (D.showWholeStage && window.innerWidth < 900) D.showWholeStage(document.getElementById("game"));
    else document.getElementById("game").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  // ---------- Page ----------
  var list = document.getElementById("journeys");
  function renderList() {
    list.innerHTML = "";
    games.forEach(function (g) {
      var li = document.createElement("li");
      li.className = "journey era-" + g.era + (g.slug === current ? " is-playing" : "");
      var meta = document.createElement("span"); meta.className = "stamp"; meta.textContent = D.formatRange(g);
      var h = document.createElement("h3"); h.textContent = g.title;
      var p = document.createElement("p"); p.textContent = g.hook;
      var b = document.createElement("button");
      b.type = "button"; b.className = "btn";
      b.textContent = g.slug === current ? "Restart" : "Play";
      b.addEventListener("click", function () { launch(g.slug); });
      var text = document.createElement("div"); text.className = "journey-text";
      text.appendChild(meta); text.appendChild(h); text.appendChild(p);
      li.appendChild(text); li.appendChild(b);
      list.appendChild(li);
    });
  }

  function renderInfo(g) {
    var info = document.getElementById("info");
    info.hidden = false;
    document.getElementById("info-title").textContent = g.title;
    document.getElementById("info-place").textContent = g.place;
    var books = document.getElementById("books");
    books.innerHTML = "";
    if (g.books && g.books.length) {
      g.books.forEach(function (bk) {
        var li = document.createElement("li");
        var a = document.createElement("a");
        a.href = D.bookUrl(bk); a.target = "_blank"; a.textContent = bk.title;
        a.rel = bk.isbn ? "sponsored noopener" : "noopener";
        li.appendChild(a);
        if (bk.author) li.appendChild(document.createTextNode(" by " + bk.author));
        books.appendChild(li);
      });
    }
    // No "coming soon" placeholders: a game without books simply shows no book list.
    var hasBooks = !!(g.books && g.books.length);
    books.hidden = !hasBooks;
    ["books-intro", "books-fine"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = !hasBooks;
    });

    // Free references (podcasts, videos, sites) that the game draws on.
    var refs = document.getElementById("refs");
    if (!refs) {
      refs = document.createElement("div");
      refs.id = "refs";
      books.parentNode.insertBefore(refs, books.nextSibling);
    }
    refs.innerHTML = "";
    if (g.references && g.references.length) {
      var h = document.createElement("p"); h.className = "filter-label"; h.textContent = "Listen & watch";
      var ul = document.createElement("ul"); ul.className = "refs";
      g.references.forEach(function (r) {
        var li = document.createElement("li");
        if (r.kind) { var k = document.createElement("span"); k.className = "ref-kind"; k.textContent = r.kind; li.appendChild(k); }
        var a = document.createElement("a");
        a.href = r.url; a.rel = "noopener"; a.target = "_blank"; a.textContent = r.title;
        li.appendChild(a);
        if (r.by) li.appendChild(document.createTextNode(" by " + r.by));
        ul.appendChild(li);
      });
      refs.appendChild(h); refs.appendChild(ul);
    }

    // Sources behind the game (assets/sources.js): primary sources, then later histories.
    var srcBox = document.getElementById("sources");
    if (!srcBox) {
      srcBox = document.createElement("div");
      srcBox.id = "sources";
      refs.parentNode.insertBefore(srcBox, refs.nextSibling);
    }
    srcBox.innerHTML = "";
    var srcs = (D.sources && D.sources[g.slug]) || [];
    if (srcs.length) {
      var sh = document.createElement("p"); sh.className = "filter-label"; sh.textContent = "Sources behind this game";
      var sul = document.createElement("ul"); sul.className = "refs";
      [["primary", "Primary source"], ["history", "History"]].forEach(function (k) {
        srcs.filter(function (s) { return s.kind === k[0]; }).forEach(function (s) {
          var li = document.createElement("li");
          var tag = document.createElement("span"); tag.className = "ref-kind"; tag.textContent = k[1]; li.appendChild(tag);
          if (s.url) {
            var a = document.createElement("a");
            a.href = s.url; a.rel = "noopener"; a.target = "_blank"; a.textContent = s.cite;
            li.appendChild(a);
          } else {
            li.appendChild(document.createTextNode(s.cite));
          }
          if (s.note) li.appendChild(document.createTextNode(" (" + s.note + ")"));
          sul.appendChild(li);
        });
      });
      srcBox.appendChild(sh); srcBox.appendChild(sul);
    }
  }

  renderList();

  // ?game=<slug> opens straight into that game
  var want = null;
  try { want = new URLSearchParams(location.search).get("game"); } catch (e) {}
  if (want && bySlug[want]) {
    phaser.events.once("ready", function () { launch(want); });
  }
})();
