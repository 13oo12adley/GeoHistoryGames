/*
  Golden Spike: The 5-Minute Railroad Race
  (games/railroad-building/scene.js)

  For younger players (ages 8-10). Pick a railroad, play three big turns, then drive the
  Golden Spike at Promontory Summit, Utah Territory, on May 10, 1869.

  - The Central Pacific builds east from Sacramento, California: 690 miles, through the granite
    and snow of the Sierra Nevada, then across the Nevada desert.
  - The Union Pacific builds west from Omaha, Nebraska: 1,086 miles, across the Great Plains,
    over the Rockies and through the canyons of Utah.

  The two routes are different lengths, so the race is about who reaches Promontory Summit
  first (the biggest share of your own route), not who has the bigger number. Each turn you
  pick one card: Push hard (big jump, costs a crew star, half the time something goes wrong),
  Steady work (safe, crew rests and gets a star back) or Solve a problem (smaller jump, but the
  way ahead is clear next turn: bonus miles and no accidents).

  Each story card and the finale show a real 1860s picture from img/ (public domain, see img/CREDITS.md).

  This file has two halves:
    1. The rules (plain JavaScript, no Phaser). They also run in Node for balance tests:
       require("./scene.js") returns them (see tools/golden-spike-sim.js).
    2. The Phaser scene, registered with the hub as "railroad-building".

  No saving: every game starts fresh (project rule). The thumbs up / down bar comes from the hub.
*/
(function () {
  "use strict";
  var SLUG = "railroad-building";

  // =====================================================================
  // 1. RULES
  // =====================================================================

  // Every number a designer might want to tune lives here. Miles are Central Pacific miles;
  // the Union Pacific's are scaled up by its longer route (1,086 / 690), so both sides race fairly.
  var RULES = {
    turns: 3,
    maxStars: 3,
    push: [250, 290],     // Push hard: miles laid
    setback: 100,         // miles lost when something goes wrong
    setbackChance: 0.5,   // the spec's 50%; 0 when the way ahead is clear
    steady: [195, 225],
    solve: 150,
    bonus: 90,            // extra miles for Push hard or Steady work the turn after you solve a problem
    lastBonus: 60         // on the last turn there is no "next turn", so solving brings this much right away
  };

  var ROADS = {
    cp: {
      id: "cp", name: "Central Pacific", the: "the Central Pacific", route: 690,
      from: "Sacramento, California", dir: "East from Sacramento",
      engine: "Jupiter", fuel: "Burns wood",
      land: "Granite cliffs and deep snow in the Sierra Nevada, then the Nevada desert",
      crew: "Thousands of Chinese workers carve ledges and tunnels through solid granite.",
      turns: [
        { years: "1865–1866", place: "The Sierra foothills", hazard: "Granite cliffs at Cape Horn",
          solve: "Carve a ledge", did: "carved a ledge", solveSub: "Blast a shelf into the cliff",
          setbacks: ["A rockslide buried the grade.", "A blast cracked the wrong rock."],
          pic: "capehorn",
          story: { title: "Around Cape Horn",
            text: "At Cape Horn the cliff drops straight down to the American River. Chinese crews chipped and blasted a ledge into the rock, and trains still run along it today." } },
        { years: "Winter 1866–1867", place: "The high Sierra Nevada", hazard: "Deep snow and the Summit Tunnel",
          solve: "Dig out and blast", did: "dug out the snow and blasted", solveSub: "Shovel snow, drill the tunnel",
          setbacks: ["A snowslide swept over the camp.", "A blizzard stopped all work."],
          pic: "chinese",
          story: { title: "Through the granite",
            text: "Crews drilled the Summit Tunnel through solid granite by hand, often less than a foot a day. That winter the snow was so deep that workers dug tunnels under it to reach their jobs." } },
        { years: "1868–1869", place: "The Nevada and Utah desert", hazard: "Water and rails hauled across the desert",
          solve: "Bring up supplies", did: "brought up supplies", solveSub: "Water, rails and ties",
          setbacks: ["The supply train ran late.", "Water wagons ran dry."],
          pic: "jupiter",
          story: { title: "Ten miles in one day!",
            text: "On April 28, 1869, Central Pacific crews laid 10 miles of track in a single day. It is still the record for track laid by hand." } }
      ]
    },
    up: {
      id: "up", name: "Union Pacific", the: "the Union Pacific", route: 1086,
      from: "Omaha, Nebraska", dir: "West from Omaha",
      engine: "No. 119", fuel: "Burns coal",
      land: "The wide Great Plains, the Rocky Mountains and the canyons of Utah",
      crew: "Irish immigrants and Civil War veterans hammer down rails at record speed.",
      turns: [
        { years: "1865–1866", place: "The Nebraska plains", hazard: "Rivers to cross and rails to haul",
          solve: "Build a bridge", did: "built a bridge", solveSub: "Get the rails over the river",
          setbacks: ["A flood washed out a bridge.", "The rail boat was stuck on a sandbar."],
          pic: "casement",
          story: { title: "Rails by steamboat",
            text: "At first no railroad from the East reached Omaha, so rails came up the Missouri River by steamboat. Out on the flat plains, crews could lay more than a mile of track a day." } },
        { years: "1867–1868", place: "The Rocky Mountains, Wyoming", hazard: "Sherman Summit and Dale Creek",
          solve: "Build a trestle", did: "built a trestle", solveSub: "A tall wooden bridge",
          setbacks: ["A blizzard froze the work.", "A rockslide blocked the pass."],
          pic: "dalecreek",
          story: { title: "Over the top",
            text: "Sherman Summit, 8,247 feet high, was the highest point on the whole railroad. Just past it, crews built a wooden bridge about 130 feet tall over Dale Creek." } },
        { years: "1868–1869", place: "The canyons of Utah", hazard: "Steep rock in Echo and Weber canyons",
          solve: "Bring up supplies", did: "brought up supplies", solveSub: "Rails, ties and food",
          setbacks: ["The supply train ran late.", "Rails came in bent."],
          pic: "tunnel3",
          story: { title: "Racing across Utah",
            text: "Mormon crews from Brigham Young's towns graded the roadbed through Utah. Union Pacific gangs once laid more than 7 miles of track in one day." } }
      ]
    }
  };

  function other(id) { return id === "cp" ? "up" : "cp"; }
  function scale(roadId) { return ROADS[roadId].route / ROADS.cp.route; }
  function between(rng, a, b) { return a + Math.round(rng() * (b - a)); }

  // What each card does for this railroad, in its own miles. Used for the card labels too.
  function cardInfo(roadId, turn, clear) {
    var k = scale(roadId), last = turn >= RULES.turns;
    var r = function (n) { return Math.round(n * k / 5) * 5; };
    return {
      push: { lo: r(RULES.push[0]) + (clear ? r(RULES.bonus) : 0), hi: r(RULES.push[1]) + (clear ? r(RULES.bonus) : 0),
        risk: clear ? 0 : RULES.setbackChance, setback: r(RULES.setback) },
      steady: { lo: r(RULES.steady[0]) + (clear ? r(RULES.bonus) : 0), hi: r(RULES.steady[1]) + (clear ? r(RULES.bonus) : 0) },
      solve: { lo: r(RULES.solve) + (last ? r(RULES.lastBonus) : 0), bonus: r(RULES.bonus), now: last }
    };
  }

  function newSide(roadId) {
    return { road: roadId, miles: 0, stars: RULES.maxStars, clear: false, log: [] };
  }

  function newGame(roadId) {
    return { turn: 1, you: newSide(roadId), rival: newSide(other(roadId)), over: false };
  }

  function canPush(side) { return side.stars > 0; }

  // Play one card for one side. Returns what happened (and changes the side).
  function play(side, choice, turn, rng) {
    var info = cardInfo(side.road, turn, side.clear);
    var res = { choice: choice, laid: 0, lost: 0, bonus: 0, setback: null, star: 0 };
    var wasClear = side.clear;
    side.clear = false;
    if (choice === "push") {
      if (!canPush(side)) choice = res.choice = "steady";
    }
    if (choice === "push") {
      res.laid = between(rng, info.push.lo, info.push.hi);
      side.stars -= 1; res.star = -1;
      if (!wasClear && rng() < RULES.setbackChance) {
        res.lost = info.push.setback;
        var list = ROADS[side.road].turns[turn - 1].setbacks;
        res.setback = list[Math.floor(rng() * list.length)];
      }
    } else if (choice === "steady") {
      res.laid = between(rng, info.steady.lo, info.steady.hi);
      if (side.stars < RULES.maxStars) { side.stars += 1; res.star = 1; }
    } else {
      res.laid = info.solve.lo;
      if (turn < RULES.turns) side.clear = true;
    }
    if (wasClear && res.choice !== "solve") res.bonus = info.solve.bonus;
    res.net = res.laid - res.lost;
    side.miles += res.net;
    side.log.push(res);
    return res;
  }

  // The rival railroad's crew boss: sensible but not perfect.
  function rivalChoice(side, turn, rng) {
    if (side.clear && canPush(side)) return "push";
    if (turn >= RULES.turns) return canPush(side) && rng() < 0.5 ? "push" : "solve";
    var x = rng();
    if (x < 0.55) return "steady";
    if (x < 0.8) return "solve";
    return canPush(side) ? "push" : "steady";
  }

  function share(side) { return side.miles / ROADS[side.road].route; }

  // Plays a whole turn: your card, then the rival's.
  function playTurn(s, choice, rng) {
    var turn = s.turn;
    var you = play(s.you, choice, turn, rng);
    var rival = play(s.rival, rivalChoice(s.rival, turn, rng), turn, rng);
    if (s.turn >= RULES.turns) s.over = true; else s.turn += 1;
    return { turn: turn, you: you, rival: rival };
  }

  // Who reached Promontory Summit first: the bigger share of its own route.
  function outcome(s) {
    var a = share(s.you), b = share(s.rival);
    var tie = Math.abs(a - b) < 0.01;
    return { won: !tie && a > b, tie: tie, you: a, rival: b };
  }

  var Rules = { RULES: RULES, ROADS: ROADS, other: other, scale: scale, cardInfo: cardInfo, newGame: newGame,
    canPush: canPush, play: play, playTurn: playTurn, rivalChoice: rivalChoice, share: share, outcome: outcome };
  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  if (typeof Phaser === "undefined" || typeof GHG === "undefined") return;

  // =====================================================================
  // 2. THE SCENE
  // =====================================================================
  var R = Rules;
  var C = { // the spec's palette, plus a few shades
    paper: 0xfaf3e0, paperDark: 0xeee2c2, pine: 0x3d5a45, gold: 0xd99b26, goldLight: 0xf5cf6b,
    crimson: 0xb8332a, navy: 0x1e3f66, ink: 0x221e1b, sky: 0xbfe0ef, skyTop: 0x8cc6e3, snow: 0xffffff,
    granite: 0x8a8580, graniteDark: 0x6c6762, sand: 0xe6cf98, grass: 0xa9c47f, grassDark: 0x86a35f,
    rock: 0xa87b55, rockDark: 0x7d5a3c, tie: 0x7a5233, rail: 0x55585c, white: 0xffffff, good: 0x3d7a3a, brass: 0xc99a3a
  };
  var CSS = {
    paper: "#faf3e0", ink: "#221e1b", muted: "#5b5247", pine: "#3d5a45", gold: "#d99b26",
    crimson: "#b8332a", navy: "#1e3f66", white: "#ffffff", good: "#2f6a2c"
  };
  var DISPLAY = GHG.FONT_DISPLAY;
  var BODY = GHG.FONT_BODY;
  function roadColor(id) { return id === "cp" ? C.crimson : C.navy; }
  function roadCss(id) { return id === "cp" ? CSS.crimson : CSS.navy; }
  function fmt(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function miles(n) { return fmt(n) + (Math.round(n) === 1 ? " mile" : " miles"); }

  // ---------- sound: tiny Web Audio effects, made on the fly ----------
  var Sound = {
    ctx: null, on: true,
    start: function () {
      if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { try { this.ctx = new AC(); } catch (e) { this.ctx = null; } }
    },
    tone: function (freq, t0, dur, type, vol, freqEnd) {
      if (!this.on || !this.ctx) return;
      var c = this.ctx, o = c.createOscillator(), g = c.createGain();
      var t = c.currentTime + t0;
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + dur + 0.05);
    },
    whistle: function () { this.tone(440, 0, 0.7, "triangle", 0.08); this.tone(554, 0, 0.7, "triangle", 0.07); },
    clank: function (t0) { this.tone(220, t0 || 0, 0.09, "square", 0.05, 180); },
    chime: function () { this.tone(880, 0, 0.9, "sine", 0.14); this.tone(1320, 0.01, 0.7, "sine", 0.08); },
    // DONE in American Morse, the code used on US telegraph lines in 1869. Returns its length in seconds.
    morse: function () {
      var u = 0.09, t = 0;
      var self = this;
      MORSE.forEach(function (letter) {
        letter.code.split("").forEach(function (ch) {
          if (ch === " ") { t += u * 2; return; }
          var d = ch === "." ? u : u * 3;
          self.tone(750, t, d, "sine", 0.12);
          t += d + u;
        });
        t += u * 3;
      });
      return t;
    }
  };
  // In American Morse, O is two dots with a short space between them (International Morse uses ---).
  var MORSE = [{ ch: "D", code: "-.." }, { ch: "O", code: ". ." }, { ch: "N", code: "-." }, { ch: "E", code: "." }];

  // Real photos and drawings from the 1860s, next to this file in img/. Credits: img/CREDITS.md.
  var BASE = (document.currentScript && document.currentScript.src)
    ? document.currentScript.src.replace(/[^\/?#]*([?#].*)?$/, "") : "../../games/" + SLUG + "/";
  var PICS = {
    capehorn: { file: "capehorn.jpg", caption: "A train on the Cape Horn ledge, seen from the valley 1,400 feet below. (Stereoview, Thomas Houseworth & Co., about 1868)" },
    chinese: { file: "chinese-workers.jpg", caption: "Chinese workers at work on the Central Pacific. Drawn for Harper's Weekly, December 1867." },
    jupiter: { file: "jupiter.jpg", caption: "Jupiter, the Central Pacific's engine, at Promontory Summit in May 1869. (Detail of a photo by Andrew J. Russell)" },
    casement: { file: "casement-train.jpg", caption: "General Jack Casement's construction train, home on wheels for a Union Pacific track gang. (Andrew J. Russell, 1868–1869)" },
    dalecreek: { file: "dale-creek.jpg", caption: "The wooden bridge over Dale Creek, Wyoming. (Andrew J. Russell, 1868)" },
    tunnel3: { file: "weber-tunnel.jpg", caption: "Union Pacific Tunnel No. 3, blasted through Weber Canyon, Utah. (Andrew J. Russell, 1869)" },
    lastrail: { file: "last-rail.jpg", caption: "The real moment: East and West shake hands at Promontory Summit, May 10, 1869. (Andrew J. Russell)" }
  };

  class GoldenSpike extends Phaser.Scene {
    // The title screen needs no pictures, so they all load in the background (see the end of
    // create) and phones get to the first screen quickly.
    // A photo scaled to fit a box (top-left at x, y). Returns its height, or 0 if it didn't load.
    pic(key, x, y, maxW, maxH, depth) {
      if (!key) return null;
      if (!this.textures.exists("gs-" + key)) { this.picMissing = true; return null; } // redrawn when it arrives
      var img = this.add_(this.add.image(x, y, "gs-" + key).setOrigin(0));
      var k = Math.min(maxW / img.width, maxH / img.height);
      img.setScale(k);
      var w = img.width * k, h = img.height * k;
      var frame = this.add_(this.add.rectangle(x - 3, y - 3, w + 6, h + 6, C.white).setOrigin(0).setStrokeStyle(1, 0x9b8f7a));
      if (depth) { frame.setDepth(depth); img.setDepth(depth + 1); }
      else img.setDepth(0.5);
      return { w: w, h: h };
    }
    create(data) {
      this.gameEntry = data && data.game;
      this.objs = [];
      this.anims_ = [];
      this.portrait = null;
      this.input.topOnly = true;
      this.makeTextures();
      if (data && data.road) this.startGame(data.road, true);
      else this.phase = "title";

      var self = this;
      this.onResize = function () { self.fitLayout(); };
      window.addEventListener("resize", this.onResize);
      this.input.on("pointerdown", function () { Sound.start(); });
      this.events.once("shutdown", function () { window.removeEventListener("resize", self.onResize); });
      this.fitLayout(true);
      GHG.loadInBackground(this, Object.keys(PICS).map(function (k) { return ["gs-" + k, BASE + "img/" + PICS[k].file]; }),
        function () { if (self.picMissing) self.render(false); });
    }

    makeTextures() {
      if (this.textures.exists("gs-puff")) return;
      var g = this.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1); g.fillCircle(16, 16, 16);
      g.generateTexture("gs-puff", 32, 32); g.clear();
      g.fillStyle(0xffe58a, 1); g.fillCircle(6, 6, 6);
      g.generateTexture("gs-spark", 12, 12);
      g.destroy();
    }

    // Phones held upright get a tall canvas so the cards and text stay big.
    fitLayout(force) {
      var portrait = window.innerWidth < 720 && window.innerHeight > window.innerWidth;
      if (portrait === this.portrait && !force) return;
      this.portrait = portrait;
      var w = portrait ? 600 : 960, h = portrait ? 960 : 600;
      if (GHG.setStageSize) GHG.setStageSize(this, w, h); else this.scale.setGameSize(w, h);
      this.W = w; this.H = h;
      this.render(false);
    }

    startGame(roadId, quiet) {
      this.s = R.newGame(roadId);
      this.rng = Math.random;
      this.last = null;
      this.taps = 0;
      this.phase = "turn";
      if (!quiet) { Sound.whistle(); this.render(true); }
    }

    // ---------- drawing helpers ----------
    add_(o) { this.objs.push(o); return o; }
    clearAll() {
      this.tweens.killAll();
      this.time.removeAllEvents();
      this.objs.forEach(function (o) { o.destroy(); });
      this.objs = [];
    }
    T(x, y, str, size, color, opts) {
      opts = opts || {};
      var st = {
        fontFamily: opts.display ? DISPLAY : BODY, fontSize: size + "px", color: color || CSS.ink,
        fontStyle: opts.bold ? "bold" : "normal", align: opts.align || "left", lineSpacing: opts.lineSpacing || 4
      };
      if (opts.wrap) st.wordWrap = { width: opts.wrap, useAdvancedWrap: true };
      var t = this.add_(this.add.text(x, y, str, st));
      if (opts.origin) t.setOrigin(opts.origin[0], opts.origin[1]);
      return t;
    }
    box(x, y, w, h, fill, alpha, stroke, strokeW) {
      var r = this.add_(this.add.rectangle(x, y, w, h, fill, alpha == null ? 1 : alpha).setOrigin(0));
      if (stroke != null) r.setStrokeStyle(strokeW || 2, stroke);
      return r;
    }
    // A big button. With enabled:false it is dimmed, and tapping it shows opts.why.
    btn(x, y, w, h, label, onClick, opts) {
      opts = opts || {};
      var enabled = opts.enabled !== false;
      var fill = opts.fill != null ? opts.fill : C.pine;
      var sh = this.box(x + 3, y + 4, w, h, 0x000000, 0.18);
      var r = this.box(x, y, w, h, fill, enabled ? 1 : 0.4, opts.stroke, opts.strokeW);
      var color = opts.color || CSS.white;
      var t = this.T(x + w / 2, y + h / 2, label, opts.size || this.F.btn, color,
        { bold: true, align: "center", origin: [0.5, 0.5], wrap: w - 16 });
      if (!enabled) t.setAlpha(0.8);
      if (opts.depth) { sh.setDepth(opts.depth); r.setDepth(opts.depth); t.setDepth(opts.depth + 1); }
      var self = this;
      if (enabled || opts.why) {
        r.setInteractive({ useHandCursor: true });
        r.on("pointerover", function () { r.setAlpha(enabled ? 0.88 : 0.3); });
        r.on("pointerout", function () { r.setAlpha(enabled ? 1 : 0.4); });
        r.on("pointerup", function () { if (enabled) onClick(); else self.say(opts.why); });
      }
      return r;
    }
    say(msg) {
      if (this.sayText) this.sayText.destroy();
      var W = this.W;
      var t = this.add.text(W / 2, this.H - 24, msg, {
        fontFamily: BODY, fontSize: this.F.small + "px", color: CSS.white, backgroundColor: "#221e1b",
        padding: { x: 14, y: 8 }, align: "center", wordWrap: { width: W - 60 }
      }).setOrigin(0.5, 1).setDepth(50);
      this.sayText = t;
      this.time.delayedCall(2600, function () { if (t.active) t.destroy(); });
    }
    star(g, x, y, r, filled) {
      var pts = [];
      for (var i = 0; i < 10; i++) {
        var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
        pts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr });
      }
      if (filled) { g.fillStyle(C.gold, 1); g.fillPoints(pts, true); }
      g.lineStyle(2, filled ? 0x9a6a10 : 0x9b8f7a, 1); g.strokePoints(pts, true);
    }

    // A storybook locomotive drawn with shapes. dir 1 faces right, -1 faces left.
    // Jupiter (Central Pacific): wood burner with a wide balloon stack.
    // No. 119 (Union Pacific): coal burner with a tall straight stack.
    loco(x, y, roadId, sc, dir) {
      var g = this.add.graphics();
      var col = roadColor(roadId);
      var d = dir || 1;
      var X = function (v) { return v * d; };
      // tender
      g.fillStyle(0x3a2f28, 1); g.fillRect(Math.min(X(-92), X(-56)), -34, 36, 26);
      g.fillStyle(roadId === "cp" ? 0x8a5a2b : 0x2b2b2b, 1); g.fillRect(Math.min(X(-90), X(-58)), -44, 32, 12); // wood or coal
      // cab
      g.fillStyle(col, 1); g.fillRect(Math.min(X(-54), X(-24)), -62, 30, 54);
      g.fillStyle(C.paper, 1); g.fillRect(Math.min(X(-48), X(-34)), -54, 14, 14);
      g.fillStyle(C.ink, 1); g.fillRect(Math.min(X(-58), X(-20)), -66, 38, 6);
      // boiler
      g.fillStyle(roadId === "cp" ? 0x2c4f7a : 0x23272b, 1); g.fillRect(Math.min(X(-24), X(40)), -40, 64, 26);
      g.fillStyle(C.brass, 1);
      [-12, 8, 28].forEach(function (v) { g.fillRect(Math.min(X(v), X(v + 4)), -40, 4, 26); });
      g.fillStyle(col, 1); g.fillRect(Math.min(X(-24), X(40)), -16, 64, 6);
      // dome and headlamp
      g.fillStyle(C.brass, 1); g.fillCircle(X(6), -42, 7);
      g.fillStyle(0x3a2f28, 1); g.fillRect(Math.min(X(34), X(46)), -56, 12, 12);
      g.fillStyle(C.goldLight, 1); g.fillCircle(X(46), -50, 4);
      // smokestack
      g.fillStyle(C.ink, 1);
      if (roadId === "cp") {
        g.fillRect(Math.min(X(22), X(30)), -58, 8, 18);
        g.fillTriangle(X(12), -78, X(40), -78, X(26), -56);
        g.fillStyle(C.brass, 1); g.fillRect(Math.min(X(12), X(40)), -82, 28, 5);
      } else {
        g.fillRect(Math.min(X(21), X(31)), -80, 10, 40);
        g.fillStyle(C.brass, 1); g.fillRect(Math.min(X(19), X(33)), -84, 14, 5);
      }
      // cowcatcher
      g.fillStyle(col, 1); g.fillTriangle(X(40), -14, X(40), 0, X(58), 0);
      // wheels
      g.fillStyle(C.ink, 1);
      [[-40, 9], [-8, 13], [22, 13], [-74, 7]].forEach(function (w) { g.fillCircle(X(w[0]), -4 + (13 - w[1]), w[1]); });
      g.fillStyle(col, 1);
      [[-8, 5], [22, 5]].forEach(function (w) { g.fillCircle(X(w[0]), -4, w[1]); });
      g.lineStyle(3, 0x9a9a9a, 1); g.lineBetween(X(-8), -4, X(22), -4);
      var cont = this.add_(this.add.container(x, y, [g]).setScale(sc));
      cont.stackX = (roadId === "cp" ? 26 : 26) * d; cont.stackY = roadId === "cp" ? -82 : -84;
      return cont;
    }
    puff(loco, rate) {
      var e = this.add_(this.add.particles(0, 0, "gs-puff", {
        speed: { min: 8, max: 26 }, angle: { min: 250, max: 290 }, scale: { start: 0.25, end: 0.8 },
        alpha: { start: 0.75, end: 0 }, lifespan: 900, frequency: rate || 140, tint: 0xf4f1ea
      }));
      e.startFollow(loco, loco.stackX * loco.scaleX, loco.stackY * loco.scaleY);
      return e;
    }

    // ---------- main render ----------
    render(animate) {
      this.picMissing = false;
      this.clearAll();
      this.sayText = null;
      var P = this.portrait;
      this.F = P ? { title: 40, big: 30, body: 24, small: 21, btn: 24 } : { title: 38, big: 28, body: 21, small: 18, btn: 22 };
      this.box(0, 0, this.W, this.H, C.paper);
      if (this.phase === "title") this.drawTitle();
      else if (this.phase === "turn") this.drawTurn(animate);
      else if (this.phase === "story") { this.drawTurn(false); this.drawStory(); }
      else if (this.phase === "finale") this.drawFinale(animate);
      else if (this.phase === "results") this.drawResults();
      this.drawSoundToggle();
    }

    drawSoundToggle() {
      var self = this, W = this.W;
      var t = this.T(W - 12, 10, Sound.on ? "Sound: on" : "Sound: off", 15, CSS.muted, { origin: [1, 0], bold: true });
      t.setDepth(40).setInteractive({ useHandCursor: true });
      t.on("pointerup", function () { Sound.on = !Sound.on; t.setText(Sound.on ? "Sound: on" : "Sound: off"); });
    }

    // ---------- title: pick your railroad ----------
    drawTitle() {
      var W = this.W, H = this.H, P = this.portrait, F = this.F, self = this;
      // poster banner
      var bh = P ? 190 : 150;
      this.box(0, 0, W, bh, C.ink);
      this.box(0, bh - 8, W, 8, C.gold);
      this.T(W / 2, P ? 38 : 26, "SACRAMENTO TO OMAHA · RACE TO UTAH!", P ? 18 : 17, "#f5cf6b", { bold: true, origin: [0.5, 0] });
      this.T(W / 2, P ? 66 : 50, "Golden Spike", P ? 54 : 52, CSS.paper, { display: true, bold: true, origin: [0.5, 0] });
      this.T(W / 2, P ? 132 : 110, "Pick your railroad. Three big turns. One golden spike.", F.small, "#e9dfc6", { origin: [0.5, 0], align: "center", wrap: W - 40 });

      var gap = 18, top = bh + (P ? 20 : 18);
      var cw = P ? W - 40 : (W - 40 - gap) / 2;
      var ch = P ? (H - top - 20 - gap) / 2 : H - top - 18;
      ["cp", "up"].forEach(function (id, i) {
        var rd = R.ROADS[id];
        var x = P ? 20 : 20 + i * (cw + gap);
        var y = P ? top + i * (ch + gap) : top;
        var col = roadColor(id);
        self.box(x + 3, y + 4, cw, ch, 0x000000, 0.15);
        var card = self.box(x, y, cw, ch, C.white, 1, col, 4);
        self.box(x, y, cw, 46, col);
        self.T(x + 16, y + 9, rd.name, F.big, CSS.white, { display: true, bold: true });
        self.T(x + cw - 14, y + 15, rd.dir, F.small - 2, CSS.white, { origin: [1, 0], bold: true });
        var lx = P ? x + cw - 90 : x + cw / 2, ly = P ? y + 132 : y + 150;
        var lo = self.loco(lx, ly, id, P ? 0.8 : 1.15, id === "cp" ? 1 : -1);
        self.puff(lo, 220);
        var tx = x + 16, ty = P ? y + 58 : y + 172;
        var lines = [
          ["Engine", rd.engine + " · " + rd.fuel.toLowerCase()],
          ["The land", rd.land],
          ["The crews", rd.crew]
        ];
        lines.forEach(function (ln, k) {
          var tw = P && k === 0 ? cw - 200 : cw - 32;
          if (P && k === 1) ty = Math.max(ty, y + 140);
          self.T(tx, ty, ln[0].toUpperCase(), F.small - 5, roadCss(id), { bold: true });
          var t = self.T(tx, ty + 15, ln[1], P ? F.small - 3 : F.small - 1, CSS.ink, { wrap: tw });
          ty += 19 + t.height + 6;
        });
        var bw = cw - 32;
        self.btn(x + 16, y + ch - 62, bw, 48, "Build the " + rd.name, function () {
          self.startGame(id);
        }, { fill: col });
        card.setInteractive({ useHandCursor: true });
        card.on("pointerup", function () { self.startGame(id); });
      });
    }

    // ---------- the race map ----------
    // Left half: the Central Pacific's 690 miles. Right half: the Union Pacific's 1,086 miles.
    mapGeom() {
      var W = this.W, P = this.portrait;
      var top = P ? 130 : 84, h = P ? 250 : 220;
      var x0 = 14, w = W - 28;
      var mid = x0 + w / 2;
      var sac = x0 + (P ? 50 : 62), oma = x0 + w - (P ? 50 : 62);
      var base = top + h - 54;
      return {
        top: top, h: h, x0: x0, w: w, mid: mid, base: base, sac: sac, oma: oma,
        cpX: function (m) { return sac + (mid - sac) * Math.min(1, m / 690); },
        upX: function (m) { return oma - (oma - mid) * Math.min(1, m / 1086); }
      };
    }

    drawMap(cpMiles, upMiles) {
      var G = this.mapGeom(), self = this, F = this.F, P = this.portrait;
      var g = this.add_(this.add.graphics());
      // sky
      g.fillGradientStyle(C.skyTop, C.skyTop, C.sky, C.sky, 1);
      g.fillRect(G.x0, G.top, G.w, G.h);
      // far mountains: the Sierra Nevada (left) and the Rockies and Wasatch (right)
      var peaks = function (fromX, toX, height, col, snow) {
        var n = Math.max(2, Math.round((toX - fromX) / 34));
        var step = (toX - fromX) / n;
        for (var i = 0; i < n; i++) {
          var px = fromX + step * i + step / 2, ph = height * (0.7 + 0.3 * Math.abs(Math.sin(i * 1.7 + fromX)));
          g.fillStyle(col, 1);
          g.fillTriangle(px - step * 0.9, G.base, px, G.base - ph, px + step * 0.9, G.base);
          if (snow) { g.fillStyle(C.snow, 1); g.fillTriangle(px - ph * 0.22, G.base - ph * 0.72, px, G.base - ph, px + ph * 0.22, G.base - ph * 0.72); }
        }
      };
      peaks(G.cpX(40), G.cpX(175), 92, C.granite, true);            // Sierra Nevada
      peaks(G.cpX(330), G.cpX(600), 34, 0xb79a76, false);           // Great Basin ranges
      peaks(G.upX(1060), G.upX(980), 46, C.rock, false);            // Wasatch
      peaks(G.upX(620), G.upX(505), 78, C.rockDark, true);          // Rockies (Laramie range)
      // ground: forest, desert, desert, plains
      var gy = G.base, gh = G.top + G.h - G.base;
      g.fillStyle(C.pine, 1); g.fillRect(G.x0, gy, G.cpX(175) - G.x0, gh);
      g.fillStyle(C.sand, 1); g.fillRect(G.cpX(175), gy, G.upX(560) - G.cpX(175), gh);
      g.fillStyle(C.grass, 1); g.fillRect(G.upX(560), gy, G.x0 + G.w - G.upX(560), gh);
      // pines and grass tufts
      for (var px = G.x0 + 8; px < G.cpX(160); px += 22) {
        g.fillStyle(0x2b4433, 1); g.fillTriangle(px - 7, gy + 30, px, gy + 10, px + 7, gy + 30);
      }
      g.fillStyle(C.grassDark, 1);
      for (var qx = G.upX(540); qx < G.x0 + G.w - 8; qx += 18) g.fillRect(qx, gy + 18 + (qx % 3) * 3, 6, 3);
      // the planned route
      g.lineStyle(2, 0x6b5d4a, 0.45);
      for (var dx = G.sac; dx < G.oma; dx += 14) g.lineBetween(dx, gy + 8, dx + 7, gy + 8);
      // laid track: ties and two rails
      this.trackG = this.add_(this.add.graphics());
      this.drawTrack(cpMiles, upMiles);
      // places
      var place = function (x, name, below, big) {
        g.fillStyle(C.ink, 1); g.fillCircle(x, gy + 8, big ? 7 : 5);
        g.fillStyle(C.paper, 1); g.fillCircle(x, gy + 8, big ? 3 : 2);
        self.T(x, below ? gy + 18 : G.top + 6, name, F.small - (big ? 1 : 4), CSS.ink,
          { bold: true, origin: [0.5, 0], align: "center", wrap: P ? 110 : 140 });
      };
      place(G.sac, "Sacramento", true);
      place(G.oma, "Omaha", true);
      if (!P) place(G.upX(549), "Sherman Summit", true);
      // Promontory Summit: the meeting place
      g.fillStyle(C.gold, 1); g.fillRect(G.mid - 2, G.top + 30, 4, gy - G.top - 22);
      this.T(G.mid, G.top + 6, "Promontory Summit", F.small - 1, CSS.ink, { bold: true, origin: [0.5, 0] });
      var sg = this.add_(this.add.graphics()); this.star(sg, G.mid, G.top + 40, 11, true);
      // region names
      var region = function (x, name) {
        self.T(x, G.top + 34, name, F.small - 5, "#2c3a44", { origin: [0.5, 0], bold: true }).setAlpha(0.75);
      };
      region(G.cpX(P ? 150 : 110), "SIERRA NEVADA");
      if (!P) region(G.cpX(420), "GREAT BASIN");
      region(G.upX(P ? 600 : 560), "ROCKIES");
      if (!P) region(G.upX(220), "GREAT PLAINS");
      // trains at their railheads
      var youCp = this.s.you.road === "cp";
      var sc = P ? 0.42 : 0.4;
      this.cpLoco = this.loco(G.cpX(cpMiles) - 58 * sc, gy + 4, "cp", sc, 1);
      this.upLoco = this.loco(G.upX(upMiles) + 58 * sc, gy + 4, "up", sc, -1);
      this.puff(this.cpLoco, 200); this.puff(this.upLoco, 200);
      // "You" tag over your train
      var mine = youCp ? this.cpLoco : this.upLoco;
      this.youTag = this.T(mine.x, gy - 52, "YOU", 14, CSS.white, { bold: true, origin: [0.5, 1] });
      this.youTag.setBackgroundColor(roadCss(this.s.you.road)).setPadding(6, 2, 6, 2);
      return G;
    }

    drawTrack(cpMiles, upMiles) {
      var G = this.mapGeom(), g = this.trackG, y = G.base + 8;
      g.clear();
      var seg = function (a, b, col) {
        var lo = Math.min(a, b), hi = Math.max(a, b);
        g.fillStyle(C.tie, 1);
        for (var x = lo; x <= hi; x += 6) g.fillRect(x - 1.5, y - 6, 3, 12);
        g.lineStyle(2, col, 1);
        g.lineBetween(lo, y - 3, hi, y - 3); g.lineBetween(lo, y + 3, hi, y + 3);
      };
      seg(G.sac, G.cpX(cpMiles), 0x5a2a26);
      seg(G.oma, G.upX(upMiles), 0x23344d);
    }

    // where each railroad stands (true miles)
    milesOf(roadId) { return this.s.you.road === roadId ? this.s.you.miles : this.s.rival.miles; }

    drawHud(cpMiles, upMiles) {
      var W = this.W, P = this.portrait, F = this.F, s = this.s, self = this;
      var turn = Math.min(s.turn, R.RULES.turns);
      if (this.phase === "story" && this.last) turn = this.last.turn;
      this.T(16, 12, "Turn " + turn + " of " + R.RULES.turns, F.big, CSS.ink, { display: true, bold: true });
      // crew stars
      var sx = P ? 210 : 230, sy = P ? 14 : 14;
      this.T(sx, sy + 4, "Crew strength", F.small - 2, CSS.muted, { bold: true });
      var g = this.add_(this.add.graphics());
      for (var i = 0; i < R.RULES.maxStars; i++) this.star(g, sx + 146 + i * 30, sy + 14, 12, i < s.you.stars);
      // progress: share of each route, meeting at Promontory in the middle
      var bx = P ? 16 : 470, bw = P ? W - 32 : W - bx - 120, by = P ? 98 : 44, bh = 14;
      var lab = function (id) {
        var m = id === "cp" ? cpMiles : upMiles;
        return (s.you.road === id ? "You: " : "") + fmt(Math.min(m, R.ROADS[id].route)) + " of " + fmt(R.ROADS[id].route) + " mi";
      };
      this.T(bx, by - 22, lab("cp"), F.small - 4, CSS.crimson, { bold: true });
      this.T(bx + bw, by - 22, lab("up"), F.small - 4, CSS.navy, { bold: true, origin: [1, 0] });
      this.box(bx, by, bw, bh, C.paperDark, 1, 0x9b8f7a, 1);
      var half = bw / 2;
      var cpW = half * Math.min(1, cpMiles / 690), upW = half * Math.min(1, upMiles / 1086);
      if (cpW > 0) this.box(bx, by, cpW, bh, C.crimson);
      if (upW > 0) this.box(bx + bw - upW, by, upW, bh, C.navy);
      this.box(bx + half - 1, by - 4, 2, bh + 8, C.gold);
    }

    drawTurn(animate) {
      var s = this.s, self = this, W = this.W, H = this.H, P = this.portrait, F = this.F;
      var cpNow = this.milesOf("cp"), upNow = this.milesOf("up");
      var cpFrom = cpNow, upFrom = upNow;
      if (animate && this.last) {
        cpFrom = cpNow - (s.you.road === "cp" ? this.last.you.net : this.last.rival.net);
        upFrom = upNow - (s.you.road === "up" ? this.last.you.net : this.last.rival.net);
      }
      this.drawHud(cpNow, upNow);
      var G = this.drawMap(cpFrom, upFrom);
      if (animate && this.last) this.animateTrack(G, cpFrom, upFrom, cpNow, upNow);
      if (this.phase === "story" || s.over) return;

      // what lies ahead
      var rd = R.ROADS[s.you.road], tt = rd.turns[s.turn - 1];
      var y = G.top + G.h + (P ? 14 : 10);
      this.T(16, y, tt.years.toUpperCase() + " · " + tt.place.toUpperCase(), F.small - 4, roadCss(s.you.road), { bold: true });
      var ahead = s.you.clear ? "The way ahead is clear! Bonus miles and no accidents this turn." : "Ahead: " + tt.hazard;
      if (s.turn === R.RULES.turns && !s.you.clear) ahead = "Final sprint to Promontory Summit! Ahead: " + tt.hazard.charAt(0).toLowerCase() + tt.hazard.slice(1);
      var at = this.T(16, y + 20, ahead, F.body, s.you.clear ? CSS.good : CSS.ink, { bold: true, wrap: W - 32 });

      // three big cards
      var info = R.cardInfo(s.you.road, s.turn, s.you.clear);
      var last = s.turn >= R.RULES.turns;
      var cards = [
        { id: "push", label: "Push hard!", icon: "bolt", fill: C.crimson,
          big: "+" + fmt(info.push.lo) + " to " + fmt(info.push.hi) + " miles",
          lines: ["Uses 1 crew star", info.push.risk ? "Half the time something goes wrong (lose " + fmt(info.push.setback) + ")" : "No accidents: the way is clear"],
          enabled: R.canPush(s.you), why: "Your crew is worn out. Pick Steady work so they can rest." },
        { id: "steady", label: "Steady work", icon: "hammer", fill: C.pine,
          big: "+" + fmt(info.steady.lo) + " to " + fmt(info.steady.hi) + " miles",
          lines: ["No risk", s.you.stars < R.RULES.maxStars ? "Crew rests: get 1 star back" : "Crew stays strong"] },
        { id: "solve", label: tt.solve, icon: "wrench", fill: C.navy,
          big: "+" + fmt(info.solve.lo) + " miles",
          lines: [tt.solveSub, last ? "Supplies arrive now: bonus included" : "Next turn: +" + fmt(info.solve.bonus) + " bonus miles and no accidents"] }
      ];
      var top = y + 30 + at.height, gap = 12;
      var cw = P ? W - 32 : (W - 32 - gap * 2) / 3;
      var ch = P ? (H - top - 16 - gap * 2) / 3 : H - top - 14;
      cards.forEach(function (c, i) {
        var x = P ? 16 : 16 + i * (cw + gap), cy = P ? top + i * (ch + gap) : top;
        self.choiceCard(x, cy, cw, ch, c);
      });
    }

    icon(x, y, kind, col) {
      var g = this.add_(this.add.graphics());
      g.fillStyle(col, 1);
      if (kind === "bolt") {
        g.fillPoints([{ x: x + 4, y: y - 16 }, { x: x - 9, y: y + 3 }, { x: x, y: y + 3 }, { x: x - 4, y: y + 16 }, { x: x + 9, y: y - 3 }, { x: x, y: y - 3 }], true);
      } else if (kind === "hammer") {
        g.fillRect(x - 2, y - 6, 5, 22);
        g.fillRect(x - 11, y - 14, 22, 9);
      } else {
        g.lineStyle(5, col, 1); g.strokeCircle(x, y - 6, 8);
        g.fillRect(x - 2.5, y, 5, 16);
        g.fillStyle(0xffffff, 1); g.fillRect(x - 3, y - 16, 6, 8);
      }
      return g;
    }

    choiceCard(x, y, w, h, c) {
      var self = this, F = this.F, P = this.portrait;
      var on = c.enabled !== false;
      this.box(x + 3, y + 4, w, h, 0x000000, 0.16);
      var r = this.box(x, y, w, h, C.white, on ? 1 : 0.55, c.fill, 4);
      var head = P ? 0 : 50;
      if (P) {
        this.box(x, y, 64, h, c.fill, on ? 1 : 0.45);
        this.icon(x + 32, y + h / 2, c.icon, C.white);
        var tx = x + 80, tw = w - 92;
        this.T(tx, y + 10, c.label, F.big, roadCssFrom(c.fill), { display: true, bold: true });
        this.T(tx, y + 12 + F.big * 1.2, c.big, F.body, CSS.ink, { bold: true });
        this.T(tx, y + 16 + F.big * 1.2 + F.body * 1.3, c.lines.join(". ") + ".", F.small - 2, CSS.muted, { wrap: tw });
      } else {
        this.box(x, y, w, head, c.fill, on ? 1 : 0.45);
        this.icon(x + 28, y + head / 2, c.icon, C.white);
        this.T(x + 50, y + head / 2, c.label, F.big - 2, CSS.white, { display: true, bold: true, origin: [0, 0.5] });
        this.T(x + 14, y + head + 12, c.big, F.body + 1, CSS.ink, { bold: true, wrap: w - 28 });
        var ly = y + head + 16 + (F.body + 1) * 1.35;
        c.lines.forEach(function (ln) {
          var t = self.T(x + 14, ly, "• " + ln, F.small - 1, CSS.muted, { wrap: w - 28 });
          ly += t.height + 6;
        });
      }
      if (!on) this.T(x + w - 12, y + h - 10, "Crew too tired", F.small - 3, CSS.crimson, { bold: true, origin: [1, 1] });
      r.setInteractive({ useHandCursor: true });
      r.on("pointerover", function () { r.setFillStyle(on ? 0xfff8e6 : C.white, on ? 1 : 0.55); });
      r.on("pointerout", function () { r.setFillStyle(C.white, on ? 1 : 0.55); });
      r.on("pointerup", function () {
        if (!on) { self.say(c.why); return; }
        self.choose(c.id);
      });
    }

    choose(id) {
      if (this.busy) return;
      this.hintShown = true;
      this.last = R.playTurn(this.s, id, this.rng);
      this.phase = "turn";
      this.busy = true;
      this.render(true);
    }

    animateTrack(G, cpFrom, upFrom, cpTo, upTo) {
      var self = this;
      var v = { t: 0 };
      var dur = 1500;
      var clanks = 0;
      this.add_(this.tweens.add({
        targets: v, t: 1, duration: dur, ease: "Sine.easeInOut",
        onUpdate: function () {
          var cp = cpFrom + (cpTo - cpFrom) * v.t, up = upFrom + (upTo - upFrom) * v.t;
          self.drawTrack(cp, up);
          self.cpLoco.x = G.cpX(cp) - 58 * self.cpLoco.scaleX;
          self.upLoco.x = G.upX(up) + 58 * self.upLoco.scaleX;
          var mine = self.s.you.road === "cp" ? self.cpLoco : self.upLoco;
          self.youTag.x = mine.x;
          var n = Math.floor(v.t * 8);
          if (n > clanks) { clanks = n; Sound.clank(); }
        },
        onComplete: function () {
          self.time.delayedCall(250, function () {
            self.busy = false;
            self.phase = "story";
            self.render(false);
          });
        }
      }));
      Sound.whistle();
    }

    // ---------- the story card between turns ----------
    drawStory() {
      var W = this.W, H = this.H, F = this.F, P = this.portrait, self = this, L = this.last, s = this.s;
      var you = R.ROADS[s.you.road], riv = R.ROADS[s.rival.road];
      var tt = you.turns[L.turn - 1];
      this.box(0, 0, W, H, 0x000000, 0.45).setInteractive();
      var cw = P ? W - 40 : 800, cx = (W - cw) / 2;
      var cy = 20, chMax = H - 40;
      var first = this.objs.length;
      var card = this.box(cx, cy, cw, chMax, C.paper, 1, C.gold, 4);
      var y = cy + 18;
      // what happened
      var verb = { push: "You pushed hard", steady: "You did steady work", solve: "You " + tt.did };
      var line = verb[L.you.choice] + ": +" + miles(L.you.laid) + (L.you.bonus ? " (with bonus)" : "") + ".";
      this.T(cx + 22, y, "THIS TURN", F.small - 4, roadCss(s.you.road), { bold: true }); y += 20;
      var t1 = this.T(cx + 22, y, line, F.body, CSS.ink, { bold: true, wrap: cw - 44 }); y += t1.height + 4;
      if (L.you.setback) {
        var t2 = this.T(cx + 22, y, "Oh no! " + L.you.setback + " You lost " + miles(L.you.lost) + ".", F.body - 1, CSS.crimson, { bold: true, wrap: cw - 44 });
        y += t2.height + 4;
      }
      if (L.you.choice === "solve" && L.turn < R.RULES.turns) {
        var t3 = this.T(cx + 22, y, "The way ahead is clear for next turn!", F.body - 1, CSS.good, { bold: true, wrap: cw - 44 });
        y += t3.height + 4;
      }
      var rv = { push: "pushed hard", steady: "did steady work", solve: "cleared the way ahead" }[L.rival.choice];
      var t4 = this.T(cx + 22, y, capital(riv.the) + " " + rv + ": +" + fmt(L.rival.net) + " of its " + fmt(riv.route) + " miles" + (L.rival.setback ? ", after a setback" : "") + ".",
        F.small, CSS.muted, { wrap: cw - 44 });
      y += t4.height + 14;
      // the story
      this.box(cx + 22, y, cw - 44, 2, C.gold); y += 14;
      var tx = cx + 22, tw = cw - 44, py = y, picBottom = y;
      if (P) {
        var ph = this.pic(tt.pic, cx + 25, y + 3, cw - 50, 230);
        if (ph) {
          var cap = this.T(cx + 22, y + ph.h + 12, PICS[tt.pic].caption, F.small - 5, CSS.muted, { wrap: cw - 44 });
          y += ph.h + 18 + cap.height + 10;
        }
      } else {
        var pw = 250;
        var ph2 = this.pic(tt.pic, cx + 25, y + 3, pw, 210);
        if (ph2) {
          var cap2 = this.T(cx + 22, y + ph2.h + 12, PICS[tt.pic].caption, F.small - 5, CSS.muted, { wrap: ph2.w + 6 });
          picBottom = y + ph2.h + 12 + cap2.height;
          tx = cx + 22 + ph2.w + 26; tw = cx + cw - 22 - tx;
        }
      }
      var badge = this.add_(this.add.graphics());
      badge.fillStyle(roadColor(s.you.road), 1); badge.fillCircle(tx + 24, y + 26, 24);
      this.star(badge, tx + 24, y + 26, 14, true);
      var tl = this.T(tx + 60, y + 26, tt.story.title, F.big, CSS.ink, { display: true, bold: true, wrap: tw - 60, origin: [0, 0.5] });
      y += Math.max(56, tl.height + 12);
      var st = this.T(tx, y, tt.story.text, F.body, CSS.ink, { wrap: tw, lineSpacing: 6 });
      y = Math.max(y + st.height, picBottom) + 22;
      var label = s.over ? "On to Promontory Summit!" : "Next turn";
      var bw = P ? cw - 44 : 300;
      this.btn(cx + cw - 22 - bw, y, bw, 54, label, function () {
        self.phase = s.over ? "finale" : "turn";
        self.render(true);
      }, { fill: roadColor(s.you.road) });
      var ch = y + 54 + 22 - cy;
      card.setSize(cw, ch);
      // center the card on the stage
      var off = Math.max(0, (H - ch) / 2 - cy);
      if (off) for (var i = first; i < this.objs.length; i++) this.objs[i].y += off;
    }

    // ---------- finale: May 10, 1869 ----------
    drawFinale(animate) {
      var W = this.W, H = this.H, F = this.F, P = this.portrait, self = this, s = this.s;
      var g = this.add_(this.add.graphics());
      var gy = P ? 560 : 466;
      g.fillGradientStyle(C.skyTop, C.skyTop, C.sky, C.sky, 1); g.fillRect(0, 0, W, gy);
      // the Promontory Mountains behind
      g.fillStyle(0xb79a76, 1);
      g.fillTriangle(-40, gy, W * 0.22, gy - 140, W * 0.5, gy);
      g.fillTriangle(W * 0.35, gy, W * 0.68, gy - 110, W + 60, gy);
      g.fillStyle(C.sand, 1); g.fillRect(0, gy, W, H - gy);
      this.T(W / 2, P ? 26 : 16, "MAY 10, 1869 · PROMONTORY SUMMIT, UTAH TERRITORY", F.small - 3, CSS.ink, { bold: true, origin: [0.5, 0], align: "center", wrap: W - 40 });
      this.prompt = this.T(W / 2, P ? 58 : 42, "Tap the golden spike to connect the nation!", F.big, CSS.ink, { display: true, bold: true, origin: [0.5, 0], align: "center", wrap: W - 40 });
      // telegraph poles and wire, east and west
      var wireY = P ? 250 : 196;
      g.fillStyle(0x6b4e33, 1);
      [0.06, 0.2, 0.8, 0.94].forEach(function (f) { g.fillRect(W * f - 3, wireY, 6, gy - wireY); g.fillRect(W * f - 16, wireY + 6, 32, 4); });
      this.wire = this.add_(this.add.graphics());
      this.drawWire(wireY, gy, 0x3a3a3a, 2);
      // track and the laurel tie
      g.fillStyle(C.tie, 1);
      for (var x = 0; x < W; x += 18) g.fillRect(x, gy + 6, 8, 14);
      g.lineStyle(4, C.rail, 1); g.lineBetween(0, gy + 9, W, gy + 9); g.lineBetween(0, gy + 17, W, gy + 17);
      g.fillStyle(0x5a3a22, 1); g.fillRect(W / 2 - 24, gy + 4, 48, 18);       // the laurel tie
      // crowds from both railroads
      var crowd = function (from, to, col) {
        for (var i = 0; i < 7; i++) {
          var cx = from + (to - from) * (i / 6), cy = gy + (P ? 120 : 52) + (i % 2) * 18;
          g.fillStyle(0x3b2f27, 1); g.fillCircle(cx, cy - 22, 8);
          g.fillStyle(col, 1); g.fillRect(cx - 8, cy - 14, 16, 26);
          g.fillStyle(C.ink, 1); g.fillRect(cx - 10, cy - 31, 20, 4);
        }
      };
      crowd(W * 0.04, W * 0.28, C.crimson);
      crowd(W * 0.72, W * 0.96, C.navy);
      // the golden spike
      this.spikeY = gy - 26;
      this.spike = this.add_(this.add.container(W / 2, this.spikeY));
      var sp = this.add.graphics();
      sp.fillStyle(C.gold, 1); sp.fillRect(-4, 0, 8, 26); sp.fillTriangle(-4, 26, 4, 26, 0, 34);
      sp.fillStyle(C.goldLight, 1); sp.fillRect(-9, -4, 18, 6);
      this.spike.add(sp);
      var hit = this.add_(this.add.zone(W / 2, gy - 30, 140, 110).setInteractive({ useHandCursor: true }));
      // the silver maul
      this.maul = this.add_(this.add.container(W / 2 + 46, this.spikeY - 40));
      var mg = this.add.graphics();
      mg.fillStyle(0x7a5233, 1); mg.fillRect(-3, -6, 6, 70);
      mg.fillStyle(0xd8dde2, 1); mg.fillRect(-20, -18, 40, 16);
      this.maul.add(mg); this.maul.setAngle(-20).setAlpha(0);
      // the two engines roll in and stop nose to nose
      var sc = P ? 0.95 : 1.05;
      var cpL = this.loco(animate ? -160 : W / 2 - 92 * sc, gy + 4, "cp", sc, 1);
      var upL = this.loco(animate ? W + 160 : W / 2 + 92 * sc, gy + 4, "up", sc, -1);
      this.puff(cpL, 160); this.puff(upL, 160);
      var n1 = this.T(W / 2 - 150 * sc, gy + 30, "Jupiter", F.small, CSS.crimson, { bold: true, origin: [0.5, 0] });
      var n2 = this.T(W / 2 + 150 * sc, gy + 30, "No. 119", F.small, CSS.navy, { bold: true, origin: [0.5, 0] });
      if (animate) { n1.setAlpha(0); n2.setAlpha(0); this.add_(this.tweens.add({ targets: [n1, n2], alpha: 1, delay: 2000, duration: 300 })); }
      this.glow = this.add_(this.add.circle(W / 2, this.spikeY + 12, 26, C.goldLight, 0.55));
      this.add_(this.tweens.add({ targets: this.glow, scale: 1.6, alpha: 0, duration: 900, repeat: -1 }));
      this.taps = 0;
      this.done = false;
      if (animate) {
        this.busy = true;
        this.add_(this.tweens.add({ targets: cpL, x: W / 2 - 92 * sc, duration: 2200, ease: "Cubic.easeOut" }));
        this.add_(this.tweens.add({ targets: upL, x: W / 2 + 92 * sc, duration: 2200, ease: "Cubic.easeOut",
          onComplete: function () { self.busy = false; Sound.whistle(); } }));
      }
      this.sparks = this.add_(this.add.particles(0, 0, "gs-spark", {
        speed: { min: 80, max: 220 }, angle: { min: 200, max: 340 }, scale: { start: 0.8, end: 0 },
        lifespan: 500, gravityY: 300, emitting: false
      }));
      this.wireY = wireY; this.gy = gy;
      hit.on("pointerup", function () { self.hammer(); });
    }

    drawWire(wireY, gy, col, wdt) {
      var W = this.W, g = this.wire;
      g.clear(); g.lineStyle(wdt, col, 1);
      g.beginPath(); g.moveTo(-10, wireY + 8);
      [0.06, 0.2].forEach(function (f) { g.lineTo(W * f, wireY + 8); });
      g.lineTo(W / 2, gy - 34);
      g.lineTo(W * 0.8, wireY + 8); g.lineTo(W * 0.94, wireY + 8); g.lineTo(W + 10, wireY + 8);
      g.strokePath();
    }

    hammer() {
      if (this.busy || this.done) return;
      var self = this, W = this.W;
      this.taps += 1;
      this.maul.setAlpha(1);
      this.busy = true;
      this.tweens.add({ targets: this.maul, angle: -95, duration: 120, yoyo: true, ease: "Quad.easeIn",
        onYoyo: function () {
          Sound.chime();
          self.sparks.explode(18, W / 2, self.spikeY);
          self.spike.y = self.spikeY + self.taps * 4;
          if (self.glow) { self.glow.destroy(); self.glow = null; }
        },
        onComplete: function () {
          self.busy = false;
          if (self.taps >= 3) self.sendDone();
          else self.prompt.setText(self.taps === 1 ? "Clang! Tap again!" : "One more tap!");
        }
      });
    }

    sendDone() {
      var self = this, W = this.W, H = this.H, F = this.F, P = this.portrait;
      this.done = true;
      this.prompt.setText("The telegraph sends one word, east and west...");
      var len = Sound.morse();
      // the wire flashes
      var flashes = 0;
      this.time.addEvent({ delay: 160, repeat: 13, callback: function () {
        flashes++;
        self.drawWire(self.wireY, self.gy, flashes % 2 ? 0xffd84a : 0x3a3a3a, flashes % 2 ? 5 : 2);
        self.sparks.explode(6, flashes % 4 < 2 ? W * 0.06 : W * 0.94, self.wireY + 8);
      } });
      // D - O - N - E, one letter at a time, with its American Morse code under it
      var by = P ? 120 : 88, cw = P ? 520 : 560;
      var panel = this.box((W - cw) / 2, by, cw, P ? 112 : 104, C.ink, 0.92, C.gold, 3);
      panel.setDepth(10);
      var step = cw / 4;
      MORSE.forEach(function (m, i) {
        var x = (W - cw) / 2 + step * i + step / 2;
        var t = self.T(x, by + 8, m.ch, P ? 54 : 52, "#f5cf6b", { display: true, bold: true, origin: [0.5, 0] }).setDepth(11).setAlpha(0);
        var code = m.code.replace(/\./g, "•").replace(/-/g, "—");
        var c = self.T(x, by + (P ? 74 : 68), code, 22, CSS.paper, { bold: true, origin: [0.5, 0] }).setDepth(11).setAlpha(0);
        self.tweens.add({ targets: [t, c], alpha: 1, delay: 200 + i * 520, duration: 250 });
      });
      this.time.delayedCall(Math.max(2600, len * 1000 + 600), function () {
        self.prompt.setText("DONE! The nation is connected.");
        var cy = P ? 246 : 202, cw = P ? W - 40 : 900, cx = (W - cw) / 2;
        var card = self.box(cx, cy, cw, 10, C.paper, 1, C.gold, 3).setDepth(10);
        var fact = "Fun fact: Leland Stanford swung at the real spike and missed! The telegraph operator tapped out DONE by hand anyway.";
        var gone = "Thousands of Chinese workers built the Central Pacific, but none of them appear in this famous photo.";
        var bw, y;
        if (P) {
          var ph = self.pic("lastrail", cx + 18, cy + 18, cw - 36, 300, 11) || { w: 0, h: -12 };
          y = cy + 18 + ph.h + 10;
          [[PICS.lastrail.caption, CSS.muted, false, F.small - 4], [fact, CSS.ink, true, F.small - 1], [gone, CSS.ink, false, F.small - 2]].forEach(function (t) {
            var o = self.T(cx + 18, y, t[0], t[3], t[1], { wrap: cw - 36, bold: t[2] }).setDepth(11);
            y += o.height + 8;
          });
          bw = cw - 36;
          self.btn(cx + 18, y + 4, bw, 52, "See who won", function () { self.phase = "results"; self.render(false); },
            { fill: roadColor(self.s.you.road), depth: 11 });
          y += 4 + 52 + 18;
        } else {
          var ph2 = self.pic("lastrail", cx + 16, cy + 16, 460, 350, 11) || { w: 0, h: 0 };
          var tx = cx + 16 + ph2.w + 24, tw = cx + cw - 16 - tx;
          y = cy + 18;
          [[fact, CSS.ink, true, F.small], [gone, CSS.ink, false, F.small - 1], [PICS.lastrail.caption, CSS.muted, false, F.small - 4]].forEach(function (t) {
            var o = self.T(tx, y, t[0], t[3], t[1], { wrap: tw, bold: t[2] }).setDepth(11);
            y += o.height + 12;
          });
          bw = tw;
          var by = Math.max(y + 4, cy + 16 + ph2.h - 52);
          self.btn(tx, by, bw, 52, "See who won", function () { self.phase = "results"; self.render(false); },
            { fill: roadColor(self.s.you.road), depth: 11 });
          y = Math.max(by + 52, cy + 16 + ph2.h) + 16;
        }
        card.setSize(cw, y - cy);
      });
    }

    // ---------- results ----------
    drawResults() {
      var W = this.W, H = this.H, F = this.F, P = this.portrait, s = this.s, self = this;
      var o = R.outcome(s), you = R.ROADS[s.you.road], riv = R.ROADS[s.rival.road];
      var col = roadColor(s.you.road);
      // banner
      var bh = P ? 150 : 108;
      this.box(0, 0, W, bh, o.won ? C.gold : col);
      var head = o.won ? "Track-laying champion!" : o.tie ? "A photo finish!" : capital(riv.the) + " got there first";
      var sub = o.won ? "Your " + you.name + " crews reached Promontory Summit first." :
        o.tie ? "Both railroads reached Promontory Summit at the same moment." :
        "In the end your crews built all " + fmt(you.route) + " miles too. Try a new plan!";
      this.T(W / 2, P ? 30 : 16, head, P ? 38 : 40, o.won ? CSS.ink : CSS.white, { display: true, bold: true, origin: [0.5, 0], align: "center", wrap: W - 40 });
      this.T(W / 2, P ? 96 : 66, sub, F.small, o.won ? CSS.ink : CSS.white, { origin: [0.5, 0], align: "center", wrap: W - 40 });
      // scoreboard: how much of its route each railroad had built when the race ended
      var y = bh + 16;
      this.T(20, y, "WHERE EACH CREW GOT IN THREE TURNS", F.small - 4, CSS.muted, { bold: true }); y += 22;
      var firstSide = o.won || o.tie ? s.you : s.rival;
      var row = function (side, rd, label) {
        var sh = R.share(side), there = sh >= 1;
        var place = o.tie ? "" : side === firstSide ? " · 1st" : " · 2nd";
        var right = there ? "Reached Promontory" + place : fmt(side.miles) + " of " + fmt(rd.route) + " miles" + place;
        self.T(20, y, label + rd.name, F.body, roadCss(rd.id), { bold: true });
        self.T(W - 20, y, right, F.body, CSS.ink, { origin: [1, 0], bold: true });
        y += F.body * 1.4;
        var bw = W - 40;
        self.box(20, y, bw, 14, C.paperDark, 1, 0x9b8f7a, 1);
        self.box(20, y, bw * Math.min(1, sh), 14, roadColor(rd.id));
        y += 24;
      };
      row(s.you, you, "You: ");
      row(s.rival, riv, "");
      // the real history
      y += 6;
      var hx = 20, hw = W - 40;
      var real = "In real life the Union Pacific built 1,086 miles and the Central Pacific 690. Both were paid by the mile, so their crews graded past each other in Utah until Congress picked Promontory Summit as the meeting place.";
      var t = this.T(hx, y, real, F.small - 1, CSS.ink, { wrap: hw }); y += t.height + 12;
      // quote card
      var qh0 = y;
      var q = "“As a class they are quiet, peaceable, patient, industrious and economical.” Leland Stanford, president of the Central Pacific, about its Chinese workers (1865). They were paid less than white workers, and in 1867 thousands of them went on strike for fair pay.";
      var qt = this.T(hx + 16, y + 12, q, F.small - 1, CSS.ink, { wrap: hw - 32, lineSpacing: 5 });
      var qb = this.box(hx, qh0, hw, qt.height + 24, C.white, 1, C.gold, 2);
      qb.setDepth(-1);
      this.box(hx, qh0, 6, qt.height + 24, C.gold);
      y += qt.height + 24 + 14;
      // buttons
      var bh2 = 52, gap = 12;
      var btns = [
        ["Play again", function () { self.startGame(s.you.road); }, col],
        ["Switch railroads", function () { self.startGame(s.rival.road); }, roadColor(s.rival.road)],
        ["Back to the journeys", function () {
          GHG.finish(self, { won: o.won, summary: "You drove the Golden Spike with " + you.the + (o.won ? " and got there first" : "") });
        }, C.pine]
      ];
      if (P) {
        var by = Math.min(y, H - 3 * (bh2 + gap) - 10);
        btns.forEach(function (b, i) { self.btn(20, by + i * (bh2 + gap), W - 40, bh2, b[0], b[1], { fill: b[2] }); });
      } else {
        var bw = (W - 40 - gap * 2) / 3, by2 = Math.min(y, H - bh2 - 14);
        btns.forEach(function (b, i) { self.btn(20 + i * (bw + gap), by2, bw, bh2, b[0], b[1], { fill: b[2] }); });
      }
    }
  }

  function capital(str) { return str.charAt(0).toUpperCase() + str.slice(1); }
  function roadCssFrom(fill) {
    return fill === C.crimson ? CSS.crimson : fill === C.navy ? CSS.navy : CSS.pine;
  }

  GHG.registerScene(SLUG, GoldenSpike);
})();
