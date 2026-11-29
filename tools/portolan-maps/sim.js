// Balance test for Padrão & Portolan. Plays many games with simple bots and prints how they end.
//   node tools/portolan-maps/sim.js [games-per-bot]
var R = require("../../games/exploration-cartography/scene.js");
var N = +process.argv[2] || 400;

var BOTS = {
  // Careful: step by step along the coast, two ships, full stores, buys instruments, takes shore stops.
  careful: {
    target: function (s, ts) {
      var re = ts.filter(function (t) { return t.kind === "resurvey"; });
      var nw = ts.filter(function (t) { return t.kind === "new"; });
      if (re.length && (R.reliability(s) > 45 || !nw.length)) return re[0];
      if (s.th.fleet) return nw[0];
      return nw.filter(function (t) { return t.steps === 2; })[0] || nw[0] || re[0];
    },
    doctrine: "coast", ships: 2, extra: 1, buy: true,
    choice: { storm: "heave", scurvy: "press", shore: "land", worm: "patch", scout: "send", purser: "turn" }
  },
  // Steady: always push the frontier two landmarks along the coast; resurvey only when nothing is new.
  steady: {
    target: function (s, ts) {
      var nw = ts.filter(function (t) { return t.kind === "new"; });
      if (s.th.fleet) return nw[0];
      return nw.filter(function (t) { return t.steps === 2; })[0] || nw[0] || ts[0];
    },
    doctrine: "coast", ships: 2, extra: 1, buy: true,
    choice: { storm: "heave", scurvy: "press", shore: "land", worm: "patch", scout: "send", purser: "turn" }
  },
  // Bold: as far as allowed, open sea, one ship, run before storms.
  bold: {
    target: function (s, ts) { var nw = ts.filter(function (t) { return t.kind === "new"; }); return nw[nw.length - 1] || ts[0]; },
    doctrine: "ocean", ships: 1, extra: 0, buy: false,
    choice: { storm: "run", scurvy: "press", shore: "sail", worm: "pump", scout: "keep", purser: "press" }
  },
  // Random choices everywhere.
  random: { random: true }
};

function rnd(rng, list) { return list[Math.floor(rng() * list.length)]; }

function play(theater, botName, seed) {
  var rng = R.makeRng(seed), s = R.newGame(theater, rng), bot = BOTS[botName], guard = 0;
  var cards = 0, voyages = 0;
  while (!s.over && guard++ < 60) {
    var ts = R.targets(s);
    if (!ts.length) break;
    var t = bot.random ? rnd(rng, ts) : bot.target(s, ts);
    s.plan.target = t.id;
    s.plan.doctrine = bot.random ? rnd(rng, ["coast", "ocean"]) : bot.doctrine;
    if (!s.th.fleet) {
      if (bot.buy) {
        R.INSTRUMENTS.forEach(function (i) { if (!R.whyNotInst(s, i) && s.treasury - i.cost > 90) R.buyInst(s, i.id); });
        if (s.hulls.caravel + s.hulls.nao < 2 && !R.whyNotHull(s, "caravel")) R.buyHull(s, "caravel");
        var e0 = R.estimate(s);
        if (e0 && R.storesNeeded(s, s.plan) > 9 && !s.hulls.nao && !R.whyNotHull(s, "nao")) R.buyHull(s, "nao");
      } else if (bot.random && s.hulls.caravel + s.hulls.nao === 0 && !R.whyNotHull(s, "caravel")) R.buyHull(s, "caravel");
      var want = bot.random ? 1 + Math.floor(rng() * 2) : bot.ships;
      s.plan.caravel = 0; s.plan.nao = 0;
      var e = R.estimate(s);
      if (e && R.storesNeeded(s, s.plan) > 9 && s.hulls.nao) { s.plan.nao = 1; want--; }
      s.plan.caravel = Math.min(want, s.hulls.caravel);
      if (s.plan.caravel + s.plan.nao === 0) s.plan.nao = Math.min(1, s.hulls.nao);
      s.plan.timber = bot.random ? Math.floor(rng() * 3) : 1;
      s.plan.stores = Math.min(R.capacity(s, s.plan), R.storesNeeded(s, s.plan) + (bot.random ? Math.floor(rng() * 3) - 1 : bot.extra));
      while (R.planCost(s) > s.treasury && s.plan.stores > 2) s.plan.stores--;
      while (R.planCost(s) > s.treasury && s.plan.caravel + s.plan.nao > 1) { if (s.plan.caravel > 1) s.plan.caravel--; else s.plan.nao = 0; }
    } else {
      while (!R.whyNotBuyStores(s) && (bot.random ? rng() < 0.8 : true)) R.buyStores(s);
      if (!bot.random || rng() < 0.5) R.careen(s);
    }
    if (process.env.TRACE) { var ee = R.estimate(s); console.log("C" + s.cycle, R.dateLabel(s), "tr", s.treasury, "fav", s.favor, "riv", s.rival, "rel", R.reliability(s), "->", t.id, t.kind, t.steps, "days", ee.out, "+", ee.back, "stores", s.plan.stores, "/need", R.storesNeeded(s, s.plan), "ships", s.plan.caravel + "c" + s.plan.nao + "n", "hulls", JSON.stringify(s.hulls)); }
    if (R.launch(s)) { break; }
    voyages++;
    var g2 = 0;
    while (s.voyage && !s.voyage.done && g2++ < 80) {
      R.sail(s);
      var c = s.voyage.pending;
      if (c) {
        cards++;
        var ids = c.choices.map(function (x) { return x.id; });
        var pickId = bot.random ? rnd(rng, ids) : (bot.choice[c.kind] && ids.indexOf(bot.choice[c.kind]) >= 0 ? bot.choice[c.kind] : ids[0]);
        R.choose(s, pickId);
        if (process.env.TRACE) console.log("   ", c.kind, pickId, "|", c.result);
      }
      R.arrive(s);
    }
    var rp = R.reckon(s);
    if (process.env.TRACE) console.log("   found", rp.found.map(function (f) { return f.id + ":" + f.grade; }).join(","), "better", rp.better.length, "fav", rp.favorChange);
  }
  return { s: s, cards: cards, voyages: voyages };
}

if (process.env.TRACE) { var r0 = play(process.env.TRACE, process.env.BOT || "careful", +process.env.SEED || 1000); console.log(JSON.stringify(r0.s.over), R.reliability(r0.s)); return; }
["portugal", "castile", "strait"].forEach(function (th) {
  Object.keys(BOTS).forEach(function (b) {
    var wins = 0, why = {}, rel = 0, cyc = 0, cards = 0, lost = 0, poor = 0;
    for (var i = 0; i < N; i++) {
      var r = play(th, b, 1000 + i * 7919);
      var o = r.s.over || { won: false, why: "stuck" };
      if (o.won) wins++;
      if (o.why === "homePoor") poor++;
      why[o.why] = (why[o.why] || 0) + 1;
      rel += R.reliability(r.s); cyc += r.s.cycle; cards += r.cards / Math.max(1, r.voyages); lost += r.s.stats.shipsLost;
    }
    console.log(th.padEnd(9), b.padEnd(8), "win", (100 * wins / N).toFixed(0).padStart(3) + "%",
      "chart", (rel / N).toFixed(0).padStart(3) + "%", "cycles", (cyc / N).toFixed(1), "cards/voyage", (cards / N).toFixed(1),
      "ships lost", (lost / N).toFixed(1), JSON.stringify(why));
  });
});
