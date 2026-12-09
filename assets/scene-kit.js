/*
  Shared kit for Geo History Games scenes. Loaded once per hub page, after Phaser and games.js.

  THE SCENE CONTRACT (every game follows this):
  - A game lives in games/<slug>/scene.js and calls:
        GHG.registerScene("<slug>", class extends Phaser.Scene { ... });
    The hub constructs it with the key "<slug>".
  - The hub starts the scene with data: { game } (the games.js entry for it).
  - Start, play, finish. When the run is over, the scene calls GHG.finish(this, { won: true|false, summary: "..." }).
    The hub then stops the scene and offers "Play again" or another journey.
    GHG.finish(this, { cancelled: true }) returns to the hub without a "Journey complete" screen.
  - Every game gets the shared thumbs up / thumbs down bar (assets/feedback.js) under the stage.
    Scenes don't draw their own; hub.js and play.html pages show it. Just call GHG.finish when done.
  - No accounts, no saving, no streaks. A scene keeps all its state in itself and starts fresh every time.
  - The canvas is 960 x 600; Phaser scales it to fit the page.
*/
(function () {
  var GHG = window.GHG;
  GHG.WIDTH = 960;
  GHG.HEIGHT = 600;
  GHG.scenes = GHG.scenes || {};

  GHG.registerScene = function (slug, SceneClass) {
    GHG.scenes[slug] = SceneClass;
  };

  GHG.finish = function (scene, result) {
    scene.game.events.emit("ghg:finish", scene.scene.key, result || {});
  };

  // Read a color token from site.css so scenes match the page (and its dark mode).
  GHG.color = function (token, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue("--" + token).trim();
    var m = /^#([0-9a-f]{6})$/i.exec(v);
    return m ? parseInt(m[1], 16) : (fallback || 0x1c2a35);
  };
  GHG.css = function (token, fallback) {
    var v = getComputedStyle(document.documentElement).getPropertyValue("--" + token).trim();
    return v || fallback || "#1c2a35";
  };

  GHG.FONT_DISPLAY = '"Zilla Slab", Rockwell, Georgia, serif';
  GHG.FONT_BODY = '"Atkinson Hyperlegible", "Segoe UI", system-ui, sans-serif';
  GHG.FONT_MONO = '"IBM Plex Mono", ui-monospace, Menlo, monospace';

  // Change the canvas shape while this scene runs (for example a tall layout on phones held
  // upright). The stage box follows the new shape, and both go back to 960 x 600 when the
  // scene shuts down.
  GHG.setStageSize = function (scene, w, h) {
    var el = scene.game.canvas.parentElement;
    if (el) {
      el.style.aspectRatio = w + " / " + h;
      el.style.setProperty("--stage-ratio", String(w / h));
    }
    scene.scale.setGameSize(w, h);
    scene.scale.refresh();
    GHG.showWholeStage(el);
    if (!scene.__ghgRestoreSize) {
      scene.__ghgRestoreSize = true;
      scene.events.once("shutdown", function () {
        scene.__ghgRestoreSize = false;
        if (el) { el.style.aspectRatio = ""; el.style.removeProperty("--stage-ratio"); }
        scene.scale.setGameSize(GHG.WIDTH, GHG.HEIGHT);
        scene.scale.refresh();
      });
    }
  };

  // On a small screen, scroll the page so the whole game is in view (the stage is sized to fit
  // the screen in site.css). Does nothing when it is already fully visible.
  GHG.showWholeStage = function (el) {
    if (!el || !el.getBoundingClientRect || window.innerWidth >= 900) return;
    requestAnimationFrame(function () {
      var r = el.getBoundingClientRect();
      if (r.top >= 0 && r.bottom <= window.innerHeight) return;
      window.scrollTo({ top: window.scrollY + r.top - Math.max(0, (window.innerHeight - r.height) / 2), behavior: "smooth" });
    });
  };

  // Load pictures after the game has started, so players on phones don't wait for every
  // picture before the first screen appears. files: [[textureKey, url], ...]; ones already
  // loaded are skipped. onLoad(key) runs as each one arrives while the scene is running, so
  // the scene can redraw a screen it drew without that picture. Load the picture the first
  // screen needs in preload() as usual, and the rest with this at the end of create().
  GHG.loadInBackground = function (scene, files, onLoad) {
    var todo = files.filter(function (f) { return !scene.textures.exists(f[0]); });
    if (!todo.length) return;
    var load = scene.load;
    load.on("loaderror", function () {}); // a missing picture is fine: the scene draws without it
    if (onLoad) load.on("filecomplete", function (key) { if (scene.sys.isActive()) onLoad(key); });
    todo.forEach(function (f) { load.image(f[0], f[1]); });
    load.start();
  };

  // A simple text button drawn in Phaser.
  GHG.button = function (scene, x, y, label, onClick, opts) {
    opts = opts || {};
    var pad = 18;
    var txt = scene.add.text(0, 0, label, {
      fontFamily: GHG.FONT_BODY, fontSize: "22px", fontStyle: "bold",
      color: opts.color || "#1c2a35"
    }).setOrigin(0.5);
    var w = txt.width + pad * 2, h = txt.height + 18;
    var bg = scene.add.rectangle(0, 0, w, h, opts.fill || GHG.color("accent", 0xc98a12)).setOrigin(0.5);
    var c = scene.add.container(x, y, [bg, txt]).setSize(w, h).setInteractive({ useHandCursor: true });
    c.on("pointerover", function () { bg.setAlpha(0.85); });
    c.on("pointerout", function () { bg.setAlpha(1); });
    c.on("pointerup", onClick);
    return c;
  };

  // Placeholder used until a game's real scene is written. Shows the premise and walks
  // through start -> finish so the hub flow can be tried end to end.
  GHG.makePlaceholderScene = function () {
    return class PlaceholderScene extends Phaser.Scene {
      create(data) {
        var g = data.game;
        var W = GHG.WIDTH, H = GHG.HEIGHT;
        var eraColor = GHG.color("era-" + g.era, 0x56646e);
        this.add.rectangle(0, 0, W, H, GHG.color("band", 0x1c2a35)).setOrigin(0);
        this.add.rectangle(0, H - 10, W, 10, eraColor).setOrigin(0);

        this.add.text(48, 44, GHG.formatRange(g).replace(/^c\. /, "ca. ").toUpperCase() + "  ·  " + g.place.toUpperCase(), {
          fontFamily: GHG.FONT_MONO, fontSize: "15px", color: GHG.css("band-muted", "#a9b7bf"),
          wordWrap: { width: W - 96 }
        });
        this.add.text(48, 80, g.title, {
          fontFamily: GHG.FONT_DISPLAY, fontSize: "52px", fontStyle: "bold", color: GHG.css("band-fg", "#eef2ee")
        });
        this.add.text(48, 160, g.hook, {
          fontFamily: GHG.FONT_BODY, fontSize: "22px", color: GHG.css("band-fg", "#eef2ee"),
          wordWrap: { width: W - 96 }, lineSpacing: 6
        });

        var y = 300;
        this.add.text(48, y, "WHAT YOU WILL MANAGE", {
          fontFamily: GHG.FONT_MONO, fontSize: "14px", color: GHG.css("band-muted", "#a9b7bf")
        });
        var x = 48;
        g.manage.forEach(function (m) {
          var t = this.add.text(x + 12, y + 38, m, { fontFamily: GHG.FONT_MONO, fontSize: "16px", color: GHG.css("band-fg", "#eef2ee") });
          this.add.rectangle(x, y + 30, t.width + 24, 34).setOrigin(0).setStrokeStyle(1, eraColor);
          x += t.width + 36;
        }, this);

        var self = this;
        if (g.ready && g.playUrl) {
          this.add.text(48, 430, "This game opens on its own page for now.", {
            fontFamily: GHG.FONT_BODY, fontSize: "20px", color: GHG.css("band-muted", "#a9b7bf")
          });
          GHG.button(this, 180, 500, "Open " + g.title, function () { window.location.href = g.playUrl; });
        } else {
          this.add.text(48, 430, "This journey is being built. Check back soon.", {
            fontFamily: GHG.FONT_BODY, fontSize: "20px", color: GHG.css("band-muted", "#a9b7bf")
          });
          GHG.button(this, 150, 500, "Back to the hub", function () {
            GHG.finish(self, { cancelled: true });
          });
        }
      }
    };
  };
})();
