/*
  Red & Blue Stamps: The 1943 Home Front Shopping Game
  (games/home-front-rationing/scene.js)

  For younger players (ages 8-11). It is April 1943 and Mom sends you to the corner market
  with the family's War Ration Book Two. Every rationed food has two prices: money and points.
  Red points pay for meat, butter, margarine and cheese. Blue points pay for canned foods.
  Chicken, eggs, bread, potatoes and fresh vegetables cost no points at all.

  Four shopping weeks (April 4, 11, 18 and 25, 1943). Each week Mom's note asks for four things
  and the family needs five dinners. A week scores up to 9: one for each thing on the note, one
  for each dinner (up to 5).

  The history the numbers follow (sources are listed in the game's "About this game" screen):
  - Red points: 16 per person per week (64 for a family of four). One new red letter a week:
    B on April 4, C on April 11, D on April 18, E on April 25. A-D were good until April 30,
    so red points you don't spend carry over to the next week.
  - Blue points: 48 per person for the whole month (192 for the family). Blue D, E and F were
    good April 1-30, so they have to last all four weeks.
  - Stamps came in 8, 5, 2 and 1 points. Grocers could give change in 1-point stamps
    (red and blue tokens came later, on February 27, 1944).

  This file has two halves:
    1. The rules (plain JavaScript, no Phaser). They also run in Node for balance tests:
       require("./scene.js") returns them (see tools/red-blue-stamps/sim.js).
    2. The Phaser scene, registered with the hub as "home-front-rationing".

  No saving: every game starts fresh (project rule). The thumbs up / down bar comes from the hub.
*/
(function () {
  "use strict";
  var SLUG = "home-front-rationing";

  // =====================================================================
  // 1. RULES
  // =====================================================================

  var RULES = {
    weeks: 4,
    cash: 375,          // cents Mom gives you each week
    maxEach: 2,         // you can carry home at most 2 of any one thing
    dinners: 5,         // dinners the family needs each week
    redPerWeek: 64,     // 16 points x 4 people
    bluePerMonth: 192,  // 48 points x 4 people
    denoms: [8, 5, 2, 1]
  };

  // Points and prices come from an A&P ad, "Budget your ration points," in a Mount Clemens,
  // Michigan, newspaper on April 1, 1943 (page 12, Library of Congress). The pot roast is priced
  // like the ad's round steak (8 points, 35 cents a pound). Chicken, potatoes, bread and fresh
  // vegetables weren't in that ad, so their prices are rounded 1943 prices.
  // dinners: how many family dinners it makes on its own. tags: what it counts as on Mom's note.
  var ITEMS = [
    { id: "roast",    name: "Pot roast",        size: "3 lb beef round",  price: 105, red: 24, dinners: 2, tags: ["sunday"], icon: "roast" },
    { id: "chops",    name: "Pork chops",       size: "2 lb, center cut", price: 80,  red: 16, dinners: 1, tags: [],         icon: "chops" },
    { id: "bacon",    name: "Bacon",            size: "1 lb, sliced",     price: 45,  red: 8,  tags: ["breakfast"], icon: "bacon" },
    { id: "butter",   name: "Butter",           size: "1 lb",             price: 52,  red: 8,  tags: ["spread"], icon: "butter" },
    { id: "marg",     name: "Margarine",        size: "1 lb, color it yourself", price: 22, red: 5, tags: ["spread"], icon: "marg" },
    { id: "cheese",   name: "Cheddar cheese",   size: "1 lb",             price: 34,  red: 8,  tags: [], icon: "cheese" },
    { id: "peaches",  name: "Canned peaches",   size: "big can, 1 lb 13 oz", price: 19, blue: 16, tags: ["dessert"], icon: "can", can: 0xf2a541, can2: 0xffd27a },
    { id: "tomatoes", name: "Canned tomatoes",  size: "1 lb 4 oz can",    price: 10,  blue: 16, tags: ["veg"], icon: "can", can: 0xc8372d, can2: 0xff7a63 },
    { id: "beans",    name: "Green beans",      size: "1 lb 4 oz can",    price: 13,  blue: 14, tags: ["veg"], icon: "can", can: 0x4f8a3c, can2: 0x9fd17f },
    { id: "soup",     name: "Tomato soup",      size: "2 cans",           price: 13,  blue: 12, tags: [], icon: "soup" },
    { id: "baby",     name: "Baby food",        size: "4 cans",           price: 25,  blue: 4,  tags: ["baby"], icon: "baby" },
    { id: "chicken",  name: "Stewing chicken",  size: "about 3 lb",       price: 115, dinners: 1, tags: ["sunday"], icon: "chicken" },
    { id: "eggs",     name: "Eggs",             size: "1 dozen",          price: 47,  tags: ["breakfast"], icon: "eggs" },
    { id: "potatoes", name: "Potatoes",         size: "10 lb sack",       price: 45,  tags: [], icon: "potatoes" },
    { id: "bread",    name: "Bread",            size: "2 loaves",         price: 20,  tags: [], icon: "bread" },
    { id: "fresh",    name: "Carrots & cabbage", size: "fresh",           price: 25,  tags: ["veg"], icon: "fresh" }
  ];
  var BY_ID = {};
  ITEMS.forEach(function (it) { BY_ID[it.id] = it; });

  // Two-item suppers: each pair makes one dinner.
  var RECIPES = [
    { a: "cheese", b: "potatoes", name: "Potato & cheese bake", meatless: true },
    { a: "soup", b: "bread", name: "Soup & bread supper", meatless: true }
  ];

  var NEEDS = {
    breakfast: { text: "Something for breakfast", hint: "bacon or eggs" },
    spread:    { text: "Something to spread on bread", hint: "butter or margarine" },
    biscuits:  { text: "Butter for Grandma's biscuits", hint: "or a smart swap: margarine", tag: "spread" },
    veg:       { text: "A vegetable", hint: "canned or fresh" },
    baby:      { text: "Food for Baby Sister", hint: "baby food" },
    sunday:    { text: "Sunday dinner for Grandma", hint: "pot roast or chicken" },
    dessert:   { text: "Peaches for dessert", hint: "a sweet treat" },
    meatless:  { text: "One meatless supper", hint: "cheese & potatoes, or soup & bread" }
  };

  // Each week: its date, the red letter that becomes good, Mom's note (fixed needs plus extras
  // picked at random so replays differ), and what is different on the shelf.
  var WEEKS = [
    { date: "Week of April 4, 1943", letter: "B", fixed: ["breakfast", "spread", "veg"], extra: ["baby", "dessert"], pick: 1,
      note: "First week with the new red stamps! Get the family through the week: five dinners, plus what's on my list.",
      lesson: "Red points pay for meat, butter, margarine and cheese. Blue points pay for canned food. Chicken, eggs, bread and fresh vegetables cost no points!" },
    { date: "Week of April 11, 1943", letter: "C", fixed: ["sunday", "biscuits", "dessert", "veg"], extra: [], pick: 0,
      note: "Grandma is coming for Sunday dinner! Try for a roast or a chicken, butter for biscuits and canned peaches, or find smart swaps.",
      lesson: "Margarine costs fewer red points than butter (5 instead of 8). A chicken costs no points at all, but more money." },
    { date: "Week of April 18, 1943", letter: "D", fixed: ["breakfast", "meatless"], extra: ["veg", "baby", "spread"], pick: 2,
      soldOut: ["roast", "chops", "peaches"],
      note: "The beef and the canned peaches didn't come in. The trains are busy carrying soldiers and supplies. Make do with what's on the shelf!",
      lesson: "Even with plenty of stamps, families couldn't always get what they wanted. The store had to have it, too." },
    { date: "Week of April 25, 1943", letter: "E", fixed: ["veg", "breakfast"], extra: ["dessert", "spread", "baby", "meatless"], pick: 2,
      garden: true,
      note: "The last week of April. Our Victory Garden has its first greens, free! The blue stamps have to last until the 30th.",
      lesson: "Red stamps B, C and D run out on April 30, and so do blue D, E and F. Spend them wisely!" }
  ];

  function shuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function pool(n) { var p = {}; RULES.denoms.forEach(function (d) { p[d] = n; }); return p; }
  function poolTotal(p) { return RULES.denoms.reduce(function (s, d) { return s + d * p[d]; }, 0); }

  // Which stamps to tear out to pay `amount` points. Exact if possible (fewest stamps), otherwise
  // the smallest overpay, and the grocer gives change in 1-point stamps (allowed in 1943).
  function chooseStamps(p, amount) {
    if (amount <= 0) return { use: { 8: 0, 5: 0, 2: 0, 1: 0 }, change: 0 };
    var best = null;
    for (var a = 0; a <= p[8]; a++) for (var b = 0; b <= p[5]; b++) for (var c = 0; c <= p[2]; c++) for (var d = 0; d <= p[1]; d++) {
      var sum = 8 * a + 5 * b + 2 * c + d;
      if (sum < amount) continue;
      var over = sum - amount, n = a + b + c + d;
      if (!best || over < best.over || (over === best.over && n < best.n)) best = { over: over, n: n, use: { 8: a, 5: b, 2: c, 1: d } };
    }
    if (!best) return null;
    return { use: best.use, change: best.over };
  }
  function payStamps(p, amount) {
    var ch = chooseStamps(p, amount);
    if (!ch) return null;
    RULES.denoms.forEach(function (d) { p[d] -= ch.use[d]; });
    p[1] += ch.change;
    return ch;
  }

  function newGame(rng) {
    rng = rng || Math.random;
    var weeks = WEEKS.map(function (w) {
      return w.fixed.concat(shuffle(w.extra, rng).slice(0, w.pick));
    });
    var s = {
      week: 0, needs: weeks, red: pool(0), blue: pool(12), results: [], over: false
    };
    startWeek(s);
    return s;
  }

  function startWeek(s) {
    RULES.denoms.forEach(function (d) { s.red[d] += 4; }); // one new red letter for 4 people
    s.basket = {};
    s.cash = RULES.cash;
  }

  function weekDef(s) { return WEEKS[s.week]; }
  function soldOut(s, id) { return (weekDef(s).soldOut || []).indexOf(id) >= 0; }
  function priceOf(s, it) { return it.id === "fresh" && weekDef(s).garden ? 0 : it.price; }

  function basketTotals(s) {
    var t = { cash: 0, red: 0, blue: 0, items: 0 };
    Object.keys(s.basket).forEach(function (id) {
      var n = s.basket[id], it = BY_ID[id];
      t.cash += priceOf(s, it) * n; t.red += (it.red || 0) * n; t.blue += (it.blue || 0) * n; t.items += n;
    });
    return t;
  }
  function left(s) {
    var t = basketTotals(s);
    return { cash: s.cash - t.cash, red: poolTotal(s.red) - t.red, blue: poolTotal(s.blue) - t.blue };
  }

  // Can this item go in the basket? Returns null if yes, or the reason it can't.
  function whyNot(s, id) {
    var it = BY_ID[id], l = left(s);
    if (soldOut(s, id)) return "soldout";
    if ((s.basket[id] || 0) >= RULES.maxEach) return "max";
    if ((it.red || 0) > l.red) return "red";
    if ((it.blue || 0) > l.blue) return "blue";
    if (priceOf(s, it) > l.cash) return "cash";
    return null;
  }
  function add(s, id) { if (whyNot(s, id)) return false; s.basket[id] = (s.basket[id] || 0) + 1; return true; }
  function remove(s, id) { if (!s.basket[id]) return false; s.basket[id] -= 1; if (!s.basket[id]) delete s.basket[id]; return true; }

  // What dinners the basket makes.
  function dinners(basket) {
    var list = [];
    ITEMS.forEach(function (it) {
      var n = basket[it.id] || 0;
      if (it.dinners && n) list.push({ name: it.name, count: it.dinners * n, meatless: false });
    });
    RECIPES.forEach(function (r) {
      var n = Math.min(basket[r.a] || 0, basket[r.b] || 0);
      if (n) list.push({ name: r.name, count: n, meatless: r.meatless });
    });
    var total = list.reduce(function (a, d) { return a + d.count; }, 0);
    return { list: list, total: total, meatless: list.some(function (d) { return d.meatless; }) };
  }

  function needMet(needId, basket, din) {
    if (needId === "meatless") return din.meatless;
    var tag = NEEDS[needId].tag || needId;
    return Object.keys(basket).some(function (id) { return BY_ID[id].tags.indexOf(tag) >= 0; });
  }

  // Preview of how this week is going (used by the note card while you shop).
  function weekStatus(s) {
    var din = dinners(s.basket);
    var needs = s.needs[s.week].map(function (n) { return { id: n, met: needMet(n, s.basket, din) }; });
    var metCount = needs.filter(function (n) { return n.met; }).length;
    var score = metCount + Math.min(din.total, RULES.dinners);
    return { din: din, needs: needs, met: metCount, score: score };
  }

  function plateRating(score) {
    if (score >= 8) return { name: "Home front feast", level: 3 };
    if (score >= 5) return { name: "Simple & filling", level: 2 };
    return { name: "Empty plate", level: 1 };
  }

  // Ring up the basket: pay money and tear out stamps. Returns the week's result.
  function checkout(s) {
    var t = basketTotals(s), st = weekStatus(s);
    var redPaid = payStamps(s.red, t.red), bluePaid = payStamps(s.blue, t.blue);
    var res = {
      week: s.week, basket: Object.assign({}, s.basket), totals: t, status: st,
      redPaid: redPaid, bluePaid: bluePaid, cashLeft: s.cash - t.cash,
      warStamps: Math.floor((s.cash - t.cash) / 10), rating: plateRating(st.score)
    };
    s.results.push(res);
    return res;
  }
  function nextWeek(s) {
    if (s.week + 1 >= RULES.weeks) { s.over = true; return false; }
    s.week += 1; startWeek(s); return true;
  }

  function rank(total) {
    if (total >= 32) return { name: "Master Home Front Strategist", level: 3 };
    if (total >= 24) return { name: "Thrifty Ration Pro", level: 2 };
    return { name: "Junior Victory Planner", level: 1 };
  }
  function finalScore(s) {
    var total = s.results.reduce(function (a, r) { return a + r.status.score; }, 0);
    var war = s.results.reduce(function (a, r) { return a + r.warStamps; }, 0);
    return { total: total, max: RULES.weeks * 9, warStamps: war, rank: rank(total) };
  }

  var Rules = { RULES: RULES, ITEMS: ITEMS, BY_ID: BY_ID, RECIPES: RECIPES, NEEDS: NEEDS, WEEKS: WEEKS,
    newGame: newGame, nextWeek: nextWeek, weekDef: weekDef, soldOut: soldOut, priceOf: priceOf,
    basketTotals: basketTotals, left: left, whyNot: whyNot, add: add, remove: remove, dinners: dinners,
    weekStatus: weekStatus, checkout: checkout, chooseStamps: chooseStamps, poolTotal: poolTotal,
    plateRating: plateRating, finalScore: finalScore };
  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  if (typeof Phaser === "undefined" || typeof GHG === "undefined") return;

  // =====================================================================
  // 2. THE SCENE
  // =====================================================================
  var R = Rules;
  var C = { // the spec's palette, plus a few shades
    manila: 0xefe4c8, manilaDark: 0xd9c9a0, red: 0xb8332a, redLight: 0xf6dcd8, blue: 0x24558a, blueLight: 0xd9e5f2,
    green: 0x3b6e4c, greenLight: 0xdcebdd, kraft: 0xa67b4b, kraftDark: 0x7d5a35, cream: 0xfaf4e6, ink: 0x231f1c,
    white: 0xffffff, grey: 0x8b847a, gold: 0xd99b26, shelf: 0x8a6a45, wall: 0xf3ead2
  };
  var CSS = {
    cream: "#faf4e6", ink: "#231f1c", muted: "#5d544a", red: "#b8332a", blue: "#24558a", green: "#3b6e4c",
    white: "#ffffff", gold: "#d99b26", kraft: "#7d5a35"
  };
  // The real 1943 ad lives next to this file, in img/. Credit: img/CREDITS.md.
  var BASE = (document.currentScript && document.currentScript.src)
    ? document.currentScript.src.replace(/[^\/?#]*([?#].*)?$/, "") : "../../games/" + SLUG + "/";
  var AD_URL = BASE + "img/ap-ad-1943.jpg";
  var DISPLAY = GHG.FONT_DISPLAY, BODY = GHG.FONT_BODY, MONO = GHG.FONT_MONO;
  function money(c) { return "$" + (c / 100).toFixed(2); }
  function cents(c) { return c < 100 ? c + "¢" : money(c); }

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
      var c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + dur + 0.05);
    },
    // Stamp tear: a crisp burst of filtered noise.
    tear: function (t0) {
      if (!this.on || !this.ctx) return;
      var c = this.ctx, len = Math.floor(c.sampleRate * 0.08), buf = c.createBuffer(1, len, c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + (t0 || 0);
      src.buffer = buf; f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.8;
      g.gain.value = 0.35;
      src.connect(f); f.connect(g); g.connect(c.destination);
      src.start(t);
    },
    ding: function () { this.tone(1046, 0, 0.6, "sine", 0.12); this.tone(1568, 0.01, 0.5, "sine", 0.07); },
    knock: function () { this.tone(160, 0, 0.16, "triangle", 0.18, 130); this.tone(150, 0.12, 0.14, "triangle", 0.14, 120); }
  };

  class RedBlueStamps extends Phaser.Scene {
    create(data) {
      this.gameEntry = data && data.game;
      this.objs = [];
      this.portrait = null;
      this.phase = "title";
      this.input.topOnly = true;
      var self = this;
      this.onResize = function () { self.fitLayout(); };
      window.addEventListener("resize", this.onResize);
      this.input.on("pointerdown", function () { Sound.start(); });
      this.events.once("shutdown", function () { window.removeEventListener("resize", self.onResize); });
      this.fitLayout(true);
      // The 1943 ad is only shown near the end, so it loads in the background and the game starts sooner.
      GHG.loadInBackground(this, [["rbs-ad", AD_URL]], function () { if (self.phase === "ad") self.render(false); });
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

    newGame() {
      this.s = R.newGame(Math.random);
      this.phase = "intro";
      this.lastRes = null;
      this.render(true);
    }

    // ---------- drawing helpers ----------
    add_(o) { this.objs.push(o); return o; }
    clearAll() {
      this.tweens.killAll();
      this.time.removeAllEvents();
      this.objs.forEach(function (o) { o.destroy(); });
      this.objs = [];
      if (this.sayText) { this.sayText.destroy(); this.sayText = null; }
    }
    T(x, y, str, size, color, opts) {
      opts = opts || {};
      var st = {
        fontFamily: opts.display ? DISPLAY : (opts.mono ? MONO : BODY), fontSize: size + "px", color: color || CSS.ink,
        fontStyle: opts.bold ? "bold" : "normal", align: opts.align || "left", lineSpacing: opts.lineSpacing || 3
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
    btn(x, y, w, h, label, onClick, opts) {
      opts = opts || {};
      var fill = opts.fill != null ? opts.fill : C.green;
      this.box(x + 3, y + 4, w, h, 0x000000, 0.18);
      var r = this.box(x, y, w, h, fill, 1, opts.stroke, opts.strokeW);
      this.T(x + w / 2, y + h / 2, label, opts.size || this.F.btn, opts.color || CSS.white,
        { bold: true, align: "center", origin: [0.5, 0.5], wrap: w - 16 });
      r.setInteractive({ useHandCursor: true });
      r.on("pointerover", function () { r.setAlpha(0.88); });
      r.on("pointerout", function () { r.setAlpha(1); });
      r.on("pointerup", onClick);
      return r;
    }
    say(msg, color) {
      if (this.sayText) this.sayText.destroy();
      var t = this.add.text(this.W / 2, this.H - 18, msg, {
        fontFamily: BODY, fontSize: this.F.small + "px", color: CSS.white, backgroundColor: color || "#231f1c",
        padding: { x: 14, y: 9 }, align: "center", wordWrap: { width: this.W - 60, useAdvancedWrap: true }
      }).setOrigin(0.5, 1).setDepth(60);
      this.sayText = t;
      this.time.delayedCall(2800, function () { if (t.active) t.destroy(); });
    }
    // Text on a colored tag: draw the tag first so the text sits on top of it.
    pill(xRight, y, str, size, fill, color) {
      var m = this.add.text(0, 0, str, { fontFamily: BODY, fontSize: size + "px", fontStyle: "bold" });
      var w = m.width; m.destroy();
      this.box(xRight - w - 12, y - 2, w + 12, size + 9, fill);
      return this.T(xRight - 6, y + 1, str, size, color || CSS.white, { bold: true, origin: [1, 0] });
    }
    // A perforated ration stamp with its point number.
    stamp(x, y, w, h, color, label, sub) {
      var g = this.add_(this.add.graphics());
      g.fillStyle(C.white, 1); g.fillRect(x - 2, y - 2, w + 4, h + 4);
      for (var px = x; px <= x + w; px += 6) { g.fillStyle(C.cream, 1); g.fillCircle(px, y - 2, 1.6); g.fillCircle(px, y + h + 2, 1.6); }
      g.fillStyle(color, 1); g.fillRect(x, y, w, h);
      g.lineStyle(1, C.white, 0.7); g.strokeRect(x + 3, y + 3, w - 6, h - 6);
      var t = this.T(x + w / 2, y + h / 2 + (sub ? -5 : 0), label, Math.round(h * 0.5), CSS.white, { bold: true, origin: [0.5, 0.5], mono: true });
      var parts = [g, t];
      if (sub) parts.push(this.T(x + w / 2, y + h - 9, sub, Math.max(9, Math.round(h * 0.2)), CSS.white, { origin: [0.5, 0.5], bold: true }));
      return parts;
    }

    // ---------- storybook grocery icons (about 48 x 48, centered on x, y) ----------
    icon(id, x, y, sc) {
      var it = R.BY_ID[id], g = this.add_(this.add.graphics()), s = sc || 1;
      var X = function (v) { return x + v * s; }, Y = function (v) { return y + v * s; };
      switch (it.icon) {
        case "roast":
          g.fillStyle(0x8c4a2f, 1); g.fillEllipse(X(0), Y(4), 46 * s, 32 * s);
          g.fillStyle(0xb5654a, 1); g.fillEllipse(X(-2), Y(1), 36 * s, 22 * s);
          g.lineStyle(2 * s, 0xf5efe0, 1);
          [-12, 0, 12].forEach(function (v) { g.lineBetween(X(v), Y(-11), X(v + 2), Y(19)); });
          break;
        case "chops":
          [[-10, -4], [10, 6]].forEach(function (c) {
            g.fillStyle(0xf3d9c4, 1); g.fillEllipse(X(c[0]), Y(c[1]), 26 * s, 20 * s);
            g.fillStyle(0xe7a49a, 1); g.fillEllipse(X(c[0] + 2), Y(c[1] + 1), 18 * s, 13 * s);
            g.fillStyle(0xfbf5ea, 1); g.fillRect(X(c[0] - 13), Y(c[1] - 2), 8 * s, 4 * s);
          });
          break;
        case "bacon":
          [[-14, 0xd65a4a], [0, 0xc0453a], [14, 0xd65a4a]].forEach(function (b) {
            g.fillStyle(b[1], 1); g.fillRect(X(b[0] - 5), Y(-20), 10 * s, 40 * s);
            g.fillStyle(0xf7e1d6, 1); g.fillRect(X(b[0] - 1), Y(-20), 3 * s, 40 * s);
          });
          break;
        case "butter":
          g.fillStyle(0xf6d55c, 1); g.fillRect(X(-22), Y(-10), 44 * s, 22 * s);
          g.fillStyle(0xffffff, 1); g.fillRect(X(-22), Y(-2), 30 * s, 14 * s);
          g.fillStyle(C.blue, 1); g.fillRect(X(-18), Y(2), 22 * s, 3 * s);
          break;
        case "marg":
          g.fillStyle(0xfbf8ef, 1); g.fillRect(X(-22), Y(-10), 44 * s, 22 * s);
          g.lineStyle(1.5 * s, 0xc9c2b0, 1); g.strokeRect(X(-22), Y(-10), 44 * s, 22 * s);
          g.fillStyle(0xf1b81f, 1); g.fillCircle(X(14), Y(-14), 6 * s); // the yellow color capsule
          break;
        case "cheese":
          g.fillStyle(0xf0a43a, 1); g.fillTriangle(X(-22), Y(14), X(22), Y(14), X(22), Y(-14));
          g.fillStyle(0xd88a24, 1); g.fillCircle(X(10), Y(6), 3 * s); g.fillCircle(X(16), Y(-2), 2.4 * s);
          break;
        case "can":
          g.fillStyle(0xb9bcc0, 1); g.fillRect(X(-14), Y(-20), 28 * s, 40 * s);
          g.fillStyle(it.can, 1); g.fillRect(X(-14), Y(-12), 28 * s, 24 * s);
          g.fillStyle(it.can2, 1); g.fillCircle(X(0), Y(0), 7 * s);
          g.fillStyle(0xdfe2e5, 1); g.fillEllipse(X(0), Y(-20), 28 * s, 6 * s);
          break;
        case "soup":
          [-10, 10].forEach(function (v) {
            g.fillStyle(0xc8372d, 1); g.fillRect(X(v - 9), Y(-18), 18 * s, 18 * s);
            g.fillStyle(0xffffff, 1); g.fillRect(X(v - 9), Y(0), 18 * s, 18 * s);
            g.fillStyle(0xd9a521, 1); g.fillCircle(X(v), Y(0), 3 * s);
          });
          break;
        case "baby":
          [-11, 11].forEach(function (v) {
            g.fillStyle(0xe7e3d6, 1); g.fillRect(X(v - 8), Y(-12), 16 * s, 28 * s);
            g.fillStyle(0xf2b880, 1); g.fillRect(X(v - 8), Y(-2), 16 * s, 12 * s);
            g.fillStyle(C.blue, 1); g.fillRect(X(v - 9), Y(-18), 18 * s, 6 * s);
          });
          break;
        case "chicken":
          g.fillStyle(0xe8c48c, 1); g.fillEllipse(X(-2), Y(2), 40 * s, 30 * s);
          g.fillStyle(0xd9a86a, 1); g.fillEllipse(X(16), Y(-10), 12 * s, 14 * s); g.fillEllipse(X(-20), Y(-8), 12 * s, 14 * s);
          break;
        case "eggs":
          g.fillStyle(0xbfa98a, 1); g.fillRect(X(-24), Y(-4), 48 * s, 18 * s);
          g.fillStyle(0xfdf9f0, 1);
          for (var e = 0; e < 4; e++) g.fillEllipse(X(-18 + e * 12), Y(-6), 10 * s, 13 * s);
          break;
        case "potatoes":
          g.fillStyle(C.kraft, 1); g.fillRect(X(-18), Y(-16), 36 * s, 36 * s);
          g.fillStyle(C.kraftDark, 1); g.fillRect(X(-18), Y(-16), 36 * s, 5 * s);
          g.fillStyle(0xc49a62, 1); g.fillEllipse(X(-8), Y(-18), 14 * s, 10 * s); g.fillEllipse(X(6), Y(-20), 14 * s, 10 * s);
          break;
        case "bread":
          g.fillStyle(0xc98a3d, 1); g.fillEllipse(X(0), Y(-4), 44 * s, 26 * s);
          g.fillRect(X(-22), Y(-4), 44 * s, 16 * s);
          g.lineStyle(2 * s, 0xa86a24, 1); [-10, 0, 10].forEach(function (v) { g.lineBetween(X(v - 3), Y(-12), X(v + 3), Y(-2)); });
          break;
        case "fresh":
          [-12, 0, 12].forEach(function (v) {
            g.fillStyle(0x4f9a3c, 1); g.fillTriangle(X(v - 5), Y(-20), X(v + 5), Y(-20), X(v), Y(-8));
            g.fillStyle(0xef8a2c, 1); g.fillTriangle(X(v - 5), Y(-10), X(v + 5), Y(-10), X(v), Y(18));
          });
          break;
      }
      return g;
    }

    // ---------- main render ----------
    render(animate) {
      this.clearAll();
      var P = this.portrait;
      this.F = P ? { title: 40, big: 28, body: 22, small: 19, btn: 22 } : { title: 38, big: 26, body: 19, small: 16, btn: 20 };
      this.box(0, 0, this.W, this.H, C.cream);
      if (this.phase === "title") this.drawTitle();
      else if (this.phase === "about") this.drawAbout();
      else if (this.phase === "intro") { this.drawShop(); this.drawIntro(animate); }
      else if (this.phase === "shop") this.drawShop();
      else if (this.phase === "dinner") this.drawDinner(animate);
      else if (this.phase === "summary") this.drawSummary(animate);
      else if (this.phase === "timeline") this.drawTimeline();
      else if (this.phase === "ad") this.drawAd();
      this.drawSoundToggle();
    }

    drawSoundToggle() {
      var shop = this.phase === "shop" || this.phase === "intro";
      var t = this.T(shop ? 14 : this.W - 12, this.H - 7, Sound.on ? "Sound: on" : "Sound: off", 14, CSS.muted, { origin: [shop ? 0 : 1, 1], bold: true });
      t.setDepth(40).setInteractive({ useHandCursor: true });
      t.on("pointerup", function () { Sound.on = !Sound.on; t.setText(Sound.on ? "Sound: on" : "Sound: off"); });
    }

    // ---------- title: the ration book cover ----------
    drawTitle() {
      var W = this.W, H = this.H, P = this.portrait, F = this.F, self = this;
      this.box(0, 0, W, H, 0xe6dcc3);
      var bw = P ? W - 60 : 470, bh = P ? 470 : H - 60, bx = P ? 30 : 40, by = 30;
      // the book
      this.box(bx + 6, by + 8, bw, bh, 0x000000, 0.15);
      this.box(bx, by, bw, bh, C.manila, 1, C.kraftDark, 2);
      this.box(bx + 12, by + 12, bw - 24, bh - 24, C.manila, 1, C.ink, 1);
      this.T(bx + bw / 2, by + 30, "UNITED STATES OF AMERICA", 15, CSS.ink, { bold: true, origin: [0.5, 0], mono: true });
      this.T(bx + bw / 2, by + 52, "OFFICE OF PRICE ADMINISTRATION", 13, CSS.ink, { origin: [0.5, 0], mono: true });
      this.T(bx + bw / 2, by + 78, "WAR RATION BOOK TWO", P ? 30 : 32, CSS.ink, { display: true, bold: true, origin: [0.5, 0] });
      // a strip of stamps
      var sw = 44, sh = 40, gap = 10, n = 6, sx = bx + bw / 2 - (n * sw + (n - 1) * gap) / 2, sy = by + 132;
      [[C.red, "8", "B"], [C.red, "5", "B"], [C.red, "2", "B"], [C.blue, "8", "D"], [C.blue, "5", "D"], [C.blue, "1", "D"]].forEach(function (st, i) {
        self.stamp(sx + i * (sw + gap), sy, sw, sh, st[0], st[1], st[2]);
      });
      this.T(bx + 26, by + 196, "IDENTIFICATION: THE FAMILY", 12, CSS.muted, { bold: true, mono: true });
      var fam = [["Mom", "runs the kitchen"], ["Dad", "works at the war plant"], ["You", "today's shopper"], ["Baby Sister", "has her own book too!"]];
      fam.forEach(function (f, i) {
        var fy = by + 216 + i * (P ? 30 : 30);
        self.T(bx + 26, fy, f[0], F.small + 1, CSS.ink, { bold: true });
        self.T(bx + 26 + 130, fy + 1, f[1], F.small, CSS.muted);
      });
      this.T(bx + bw / 2, by + bh - 34, "Every American got a book in 1943, even babies.", 13, CSS.muted, { origin: [0.5, 0.5], align: "center", wrap: bw - 40 });

      // right side (or below): title and buttons
      var rx = P ? 30 : bx + bw + 40, rw = P ? W - 60 : W - rx - 40, ry = P ? by + bh + 30 : 70;
      this.T(rx, ry, "APRIL 1943 · AN AMERICAN TOWN", 14, CSS.red, { bold: true, mono: true });
      this.T(rx, ry + 24, "Red & Blue Stamps", P ? 46 : 46, CSS.ink, { display: true, bold: true });
      this.T(rx, ry + (P ? 84 : 82), "Mom is sending you to the corner market. Every food has two prices: money and ration points. Feed the family for four weeks!",
        F.body, CSS.ink, { wrap: rw, lineSpacing: 5 });
      var by2 = P ? H - 150 : H - 170;
      this.btn(rx, by2, rw, 58, "Open the ration book and shop", function () { Sound.ding(); self.newGame(); }, { fill: C.red, size: F.btn + 2 });
      this.btn(rx, by2 + 74, rw, 46, "About this game", function () { self.phase = "about"; self.render(); },
        { fill: C.manila, color: CSS.ink, stroke: C.kraftDark, size: F.small + 1 });
    }

    // ---------- about this game, with references ----------
    drawAbout() {
      var W = this.W, H = this.H, P = this.portrait, F = this.F, self = this;
      this.T(30, 24, "About this game", F.title - 4, CSS.ink, { display: true, bold: true });
      var body = "In 1943 American families shopped with two kinds of money: cash and ration points. Each person, even a baby, had a War Ration Book Two. " +
        "Red stamps (16 points a person each week) paid for meat, butter, margarine and cheese. Blue stamps (48 points a person each month) paid for canned and processed foods. " +
        "Stamps came in 8, 5, 2 and 1 points, with a letter that said when they were good. Chicken, eggs, bread and fresh vegetables needed no points.\n\n" +
        "Where the numbers come from: the points and prices on the shelf match an A&P grocery ad from a Mount Clemens, Michigan, newspaper on April 1, 1943. " +
        "Chicken, potatoes, bread and fresh vegetables weren't in that ad, so their prices are rounded 1943 prices. Real point values changed every month.";
      var t = this.T(30, 74, body, P ? F.small : F.small - 1, CSS.ink, { wrap: W - 60, lineSpacing: 4 });
      var y = t.y + t.height + 16;
      this.T(30, y, "SOURCES (TAP TO OPEN)", 13, CSS.red, { bold: true, mono: true });
      y += 22;
      var refs = (this.gameEntry && this.gameEntry.references) || [];
      refs.forEach(function (r) {
        var line = self.T(30, y, "• " + r.title + (r.by ? " (" + r.by + ")" : ""), P ? F.small - 3 : F.small - 3, CSS.blue, { wrap: W - 60 });
        line.setInteractive({ useHandCursor: true });
        line.on("pointerup", function () { window.open(r.url, "_blank", "noopener"); });
        y += line.height + 5;
      });
      this.btn(30, H - 70, P ? (W - 76) / 2 : 220, 48, "Back", function () { self.phase = "title"; self.render(); }, { fill: C.ink });
      this.btn(P ? 46 + (W - 76) / 2 : 266, H - 70, P ? (W - 76) / 2 : 320, 48, "See a real 1943 grocery ad", function () {
        self.adBack = "about"; self.phase = "ad"; self.render();
      }, { fill: C.red, size: F.small });
    }

    // ---------- a real ad from April 1, 1943 ----------
    drawAd() {
      var W = this.W, H = this.H, P = this.portrait, F = this.F, self = this;
      this.box(0, 0, W, H, 0xe6dcc3);
      var ih = H - 24, iw = 0;
      if (this.textures.exists("rbs-ad")) {
        var img = this.add_(this.add.image(12, 12, "rbs-ad").setOrigin(0));
        var k = Math.min(ih / img.height, (P ? 290 : 300) / img.width);
        img.setScale(k); iw = img.width * k; ih = img.height * k;
        this.box(11, 11, iw + 2, ih + 2, 0, 0, C.ink, 2);
        img.setInteractive({ useHandCursor: true });
        img.on("pointerup", function () { window.open(AD_URL, "_blank", "noopener"); });
      }
      var x = iw + 32, w = W - x - 20;
      var hd = this.T(x, 18, "A REAL AD FROM APRIL 1, 1943", 13, CSS.red, { bold: true, mono: true, wrap: w });
      var t = this.T(x, hd.y + hd.height + 6, "Budget your ration points", P ? 26 : 30, CSS.ink, { display: true, bold: true, wrap: w });
      var y = t.y + t.height + 10;
      var lines = [
        "This A&P grocery ad ran in a Mount Clemens, Michigan, newspaper. The game's points and prices come from it.",
        "Every food has a point cost and a price, just like the game's shelf.",
        "Find the bacon: 8 red points and 45¢ a pound.",
        "Baby food was only 1 blue point a can.",
        "Eggs say \"None\": no points needed!",
        "Coffee and sugar still used War Ration Book One."
      ];
      lines.forEach(function (ln, i) {
        var tt = self.T(x, y, (i ? "• " : "") + ln, P ? F.small - 3 : F.small - 1, CSS.ink, { wrap: w, lineSpacing: 3 });
        y += tt.height + (i ? 6 : 12);
      });
      this.T(x, y + 6, "Tap the ad to open it full size. Library of Congress, Chronicling America.", 13, CSS.muted, { wrap: w });
      this.btn(x, H - 66, Math.min(w, 220), 48, "Back", function () { self.phase = self.adBack || "title"; self.render(); }, { fill: C.ink });
    }

    // ---------- the store ----------
    layout() {
      var W = this.W, H = this.H, P = this.portrait;
      if (P) {
        var shelfTop = 312, cw = (W - 24 - 3 * 8) / 4, ch = 118;
        return { hudH: 92, note: { x: 12, y: 100, w: W - 24, h: 204 }, shelf: { x: 12, y: shelfTop, cw: cw, ch: ch, gap: 8 },
          basket: { x: 12, y: shelfTop + 4 * ch + 3 * 8 + 10, w: W - 24, h: H - (shelfTop + 4 * ch + 3 * 8 + 10) - 32 } };
      }
      var lx = 12, lw = 262, sx = lx + lw + 12, cw2 = (W - sx - 12 - 3 * 8) / 4, ch2 = (H - 70 - 12 - 3 * 8) / 4;
      return { hudH: 58, note: { x: lx, y: 68, w: lw, h: 300 }, shelf: { x: sx, y: 70, cw: cw2, ch: ch2, gap: 8 },
        basket: { x: lx, y: 378, w: lw, h: H - 378 - 30 } };
    }

    drawHud() {
      var s = this.s, W = this.W, P = this.portrait, L = this.layout(), l = R.left(s), self = this, F = this.F;
      var wk = R.weekDef(s);
      this.box(0, 0, W, L.hudH, C.ink);
      this.box(0, L.hudH - 4, W, 4, C.red);
      this.T(14, P ? 10 : 9, "WEEK " + (s.week + 1) + " OF 4", 15, "#f0c96a", { bold: true, mono: true });
      this.T(14, P ? 30 : 28, wk.date, P ? 18 : 17, CSS.cream, { bold: true });
      var chips = [
        { label: "MONEY", val: money(l.cash), fill: C.green, key: "cash" },
        { label: "RED POINTS", val: String(l.red), fill: C.red, key: "red" },
        { label: "BLUE (MONTH)", val: String(l.blue), fill: C.blue, key: "blue" }
      ];
      var cw = P ? 180 : 140, x0 = P ? 14 : W - 3 * (cw + 8) - 6, cy = P ? 54 : 8, chh = P ? 32 : 42;
      this.hudPos = {};
      chips.forEach(function (c, i) {
        var x = x0 + i * (cw + 8);
        self.box(x, cy, cw, chh, c.fill);
        if (P) {
          self.T(x + 8, cy + chh / 2, c.label, 11, "#f3e9d3", { bold: true, mono: true, origin: [0, 0.5] });
          self.T(x + cw - 8, cy + chh / 2, c.val, 20, CSS.white, { bold: true, origin: [1, 0.5] });
        } else {
          self.T(x + 8, cy + 4, c.label, 11, "#f3e9d3", { bold: true, mono: true });
          self.T(x + cw - 8, cy + chh - 4, c.val, 22, CSS.white, { bold: true, origin: [1, 1] });
        }
        self.hudPos[c.key] = { x: x + cw / 2, y: cy + chh / 2 };
      });
    }

    drawNote() {
      var s = this.s, L = this.layout().note, P = this.portrait, F = this.F, self = this;
      var st = R.weekStatus(s);
      // lined notepaper
      this.box(L.x + 3, L.y + 4, L.w, L.h, 0x000000, 0.12);
      this.box(L.x, L.y, L.w, L.h, 0xfffdf4, 1, 0xd8cfb4, 1);
      var g = this.add_(this.add.graphics());
      g.lineStyle(1, 0xc7d8e8, 1);
      for (var ly = L.y + 40; ly < L.y + L.h - 4; ly += 22) g.lineBetween(L.x + 6, ly, L.x + L.w - 6, ly);
      g.lineStyle(1.5, 0xe2a2a2, 1); g.lineBetween(L.x + 26, L.y + 4, L.x + 26, L.y + L.h - 4);
      this.T(L.x + 34, L.y + 8, "Mom's note", F.big - 4, CSS.ink, { display: true, bold: true });
      var colW = P ? (L.w - 44) / 2 : L.w - 44;
      var ys = [L.y + 44, L.y + 44];
      st.needs.forEach(function (n, i) {
        var def = R.NEEDS[n.id], c = P ? i % 2 : 0;
        var x = L.x + 34 + c * colW, y = ys[c];
        self.box(x, y + 2, 18, 18, C.white, 1, C.ink, 2);
        if (n.met) self.T(x + 9, y + 10, "✓", 20, CSS.green, { bold: true, origin: [0.5, 0.5] });
        var a = self.T(x + 26, y, def.text, F.small - (P ? 2 : 1), n.met ? CSS.green : CSS.ink, { bold: true, wrap: colW - 34 });
        var b = self.T(x + 26, y + a.height, def.hint, F.small - 4, CSS.muted, { wrap: colW - 34 });
        ys[c] = y + a.height + b.height + (P ? 10 : 8);
      });
      // the dinner meter
      var dy = L.y + L.h - 34;
      this.T(L.x + 34, dy + 2, "Dinners", F.small - 1, CSS.ink, { bold: true });
      var n = Math.min(st.din.total, R.RULES.dinners);
      for (var i = 0; i < R.RULES.dinners; i++) {
        var px = L.x + 112 + i * 22, py = dy + 12;
        g.fillStyle(i < n ? C.gold : 0xffffff, 1); g.fillCircle(px, py, 9);
        g.lineStyle(2, i < n ? 0x9a6a10 : 0xb7ad97, 1); g.strokeCircle(px, py, 9);
        g.lineStyle(1, i < n ? 0xfff0c0 : 0xd9d2c0, 1); g.strokeCircle(px, py, 5);
      }
      this.T(L.x + 112 + 5 * 22 - 4, dy + 2, n + " of " + R.RULES.dinners, F.small - 2, CSS.muted, { bold: true });
    }

    drawShelf() {
      var s = this.s, L = this.layout().shelf, P = this.portrait, F = this.F, self = this;
      var wk = R.weekDef(s);
      R.ITEMS.forEach(function (it, i) {
        var col = i % 4, row = Math.floor(i / 4);
        var x = L.x + col * (L.cw + L.gap), y = L.y + row * (L.ch + L.gap), w = L.cw, h = L.ch;
        var out = R.soldOut(s, it.id), n = s.basket[it.id] || 0, price = R.priceOf(s, it);
        var tagCol = it.red ? C.red : (it.blue ? C.blue : C.green);
        self.box(x + 2, y + 3, w, h, 0x000000, 0.12);
        var card = self.box(x, y, w, h, n ? 0xfff6d8 : C.white, 1, n ? C.gold : 0xd8cfb4, n ? 3 : 1);
        self.box(x, y, 6, h, tagCol);
        var ic = P ? 34 : 38;
        self.icon(it.id, x + 8 + ic, y + 8 + ic * 0.75, P ? 0.72 : 0.82);
        var tx = x + 12, name = it.id === "fresh" && wk.garden ? "Garden greens" : it.name;
        var size = it.id === "fresh" && wk.garden ? "from your Victory Garden" : it.size;
        var nm = self.T(tx, y + (P ? 54 : 58), name, P ? 15 : 15, CSS.ink, { bold: true, wrap: w - 18, lineSpacing: 0 });
        if (nm.height < 30) self.T(tx, nm.y + nm.height, size, 12, CSS.muted, { wrap: w - 18 });
        // two price tags
        var py = y + h - 24;
        self.T(tx, py + 1, price ? cents(price) : "Free!", P ? 16 : 16, CSS.ink, { bold: true });
        var pts = it.red ? it.red + " red" : (it.blue ? it.blue + " blue" : "0 points");
        self.pill(x + w - 8, py + 1, pts, 13, tagCol);
        if (n) {
          self.add_(self.add.circle(x + w - 18, y + 19, 15, C.gold));
          self.T(x + w - 18, y + 19, "×" + n, 15, CSS.ink, { bold: true, origin: [0.5, 0.5] });
          var minus = self.box(x + w - 74, y + 6, 36, 28, C.ink);
          self.T(x + w - 56, y + 19, "−", 24, CSS.white, { bold: true, origin: [0.5, 0.5] });
          minus.setInteractive({ useHandCursor: true });
          minus.on("pointerup", function () { R.remove(s, it.id); Sound.tear(); self.render(); });
        }
        if (out) {
          self.box(x, y, w, h, 0xe9e4da, 0.82);
          var so = self.T(x + w / 2, y + h / 2, "SOLD OUT", P ? 20 : 22, CSS.red, { bold: true, origin: [0.5, 0.5], mono: true });
          so.setAngle(-12);
          self.box(so.x - so.width / 2 - 6, so.y - 16, so.width + 12, 32, 0, 0, C.red, 3).setAngle(-12).setOrigin(0);
        }
        card.setInteractive({ useHandCursor: true });
        card.on("pointerup", function () { self.tapItem(it, x + w / 2, y + h / 2, card); });
      });
    }

    tapItem(it, cx, cy, card) {
      var s = this.s, why = R.whyNot(s, it.id), self = this;
      if (why) {
        Sound.knock();
        var msg = {
          soldout: "Sorry, kid, none came in this week.",
          max: "Two is plenty. Leave some for the neighbors!",
          red: "Plenty of cash, kid, but you're out of red points!",
          blue: "You're out of blue points for this month!",
          cash: "You have the points, but not enough money for that."
        }[why];
        this.say(msg, why === "blue" ? CSS.blue : (why === "red" ? CSS.red : "#231f1c"));
        this.tweens.add({ targets: card, x: card.x + 6, duration: 50, yoyo: true, repeat: 3 });
        return;
      }
      R.add(s, it.id);
      var pts = it.red || it.blue || 0, col = it.red ? C.red : C.blue;
      var hud = this.hudPos[it.red ? "red" : "blue"];
      if (!this.firstTap) { this.firstTap = true; }
      this.render();
      if (pts) {
        // tear stamps from the ration book and fly them to the item
        var ch = R.chooseStamps({ 8: 99, 5: 99, 2: 99, 1: 99 }, pts).use, k = 0;
        [8, 5, 2, 1].forEach(function (d) {
          for (var j = 0; j < ch[d]; j++) {
            var parts = self.stamp(-13, -11, 26, 22, col, String(d));
            var cont = self.add_(self.add.container(hud.x, hud.y, parts).setDepth(30));
            parts.forEach(function (p) { var ix = self.objs.indexOf(p); if (ix >= 0) self.objs.splice(ix, 1); });
            (function (c, delay) {
              Sound.tear(delay / 1000);
              self.tweens.add({ targets: c, x: cx + (Math.random() * 30 - 15), y: cy, angle: Math.random() * 40 - 20, delay: delay, duration: 380, ease: "Cubic.easeIn",
                onComplete: function () { self.tweens.add({ targets: c, alpha: 0, scale: 0.6, duration: 260, onComplete: function () { c.destroy(); } }); } });
            })(cont, k * 90);
            k++;
          }
        });
      } else {
        Sound.ding();
      }
    }

    drawBasket() {
      var s = this.s, L = this.layout().basket, P = this.portrait, F = this.F, self = this;
      var t = R.basketTotals(s);
      this.box(L.x, L.y, L.w, L.h, C.kraft, 1, C.kraftDark, 2);
      var bh = P ? 54 : 56;
      if (P) {
        this.T(L.x + 12, L.y + 10, "Your basket: " + t.items + (t.items === 1 ? " thing" : " things"), F.small - 1, CSS.white, { bold: true });
        this.T(L.x + 12, L.y + 36, money(t.cash) + " · " + t.red + " red · " + t.blue + " blue", F.small - 3, "#f6ead2");
        this.btn(L.x + L.w - 300, L.y + (L.h - bh) / 2, 288, bh, "Ring up and make dinner", function () { self.ringUp(); }, { fill: C.red, size: F.btn - 2 });
        return;
      }
      this.T(L.x + 12, L.y + 10, "Your basket", F.big - 6, CSS.white, { display: true, bold: true });
      this.T(L.x + 12, L.y + 40, t.items + (t.items === 1 ? " thing" : " things") + "  ·  " + money(t.cash), F.small, "#f6ead2", { bold: true });
      this.T(L.x + 12, L.y + 64, t.red + " red points  ·  " + t.blue + " blue points", F.small - 1, "#f6ead2");
      this.T(L.x + 12, L.y + 88, "Tap a food to add it. Tap − to put it back.", F.small - 3, "#f1e2c4", { wrap: L.w - 24 });
      this.btn(L.x + 12, L.y + L.h - bh - 12, L.w - 24, bh, "Ring up and make dinner", function () { self.ringUp(); }, { fill: C.red, size: F.btn - 1 });
    }

    drawShop() {
      this.drawHud();
      this.drawNote();
      this.drawShelf();
      this.drawBasket();
    }

    // The start-of-week card: Mom's message and the new red stamps.
    drawIntro(animate) {
      var s = this.s, W = this.W, H = this.H, P = this.portrait, F = this.F, self = this, wk = R.weekDef(s);
      var dim = this.box(0, 0, W, H, C.ink, 0.72).setDepth(20);
      dim.setInteractive();
      var cw = P ? W - 40 : 600, chh = P ? 500 : 380, cx = (W - cw) / 2, cy = (H - chh) / 2;
      var parts = [];
      parts.push(this.box(cx, cy, cw, chh, C.manila, 1, C.kraftDark, 3));
      parts.push(this.box(cx, cy, cw, 54, C.red));
      parts.push(this.T(cx + 20, cy + 12, "Week " + (s.week + 1) + " of 4 · " + wk.date.replace("Week of ", ""), F.big - 2, CSS.white, { display: true, bold: true }));
      var tt = this.T(cx + 20, cy + 70, "“" + wk.note + "” —Mom", F.body, CSS.ink, { wrap: cw - 40, lineSpacing: 4 });
      parts.push(tt);
      var y = tt.y + tt.height + 16;
      parts.push(this.T(cx + 20, y, "NEW IN THE RATION BOOK", 13, CSS.red, { bold: true, mono: true }));
      y += 22;
      var sx = cx + 20;
      [8, 5, 2, 1].forEach(function (d, i) { self.stamp(sx + i * 46, y, 38, 36, C.red, String(d), wk.letter).forEach(function (o) { parts.push(o); }); });
      var mt = s.week === 0 ? "Red stamp " + wk.letter + " for each of the 4 books: 64 red points.\nBlue stamps D, E and F: 192 blue points for all of April." :
        "Red stamp " + wk.letter + " for each of the 4 books: 64 more red points. Red points you saved are still good.";
      parts.push(this.T(sx + 4 * 46 + 8, y - 2, mt, F.small - 2, CSS.ink, { wrap: cw - 4 * 46 - 48 }));
      y += 58;
      parts.push(this.T(cx + 20, y, wk.lesson, F.small - 1, CSS.muted, { wrap: cw - 40 }));
      parts.forEach(function (o) { o.setDepth(21); });
      var b = this.btn(cx + 20, cy + chh - 70, cw - 40, 52, "Go shopping (" + money(R.RULES.cash) + " to spend)", function () {
        Sound.ding(); self.phase = "shop"; self.render();
      }, { fill: C.green });
      this.objs.slice(-3).forEach(function (o) { o.setDepth(22); });
    }

    ringUp() {
      var s = this.s, t = R.basketTotals(s);
      if (!t.items) { Sound.knock(); this.say("Your basket is empty! Tap foods on the shelf to add them."); return; }
      this.lastRes = R.checkout(s);
      Sound.ding();
      this.phase = "dinner";
      this.render(true);
    }

    // ---------- the dinner table ----------
    drawDinner(animate) {
      var s = this.s, res = this.lastRes, W = this.W, H = this.H, P = this.portrait, F = this.F, self = this;
      var g = this.add_(this.add.graphics());
      // kitchen wall and a checked tablecloth
      var tableY = P ? 190 : 230;
      g.fillStyle(C.wall, 1); g.fillRect(0, 0, W, tableY);
      g.fillStyle(0xffffff, 1); g.fillRect(0, tableY, W, H - tableY);
      g.fillStyle(0xe3b3ad, 1);
      for (var cx = 0; cx < W; cx += 40) g.fillRect(cx, tableY, 20, H - tableY);
      for (var cy = tableY; cy < H; cy += 40) { g.fillStyle(0xd88f87, 0.55); g.fillRect(0, cy, W, 20); }
      // header
      this.T(20, 16, "Week " + (res.week + 1) + ": dinner is served!", F.title - 6, CSS.ink, { display: true, bold: true });
      this.T(20, 58, res.rating.name, F.big - 2, res.rating.level === 3 ? CSS.green : (res.rating.level === 2 ? CSS.kraft : CSS.red), { bold: true });
      // stamps torn at the register
      var y = 96;
      this.T(20, y, "At the register you paid " + money(res.totals.cash) + " and tore out:", F.small - 1, CSS.ink);
      y += 26;
      var chips = [];
      [["red", C.red], ["blue", C.blue]].forEach(function (k) {
        var paid = k[0] === "red" ? res.redPaid : res.bluePaid;
        if (!paid) return;
        [8, 5, 2, 1].forEach(function (d) { for (var j = 0; j < paid.use[d]; j++) chips.push([k[1], String(d)]); });
      });
      var x = 20, maxX = P ? W - 20 : W / 2 + 140;
      chips.forEach(function (c, i) {
        if (x + 26 > maxX) { x = 20; y += 30; }
        var parts = self.stamp(x, y, 24, 22, c[0], c[1]);
        if (animate) parts.forEach(function (p) { p.setAlpha(0); self.tweens.add({ targets: p, alpha: 1, delay: 120 + i * 70, duration: 120 }); });
        if (animate) Sound.tear(0.12 + i * 0.07);
        x += 30;
      });
      if (!chips.length) this.T(20, y, "No stamps at all!", F.small - 1, CSS.green, { bold: true });
      y += 30;
      var changeMsg = [];
      if (res.redPaid && res.redPaid.change) changeMsg.push(res.redPaid.change + " red");
      if (res.bluePaid && res.bluePaid.change) changeMsg.push(res.bluePaid.change + " blue");
      if (changeMsg.length) { this.T(20, y, "The grocer gave you change in 1-point stamps: " + changeMsg.join(" and ") + ".", F.small - 3, CSS.muted); }

      // food on the table
      var foods = [];
      Object.keys(res.basket).forEach(function (id) { for (var j = 0; j < res.basket[id]; j++) foods.push(id); });
      var fx0 = P ? 40 : 40, fy = tableY + (P ? 46 : 40), step = P ? 62 : 58, perRow = Math.floor(((P ? W : W / 2 + 60) - 60) / step);
      foods.forEach(function (id, i) {
        var fx = fx0 + (i % perRow) * step, fyy = fy + Math.floor(i / perRow) * 60;
        g.fillStyle(0xffffff, 1); g.fillCircle(fx, fyy + 6, 26); g.lineStyle(2, 0xc9c2b0, 1); g.strokeCircle(fx, fyy + 6, 26);
        var ic = self.icon(id, fx, fyy + 4, 0.62);
        if (animate) { ic.setScale(0.01); self.tweens.add({ targets: ic, scale: 1, delay: 300 + i * 60, duration: 220, ease: "Back.easeOut" }); }
      });

      // results card
      var rx = P ? 20 : W / 2 + 160, ry = P ? tableY + 46 + Math.ceil(foods.length / perRow) * 60 + 4 : 20, rw = P ? W - 40 : W - rx - 20;
      var rh = P ? 250 : 360;
      this.box(rx + 3, ry + 4, rw, rh, 0x000000, 0.12);
      this.box(rx, ry, rw, rh, 0xfffdf4, 1, 0xd8cfb4, 1);
      var ty = ry + 12;
      this.T(rx + 14, ty, "Dinners: " + Math.min(res.status.din.total, 5) + " of 5", F.small + 1, CSS.ink, { bold: true });
      ty += 26;
      res.status.din.list.forEach(function (d) {
        self.T(rx + 14, ty, "• " + d.name + (d.count > 1 ? " (" + d.count + " dinners)" : ""), F.small - 3, CSS.ink, { wrap: rw - 28 });
        ty += 20;
      });
      if (!res.status.din.list.length) { this.T(rx + 14, ty, "Nothing for dinner! Try a main dish or a two-food supper.", F.small - 3, CSS.red, { wrap: rw - 28 }); ty += 40; }
      ty += 8;
      this.T(rx + 14, ty, "Mom's note: " + res.status.met + " of " + res.status.needs.length, F.small + 1, CSS.ink, { bold: true });
      ty += 26;
      res.status.needs.forEach(function (n) {
        self.T(rx + 14, ty, (n.met ? "✓ " : "✗ ") + R.NEEDS[n.id].text, F.small - 3, n.met ? CSS.green : CSS.red, { bold: true, wrap: rw - 28 });
        ty += 21;
      });
      ty += 6;
      if (res.warStamps) this.T(rx + 14, ty, "Leftover " + money(res.cashLeft) + " buys " + res.warStamps + " War Savings Stamp" + (res.warStamps > 1 ? "s" : "") + " (10¢ each).", F.small - 4, CSS.muted, { wrap: rw - 28 });

      // Did you know?
      var fact = FACTS[res.week];
      var fw = P ? W - 40 : W / 2 + 120, fh = P ? 150 : 130, fxx = 20, fyy = H - fh - 74;
      this.box(fxx, fyy, fw, fh, C.manila, 1, C.kraftDark, 2);
      this.T(fxx + 14, fyy + 10, "DID YOU KNOW? 1943", 13, CSS.red, { bold: true, mono: true });
      this.T(fxx + 14, fyy + 30, fact, F.small - 2, CSS.ink, { wrap: fw - 28, lineSpacing: 3 });
      var last = res.week + 1 >= R.RULES.weeks;
      this.btn(20, H - 62, P ? W - 40 : 400, 50, last ? "See how the month went" : "Start next week's shopping", function () {
        if (R.nextWeek(self.s)) self.phase = "intro"; else self.phase = "summary";
        self.render(true);
      }, { fill: C.green });
    }

    // ---------- the end of the month ----------
    drawSummary(animate) {
      var s = this.s, W = this.W, H = this.H, P = this.portrait, F = this.F, self = this, fin = R.finalScore(s);
      this.box(0, 0, W, P ? 210 : 150, C.ink);
      this.box(0, (P ? 210 : 150) - 6, W, 6, C.red);
      this.T(W / 2, 18, "APRIL 1943 IS DONE!", 15, "#f0c96a", { bold: true, mono: true, origin: [0.5, 0] });
      this.T(W / 2, 42, "Home front helper rank", F.small, "#e8dcc2", { origin: [0.5, 0] });
      var rk = this.T(W / 2, 68, fin.rank.name, P ? 36 : 40, CSS.cream, { display: true, bold: true, origin: [0.5, 0], align: "center", wrap: W - 40 });
      if (animate) { rk.setScale(0.6); this.tweens.add({ targets: rk, scale: 1, duration: 400, ease: "Back.easeOut" }); }
      var stars = this.add_(this.add.graphics());
      var ry = rk.y + rk.height + 8;
      for (var i = 0; i < 3; i++) {
        var sx = W / 2 - 40 + i * 40, pts = [];
        for (var k = 0; k < 10; k++) { var a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 6 : 14; pts.push({ x: sx + Math.cos(a) * rr, y: ry + 12 + Math.sin(a) * rr }); }
        stars.fillStyle(i < fin.rank.level ? C.gold : 0x55504a, 1); stars.fillPoints(pts, true);
      }
      var y = (P ? 210 : 150) + 16;
      this.T(24, y, "Your score: " + fin.total + " of " + fin.max, F.big - 2, CSS.ink, { bold: true });
      y += 38;
      s.results.forEach(function (r) {
        self.T(24, y, "Week " + (r.week + 1) + ":  " + Math.min(r.status.din.total, 5) + " dinners,  " + r.status.met + " of " + r.status.needs.length + " on Mom's note  ·  " + r.rating.name,
          F.small - 2, CSS.ink, { wrap: P ? W - 48 : W / 2 + 40 });
        y += P ? 46 : 24;
      });
      y += 6;
      var redLeft = R.poolTotal(s.red), blueLeft = R.poolTotal(s.blue);
      this.T(24, y, "War Savings Stamps bought with leftover money: " + fin.warStamps + "\nPoints left at the end of April: " + redLeft + " red, " + blueLeft + " blue",
        F.small - 2, CSS.muted, { wrap: P ? W - 48 : W / 2 + 40, lineSpacing: 4 });
      // keep exploring
      var kx = P ? 24 : W / 2 + 100, ky = P ? y + 70 : (150 + 16), kw = P ? W - 48 : W - kx - 24;
      this.box(kx, ky, kw, P ? 210 : 260, C.manila, 1, C.kraftDark, 2);
      this.T(kx + 14, ky + 10, "KEEP EXPLORING AT HOME", 13, CSS.green, { bold: true, mono: true });
      this.T(kx + 14, ky + 32, "• Plant a windowsill Victory Garden: lettuce or radishes grow fast.\n• Read real labels in your pantry. Which foods would have needed red or blue points?\n• Plan one family dinner on 16 red points a person, the way families did in 1943.",
        F.small - 3, CSS.ink, { wrap: kw - 28, lineSpacing: 4 });
      var bw = P ? (W - 48 - 16) / 2 : 200, by = H - 70;
      this.btn(24, by, bw, 52, "Play again (new list)", function () { self.newGame(); }, { fill: C.red, size: F.btn - 2 });
      this.btn(24 + bw + 16, by, bw, 52, "Ration timeline", function () { self.phase = "timeline"; self.render(); }, { fill: C.blue, size: F.btn - 2 });
      if (P) {
        this.btn(24, by - 64, W - 48, 50, "Back to the journeys", function () { self.finishGame(); }, { fill: C.ink, size: F.btn - 2 });
      } else {
        this.btn(24 + 2 * (bw + 16), by, 220, 52, "Back to the journeys", function () { self.finishGame(); }, { fill: C.ink, size: F.btn - 2 });
      }
    }

    finishGame() {
      var fin = R.finalScore(this.s);
      GHG.finish(this, { won: fin.rank.level >= 2, summary: "You fed your family through April 1943 as a " + fin.rank.name + " (" + fin.total + " of " + fin.max + ")" });
    }

    drawTimeline() {
      var W = this.W, H = this.H, P = this.portrait, F = this.F, self = this;
      this.T(24, 20, "Rationing on the home front", F.title - 6, CSS.ink, { display: true, bold: true });
      var x0 = P ? 40 : 60, y = 80, lineX = x0;
      var g = this.add_(this.add.graphics());
      var rowH = P ? 74 : 46;
      g.lineStyle(4, C.kraft, 1); g.lineBetween(lineX, y, lineX, y + rowH * (TIMELINE.length - 1) + 10);
      TIMELINE.forEach(function (ev, i) {
        var yy = y + i * rowH;
        var col = ev[2] === "red" ? C.red : (ev[2] === "blue" ? C.blue : (ev[2] === "you" ? C.gold : C.green));
        g.fillStyle(col, 1); g.fillCircle(lineX, yy + 10, 9);
        self.T(lineX + 22, yy, ev[0], F.small - 1, ev[2] === "you" ? CSS.kraft : CSS.ink, { bold: true });
        self.T(P ? lineX + 22 : lineX + 230, P ? yy + 24 : yy + 1, ev[1], F.small - 2, CSS.ink, { wrap: P ? W - lineX - 50 : W - lineX - 270 });
      });
      this.btn(24, H - 66, P ? (W - 64) / 2 : 240, 50, "Back", function () { self.phase = "summary"; self.render(); }, { fill: C.ink });
      this.btn(P ? 40 + (W - 64) / 2 : 280, H - 66, P ? (W - 64) / 2 : 320, 50, "See a real 1943 grocery ad", function () {
        self.adBack = "timeline"; self.phase = "ad"; self.render();
      }, { fill: C.red, size: F.small });
    }
  }

  // One "Did you know?" card after each week.
  var FACTS = [
    "In February 1943 every American, even a newborn baby, signed up for War Ration Book Two. Blue stamps for canned food started March 1, 1943, and red stamps for meat, butter and cheese on March 29.",
    "Points weren't about price. The government set them by how scarce a food was. Chicken and eggs were never rationed, so they were a smart swap when red points ran low.",
    "Food rationing started small. Tires came first, in January 1942, then sugar in May 1942 and coffee that November. This spring a family got 1 pound of coffee every five weeks.",
    "Grocers made change with 1-point stamps. In February 1944 the government brought in little red and blue tokens instead, and every stamp became worth 10 points."
  ];

  var TIMELINE = [
    ["January 1942", "Tires are rationed: rubber is needed for the war.", "other"],
    ["May 1942", "Sugar is rationed with War Ration Book One.", "other"],
    ["November 1942", "Coffee is rationed: 1 pound every few weeks.", "other"],
    ["March 1, 1943", "Blue points for canned and processed foods begin.", "blue"],
    ["March 29, 1943", "Red points for meat, butter, margarine and cheese begin.", "red"],
    ["April 1943", "You shop for your family in this game!", "you"],
    ["July 1943", "Coffee rationing ends.", "other"],
    ["February 27, 1944", "Red and blue tokens are used as change.", "other"],
    ["November 1945", "Meat and butter rationing end, after the war.", "red"],
    ["1947", "Sugar, the last rationed food, comes off the list.", "other"]
  ];

  GHG.registerScene(SLUG, RedBlueStamps);
})();
