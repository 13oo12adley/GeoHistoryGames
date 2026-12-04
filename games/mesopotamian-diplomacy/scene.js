/*
  Tablets of Mari: Zimri-Lim and the Age of Hammurabi
  (games/mesopotamian-diplomacy/scene.js)

  Mari, on the middle Euphrates, 1775 BC. You are Zimri-Lim, King of Mari and the land
  of Hana. Clay tablets arrive from kings, governors, tribal headmen and Queen Shibtu.
  Answer them, load gift caravans down to the last jar of oil, choose courier escorts,
  keep the Hanean and Benjaminite tribes loyal, and get ready for the day Hammurabi of
  Babylon turns north. Each turn is one regnal year. Time only moves when you press
  "Seal the tablets & end the year".

  The lesson: Bronze Age diplomacy was exact accounting. Kings counted every jar and
  mina, gifts had to match what was asked, letters could be captured on the road, and
  no king was strong on his own.

  This file has two halves:
    1. The rules (plain JavaScript, no Phaser). They also run in Node for balance tests:
       require("./scene.js") returns them.
    2. The Phaser scene, registered with the hub as "mesopotamian-diplomacy".

  No saving: every game starts fresh (project rule).
*/
(function () {
  "use strict";
  var SLUG = "mesopotamian-diplomacy";

  // =====================================================================
  // 1. RULES
  // =====================================================================

  // Every number a designer might want to tune lives here.
  var RULES = {
    startYear: 1775,          // BC. Zimri-Lim takes the throne (Middle Chronology)
    lastYear: 1761,           // BC. Hammurabi's ultimatum: the year Babylon took Mari
    extendTo: 1750,           // BC. Hammurabi dies (the optional "Golden Age" extension)
    start: { grain: 180, oil: 65, silver: 140, tin: 30, troops: 40, walls: 50, legit: 70, archive: 12 },
    startTribes: { hanean: 72, benj: 45 },
    startRel: { babylon: 60, yamhad: 85, eshnunna: 40, assyria: 35 },
    palaceGrain: 40,          // the palace household eats this much grain (gur) a year
    troopGrain: 1,            // each soldier eats 1 gur a year
    harvestBase: 70, harvestHanean: 0.5, harvestBenj: 0.2,
    tollBase: 8, tollBenj: 0.3, tollRel: 0.1, hitToll: 10,
    oilPress: 10,             // jars of sesame oil the palace presses make each year
    tinTrade: 8, tinTradeLow: 3, // minas of tin the eastern caravans leave in tolls
    relDecay: 2,              // relations cool a little each year without gifts
    benjDrift: 2, haneanDrift: 1, benjFloor: 25, haneanFloor: 40,
    homeLegit: 2,             // the king at home: temple festivals, judging cases
    tourGrain: 20, tourTribes: 6,
    oracleNeglect: 3, neglectLegit: 4,
    exact: 8, generous: 12, short: -12, ignored: -10, lost: -4,
    secretCaught: -15, secretPower: 10,
    escortSize: 10,           // soldiers in one escort squad
    escortRisk: [1, 0.45, 0.1],
    omenRisk: 0.65,           // a good omen from the diviner: couriers leave on a lucky day
    risk: { yamhad: 0.12, babylon: 0.08, eshnunna: 0.3, assyria: 0.22 },
    wallsCost: { grain: 20, silver: 15 }, wallsGain: 8, wallsPerYear: 2,
    guardsCost: 30, guardsGain: 10,
    tinCost: 25, tinGain: 10,
    powerStart: 60, powerGrowth: [4, 7, 10],
    yamhadHelp: 60,           // Yamhad sends its army only if relations are at least this
    treaty: { walls: 60, yamhad: 60, grain: 100, babylon: 40 }
  };

  var GOODS = [
    { id: "grain", name: "Barley", unit: "gur", step: 10, value: 1, note: "Barley grain, measured in gur. It feeds the palace and the soldiers." },
    { id: "oil", name: "Fine oil", unit: "jars", step: 5, value: 3, note: "Scented sesame oil in sealed jars. Kings used it for feasts, temples and gifts." },
    { id: "silver", name: "Silver", unit: "shekels", step: 10, value: 1, note: "Silver weighed in shekels (about 8 grams each). There were no coins yet." },
    { id: "tin", name: "Tin", unit: "minas", step: 5, value: 4, note: "Tin from Iran, weighed in minas (60 shekels). Mixed with copper, it makes bronze." }
  ];
  var GOOD = {};
  GOODS.forEach(function (g) { GOOD[g.id] = g; });

  var KINGDOMS = [
    { id: "yamhad", name: "Yamhad", city: "Aleppo", ruler: "Yarim-Lim", title: "King of Yamhad, Shibtu's father",
      route: "Up the Euphrates, through Benjaminite grazing lands",
      about: "The great kingdom in the west. Queen Shibtu is the king's daughter. Yamhad's army is Mari's best hope against Babylon." },
    { id: "babylon", name: "Babylon", city: "Babylon", ruler: "Hammurabi", title: "King of Babylon",
      route: "Down the Euphrates, past Hit",
      about: "Hammurabi calls you \"brother\" and asks for help against his enemies. He is growing stronger every year." },
    { id: "eshnunna", name: "Eshnunna", city: "Eshnunna", ruler: "Ibal-pi-El II", title: "King of Eshnunna",
      route: "East across the steppe to the Tigris",
      about: "A rich kingdom on the tin road from Iran. Its soldiers patrol the steppe and its letters can be dangerous to carry." },
    { id: "assyria", name: "Ekallatum", city: "Ekallatum", ruler: "Ishme-Dagan", title: "King of Ekallatum (Assyria)",
      route: "Northeast, along the Khabur and across to the Tigris",
      about: "Ishme-Dagan's father, Shamshi-Adad, once ruled Mari. He would like it back." }
  ];
  var KING = {};
  KINGDOMS.forEach(function (k) { KING[k.id] = k; });

  var TRIBES = [
    { id: "hanean", name: "Haneans", short: "Haneans",
      about: "Herders who move their flocks with the seasons. Zimri-Lim is their king too, and they are the heart of his army." },
    { id: "benj", name: "Benjaminites", short: "Benjaminites",
      about: "Proud clans led by their own headmen (sugāgū). Ignore them and they raid the roads. Bribe them forever and you look weak." }
  ];
  var TRIBE = {};
  TRIBES.forEach(function (t) { TRIBE[t.id] = t; });

  // Tribal actions: one per tribe per year.
  var TRIBE_ACTS = {
    hanean: [
      { id: "pasture", label: "Grant river pasture", cost: "-15 barley · loyalty +8",
        ok: function (s) { return s.grain >= 15; }, why: "You need 15 gur of barley: their flocks will graze fields that would have grown it.",
        run: function (s) { s.grain -= 15; s.tribes.hanean = clamp(s.tribes.hanean + 8); return "The Hanean flocks graze along the river. The herders bless the king."; } },
      { id: "silver", label: "Share silver with the sugāgū", cost: "-15 silver · loyalty +8",
        ok: function (s) { return s.silver >= 15; }, why: "You need 15 shekels of silver.",
        run: function (s) { s.silver -= 15; s.tribes.hanean = clamp(s.tribes.hanean + 8); return "The Hanean headmen weighed out their silver and swore loyalty again."; } },
      { id: "muster", label: "Muster Hanean warriors", cost: "+10 soldiers for good · loyalty -6",
        ok: function (s) { return s.tribes.hanean >= 30; }, why: "The Haneans are too unhappy to send their young men. Get their loyalty to 30 first.",
        run: function (s) { s.troops += 10; s.tribes.hanean = clamp(s.tribes.hanean - 6); return "Ten Hanean warriors joined the palace troops. Their families grumble about the lost herders."; } }
    ],
    benj: [
      { id: "pasture", label: "Grant river pasture", cost: "-15 barley · loyalty +10",
        ok: function (s) { return s.grain >= 15; }, why: "You need 15 gur of barley: their flocks will graze fields that would have grown it.",
        run: function (s) { s.grain -= 15; s.tribes.benj = clamp(s.tribes.benj + 10); return "The Benjaminite clans may water their flocks at the river. For now, they are pleased."; } },
      { id: "silver", label: "Gifts of silver to the sugāgū", cost: "-20 silver · loyalty +10",
        ok: function (s) { return s.silver >= 20; }, why: "You need 20 shekels of silver.",
        run: function (s) { s.silver -= 20; s.tribes.benj = clamp(s.tribes.benj + 10); s.bribes++; var t = "The headmen took your silver.";
          if (s.bribes >= 3) { s.legit = clamp(s.legit - 3); t += " People whisper that the king pays the Benjaminites because he fears them (legitimacy -3)."; } return t; } },
      { id: "appoint", label: "Appoint a loyal sugāgum", cost: "-10 silver · loyalty +6, roads safer this year",
        ok: function (s) { return s.silver >= 10 && s.legit >= 50; },
        why: function (s) { return s.legit < 50 ? "Only a respected king can choose a tribe's headman. You need legitimacy of 50." : "You need 10 shekels of silver for the new headman's robe and gifts."; },
        run: function (s) { s.silver -= 10; s.tribes.benj = clamp(s.tribes.benj + 6); s.roadsSafe = Math.max(s.roadsSafe, 0.5); return "You gave a robe to a new headman who owes his place to you. He promises to keep the roads open."; } },
      { id: "force", label: "Show force on the roads", cost: "Needs 40 soldiers at home · loyalty -12, roads safe this year",
        ok: function (s) { return troopsHome(s) >= 40; }, why: function (s) { return "You need 40 soldiers at home. You have " + troopsHome(s) + " (escorts and soldiers sent away don't count)."; },
        run: function (s) { s.tribes.benj = clamp(s.tribes.benj - 12); s.roadsSafe = 1; return "Your soldiers patrol the roads. No raider dares to move, but the clans are angry."; } }
    ]
  };

  var FACTS = [
    "In 1933, villagers digging a grave at Tell Hariri in Syria found a statue. It led archaeologists to Mari and its palace, with more than 17,000 clay tablets and pieces: letters, lists and receipts.",
    "Letters from Mari begin the same way: \"Say to my lord: thus says your servant.\" A scribe read the tablet out loud to the king.",
    "Kings showed rank in their letters. A \"father\" was a senior king, a \"son\" was a junior one, and a \"brother\" was an equal.",
    "One Mari letter says no king is strong on his own: 10 or 15 kings follow Hammurabi of Babylon, as many follow Rim-Sin of Larsa, and 20 follow Yarim-Lim of Yamhad.",
    "Amorite tribes sealed a peace treaty by killing a donkey foal. Zimri-Lim's officials once refused to use a puppy and a goat instead: it had to be a donkey.",
    "A bārû was a diviner. He killed a sheep and read its liver for signs from the gods. Clay models of sheep livers were found at Mari.",
    "When a prophet spoke, officials sent a lock of their hair and a piece of their robe's hem to the king, so the diviners could test the message.",
    "Mari's tin came from Iran. Its merchants passed it west to Yamhad and beyond, and one tablet lists tin sent to a man from Caphtor (Crete).",
    "Zimri-Lim built an ice house at Terqa. In winter, ice was cut and stored, so the king could serve cool drinks in the burning summer.",
    "One governor caught a lion in a barn and asked the king what to do with it. He sent it to Mari in a wooden cage.",
    "Swarms of locusts ate the crops, but Mari letters show that people also gathered locusts to eat. The king liked them.",
    "Zimri-Lim's palace had about 260 rooms. The king of Ugarit, far away by the sea, asked to come and see it.",
    "Hammurabi of Babylon is famous for his law code. He wrote it around 1754 BC, a few years after he took Mari.",
    "Hammurabi took Mari in 1761 BC and burned the palace about two years later. Before that, his officials seem to have sorted the letters and carried off the most important ones."
  ];

  // ---------- small helpers ----------
  function makeRng(seed) { // small seeded generator, for tests
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v) { return Math.max(0, Math.min(100, Math.round(v))); }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function yearBC(s) { return RULES.startYear - s.y; }
  function lastY(s) { return RULES.startYear - (s.ext ? RULES.extendTo : RULES.lastYear); }
  function phase(s) {
    if (s.y >= lastY(s) && !s.ext) return 4;
    if (s.ext && s.y > RULES.startYear - RULES.lastYear) return 5;
    return s.y < 6 ? 1 : s.y < 12 ? 2 : 3;
  }
  var PHASE_NAMES = { 1: "Securing the throne & the tribes", 2: "Coalition wars & shifting alliances", 3: "The shadow of Babylon",
    4: "Hammurabi's ultimatum", 5: "The Golden Age of the Euphrates" };
  // "10 jars of oil", "1 jar of oil", "20 gur of barley" (gur never takes an s).
  function amountOf(n, g) {
    var unit = g.id === "grain" || n !== 1 ? g.unit : g.unit.replace(/s$/, "");
    return n + " " + unit + " of " + (g.id === "grain" ? "barley" : g.id === "oil" ? "oil" : g.name.toLowerCase());
  }
  // "a", "a and b", "a, b and c"
  function andList(arr) { return arr.length < 2 ? arr.join("") : arr.slice(0, -1).join(", ") + " and " + arr[arr.length - 1]; }
  // A letter's sender in the middle of a sentence: "The headmen..." -> "the headmen...", "Your scribe" -> "your scribe".
  function midSentence(f) { return f.replace(/^(The|Your) /, function (w) { return w.toLowerCase(); }); }
  function goodsList(m) {
    var out = [];
    GOODS.forEach(function (g) { if (m && m[g.id]) out.push(amountOf(m[g.id], g)); });
    return andList(out);
  }
  function goodsValue(m) { var v = 0; GOODS.forEach(function (g) { v += (m[g.id] || 0) * g.value; }); return v; }
  function troopsAway(s) {
    var n = s.away;
    KINGDOMS.forEach(function (k) { var c = s.caravans[k.id]; if (c && c.sent) n += c.escort * RULES.escortSize; });
    return n;
  }
  function troopsHome(s) { return Math.max(0, s.troops - troopsAway(s)); }

  function newGame(rng) {
    var st = RULES.start;
    var s = {
      y: 0, ext: false,
      grain: st.grain, oil: st.oil, silver: st.silver, tin: st.tin, troops: st.troops, walls: st.walls, legit: st.legit, archive: st.archive,
      tribes: { hanean: RULES.startTribes.hanean, benj: RULES.startTribes.benj },
      rel: { babylon: RULES.startRel.babylon, yamhad: RULES.startRel.yamhad, eshnunna: RULES.startRel.eshnunna, assyria: RULES.startRel.assyria },
      power: RULES.powerStart, home: true, away: 0, roadsSafe: 0, omen: false,
      inbox: [], caravans: {}, tribeDone: {}, oracleDone: null, wallsDone: 0, guardsDone: false, tinDone: false,
      flags: {}, seen: {}, complaints: [], tags: [], yearNames: [], intel: -9, noOracle: 0, bribes: 0,
      tinCut: 0, hitToll: RULES.hitToll, eastAlly: false, yamhadKing: "Yarim-Lim",
      famine: 0, revolt: 0, report: null, over: null, rng: rng || Math.random,
      stats: { delivered: 0, captured: 0, short: 0, exact: 0, letters: 0 }
    };
    startYear(s);
    return s;
  }

  // ---------- caravans ----------
  function emptyLoad() { return { grain: 0, oil: 0, silver: 0, tin: 0 }; }
  function caravan(s, k) {
    if (!s.caravans[k]) s.caravans[k] = { asked: null, why: "", load: emptyLoad(), escort: 1, secret: false, sent: false, from: null };
    return s.caravans[k];
  }
  // A letter asks for goods: the player must load and dispatch them on the map this year.
  function ask(s, k, goods, why, secret) {
    var c = caravan(s, k);
    c.asked = {};
    GOODS.forEach(function (g) { if (goods[g.id]) c.asked[g.id] = goods[g.id]; });
    c.why = why; c.secret = !!secret;
    return c;
  }
  function pendingCaravans(s) {
    return KINGDOMS.filter(function (k) { var c = s.caravans[k.id]; return c && c.asked && !c.sent; }).map(function (k) { return k.id; });
  }
  function shortBy(c) {
    var out = {}, any = false;
    if (!c.asked) return null;
    GOODS.forEach(function (g) { var d = (c.asked[g.id] || 0) - (c.load[g.id] || 0); if (d > 0) { out[g.id] = d; any = true; } });
    return any ? out : null;
  }
  function loadTotal(c) { var n = 0; GOODS.forEach(function (g) { n += c.load[g.id] || 0; }); return n; }
  function finalYear(s) { return !s.ext && s.y >= lastY(s); }
  function whyNotLoad(s, k, gid, dir) {
    var c = caravan(s, k), g = GOOD[gid];
    if (finalYear(s)) return "No time for caravans: Hammurabi's army is already marching. Answer his tablet.";
    if (c.sent) return "This caravan is already on the road.";
    if (dir > 0) {
      var free = s[gid];
      if (free <= 0) return "Your storehouse has no " + g.name.toLowerCase() + " left.";
    } else if ((c.load[gid] || 0) <= 0) return "There is no " + g.name.toLowerCase() + " in this caravan to take out.";
    return null;
  }
  // Goods move from the storehouse into the caravan as you load (so the storehouse numbers stay honest).
  function load(s, k, gid, dir) {
    var why = whyNotLoad(s, k, gid, dir);
    if (why) return why;
    var c = caravan(s, k), g = GOOD[gid];
    var n = dir > 0 ? Math.min(g.step, s[gid]) : Math.min(g.step, c.load[gid]);
    if (dir > 0) { s[gid] -= n; c.load[gid] += n; } else { s[gid] += n; c.load[gid] -= n; }
    return null;
  }
  // Load exactly what was asked, as far as the storehouses allow.
  function loadAsked(s, k) {
    var c = caravan(s, k);
    if (!c.asked || c.sent) return "Nothing was asked for.";
    var missing = [];
    GOODS.forEach(function (g) {
      var want = (c.asked[g.id] || 0) - c.load[g.id];
      if (want > 0) { var n = Math.min(want, s[g.id]); s[g.id] -= n; c.load[g.id] += n; if (n < want) missing.push(amountOf(want - n, g)); }
      else if (want < 0 && false) { /* extra stays */ }
    });
    return missing.length ? "Your storehouses are short of " + missing.join(" and ") + ". Sending less than asked will insult them." : "Loaded exactly what " + kingRuler(s, k) + " asked for.";
  }
  function setEscort(s, k, n) {
    var c = caravan(s, k);
    if (c.sent) return "This caravan is already on the road.";
    var others = troopsAway(s);
    if (s.troops - others < n * RULES.escortSize) return "You don't have " + (n * RULES.escortSize) + " soldiers free at home.";
    c.escort = n; return null;
  }
  function risk(s, k, escort) {
    var base = RULES.risk[k];
    if (k === "yamhad") base += Math.max(0, 50 - s.tribes.benj) / 200;
    if (k === "eshnunna") base += Math.max(0, 40 - s.rel.eshnunna) / 200;
    if (k === "assyria") base += Math.max(0, 40 - s.rel.assyria) / 250;
    if (phase(s) >= 3) base += 0.05;                 // armies on every road
    if (k === "yamhad" || k === "assyria") base *= (1 - s.roadsSafe);
    var r = base * RULES.escortRisk[escort == null ? caravan(s, k).escort : escort];
    if (s.omen) r *= RULES.omenRisk;
    return Math.max(0, Math.min(0.9, r));
  }
  function whyNotDispatch(s, k) {
    var c = caravan(s, k);
    if (finalYear(s)) return "No time for caravans: Hammurabi's army is already marching.";
    if (c.sent) return "This caravan already left. It arrives when you end the year.";
    if (!loadTotal(c)) return "The caravan is empty. Load some goods first with the + buttons.";
    if (troopsHome(s) < c.escort * RULES.escortSize) return "You don't have " + (c.escort * RULES.escortSize) + " soldiers free for the escort.";
    return null;
  }
  function dispatch(s, k) {
    var why = whyNotDispatch(s, k);
    if (why) return why;
    var c = caravan(s, k);
    c.sent = true;
    s.archive++;
    var sh = shortBy(c);
    return "The caravan to " + KING[k].name + " left Mari" + (c.escort ? " with " + plural(c.escort, "escort squad") : ", unescorted") + "." +
      (sh ? " Careful: it carries less than " + kingRuler(s, k) + " asked for." : "");
  }

  // ---------- palace actions ----------
  function whyNotOracle(s, kind) {
    if (s.oracleDone) return "You already asked the gods this year. Ask too often and they stop answering.";
    if (kind === "prophet" && s.oil < 8) return "The temple of Dagan expects an offering of 8 jars of oil.";
    if (kind === "diviner" && s.silver < 12) return "The diviner needs 12 shekels of silver for the sheep and his fee.";
    return null;
  }
  function consult(s, kind) {
    var why = whyNotOracle(s, kind);
    if (why) return why;
    s.oracleDone = kind; s.noOracle = 0;
    if (kind === "prophet") {
      s.oil -= 8; s.legit = clamp(s.legit + 4);
      return prophecy(s) + " (legitimacy +4)";
    }
    s.silver -= 12; s.legit = clamp(s.legit + 2); s.intel = s.y;
    s.omen = s.rng() < 0.7;
    return "The bārû cut open a sheep and read its liver. " + (s.omen
      ? "The signs are good: send couriers on the lucky days the liver showed. Capture risk is lower this year."
      : "The signs are mixed: no lucky days this year.") + " He also reports the size of Babylon's army: see Babylon on the map (legitimacy +2).";
  }
  function prophecy(s) {
    var next = SCRIPT[s.y + 1] || [];
    var hints = {
      benj_revolt: "\"The Benjaminites whisper in their tents. Feed them or watch them,\" says the prophet of Dagan.",
      ishme: "\"A man of the north sharpens his dagger,\" says the prophet of Dagan.",
      eshnunna_oath: "\"A king of the east will offer you an oath. Be careful who reads your answer,\" says the prophet.",
      hit: "\"The man of Babylon wants the bitumen town,\" says the prophet of Dagan.",
      kiru: "\"A king will ask for your daughter,\" says the prophet.",
      journey: "\"The road to the sea opens. Bring tin,\" says the prophet of Adad.",
      elam_ask: "\"The Elamite is coming from the east like a storm,\" says the prophet.",
      elam_turns: "\"The storm from the east will turn on Babylon,\" says the prophet.",
      babylon_troops: "\"Babylon will ask for your soldiers,\" says the prophet.",
      larsa: "\"Larsa will fall to the man of Babylon,\" says the prophet.",
      eshnunna_falls: "\"Eshnunna's walls will crack,\" says the prophet.",
      ultimatum: "\"Beware the man of Babylon. His sweet words hide a snare. Strengthen your walls,\" says the prophet of Dagan."
    };
    for (var i = 0; i < next.length; i++) if (hints[next[i]]) return hints[next[i]];
    return "\"Dagan is with the king. Keep your storehouses full,\" says the prophet.";
  }
  function setHome(s, home) {
    if (s.home === home) return null;
    if (!home && s.grain < RULES.tourGrain) return "The king's tour needs " + RULES.tourGrain + " gur of barley to feed his escort.";
    s.home = home;
    return home ? "The king will stay in Mari this year." : "The king will tour the tribal lands. Queen Shibtu will rule the palace and send him news.";
  }
  function whyNotWalls(s) {
    if (s.walls >= 100) return "Mari's walls are as strong as they can be.";
    if (s.wallsDone >= RULES.wallsPerYear) return "Your builders can only do " + RULES.wallsPerYear + " repairs a year.";
    if (s.grain < RULES.wallsCost.grain || s.silver < RULES.wallsCost.silver) return "Repairs need " + RULES.wallsCost.grain + " gur of barley (to feed the workers) and " + RULES.wallsCost.silver + " shekels of silver.";
    return null;
  }
  function repairWalls(s) {
    var why = whyNotWalls(s); if (why) return why;
    s.grain -= RULES.wallsCost.grain; s.silver -= RULES.wallsCost.silver; s.walls = Math.min(100, s.walls + RULES.wallsGain); s.wallsDone++;
    s.tags.push("walls");
    return "Workers packed new mud brick into the city walls (walls +" + RULES.wallsGain + ").";
  }
  function whyNotGuards(s) {
    if (s.guardsDone) return "You already hired guards this year. Training takes time.";
    if (s.silver < RULES.guardsCost) return "Ten guards cost " + RULES.guardsCost + " shekels of silver. You have " + s.silver + ".";
    return null;
  }
  function hireGuards(s) {
    var why = whyNotGuards(s); if (why) return why;
    s.silver -= RULES.guardsCost; s.troops += RULES.guardsGain; s.guardsDone = true;
    return "You hired " + RULES.guardsGain + " soldiers. Each one eats 1 gur of barley a year.";
  }
  function whyNotTin(s) {
    if (s.tinDone) return "The eastern tin caravan only comes once a year.";
    if (s.tinCut > 0 || s.rel.eshnunna < 25) return "The tin road from the east is closed: Eshnunna is too unfriendly (relations under 25) or at war.";
    if (s.silver < RULES.tinCost) return "Ten minas of tin cost " + RULES.tinCost + " shekels of silver.";
    return null;
  }
  function buyTin(s) {
    var why = whyNotTin(s); if (why) return why;
    s.silver -= RULES.tinCost; s.tin += RULES.tinGain; s.tinDone = true;
    return "You bought " + RULES.tinGain + " minas of tin from the eastern merchants.";
  }
  function whyNotTribe(s, t, i) {
    var a = TRIBE_ACTS[t][i];
    if (finalYear(s) && false) return "";
    if (s.tribeDone[t]) return "You already dealt with the " + TRIBE[t].name + " this year. Their headmen will meet you again next year.";
    if (a.ok && !a.ok(s)) return typeof a.why === "function" ? a.why(s) : a.why;
    return null;
  }
  function tribeAct(s, t, i) {
    var why = whyNotTribe(s, t, i); if (why) return why;
    s.tribeDone[t] = TRIBE_ACTS[t][i].id;
    return TRIBE_ACTS[t][i].run(s);
  }

  // ---------- letters ----------
  function letterDef(s, L) { return L.def || LETTERS[L.id]; }
  function whyNotOption(s, L, i) {
    var o = letterDef(s, L).options[i];
    if (L.answered != null) return "You already answered this tablet.";
    if (o.ok && !o.ok(s)) return typeof o.why === "function" ? o.why(s) : o.why;
    return null;
  }
  function answer(s, L, i) {
    var why = whyNotOption(s, L, i); if (why) return why;
    var d = letterDef(s, L), o = d.options[i];
    L.answered = i; L.read = true;
    s.archive++; s.stats.letters++;
    L.result = o.run(s, L) || "";
    if (o.tag) s.tags.push(o.tag);
    if (o.end) s.over = o.end(s);
    return L.result;
  }
  function unanswered(s) { return s.inbox.filter(function (L) { return L.answered == null; }); }
  function unread(s) { return s.inbox.filter(function (L) { return !L.read; }); }

  // Letters scripted for each year (index = years since 1775 BC).
  var SCRIPT = [
    ["yarimlim", "adad_statue", "benj_pasture"],   // 1775
    ["brother", "kibri", "benj_raid"],              // 1774
    ["benj_revolt", "ishme"],                       // 1773
    ["eshnunna_oath", "yamhad_grain"],              // 1772
    ["hit", "locusts"],                             // 1771
    ["kiru", "twins"],                              // 1770
    ["ice_house", "qatna"],                         // 1769
    ["kiru_home", "envoys"],                        // 1768
    ["elam_ask"],                                   // 1767
    ["journey"],                                    // 1766
    ["elam_turns"],                                 // 1765
    ["mourning", "babylon_troops"],                 // 1764
    ["larsa", "dagan_throne"],                      // 1763
    ["eshnunna_falls"],                             // 1762
    ["ultimatum"]                                   // 1761
  ];
  var POOL = ["drought", "lion", "caphtor", "dream", "hanean_booty", "assyria_gift", "ice_cut", "envoy_babylon"];

  function startYear(s) {
    s.inbox = []; s.caravans = {}; s.tribeDone = {}; s.oracleDone = null; s.wallsDone = 0; s.guardsDone = false; s.tinDone = false;
    s.away = 0; s.roadsSafe = 0; s.omen = false; s.tags = []; s.harvestMod = 0;
    var ids = (SCRIPT[s.y] || []).slice();
    if (s.ext) { ids = ["tribute"]; }
    // complaints from last year
    s.complaints.forEach(function (c) { s.inbox.push({ id: "complaint", def: complaintLetter(s, c), read: false, answered: null }); });
    s.complaints = [];
    ids.forEach(function (id) {
      var d = LETTERS[id];
      if (d && (!d.when || d.when(s))) s.inbox.push({ id: id, read: false, answered: null });
      else if (d && d.alt) s.inbox.push({ id: d.alt, read: false, answered: null });
    });
    // one tablet from the everyday pile, except in the first and last years
    if (s.y > 0 && !finalYear(s)) {
      var pool = POOL.filter(function (id) { return !s.seen[id] && (!LETTERS[id].when || LETTERS[id].when(s)); });
      if (pool.length && (s.inbox.length < 3 || s.rng() < 0.5)) {
        var id = pool[Math.floor(s.rng() * pool.length)];
        s.seen[id] = true;
        s.inbox.push({ id: id, read: false, answered: null });
      }
    }
  }

  function complaintLetter(s, c) {
    var k = KING[c.k];
    // Yarim-Lim and Ibal-pi-El write as your "father"; the others as a "brother".
    var father = (c.k === "yamhad" && kingRuler(s, c.k) === k.ruler) || c.k === "eshnunna";
    return {
      from: kingRuler(s, c.k) + (kingRuler(s, c.k) === k.ruler ? ", " + k.title.split(",")[0] : ""), key: c.k,
      greet: "Say to Zimri-Lim: thus says " + kingRuler(s, c.k) + ".",
      body: c.ignored
        ? "I wrote to you, and you did not even answer. Not a jar, not a mina, not a word. Is this how a " + (father ? "son treats his father" : "brother treats a brother") + "? Everyone in my palace laughs at me for trusting you."
        : "Your caravan arrived, and my scribes counted it. You sent " + goodsList(c.sent) + ". I asked for " + goodsList(c.asked) + ". Is this a gift? It is an insult! The whole palace saw it. Send what is missing, or do not call me your " + (father ? "father" : "brother") + ".",
      note: "Kings kept exact count. A Mari letter has the king of Qatna complaining that his horses were \"paid for\" with too little tin.",
      options: c.ignored ? [
        { label: "Send an apology and a small gift", cost: "-5 jars of oil · relations +6", ok: function (s) { return s.oil >= 5; }, why: "You need 5 jars of oil.",
          run: function (s) { s.oil -= 5; s.rel[c.k] = clamp(s.rel[c.k] + 6); return "Your apology and five jars of fine oil calmed " + kingRuler(s, c.k) + "."; } },
        { label: "Ignore it", cost: "relations -4", run: function (s) { s.rel[c.k] = clamp(s.rel[c.k] - 4); return "You let the tablet sit in the archive."; } }
      ] : [
        { label: "Send what is missing (on the map)", cost: "a caravan with " + goodsList(c.missing) + " · relations recover",
          run: function (s) { ask(s, c.k, c.missing, "Making up the missing goods"); return "Load the missing goods on the Euphrates Map and send the caravan."; } },
        { label: "Write back: it was all we had", cost: "relations -5", run: function (s) { s.rel[c.k] = clamp(s.rel[c.k] - 5); return "You explained that Mari's storehouses were empty. " + kingRuler(s, c.k) + " does not believe you."; } }
      ]
    };
  }
  function kingRuler(s, k) { return k === "yamhad" ? s.yamhadKing : KING[k].ruler; }

  // Each letter: from, key (a kingdom or tribe or "palace"), greet, body, note (a kid's explainer), options.
  // Option: label, cost (one line), ok(s)/why, run(s) -> result text, tag (for the year's name).
  var LETTERS = {
    yarimlim: { from: "Yarim-Lim, King of Yamhad", key: "yamhad",
      greet: "Say to Zimri-Lim, my son: thus says Yarim-Lim, your father.",
      body: "Adad, the god of Aleppo, gave you back the throne of your father's house, and I gave you my daughter Shibtu as your queen. Now honor your father. Send me 10 jars of fine oil and 20 minas of tin, as a son should. I will remember it.",
      note: "Yarim-Lim calls himself your \"father\": he is the senior king. Answering with exact gifts keeps Yamhad, your strongest friend, on your side.",
      options: [
        { label: "Agree: send 10 oil and 20 tin", cost: "load the caravan on the Euphrates Map",
          run: function (s) { ask(s, "yamhad", { oil: 10, tin: 20 }, "Gift for your father Yarim-Lim"); return "Now go to the Euphrates Map, load the caravan for Yamhad, and send it."; } },
        { label: "Write back with excuses", cost: "Yamhad -8", run: function (s) { s.rel.yamhad = clamp(s.rel.yamhad - 8); return "Yarim-Lim was cool about your excuses."; } }
      ] },
    adad_statue: { from: "Queen Shibtu", key: "palace", pic: "investiture",
      greet: "Say to my lord: thus says Shibtu, your servant.",
      body: "The palace is well. The Assyrians who ruled here before you came left the storerooms half empty, but the scribes are counting every jar. My lord, Adad, the storm god of Aleppo, gave you your throne. Will you set up a statue of yourself in his temple, to thank him?",
      note: "Kings named each year after a great deed. Zimri-Lim really named a year \"the year he set up his statue for Adad of Aleppo.\" Gifts to the gods make your rule look right to the people. That is legitimacy.",
      options: [
        { label: "Set up a statue for Adad", cost: "-20 silver · legitimacy +8, Yamhad +3", tag: "statue",
          ok: function (s) { return s.silver >= 20; }, why: "You need 20 shekels of silver.",
          run: function (s) { s.silver -= 20; s.legit = clamp(s.legit + 8); s.rel.yamhad = clamp(s.rel.yamhad + 3); return "Craftsmen made a statue of the king, and it was carried to Adad's temple in Aleppo. The people cheered."; } },
        { label: "Not this year", cost: "legitimacy -2", run: function (s) { s.legit = clamp(s.legit - 2); return "Shibtu thinks the gods deserved better."; } }
      ] },
    dagan_throne: { from: "Kibri-Dagan, Governor of Terqa", key: "palace",
      greet: "Say to my lord: thus says Kibri-Dagan, your servant.",
      body: "War is coming closer. The priests of Dagan at Terqa ask: will the king give the god a great throne, so that Dagan stands with Mari in the dark days ahead?",
      note: "Zimri-Lim really named a year \"the year he offered a great throne to Dagan of Terqa.\" Legitimacy counts at the end: people fight harder for a king the gods favor.",
      options: [
        { label: "Give Dagan a great throne", cost: "-20 silver · legitimacy +8", tag: "throne",
          ok: function (s) { return s.silver >= 20; }, why: "You need 20 shekels of silver.",
          run: function (s) { s.silver -= 20; s.legit = clamp(s.legit + 8); return "The craftsmen made a great throne inlaid with silver for Dagan. The people of Terqa cheered."; } },
        { label: "Not this year", cost: "legitimacy -2", run: function (s) { s.legit = clamp(s.legit - 2); return "The priests are disappointed."; } }
      ] },
    benj_pasture: { from: "The Benjaminite sugāgū (headmen)", key: "benj",
      greet: "Say to the king: thus say the headmen of the Benjaminites.",
      body: "Our flocks are thirsty. The last king let us graze along the river near Terqa. Will the new king do the same, or must our sheep die?",
      note: "Sugāgū (soo-GAH-goo) were tribal headmen. The Benjaminites didn't take orders easily. Their loyalty is shown on the Euphrates Map.",
      options: [
        { label: "Let them graze", cost: "-15 barley · Benjaminites +10",
          ok: function (s) { return s.grain >= 15; }, why: "You need 15 gur of barley.",
          run: function (s) { s.grain -= 15; s.tribes.benj = clamp(s.tribes.benj + 10); return "The Benjaminite flocks drank from the river. The headmen are pleased."; } },
        { label: "Refuse: the fields are for barley", cost: "Benjaminites -8", run: function (s) { s.tribes.benj = clamp(s.tribes.benj - 8); return "The headmen rode away angry."; } }
      ] },
    brother: { from: "Hammurabi, King of Babylon", key: "babylon", pic: "hammurabi",
      greet: "Say to Zimri-Lim, my brother: thus says Hammurabi, your brother.",
      body: "May the gods keep you well. Between you and me there is only friendship. My palace needs fine oil for the great festival. Send me 20 jars, and I will send you garments of Babylon such as no king has seen.",
      note: "Hammurabi calls you \"brother,\" an equal. For now Babylon is a friend. A friendly Babylon is less likely to attack later.",
      options: [
        { label: "Send 20 jars of oil", cost: "load the caravan on the Euphrates Map",
          run: function (s) { ask(s, "babylon", { oil: 20 }, "Oil for Hammurabi's festival"); s.flags.garments = true; return "Go to the Euphrates Map and send the oil caravan to Babylon."; } },
        { label: "Send only good wishes", cost: "Babylon -6", run: function (s) { s.rel.babylon = clamp(s.rel.babylon - 6); return "Hammurabi's reply was polite, and cold."; } }
      ] },
    kibri: { from: "Kibri-Dagan, Governor of Terqa", key: "palace", pic: "livers",
      greet: "Say to my lord: thus says Kibri-Dagan, your servant.",
      body: "A prophet came to the temple of Dagan and said to me: \"Dagan has sent me. Let the king not make treaties with the Benjaminites without asking the god first.\" I send you his words. I also send a lock of his hair and the hem of his robe.",
      note: "An āpilum (AH-pee-loom) was a prophet. The king tested a prophet's words by having a diviner (bārû) check them with a sheep's liver, using the hair and robe hem.",
      options: [
        { label: "Have the diviner test the message", cost: "-10 silver · legitimacy +5",
          ok: function (s) { return s.silver >= 10; }, why: "You need 10 shekels of silver for the diviner.",
          run: function (s) { s.silver -= 10; s.legit = clamp(s.legit + 5); s.noOracle = 0; return "The liver showed the prophet spoke truly. The people see that the king listens to Dagan."; } },
        { label: "Ignore the prophet", cost: "legitimacy -3", run: function (s) { s.legit = clamp(s.legit - 3); return "People in Terqa say the king doesn't listen to Dagan."; } }
      ] },
    benj_raid: { from: "Yaqqim-Addu, Governor of Saggaratum", key: "benj",
      greet: "Say to my lord: thus says Yaqqim-Addu, your servant.",
      body: "Benjaminite raiders struck two villages near the Khabur and drove off 300 sheep. The villagers ask: where is the king's protection?",
      note: "Every choice has a cost. Soldiers protect villages, but angry tribes raid more. Silver buys peace, but only for a while.",
      options: [
        { label: "Send soldiers after the raiders", cost: "Benjaminites -8 · legitimacy +4",
          ok: function (s) { return troopsHome(s) >= 20; }, why: function (s) { return "You need 20 soldiers at home. You have " + troopsHome(s) + "."; },
          run: function (s) { s.tribes.benj = clamp(s.tribes.benj - 8); s.legit = clamp(s.legit + 4); return "Your soldiers caught the raiders and brought back the sheep."; } },
        { label: "Pay the headmen to return the sheep", cost: "-20 silver · Benjaminites +4",
          ok: function (s) { return s.silver >= 20; }, why: "You need 20 shekels of silver.",
          run: function (s) { s.silver -= 20; s.tribes.benj = clamp(s.tribes.benj + 4); return "The headmen returned most of the sheep, and kept your silver."; } },
        { label: "Do nothing", cost: "legitimacy -5", run: function (s) { s.legit = clamp(s.legit - 5); return "The villagers feel the king has forgotten them."; } }
      ] },
    benj_revolt: { from: "Kibri-Dagan, Governor of Terqa", key: "benj",
      when: function (s) { return s.tribes.benj < 55; }, alt: "benj_oath",
      greet: "Say to my lord: thus says Kibri-Dagan, your servant.",
      body: "The Benjaminite clans have gathered at Samanum with their spears. Their headmen say the king of Eshnunna will help them. They will not pay tribute or send men. My lord, the river road is in danger.",
      note: "This really happened early in Zimri-Lim's reign. He defeated the Benjaminites in battle. Happier tribes would not have revolted: their loyalty was under 55.",
      options: [
        { label: "March out with the army", cost: "Needs 35 soldiers at home · Benjaminites -10, legitimacy +6", tag: "benj_war",
          ok: function (s) { return troopsHome(s) >= 35; }, why: function (s) { return "You need 35 soldiers at home. You have " + troopsHome(s) + ". Hire guards or muster Haneans first."; },
          run: function (s) { s.tribes.benj = clamp(s.tribes.benj - 10); s.legit = clamp(s.legit + 6); s.grain -= 20; s.flags.benjBeaten = true;
            return "Zimri-Lim defeated the Benjaminites at Saggaratum. The clans submit, sullen and quiet (and the army ate 20 gur of barley)."; } },
        { label: "Make a treaty with the headmen", cost: "-30 silver, -20 barley · Benjaminites +15", tag: "donkey",
          ok: function (s) { return s.silver >= 30 && s.grain >= 20; }, why: "You need 30 shekels of silver and 20 gur of barley.",
          run: function (s) { s.silver -= 30; s.grain -= 20; s.tribes.benj = clamp(s.tribes.benj + 15); return "The headmen and your envoys killed a donkey foal together, the Amorite way to seal a treaty. Peace on the river."; } },
        { label: "Wait and hope", cost: "Benjaminites -12, legitimacy -4, the river road is unsafe", run: function (s) { s.tribes.benj = clamp(s.tribes.benj - 12); s.legit = clamp(s.legit - 4); return "The revolt spread. Merchants are afraid to travel (legitimacy -4)."; } }
      ] },
    benj_oath: { from: "The Benjaminite sugāgū (headmen)", key: "benj",
      greet: "Say to the king: thus say the headmen of the Benjaminites.",
      body: "The king of Eshnunna sent men to stir us up against you. But you have treated our clans fairly. We will swear an oath to you, if you come to Terqa for the ceremony.",
      note: "Because you kept the Benjaminites happy (loyalty 55 or more), the revolt that really happened in 1773 BC does not happen in your game.",
      options: [
        { label: "Swear the oath (kill the donkey foal)", cost: "-10 barley for the feast · Benjaminites +8, legitimacy +4", tag: "donkey",
          ok: function (s) { return s.grain >= 10; }, why: "You need 10 gur of barley for the feast.",
          run: function (s) { s.grain -= 10; s.tribes.benj = clamp(s.tribes.benj + 8); s.legit = clamp(s.legit + 4); return "The oath was sealed by killing a donkey foal, as the Amorites did. The river road is safe."; } },
        { label: "Send a letter instead", cost: "Benjaminites -3", run: function (s) { s.tribes.benj = clamp(s.tribes.benj - 3); return "The headmen wanted to see the king's face."; } }
      ] },
    ishme: { from: "Ishme-Dagan, King of Ekallatum", key: "assyria",
      greet: "Say to Zimri-Lim: thus says Ishme-Dagan.",
      body: "My father Shamshi-Adad ruled Mari. My brother sat on its throne. Now you sit there. I do not forget. But a gift of silver would show that you respect the house of my father.",
      note: "No \"brother\" or \"father\" here: Ishme-Dagan's greeting is cold. Ekallatum was in Assyria, northeast of Mari.",
      options: [
        { label: "Send 20 silver to calm him", cost: "load the caravan on the Euphrates Map",
          run: function (s) { ask(s, "assyria", { silver: 20 }, "Silver to calm Ishme-Dagan"); return "Load the silver for Ekallatum on the Euphrates Map."; } },
        { label: "Write back: Mari belongs to Zimri-Lim", cost: "Ekallatum -10 · legitimacy +3",
          run: function (s) { s.rel.assyria = clamp(s.rel.assyria - 10); s.legit = clamp(s.legit + 3); return "Your people loved your proud answer. Ishme-Dagan did not."; } }
      ] },
    eshnunna_oath: { from: "Ibal-pi-El II, King of Eshnunna", key: "eshnunna",
      greet: "Say to Zimri-Lim, my son: thus says Ibal-pi-El, your father.",
      body: "My army is strong. Swear an oath to me, and the tin caravans from the east will keep coming to Mari. Send me 10 jars of oil and 20 shekels of silver as a sign. Tell no one in Babylon.",
      note: "A secret letter! If Babylonian spies catch this caravan on the road, Hammurabi will learn you made a deal with his rival. A strong escort makes capture less likely.",
      options: [
        { label: "Swear secretly: send oil and silver", cost: "secret caravan on the map · Eshnunna +15",
          run: function (s) { ask(s, "eshnunna", { oil: 10, silver: 20 }, "Secret oath to Ibal-pi-El", true); s.rel.eshnunna = clamp(s.rel.eshnunna + 15); return "Load the secret caravan for Eshnunna on the Euphrates Map. Think about the escort."; } },
        { label: "Refuse: Mari bows to no one", cost: "Eshnunna -15 · tin road closed for 2 years",
          run: function (s) { s.rel.eshnunna = clamp(s.rel.eshnunna - 15); s.tinCut = 2; s.legit = clamp(s.legit + 3); return "Ibal-pi-El closed the tin road to Mari. Your people admire your courage (legitimacy +3)."; } }
      ] },
    yamhad_grain: { from: "Queen Shibtu", key: "yamhad",
      greet: "Say to my lord: thus says Shibtu, your servant.",
      body: "A letter came from my father in Aleppo. The rains failed in Yamhad and the people are hungry. He asks for 40 gur of barley by river boat. My lord, my father has always helped us.",
      note: "Barley is the food of the palace and the soldiers. Can you spare 40 gur? Check the storehouses at the top.",
      options: [
        { label: "Send 40 gur of barley", cost: "load the caravan on the Euphrates Map",
          run: function (s) { ask(s, "yamhad", { grain: 40 }, "Barley for hungry Yamhad"); return "Load the barley for Yamhad on the Euphrates Map."; } },
        { label: "Explain that Mari needs it", cost: "Yamhad -8", run: function (s) { s.rel.yamhad = clamp(s.rel.yamhad - 8); return "Yarim-Lim understood, a little."; } }
      ] },
    hit: { from: "Hammurabi, King of Babylon", key: "babylon", pic: "hammurabi",
      greet: "Say to Zimri-Lim, my brother: thus says Hammurabi, your brother.",
      body: "The town of Hit and its bitumen wells have always belonged to Babylon. My envoys will take charge of it. Do not let this little thing come between brothers.",
      note: "Bitumen is natural tar, used to waterproof boats and as mortar. Hit sits on the Euphrates between Mari and Babylon. Its tolls bring Mari 10 shekels of silver a year. This quarrel is real: Mari letters argue about Hit.",
      options: [
        { label: "Hold Hit: it is Mari's town", cost: "Babylon -10 · keep 10 silver a year, legitimacy +4", tag: "hit",
          run: function (s) { s.rel.babylon = clamp(s.rel.babylon - 10); s.legit = clamp(s.legit + 4); return "You told Hammurabi's envoys to go home. Hit stays Mari's."; } },
        { label: "Share Hit's tolls with Babylon", cost: "Babylon +6 · Hit tolls fall to 5 a year",
          run: function (s) { s.rel.babylon = clamp(s.rel.babylon + 6); s.hitToll = 5; return "Babylonian and Mari officials now share the toll house at Hit."; } },
        { label: "Give Hit to Babylon", cost: "Babylon +12 · no more Hit tolls, legitimacy -8",
          run: function (s) { s.rel.babylon = clamp(s.rel.babylon + 12); s.hitToll = 0; s.legit = clamp(s.legit - 8); s.power += 3; return "Hammurabi is pleased. Mari's people are not."; } }
      ] },
    locusts: { from: "Kibri-Dagan, Governor of Terqa", key: "palace",
      greet: "Say to my lord: thus says Kibri-Dagan, your servant.",
      body: "Locusts have come down on the fields of Terqa like a cloud. If we do nothing, they will eat the barley before the harvest.",
      note: "The harvest comes when you end the year. You can see how much barley to expect at the bottom of the screen.",
      options: [
        { label: "Call out every village to catch them", cost: "-10 silver to pay the workers · harvest -10",
          ok: function (s) { return s.silver >= 10; }, why: "You need 10 shekels of silver to pay the villagers.",
          run: function (s) { s.silver -= 10; s.harvestMod -= 10; return "Villagers swept the fields with nets. They saved most of the barley, and sent baskets of locusts to the palace kitchen to eat!"; } },
        { label: "Pray to Dagan", cost: "-5 oil · harvest -30", ok: function (s) { return s.oil >= 5; }, why: "You need 5 jars of oil for the offering.",
          run: function (s) { s.oil -= 5; s.harvestMod -= 30; s.legit = clamp(s.legit + 2); return "The priests prayed. The locusts ate their fill anyway, and then flew on."; } },
        { label: "Do nothing", cost: "harvest -50", run: function (s) { s.harvestMod -= 50; return "The locusts stripped the fields of Terqa."; } }
      ] },
    kiru: { from: "Haya-Sumu, King of Ilansura", key: "palace",
      greet: "Say to Zimri-Lim, my lord and father: thus says Haya-Sumu, your son.",
      body: "Give me your daughter Kiru as my queen, and my city and its soldiers will stand with Mari forever.",
      note: "Zimri-Lim married several daughters to small kings in the north to make them his allies. A marriage alliance costs a dowry, but brings soldiers.",
      options: [
        { label: "Agree to the marriage", cost: "-30 silver, -10 oil dowry · +10 soldiers, legitimacy +3", tag: "kiru",
          ok: function (s) { return s.silver >= 30 && s.oil >= 10; }, why: "The dowry needs 30 shekels of silver and 10 jars of oil.",
          run: function (s) { s.silver -= 30; s.oil -= 10; s.troops += 10; s.legit = clamp(s.legit + 3); s.flags.kiru = true; return "Princess Kiru traveled north with her dowry. Ilansura's soldiers now march with Mari."; } },
        { label: "Refuse politely", cost: "nothing", run: function () { return "Haya-Sumu found another bride."; } }
      ] },
    twins: { from: "Queen Shibtu", key: "palace",
      greet: "Say to my lord: thus says Shibtu, your servant.",
      body: "I have given birth to twins, a son and a daughter. Let my lord rejoice! The palace is well, the city is well.",
      note: "This is one of Shibtu's real letters, paraphrased. Shibtu ran the palace and wrote to Zimri-Lim often.",
      options: [
        { label: "Hold a feast for the whole city", cost: "-20 barley, -5 oil · legitimacy +6",
          ok: function (s) { return s.grain >= 20 && s.oil >= 5; }, why: "A feast needs 20 gur of barley and 5 jars of oil.",
          run: function (s) { s.grain -= 20; s.oil -= 5; s.legit = clamp(s.legit + 6); return "Mari feasted for three days."; } },
        { label: "Send a happy letter home", cost: "legitimacy +1", run: function (s) { s.legit = clamp(s.legit + 1); return "Shibtu read your letter to the whole palace."; } }
      ] },
    ice_house: { from: "Kibri-Dagan, Governor of Terqa", key: "palace", pic: "tablet",
      greet: "Say to my lord: thus says Kibri-Dagan, your servant.",
      body: "No king on the Euphrates has ever built an ice house. If my lord builds one at Terqa, his guests will drink cool wine in the summer heat, and every king will hear of it.",
      note: "Zimri-Lim really built an ice house at Terqa, and boasted about it in an inscription.",
      options: [
        { label: "Build the ice house", cost: "-25 silver, -10 barley · legitimacy +6, every kingdom +3", tag: "ice",
          ok: function (s) { return s.silver >= 25 && s.grain >= 10; }, why: "You need 25 shekels of silver and 10 gur of barley for the builders.",
          run: function (s) { s.silver -= 25; s.grain -= 10; s.legit = clamp(s.legit + 6); KINGDOMS.forEach(function (k) { s.rel[k.id] = clamp(s.rel[k.id] + 3); }); return "In winter, workers cut ice and packed it in straw in the new ice house. Visiting envoys were amazed."; } },
        { label: "Too expensive", cost: "nothing", run: function () { return "The governor sighed."; } }
      ] },
    qatna: { from: "Ishhi-Addu, King of Qatna (copied for you by a scribe)", key: "palace",
      greet: "Say to Ishme-Dagan: thus says Ishhi-Addu, your brother.",
      body: "I sent you two fine horses, worth 600 shekels of silver, and you sent me 20 minas of tin! It is not worth a quarter of it. Anyone who hears of this will laugh. Even if you had sent nothing, I would not be this angry.",
      note: "Your spies copied this letter, sent from one king to another. It shows what happens when a gift is too small. Your scribes learn from it: from now on, they mark short caravans in red.",
      options: [
        { label: "File it in the archive", cost: "archive +2", run: function (s) { s.archive += 2; return "The scribes laughed and filed it. (This letter is real, paraphrased.)"; } }
      ] },
    kiru_home: { from: "Kiru, Queen of Ilansura (your daughter)", key: "palace",
      when: function (s) { return s.flags.kiru; }, alt: "envoy_yamhad",
      greet: "Say to my father and lord: thus says Kiru, your daughter.",
      body: "My husband does not listen to me, and his other wife mocks me. I am the daughter of the king of Mari! If you do not bring me home, I will throw myself from the roof.",
      note: "Kiru's unhappy letters really survive. Royal marriages were alliances, and daughters often paid the price.",
      options: [
        { label: "Bring Kiru home", cost: "-10 soldiers (Ilansura leaves you) · legitimacy +2",
          run: function (s) { s.troops = Math.max(0, s.troops - 10); s.legit = clamp(s.legit + 2); return "Kiru came home to Mari. Haya-Sumu took his soldiers home too."; } },
        { label: "Tell her to be patient", cost: "keep the alliance", run: function () { return "Kiru stayed in Ilansura. The alliance holds."; } }
      ] },
    envoy_yamhad: { from: "Queen Shibtu", key: "yamhad",
      greet: "Say to my lord: thus says Shibtu, your servant.",
      body: "An envoy from Aleppo came to visit. My father asks for 10 jars of oil for the temple of Adad, who gave you your throne.",
      note: "Keeping Yamhad close matters: if relations are 60 or more at the end, Yamhad's army comes to help.",
      options: [
        { label: "Send 10 jars of oil", cost: "load the caravan on the Euphrates Map",
          run: function (s) { ask(s, "yamhad", { oil: 10 }, "Oil for the temple of Adad"); return "Load the oil for Yamhad on the Euphrates Map."; } },
        { label: "Not this year", cost: "Yamhad -5", run: function (s) { s.rel.yamhad = clamp(s.rel.yamhad - 5); return "The envoy went home with nothing."; } }
      ] },
    envoys: { from: "Bahdi-Lim, Palace Prefect of Mari", key: "palace", pic: "inside",
      greet: "Say to my lord: thus says Bahdi-Lim, your servant.",
      body: "Envoys from Babylon, Eshnunna and Yamhad are all in the palace at once. Each one wants to know what the others said. They eat our barley, and they do not leave.",
      note: "Envoys were spies too. Kings kept them waiting, fed them and watched what they learned.",
      options: [
        { label: "Feast them all and learn their news", cost: "-20 barley · learn Babylon's army size",
          ok: function (s) { return s.grain >= 20; }, why: "You need 20 gur of barley for the feast.",
          run: function (s) { s.grain -= 20; s.intel = s.y; return "Over wine, a Babylonian envoy boasted about Hammurabi's army. Now you know its size (see Babylon on the map)."; } },
        { label: "Send them home", cost: "every kingdom -3", run: function (s) { KINGDOMS.forEach(function (k) { s.rel[k.id] = clamp(s.rel[k.id] - 3); }); return "The envoys went home, insulted."; } }
      ] },
    journey: { from: "Queen Shibtu", key: "yamhad",
      greet: "Say to my lord: thus says Shibtu, your servant.",
      body: "My father invites you to Aleppo, and from there to Ugarit by the sea, where the king wants to see you. Take tin as gifts for the kings of the west. I will rule the palace while you travel.",
      note: "Zimri-Lim really made a long journey west with gifts of tin, and named a year \"the year he went up to Yamhad.\" Visiting in person builds trust that letters can't.",
      options: [
        { label: "Make the journey with 20 tin", cost: "-20 tin, -20 barley · Yamhad +15, legitimacy +4", tag: "journey",
          ok: function (s) { return s.tin >= 20 && s.grain >= 20; }, why: "You need 20 minas of tin for gifts and 20 gur of barley for the journey.",
          run: function (s) { s.tin -= 20; s.grain -= 20; s.rel.yamhad = clamp(s.rel.yamhad + 15); s.legit = clamp(s.legit + 4); s.intel = s.y; return "Zimri-Lim saw the sea at Ugarit. Shibtu wrote him every week with news from Mari, and from Babylon (you now know Babylon's army size)."; } },
        { label: "Send gifts but stay home", cost: "-10 tin · Yamhad +5", ok: function (s) { return s.tin >= 10; }, why: "You need 10 minas of tin.",
          run: function (s) { s.tin -= 10; s.rel.yamhad = clamp(s.rel.yamhad + 5); return "Yarim-Lim thanked you, but he hoped to see you."; } },
        { label: "Stay home", cost: "Yamhad -6", run: function (s) { s.rel.yamhad = clamp(s.rel.yamhad - 6); return "Your father-in-law was hurt."; } }
      ] },
    elam_ask: { from: "The Grand Ruler of Elam (his envoy speaks)", key: "eshnunna",
      greet: "Thus says the Grand Ruler (sukkalmah) of Elam, father of all kings.",
      body: "I march on Eshnunna. Hammurabi of Babylon sends soldiers. You will send soldiers too, and share in the plunder.",
      note: "Elam, in what is now Iran, was the great power of the east. Zimri-Lim really named a year \"the year he went to the help of Elam,\" when Elam attacked Eshnunna.",
      options: [
        { label: "Send 20 soldiers for the year", cost: "20 soldiers away · +30 silver plunder, Eshnunna -20, Babylon +6",
          ok: function (s) { return troopsHome(s) >= 20; }, why: function (s) { return "You need 20 soldiers at home. You have " + troopsHome(s) + "."; },
          tag: "help_elam", run: function (s) { s.away += 20; s.silver += 30; s.rel.eshnunna = clamp(s.rel.eshnunna - 20); s.rel.babylon = clamp(s.rel.babylon + 6); s.tinCut = Math.max(s.tinCut, 1); return "Your soldiers marched east with the Elamites and Babylonians, and came back with plunder."; } },
        { label: "Stay out of it", cost: "Babylon -4", run: function (s) { s.rel.babylon = clamp(s.rel.babylon - 4); return "Hammurabi noticed that Mari stayed home."; } }
      ] },
    elam_turns: { from: "Hammurabi, King of Babylon", key: "babylon", pic: "hammurabi",
      greet: "Say to Zimri-Lim, my brother: thus says Hammurabi, your brother.",
      body: "The Elamite took Eshnunna, and now he marches against me! Help me, my brother. Send 20 jars of oil and 20 gur of barley for my army, and I will never forget it.",
      note: "Elam turned on its allies. Zimri-Lim named a year \"the year he went to the help of Babylon.\" Helping Babylon now makes Hammurabi friendlier later.",
      options: [
        { label: "Send the supplies", cost: "load the caravan on the Euphrates Map", tag: "help_babylon",
          run: function (s) { ask(s, "babylon", { oil: 20, grain: 20 }, "Supplies against Elam"); return "Load the supplies for Babylon on the Euphrates Map."; } },
        { label: "Mari must guard itself", cost: "Babylon -8", run: function (s) { s.rel.babylon = clamp(s.rel.babylon - 8); return "Hammurabi fought Elam without you."; } }
      ] },
    mourning: { from: "Queen Shibtu", key: "yamhad",
      greet: "Say to my lord: thus says Shibtu, your servant.",
      body: "My father Yarim-Lim is dead. My brother Hammurabi is king in Aleppo now. My lord, send gifts for the mourning, 20 jars of oil and 20 shekels of silver, so my brother knows Mari is still his friend.",
      note: "Yes, two kings named Hammurabi: Hammurabi of Yamhad (Shibtu's brother) and Hammurabi of Babylon. A new king means the friendship must be won again.",
      options: [
        { label: "Send the mourning gifts", cost: "load the caravan on the Euphrates Map",
          run: function (s) { ask(s, "yamhad", { oil: 20, silver: 20 }, "Mourning gifts for Yarim-Lim"); return "Load the mourning gifts for Yamhad on the Euphrates Map."; } },
        { label: "Send only a letter", cost: "Yamhad -10", run: function (s) { s.rel.yamhad = clamp(s.rel.yamhad - 10); return "The new king of Yamhad noticed how little Mari sent."; } }
      ],
      after: function (s) { s.yamhadKing = "Hammurabi of Yamhad"; s.rel.yamhad = clamp(s.rel.yamhad - 10); } },
    babylon_troops: { from: "Hammurabi, King of Babylon", key: "babylon", pic: "hammurabi",
      greet: "Say to Zimri-Lim, my brother: thus says Hammurabi, your brother.",
      body: "Elam has gone home, beaten. Now Rim-Sin of Larsa troubles me. Send me your soldiers for this year, as brothers do.",
      note: "Mari soldiers really fought in Hammurabi's wars. But every soldier sent south is one who isn't guarding Mari, and who sees how strong Babylon is.",
      options: [
        { label: "Send 20 soldiers", cost: "20 soldiers away this year · Babylon +12, you see Babylon's army",
          ok: function (s) { return troopsHome(s) >= 20; }, why: function (s) { return "You need 20 soldiers at home. You have " + troopsHome(s) + "."; },
          run: function (s) { s.away += 20; s.rel.babylon = clamp(s.rel.babylon + 12); s.intel = s.y; return "Your soldiers marched south. Their commander writes home about Babylon's army (see Babylon on the map)."; } },
        { label: "Send excuses", cost: "Babylon -10", run: function (s) { s.rel.babylon = clamp(s.rel.babylon - 10); return "Hammurabi wrote back: \"I will remember this, brother.\""; } }
      ] },
    larsa: { from: "Yarim-Addu, Mari's envoy in Babylon", key: "babylon", pic: "palace",
      greet: "Say to my lord: thus says Yarim-Addu, your servant.",
      body: "Hammurabi has taken Larsa! Rim-Sin's kingdom is his. Now his scribes ask me questions about Mari: how many soldiers, how high the walls. My lord, Babylon is looking north.",
      note: "Hammurabi conquered Larsa in 1763 BC. With the south in his hands, Babylon's army is much bigger.",
      options: [
        { label: "Repair the walls at once", cost: "-20 barley, -15 silver · walls +8, Babylon -4", tag: "walls",
          ok: function (s) { return s.grain >= 20 && s.silver >= 15; }, why: "You need 20 gur of barley and 15 shekels of silver.",
          run: function (s) { s.grain -= 20; s.silver -= 15; s.walls = Math.min(100, s.walls + 8); s.rel.babylon = clamp(s.rel.babylon - 4); return "Mari's walls rise higher. Babylon's envoys notice."; } },
        { label: "Send congratulations and 20 oil", cost: "load the caravan on the Euphrates Map",
          run: function (s) { ask(s, "babylon", { oil: 20 }, "Congratulations on Larsa"); return "Load the gift for Babylon on the Euphrates Map."; } },
        { label: "Do nothing", cost: "nothing", run: function () { return "You wait and watch."; } }
      ] },
    eshnunna_falls: { from: "The envoy of Eshnunna (in secret)", key: "eshnunna",
      greet: "Thus says the envoy of Eshnunna, who came at night.",
      body: "Hammurabi has crushed Eshnunna's army. Next he will come for Mari. Join our last soldiers against him! Send 20 silver for weapons, in secret, and when Babylon marches, we will march too.",
      note: "A secret caravan again. If it arrives, Eshnunna's soldiers help you at the end (+15 strength). If Babylonian spies catch it, Hammurabi will be furious.",
      options: [
        { label: "Send the silver in secret", cost: "secret caravan on the map",
          run: function (s) { ask(s, "eshnunna", { silver: 20 }, "Secret alliance against Babylon", true); s.flags.eastPlot = true; return "Load the secret silver for Eshnunna on the Euphrates Map. A strong escort is wise."; } },
        { label: "Send the envoy away", cost: "Babylon +4", run: function (s) { s.rel.babylon = clamp(s.rel.babylon + 4); return "Hammurabi's spies saw you turn the envoy away."; } }
      ] },
    ultimatum: { from: "Hammurabi, King of Babylon", key: "babylon", final: true,
      greet: "Say to Zimri-Lim: thus says Hammurabi, King of Babylon.",
      body: "I am master of Larsa and Eshnunna. All the kings of the south bow to me. Give me the town of Hit and your soldiers, and call me your father. If you refuse, my army will come up the river.",
      note: "No \"brother\" now. Before you answer, use this year to prepare: repair walls, hire guards, win over the tribes. Caravans can't travel anymore. Your answer ends the game.",
      options: [
        { label: "Defy him: close Mari's gates", cost: "win if Mari's strength is at least Babylon's army",
          run: function (s) { return ""; }, end: function (s) { var st = strength(s), ba = babylonArmy(s); return st.total >= ba ? { won: true, reason: "independent" } : { won: false, reason: "burned" }; } },
        { label: "Negotiate: ally, but not servant", cost: function (s) { return "needs walls " + RULES.treaty.walls + ", Yamhad " + RULES.treaty.yamhad + ", barley " + RULES.treaty.grain + ", Babylon " + RULES.treaty.babylon; },
          run: function () { return ""; }, end: function (s) { return treatyOk(s) ? { won: true, reason: "treaty" } : { won: false, reason: "refused" }; } },
        { label: "Bow to Hammurabi", cost: "Mari becomes Babylon's servant",
          run: function () { return ""; }, end: function () { return { won: false, reason: "vassal" }; } }
      ] },
    tribute: { from: "Hammurabi, King of Babylon", key: "babylon",
      greet: "Say to Zimri-Lim: thus says Hammurabi.",
      body: "You stood against me, and you still stand. But my patience has a price. Send me 20 shekels of silver and 20 gur of barley, exactly, and my army stays home this year.",
      note: "The Golden Age: Hammurabi is old but dangerous. If relations with Babylon fall under 20, he attacks, and Mari's strength must beat his army.",
      options: [
        { label: "Send the tribute", cost: "load the caravan on the Euphrates Map",
          run: function (s) { ask(s, "babylon", { silver: 20, grain: 20 }, "Tribute to keep the peace"); return "Load the tribute for Babylon on the Euphrates Map."; } },
        { label: "Refuse", cost: "Babylon -15", run: function (s) { s.rel.babylon = clamp(s.rel.babylon - 15); s.legit = clamp(s.legit + 3); return "Your answer was proud and short."; } }
      ] },
    // ----- the everyday pile -----
    drought: { from: "Yaqqim-Addu, Governor of Saggaratum", key: "palace",
      greet: "Say to my lord: thus says Yaqqim-Addu, your servant.",
      body: "The canal that waters our fields is full of silt, and the river is low. If we don't dig it out, the fields will dry up.",
      note: "Mari's barley grew only where canals brought river water. Keeping canals clear was the king's job.",
      options: [
        { label: "Pay workers to dig out the canal", cost: "-15 silver · harvest safe",
          ok: function (s) { return s.silver >= 15; }, why: "You need 15 shekels of silver.",
          run: function (s) { s.silver -= 15; return "Hundreds of workers dug out the canal. Water flows to the fields."; } },
        { label: "Call the Haneans to dig it", cost: "Haneans -6 · harvest safe",
          run: function (s) { s.tribes.hanean = clamp(s.tribes.hanean - 6); return "The Hanean herders dug, and complained."; } },
        { label: "Leave it", cost: "harvest -40", run: function (s) { s.harvestMod -= 40; return "The fields near Saggaratum dried up."; } }
      ] },
    lion: { from: "Yaqqim-Addu, Governor of Saggaratum", key: "palace",
      greet: "Say to my lord: thus says Yaqqim-Addu, your servant.",
      body: "A lion got into a barn in one of our villages, and we trapped it there. Should I kill it, or send it to my lord?",
      note: "This letter really exists! The governor put the lion in a wooden cage and sent it to the king by boat.",
      options: [
        { label: "Send the lion to Mari in a cage", cost: "-5 barley to feed it · legitimacy +3",
          ok: function (s) { return s.grain >= 5; }, why: "You need 5 gur of barley (to trade for meat to feed it on the way).",
          run: function (s) { s.grain -= 5; s.legit = clamp(s.legit + 3); return "The lion arrived at Mari in a cage on a boat. Crowds came to see the king's lion."; } },
        { label: "Kill it", cost: "nothing", run: function () { return "The lion was killed. The barn is safe."; } }
      ] },
    caphtor: { from: "Your palace scribe", key: "palace",
      when: function (s) { return s.tin >= 10; },
      greet: "To the king, from the scribe of the tin storeroom.",
      body: "A merchant from Caphtor (Crete), far across the sea, has come up the river. He wants 10 minas of tin and offers 40 shekels of silver.",
      note: "Mari's tin traveled very far west. One tablet records tin given to a man from Caphtor.",
      options: [
        { label: "Sell him 10 tin", cost: "-10 tin · +40 silver",
          ok: function (s) { return s.tin >= 10; }, why: "You need 10 minas of tin.",
          run: function (s) { s.tin -= 10; s.silver += 40; return "The merchant from Caphtor sailed home with Mari's tin."; } },
        { label: "Keep the tin", cost: "nothing", run: function () { return "Tin is precious. You keep it."; } }
      ] },
    dream: { from: "Queen Shibtu", key: "palace", pic: "livers",
      greet: "Say to my lord: thus says Shibtu, your servant.",
      body: "A woman came to the palace. She dreamed that the god Dagan said: \"Zimri-Lim, do not go far from Mari this year.\" I send you a lock of her hair and the hem of her robe.",
      note: "Dreams and prophecies came from ordinary people too. The king's diviners (bārû) checked them by reading a sheep's liver.",
      options: [
        { label: "Have the diviner check the dream", cost: "-10 silver · legitimacy +4",
          ok: function (s) { return s.silver >= 10; }, why: "You need 10 shekels of silver.",
          run: function (s) { s.silver -= 10; s.legit = clamp(s.legit + 4); s.noOracle = 0; return "The liver said the dream was true. The king listens to the gods."; } },
        { label: "Ignore it", cost: "legitimacy -2", run: function (s) { s.legit = clamp(s.legit - 2); return "Shibtu was worried."; } }
      ] },
    hanean_booty: { from: "The Hanean sugāgū (headmen)", key: "hanean",
      greet: "Say to the king: thus say the headmen of the Haneans.",
      body: "Our young men fight in your army. They ask for their share of the silver, and fields of their own along the river.",
      note: "The Haneans are the core of Mari's army. Keep them loyal and they will send warriors.",
      options: [
        { label: "Give them silver", cost: "-15 silver · Haneans +8",
          ok: function (s) { return s.silver >= 15; }, why: "You need 15 shekels of silver.",
          run: function (s) { s.silver -= 15; s.tribes.hanean = clamp(s.tribes.hanean + 8); return "The headmen are content."; } },
        { label: "Give them fields", cost: "harvest -15 · Haneans +10",
          run: function (s) { s.harvestMod -= 15; s.tribes.hanean = clamp(s.tribes.hanean + 10); return "Hanean families plowed their new fields."; } },
        { label: "Tell them to wait", cost: "Haneans -6", run: function (s) { s.tribes.hanean = clamp(s.tribes.hanean - 6); return "The headmen went home grumbling."; } }
      ] },
    assyria_gift: { from: "Ishme-Dagan, King of Ekallatum", key: "assyria",
      greet: "Say to Zimri-Lim, my brother: thus says Ishme-Dagan, your brother.",
      body: "Let the past be past. I send greetings. Send me 10 minas of tin, and I will send you a fine bow.",
      note: "Now Ishme-Dagan calls you \"brother.\" A friendlier Ekallatum means safer roads to the northeast.",
      options: [
        { label: "Send 10 tin", cost: "load the caravan on the Euphrates Map",
          run: function (s) { ask(s, "assyria", { tin: 10 }, "Tin for Ishme-Dagan"); return "Load the tin for Ekallatum on the Euphrates Map."; } },
        { label: "Ignore him", cost: "Ekallatum -5", run: function (s) { s.rel.assyria = clamp(s.rel.assyria - 5); return "Ishme-Dagan did not write again."; } }
      ] },
    ice_cut: { from: "Your palace steward", key: "palace",
      greet: "To the king, from the steward.",
      body: "Envoys are coming from every kingdom for the New Year feast. Shall we buy extra oil for the feast, or keep the storerooms full?",
      note: "Feasts were part of diplomacy. Envoys reported home how well they were treated.",
      options: [
        { label: "Feast generously", cost: "-10 oil · every kingdom +3",
          ok: function (s) { return s.oil >= 10; }, why: "You need 10 jars of oil.",
          run: function (s) { s.oil -= 10; KINGDOMS.forEach(function (k) { s.rel[k.id] = clamp(s.rel[k.id] + 3); }); return "The envoys ate and drank and wrote home about Mari's generous king."; } },
        { label: "A simple feast", cost: "nothing", run: function () { return "The feast was plain, but nobody starved."; } }
      ] },
    envoy_babylon: { from: "Yarim-Addu, Mari's envoy in Babylon", key: "babylon",
      greet: "Say to my lord: thus says Yarim-Addu, your servant.",
      body: "I listen at Hammurabi's court every day. For 10 shekels I can pay a Babylonian scribe to tell me how many soldiers Hammurabi has.",
      note: "Envoys gathered news for their kings. Knowing your rival's strength helps you plan.",
      options: [
        { label: "Pay the scribe", cost: "-10 silver · learn Babylon's army size",
          ok: function (s) { return s.silver >= 10; }, why: "You need 10 shekels of silver.",
          run: function (s) { s.silver -= 10; s.intel = s.y; return "Now you know the size of Babylon's army (see Babylon on the map)."; } },
        { label: "Too risky", cost: "nothing", run: function () { return "You don't want to be caught spying."; } }
      ] }
  };

  // ---------- the final reckoning ----------
  function strength(s) {
    var parts = [
      ["Soldiers at home", troopsHome(s)],
      ["City walls (half of " + s.walls + ")", Math.round(s.walls / 2)],
      ["Tribal warriors (from loyalty)", Math.round((s.tribes.hanean + s.tribes.benj) / 2 * 0.4)],
      ["Legitimacy (people defend their king)", Math.round(s.legit * 0.2)],
      ["Yamhad's army" + (s.rel.yamhad >= RULES.yamhadHelp ? "" : " (won't come: relations under " + RULES.yamhadHelp + ")"), s.rel.yamhad >= RULES.yamhadHelp ? Math.round(s.rel.yamhad * 0.4) : 0]
    ];
    if (s.eastAlly) parts.push(["Eshnunna's last soldiers", 15]);
    var t = 0; parts.forEach(function (p) { t += p[1]; });
    return { parts: parts, total: t };
  }
  function babylonArmy(s) { return Math.max(40, Math.round(s.power - (s.rel.babylon - 50) * 0.4)); }
  function treatyOk(s) {
    var t = RULES.treaty;
    return s.walls >= t.walls && s.rel.yamhad >= t.yamhad && s.grain >= t.grain && s.rel.babylon >= t.babylon;
  }
  function knowsBabylon(s) { return s.y - s.intel <= 1; }

  // ---------- forecasts ----------
  function harvest(s) { return Math.max(0, Math.round(RULES.harvestBase + s.tribes.hanean * RULES.harvestHanean + s.tribes.benj * RULES.harvestBenj + (s.harvestMod || 0))); }
  function grainUse(s) { return RULES.palaceGrain + s.troops * RULES.troopGrain + (s.home ? 0 : RULES.tourGrain); }
  function tolls(s) { return Math.round(RULES.tollBase + s.tribes.benj * RULES.tollBenj + (s.rel.yamhad + s.rel.eshnunna) * RULES.tollRel + s.hitToll); }
  function tinIncome(s) { return s.tinCut > 0 ? 0 : s.rel.eshnunna >= 30 ? RULES.tinTrade : RULES.tinTradeLow; }

  // ---------- end of the year ----------
  function advance(s) {
    var rep = { y: s.y, year: yearBC(s), couriers: [], lines: [], warn: [], news: [], name: "" };
    // 1. tablets nobody answered: the last option happens
    s.inbox.forEach(function (L) {
      if (L.answered != null) return;
      var d = letterDef(s, L);
      if (d.final) return;
      var i = d.options.length - 1;
      var o = d.options[i];
      if (o.ok && !o.ok(s)) return;
      L.answered = i; L.result = o.run(s, L);
      var cost = typeof o.cost === "function" ? o.cost(s) : o.cost;
      if (L.id === "qatna") rep.warn.push("Your scribes filed the copied letter from Qatna for you (" + cost + ").");
      else rep.warn.push("You never answered " + midSentence(d.from) + "." + (cost && cost !== "nothing" ? " (" + cost + ")" : ""));
    });
    s.inbox.forEach(function (L) { var d = letterDef(s, L); if (d.after) d.after(s); });
    // 2. caravans
    KINGDOMS.forEach(function (k) {
      var c = s.caravans[k.id];
      if (!c) return;
      var who = kingRuler(s, k.id);
      if (!c.sent) {
        // goods loaded but never sent go back to the storehouse
        GOODS.forEach(function (g) { s[g.id] += c.load[g.id]; });
        if (c.asked) {
          s.rel[k.id] = clamp(s.rel[k.id] + RULES.ignored);
          s.complaints.push({ k: k.id, ignored: true });
          rep.couriers.push({ k: k.id, result: "ignored", text: "You promised " + who + " a caravan but never sent it. (" + KING[k.id].name + " " + RULES.ignored + ")" });
        }
        return;
      }
      var r = risk(s, k.id);
      if (s.rng() < r) {
        s.stats.captured++;
        s.rel[k.id] = clamp(s.rel[k.id] + RULES.lost);
        var who2 = k.id === "yamhad" || k.id === "assyria" ? "Benjaminite raiders" : k.id === "eshnunna" ? "Steppe patrols" : "River bandits";
        var t = "Captured! " + who2 + " seized the caravan to " + k.name + " with its " + goodsList(c.load) + ". (" + k.name + " " + RULES.lost + ")";
        if (c.secret) {
          s.rel.babylon = clamp(s.rel.babylon + RULES.secretCaught); s.power += RULES.secretPower;
          t += " Worse, the secret tablet was sold to Babylonian spies. Hammurabi knows! (Babylon " + RULES.secretCaught + ", Babylon's army grows)";
          if (s.flags.eastPlot) s.flags.eastPlot = false;
        }
        rep.couriers.push({ k: k.id, result: "captured", text: t });
        return;
      }
      s.stats.delivered++; s.archive++;
      var sh = c.asked ? shortBy(c) : null, d = 0, txt;
      if (!c.asked) {
        d = Math.min(10, Math.round(goodsValue(c.load) / 8));
        txt = "Your gift of " + goodsList(c.load) + " reached " + who + ". (" + k.name + " +" + d + ")";
      } else if (sh) {
        d = RULES.short; s.stats.short++;
        s.complaints.push({ k: k.id, sent: Object.assign({}, c.load), asked: c.asked, missing: sh });
        txt = "The caravan reached " + who + ", but his scribes counted it: " + goodsList(sh) + " short. He is insulted! (" + k.name + " " + d + ")";
      } else {
        var extra = goodsValue(c.load) - goodsValue(c.asked);
        d = extra >= goodsValue(c.asked) * 0.2 ? RULES.generous : RULES.exact;
        s.stats.exact++;
        txt = "The caravan reached " + who + " with exactly what he asked for" + (d === RULES.generous ? ", and more. He praises your generosity" : "") + ". (" + k.name + " +" + d + ")";
        if (c.secret && k.id === "eshnunna" && s.flags.eastPlot) { s.eastAlly = true; txt += " Eshnunna's soldiers will help you when Babylon comes."; }
        if (k.id === "babylon" && s.flags.garments) { s.flags.garments = false; s.legit = clamp(s.legit + 2); txt += " Hammurabi sent fine garments in return (legitimacy +2)."; }
      }
      s.rel[k.id] = clamp(s.rel[k.id] + d);
      rep.couriers.push({ k: k.id, result: sh ? "short" : "delivered", text: txt });
    });
    // 3. the king's year
    if (s.home) { s.legit = clamp(s.legit + RULES.homeLegit); rep.lines.push("The king stayed in Mari, judged cases and led the festivals (legitimacy +" + RULES.homeLegit + ")."); }
    else {
      s.tribes.hanean = clamp(s.tribes.hanean + RULES.tourTribes); s.tribes.benj = clamp(s.tribes.benj + RULES.tourTribes); s.intel = s.y;
      rep.lines.push("The king toured the tribal lands (Haneans +" + RULES.tourTribes + ", Benjaminites +" + RULES.tourTribes + ", -" + RULES.tourGrain + " barley).");
      rep.news.push("Queen Shibtu ran the palace and sent news every week: \"Babylon's army is about " + babylonArmy(s) + " strong, my lord.\"");
    }
    if (!s.oracleDone) {
      s.noOracle++;
      if (s.noOracle >= RULES.oracleNeglect) { s.legit = clamp(s.legit - RULES.neglectLegit); rep.warn.push("The temples say the king no longer asks the gods for advice (legitimacy -" + RULES.neglectLegit + "). Visit the Oracle desk."); }
    }
    // 4. harvest, tolls, upkeep
    var hv = harvest(s), use = grainUse(s), tl = tolls(s), tn = tinIncome(s);
    s.grain += hv - use; s.silver += tl; s.oil += RULES.oilPress; s.tin += tn;
    rep.lines.push("Harvest +" + hv + " gur of barley. The palace and " + s.troops + " soldiers ate " + use + ". Storehouse: " + Math.max(0, s.grain) + " gur.");
    rep.lines.push("River tolls +" + tl + " silver" + (s.hitToll ? " (Hit +" + s.hitToll + ")" : "") + ". Oil presses +" + RULES.oilPress + " jars. Tin from eastern caravans +" + tn + " minas.");
    if (s.tinCut > 0) s.tinCut--;
    s.harvestMod = 0;
    // 5. drift
    KINGDOMS.forEach(function (k) { s.rel[k.id] = clamp(s.rel[k.id] - RULES.relDecay); });
    if (s.tribes.benj > RULES.benjFloor) s.tribes.benj = clamp(s.tribes.benj - RULES.benjDrift);
    if (s.tribes.hanean > RULES.haneanFloor) s.tribes.hanean = clamp(s.tribes.hanean - RULES.haneanDrift);
    var ph = phase(s);
    s.power += RULES.powerGrowth[Math.min(2, ph - 1)] || 8;
    if (s.y === 11) { s.power += 15; rep.news.push("Babylon and its allies drove the Elamites home. Hammurabi's army grows."); }
    if (s.y === 12) { s.power += 25; rep.news.push("Larsa has fallen. Hammurabi now rules all of southern Mesopotamia."); }
    if (s.y === 13) { s.power += 20; rep.news.push("Hammurabi defeated Eshnunna and its allies. Only Mari stands between Babylon and the north."); }
    // 6. warnings that can end the game
    if (s.grain < 0) {
      s.grain = 0; s.famine++;
      rep.warn.push("The storehouses ran out of barley! Soldiers and servants went hungry. " + (s.famine >= 2 ? "" : "If it happens again next year, the kingdom falls apart."));
    } else s.famine = 0;
    var low = TRIBES.filter(function (t) { return s.tribes[t.id] <= 15; });
    if (low.length) {
      s.revolt++;
      rep.warn.push("The " + low.map(function (t) { return t.name; }).join(" and ") + " are close to revolt (loyalty 15 or less). " + (s.revolt >= 2 ? "" : "Win them back this year, or the roads and fields will be lost."));
    } else s.revolt = 0;
    // 7. the year's name
    rep.name = yearName(s, rep);
    s.yearNames.push({ year: yearBC(s), name: rep.name });
    s.archive++;
    // 8. next year
    s.over = ending(s);
    s.report = rep;
    if (!s.over) {
      s.y++;
      if (!s.ext && s.y > lastY(s)) s.over = { won: false, reason: "time" };
      else if (s.ext && s.y > lastY(s)) { s.y--; s.over = { won: true, reason: "golden" }; }
      else startYear(s);
      if (s.ext && !s.over && s.rel.babylon < 20) {
        s.over = strength(s).total >= babylonArmy(s) ? null : { won: false, reason: "burned" };
        if (!s.over) rep.news.push("Babylon's army marched up the river, saw Mari's strength and turned back.");
        s.rel.babylon = Math.max(s.rel.babylon, 30);
      }
    }
    return rep;
  }

  function yearName(s, rep) {
    var t = s.tags;
    var names = {
      statue: "Year Zimri-Lim set up his statue for Adad of Aleppo",
      throne: "Year Zimri-Lim offered a great throne to Dagan of Terqa",
      benj_war: "Year Zimri-Lim defeated the Benjaminites at Saggaratum",
      donkey: "Year Zimri-Lim made peace with the Benjaminites",
      hit: "Year Zimri-Lim held the town of Hit",
      kiru: "Year Zimri-Lim gave his daughter Kiru as queen of Ilansura",
      ice: "Year Zimri-Lim built the ice house in Terqa",
      journey: "Year Zimri-Lim went up to Yamhad",
      walls: "Year Zimri-Lim made the walls of Mari strong",
      help_elam: "Year Zimri-Lim went to the help of Elam",
      help_babylon: "Year Zimri-Lim went to the help of Babylon"
    };
    for (var i = 0; i < t.length; i++) if (names[t[i]]) return names[t[i]];
    if (!s.home) return "Year Zimri-Lim toured the lands of the tribes";
    var sent = rep.couriers.filter(function (c) { return c.result === "delivered"; });
    if (sent.length) return "Year Zimri-Lim sent gifts to " + KING[sent[0].k].name;
    if (s.oracleDone) return "Year Zimri-Lim asked the gods for counsel";
    return "Year after the year " + (s.yearNames.length ? s.yearNames[s.yearNames.length - 1].name.replace(/^Year /, "") : "Zimri-Lim became king");
  }

  // null while the game goes on; otherwise { won, reason }.
  function ending(s) {
    if (s.famine >= 2) return { won: false, reason: "famine" };
    if (s.revolt >= 2) return { won: false, reason: "revolt" };
    if (s.legit <= 0) return { won: false, reason: "overthrown" };
    return null;
  }
  // Keep ruling after a win, to 1750 BC.
  function extend(s) {
    s.ext = true; s.over = null;
    s.y++;
    s.complaints = [];
    startYear(s);
  }

  var Rules = {
    RULES: RULES, GOODS: GOODS, GOOD: GOOD, KINGDOMS: KINGDOMS, KING: KING, TRIBES: TRIBES, TRIBE: TRIBE, TRIBE_ACTS: TRIBE_ACTS,
    LETTERS: LETTERS, SCRIPT: SCRIPT, POOL: POOL, FACTS: FACTS, PHASE_NAMES: PHASE_NAMES,
    makeRng: makeRng, newGame: newGame, advance: advance, ending: ending, extend: extend, yearBC: yearBC, phase: phase, lastY: lastY, finalYear: finalYear,
    caravan: caravan, pendingCaravans: pendingCaravans, shortBy: shortBy, loadTotal: loadTotal, load: load, whyNotLoad: whyNotLoad, loadAsked: loadAsked,
    setEscort: setEscort, risk: risk, dispatch: dispatch, whyNotDispatch: whyNotDispatch, troopsHome: troopsHome, troopsAway: troopsAway,
    consult: consult, whyNotOracle: whyNotOracle, setHome: setHome, repairWalls: repairWalls, whyNotWalls: whyNotWalls,
    hireGuards: hireGuards, whyNotGuards: whyNotGuards, buyTin: buyTin, whyNotTin: whyNotTin, tribeAct: tribeAct, whyNotTribe: whyNotTribe,
    letterDef: letterDef, answer: answer, whyNotOption: whyNotOption, unanswered: unanswered, unread: unread, kingRuler: kingRuler,
    strength: strength, babylonArmy: babylonArmy, treatyOk: treatyOk, knowsBabylon: knowsBabylon,
    harvest: harvest, grainUse: grainUse, tolls: tolls, tinIncome: tinIncome, goodsList: goodsList, goodsValue: goodsValue, midSentence: midSentence, plural: plural, clamp: clamp
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  if (typeof Phaser === "undefined" || typeof GHG === "undefined") return;

  // =====================================================================
  // 2. THE SCENE
  // =====================================================================
  var R = Rules;
  var C = { // the spec's palette, plus a few shades
    clay: 0xdfc9a6, clayLight: 0xefe3cc, clayDark: 0xcdb48c, silt: 0x8c7355, ink: 0x241c16, lapis: 0x1f4770,
    lapisLight: 0x5d86b8, amber: 0xc28426, gold: 0xe0b44a, crimson: 0x8e2b24, good: 0x3f6e3a, white: 0xffffff,
    river: 0x3f74a8, steppe: 0xe6d3ad, desert: 0xd8c08f, palm: 0x4f7a3a
  };
  var CSS = {
    clay: "#dfc9a6", ink: "#241c16", lapis: "#1f4770", amber: "#c28426", gold: "#e0b44a", goldLight: "#f4d888",
    crimson: "#8e2b24", good: "#2f5e2b", muted: "#5e4c3a", light: "#f6eedd"
  };
  var DISPLAY = '"Zilla Slab", Georgia, serif';
  var BODY = GHG.FONT_BODY;

  // Map places, as fractions of the map box.
  var PLACES = {
    yamhad: [0.07, 0.2], babylon: [0.83, 0.88], eshnunna: [0.93, 0.6], assyria: [0.78, 0.26], mari: [0.54, 0.5]
  };
  var TOWNS = [["Terqa", 0.46, 0.42], ["Tuttul", 0.3, 0.3], ["Saggaratum", 0.49, 0.32], ["Hit", 0.67, 0.66], ["Shubat-Enlil", 0.6, 0.07]];
  var RIVERS = {
    Euphrates: [[0.2, 0], [0.22, 0.2], [0.3, 0.3], [0.4, 0.36], [0.46, 0.42], [0.54, 0.5], [0.62, 0.59], [0.67, 0.66], [0.77, 0.79], [0.83, 0.88], [0.9, 1]],
    Khabur: [[0.53, 0.02], [0.5, 0.2], [0.49, 0.32], [0.46, 0.42]],
    Balikh: [[0.32, 0.04], [0.31, 0.18], [0.3, 0.3]],
    Tigris: [[0.75, 0], [0.78, 0.26], [0.79, 0.42], [0.84, 0.6], [0.89, 0.78], [0.95, 1]],
    Diyala: [[1, 0.5], [0.93, 0.6], [0.86, 0.66]]
  };
  var ROUTES = {
    yamhad: [[0.54, 0.5], [0.46, 0.42], [0.4, 0.36], [0.3, 0.3], [0.18, 0.24], [0.07, 0.2]],
    babylon: [[0.54, 0.5], [0.62, 0.59], [0.67, 0.66], [0.77, 0.79], [0.83, 0.88]],
    eshnunna: [[0.54, 0.5], [0.66, 0.52], [0.8, 0.56], [0.93, 0.6]],
    assyria: [[0.54, 0.5], [0.49, 0.32], [0.62, 0.28], [0.78, 0.26]]
  };
  var TRIBE_AREAS = { benj: [0.3, 0.44, 0.14, 0.1], hanean: [0.6, 0.27, 0.1, 0.12] };

  // Tiny Web Audio sounds (all optional).
  var audio = null;
  function ac() {
    try { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; audio = audio || new A(); return audio; } catch (e) { return null; }
  }
  function tone(freqs, dur, vol, type) {
    var a = ac(); if (!a) return;
    try {
      var t0 = a.currentTime;
      freqs.forEach(function (f, i) {
        var o = a.createOscillator(), g = a.createGain();
        o.type = type || "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + i * 0.06);
        g.gain.exponentialRampToValueAtTime(vol, t0 + i * 0.06 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.06 + dur);
        o.connect(g); g.connect(a.destination);
        o.start(t0 + i * 0.06); o.stop(t0 + i * 0.06 + dur + 0.05);
      });
    } catch (e) { /* sound is optional */ }
  }
  function crack() { // a short burst of noise: clay breaking
    var a = ac(); if (!a) return;
    try {
      var len = Math.floor(a.sampleRate * 0.18), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
      var src = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter();
      f.type = "lowpass"; f.frequency.value = 1800; g.gain.value = 0.25;
      src.buffer = buf; src.connect(f); f.connect(g); g.connect(a.destination); src.start();
    } catch (e) { /* optional */ }
  }
  function stylus() { tone([900, 1300], 0.08, 0.04, "triangle"); }
  function horn() { tone([196, 294], 1.2, 0.07, "triangle"); }

  // Real photographs from Wikimedia Commons, next to this file in img/. Credits and licenses: img/CREDITS.md.
  var BASE = (document.currentScript && document.currentScript.src)
    ? document.currentScript.src.replace(/[^\/?#]*([?#].*)?$/, "") : "../../games/" + SLUG + "/";
  var PICS = {
    tablet: { file: "tablet.jpg", caption: "A real tablet of Zimri-Lim, about the ice house he built at Terqa. (Louvre AO 20161)" },
    investiture: { file: "investiture.jpg", caption: "The Investiture of Zimri-Lim, a wall painting from his palace. In the middle, the goddess Ishtar hands the king the signs of his power. (Louvre AO 19826, photo Marie-Lan Nguyen)" },
    livers: { file: "livers.jpg", caption: "Clay models of sheep livers from Mari. Diviners (bārû) learned to read the signs from them. (Louvre AO 19837)" },
    palace: { file: "palace.jpg", caption: "Mari today: the ruins of Zimri-Lim's palace (left) and the temple tower. (Photo Gianfranco Gazzetti, 2004, CC BY-SA 4.0)" },
    inside: { file: "inside.jpg", caption: "Mud-brick walls inside the palace of Mari, under a modern roof that protects them. (Photo Heretiq, CC BY-SA 2.5)" },
    hammurabi: { file: "hammurabi.jpg", caption: "Hammurabi's laws, carved on a stone pillar a few years after he took Mari. At the top, he stands before the sun god. (Louvre Sb 8, photo Mbzt, CC BY 3.0)" }
  };
  var REPORT_PICS = ["palace", "tablet", "inside", "investiture", "livers", "hammurabi"];

  class TabletsOfMari extends Phaser.Scene {
    // Only the intro's picture loads before the game starts; the rest follow in the background
    // (see the end of create) so phones get to the first screen quickly.
    preload() {
      if (!this.textures.exists("mari-investiture")) this.load.image("mari-investiture", BASE + "img/" + PICS.investiture.file);
    }
    // A photo fitted into a box, with its caption underneath. Returns the height used (0 if missing).
    pic(key, x, y, w, h) {
      var info = PICS[key];
      if (!info || h < 60) return 0;
      if (!this.textures.exists("mari-" + key)) { this.picMissing = true; return 0; } // redrawn when it arrives
      var cap = this.T(x, 0, info.caption, this.F.small - 6, CSS.muted, { wrap: w, lineSpacing: 1 });
      var ih0 = Math.max(40, h - cap.height - 6);
      var img = this.add_(this.add.image(0, 0, "mari-" + key));
      var k = Math.min(w / img.width, ih0 / img.height);
      img.setScale(k);
      var iw = img.width * k, ih = img.height * k;
      img.setOrigin(0).setPosition(x + (w - iw) / 2, y);
      this.box(x + (w - iw) / 2 - 1, y - 1, iw + 2, ih + 2, 0, 0, C.ink, 2);
      cap.y = y + ih + 5;
      return ih + 5 + cap.height + 4;
    }
    create(data) {
      this.gameEntry = data && data.game;
      this.s = null;
      this.tab = "palace";
      this.sel = "yamhad";
      this.flash = "";
      this.seen = { palace: false, map: false };
      this.modal = { kind: "intro", page: 1 };
      this.objs = [];
      this.dirty = true;
      this.portrait = null;
      this.busy = false;
      this.input.topOnly = true;
      var self = this;
      this.onResize = function () { self.fitLayout(); };
      window.addEventListener("resize", this.onResize);
      this.events.once("shutdown", function () { window.removeEventListener("resize", self.onResize); });
      this.fitLayout();
      GHG.loadInBackground(this, Object.keys(PICS).map(function (k) { return ["mari-" + k, BASE + "img/" + PICS[k].file]; }),
        function () { if (self.picMissing) { self.picMissing = false; self.dirty = true; } });
    }

    // Phones held upright get a tall canvas so the text stays big enough to read.
    fitLayout() {
      var portrait = window.innerWidth < 720 && window.innerHeight > window.innerWidth;
      if (portrait === this.portrait) return;
      this.portrait = portrait;
      var w = portrait ? 600 : 960, h = portrait ? 960 : 600;
      if (GHG.setStageSize) GHG.setStageSize(this, w, h);
      else this.scale.setGameSize(w, h);
      this.W = w; this.H = h;
      this.dirty = true;
    }

    update() { if (this.dirty && !this.busy) { this.dirty = false; this.render(); } }
    refresh() { this.dirty = true; }

    setTab(t) {
      if (this.tab === t) return;
      this.tab = t; this.flash = "";
      if (!this.seen[t]) this.showFirstLook(t);
      this.refresh();
    }
    explain(msg) {
      if (this.modal) this.modal.msg = msg; else this.flash = msg;
      this.refresh();
    }
    showFirstLook(t) {
      this.seen[t] = true;
      var P = this.portrait;
      if (t === "palace") {
        this.modal = { kind: "note", title: "The Great Palace of Mari", text:
          "Clay tablets arrive on the scribe's table from kings, governors, tribal headmen and Queen Shibtu. Tap one to break its clay envelope and read it, then choose your answer.\n\n" +
          "Your storehouses are always at the top: barley, oil, silver, tin and soldiers. Watch them. Every gift comes out of them.\n\n" +
          "When a tablet asks for gifts, you load the caravan on the Euphrates Map. The gold button " + (P ? "near the top" : "at the top right") + " always shows your next step." };
      } else {
        this.modal = { kind: "note", title: "The Euphrates Map & couriers", text:
          "Mari sits in the middle, on the Euphrates. Tap a kingdom to load a caravan for it, or a tribe to deal with its headmen.\n\n" +
          "Load exactly what a king asked for. One jar short and he is insulted. A little extra makes him happier, but it empties your storehouses.\n\n" +
          "Roads are dangerous. Escort squads (10 soldiers each) make capture less likely, but those soldiers aren't guarding Mari this year." };
      }
    }

    // ---------- drawing helpers ----------
    add_(o) { this.objs.push(o); return o; }
    T(x, y, str, size, color, opts) {
      opts = opts || {};
      var st = {
        fontFamily: opts.display ? DISPLAY : BODY, fontSize: size + "px", color: color || CSS.ink,
        fontStyle: (opts.bold ? "bold" : "") + (opts.italic ? " italic" : "") || "normal", align: opts.align || "left", lineSpacing: opts.lineSpacing || 3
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
    // A button. With enabled:false it is dimmed, and tapping it says why (opts.why).
    btn(x, y, w, h, label, onClick, opts) {
      opts = opts || {};
      var enabled = opts.enabled !== false;
      var fill = opts.fill != null ? opts.fill : C.lapis;
      var r = this.box(x, y, w, h, fill, enabled ? 1 : 0.45, opts.stroke, opts.strokeW);
      var color = opts.color || CSS.light;
      var t = this.T(x + w / 2, y + h / 2, label, opts.size || this.F.btn, color, { bold: true, align: "center", origin: [0.5, 0.5], wrap: w - 12 });
      if (opts.sub) {
        var sub = this.T(x + w / 2, 0, opts.sub, opts.subSize || this.F.small - 3, color, { align: "center", origin: [0.5, 0], wrap: w - 14 });
        var total = t.height + 1 + sub.height;
        t.y = y + (h - total) / 2 + t.height / 2;
        sub.y = t.y + t.height / 2 + 1;
        if (!enabled) sub.setAlpha(0.75);
      }
      if (!enabled) t.setAlpha(0.8);
      var self = this;
      if (enabled || opts.why) {
        r.setInteractive({ useHandCursor: true });
        r.on("pointerover", function () { r.setAlpha(enabled ? 0.85 : 0.35); });
        r.on("pointerout", function () { r.setAlpha(enabled ? 1 : 0.45); });
        r.on("pointerup", function () {
          if (self.busy) return;
          if (enabled) { stylus(); onClick(); } else self.explain(opts.why);
          self.refresh();
        });
      }
      return r;
    }
    bar(x, y, w, h, frac, color) {
      this.box(x, y, w, h, C.clayDark, 1, C.silt, 1);
      if (frac > 0) this.box(x + 2, y + 2, Math.max(3, (w - 4) * Math.min(1, frac)), h - 4, color);
    }
    heading(x, y, text, color) { return this.T(x, y, text, this.F.small - 2, color || CSS.crimson, { bold: true }); }
    pulse(o) { this.tweens.add({ targets: o, alpha: 0.72, duration: 700, yoyo: true, repeat: -1 }); }
    relColor(v) { return v >= 60 ? C.good : v >= 30 ? C.amber : C.crimson; }

    // ---------- main render ----------
    render() {
      this.tweens.killAll();
      this.objs.forEach(function (o) { o.destroy(); });
      this.objs = [];
      var W = this.W, H = this.H, P = this.portrait;
      this.F = P ? { title: 32, big: 26, body: 22, small: 20, btn: 20 } : { title: 28, big: 22, body: 18, small: 16, btn: 17 };
      this.L = P ? { top: 272, bottom: H - 92, foot: 92 } : { top: 154, bottom: H - 66, foot: 66 };
      this.box(0, 0, W, H, C.clayLight);
      if (this.s) {
        this.drawHeader();
        if (this.tab === "palace") this.drawPalace(); else this.drawMapView();
        this.drawFooter();
      } else {
        this.box(0, 0, W, H, C.lapis);
        this.drawPalaceArt(P ? 30 : 120, P ? 520 : 330, P ? W - 60 : W - 240, P ? 300 : 220);
      }
      if (this.modal) {
        var first = this.objs.length;
        this.drawModal();
        for (var i = first; i < this.objs.length; i++) this.objs[i].setDepth(10 + this.objs[i].depth);
      }
    }

    // A small cutaway of the palace: mud-brick walls, the Courtyard of the Palm, the archive room.
    drawPalaceArt(x, y, w, h) {
      var g = this.add_(this.add.graphics());
      g.fillStyle(C.desert, 1); g.fillRect(x, y + h - 20, w, 20);
      g.fillStyle(0xc9a877, 1); g.fillRect(x + w * 0.05, y + h * 0.25, w * 0.9, h * 0.75 - 20);
      // brick courses
      g.lineStyle(1, 0xa9895c, 0.7);
      for (var yy = y + h * 0.25 + 10; yy < y + h - 20; yy += 10) g.lineBetween(x + w * 0.05, yy, x + w * 0.95, yy);
      // crenellations
      g.fillStyle(0xc9a877, 1);
      for (var cx = x + w * 0.05; cx < x + w * 0.95; cx += 26) g.fillRect(cx, y + h * 0.25 - 10, 14, 10);
      // courtyard opening with palm
      var cx0 = x + w * 0.38, cw = w * 0.24, cy0 = y + h * 0.38;
      g.fillStyle(0xf1e3c2, 1); g.fillRect(cx0, cy0, cw, y + h - 20 - cy0);
      g.fillStyle(0x7a5a33, 1); g.fillRect(cx0 + cw / 2 - 3, cy0 + 26, 6, y + h - 20 - cy0 - 26);
      g.fillStyle(C.palm, 1);
      for (var a = 0; a < 7; a++) { var an = Math.PI + a * Math.PI / 6; g.fillEllipse(cx0 + cw / 2 + Math.cos(an) * 22, cy0 + 26 + Math.sin(an) * 10, 34, 9); }
      // the archive room: racks of tablets
      var ax = x + w * 0.1, aw = w * 0.22, ay = y + h * 0.42;
      g.fillStyle(0x6e5230, 1); g.fillRect(ax, ay, aw, y + h - 20 - ay);
      g.fillStyle(C.clay, 1);
      for (var r = 0; r < 4; r++) for (var c = 0; c < 6; c++) g.fillRect(ax + 6 + c * (aw - 12) / 6, ay + 8 + r * 18, (aw - 12) / 6 - 3, 12);
      // the oil & grain magazines: jars
      var mx = x + w * 0.68, mw = w * 0.22;
      g.fillStyle(0x6e5230, 1); g.fillRect(mx, ay, mw, y + h - 20 - ay);
      g.fillStyle(C.amber, 1);
      for (var j = 0; j < 5; j++) g.fillEllipse(mx + 14 + j * (mw - 28) / 4, y + h - 34, 18, 26);
      // a lapis band
      g.fillStyle(C.lapis, 1); g.fillRect(x + w * 0.05, y + h * 0.25 + 4, w * 0.9, 5);
      return g;
    }

    // ---------- guidance ----------
    // What the player should do next. act: read | map | tribe | palace | ready
    nextStep() {
      var s = this.s;
      if (R.finalYear(s)) {
        var u = R.unanswered(s).filter(function (L) { return R.letterDef(s, L).final; })[0];
        return { text: "Prepare Mari, then answer Hammurabi's tablet", act: "read", L: u };
      }
      var ur = R.unread(s)[0];
      if (ur) return { text: "Read the new tablet from " + this.shortFrom(R.letterDef(s, ur).from), act: "read", L: ur };
      var ua = R.unanswered(s)[0];
      if (ua) return { text: "Answer the tablet from " + this.shortFrom(R.letterDef(s, ua).from), act: "read", L: ua };
      var pc = R.pendingCaravans(s)[0];
      if (pc) return { text: (this.tab === "map" && this.sel === pc ? "Load the goods for " : "Go to the map: send the caravan to ") + R.KING[pc].name, act: "map", k: pc };
      var low = R.TRIBES.filter(function (t) { return s.tribes[t.id] < 30 && !s.tribeDone[t.id]; })[0];
      if (low) return { text: "The " + low.name + " are unhappy: visit them on the map", act: "tribe", k: low.id };
      if (s.noOracle >= 2 && !s.oracleDone) return { text: "The temples feel ignored: visit the Oracle desk", act: "palace" };
      return { text: "Ready: seal the tablets & end the year", act: "ready" };
    }
    shortFrom(f) { return R.midSentence(f.split(",")[0]); }
    doStep(step) {
      if (step.act === "read" && step.L) this.openTablet(step.L);
      else if (step.act === "map") { this.sel = step.k; this.setTab("map"); }
      else if (step.act === "tribe") { this.sel = step.k; this.setTab("map"); }
      else if (step.act === "palace") { this.setTab("palace"); this.explain("The Oracle desk is on the Palace page. Ask a prophet or a diviner."); }
      else if (step.act === "ready") this.doSeal();
    }
    openTablet(L) {
      this.modal = { kind: "tablet", L: L, phase: L.read ? "read" : "seal" };
      this.refresh();
    }

    drawHeader() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this;
      var hh = P ? 56 : 50;
      this.box(0, 0, W, hh, C.lapis);
      this.box(0, hh - 3, W, 3, C.gold);
      this.T(16, P ? 6 : 6, P ? "Zimri-Lim, King of Mari" : "Zimri-Lim, King of Mari and the land of Hana", P ? F.big - 2 : F.big, CSS.goldLight, { display: true, bold: true });
      var last = R.lastY(s) + 1;
      this.T(W - 16, 5, R.yearBC(s) + " BC · Year " + (s.y + 1) + " of " + last, F.small - 1, CSS.light, { bold: true, origin: [1, 0] });
      this.T(W - 16, P ? 30 : 27, R.PHASE_NAMES[R.phase(s)], F.small - 4, CSS.goldLight, { origin: [1, 0] });
      if (P) this.T(16, 34, "and the land of Hana", F.small - 5, CSS.light);

      // the storehouses, always on screen
      var sy = hh + 4;
      var chips = [
        ["Barley", s.grain, "gur", s.grain < R.grainUse(s) - R.harvest(s) + 10],
        ["Oil", s.oil, "jars", s.oil < 10],
        ["Silver", s.silver, "shekels", s.silver < 15],
        ["Tin", s.tin, "minas", s.tin < 5],
        ["Soldiers", R.troopsHome(s) + (R.troopsAway(s) ? "/" + s.troops : ""), R.troopsAway(s) ? "home/all" : "at home", false],
        ["Walls", s.walls + "%", "strength", s.walls < 40],
        ["Legitimacy", s.legit + "%", "the people", s.legit < 30],
        ["Archive", s.archive, "tablets", false]
      ];
      var cols = P ? 4 : 8, gap = 6;
      var cw = (W - 32 - gap * (cols - 1)) / cols, ch = P ? 46 : 42;
      chips.forEach(function (c, i) {
        var x = 16 + (i % cols) * (cw + gap), y = sy + Math.floor(i / cols) * (ch + 4);
        var store = i < 4;
        self.box(x, y, cw, ch, c[3] ? 0xf3d6cf : store ? C.white : C.clay, store ? 0.85 : 1, c[3] ? C.crimson : C.silt, c[3] ? 2 : 1);
        self.T(x + 7, y + 3, c[0], F.small - 5, c[3] ? CSS.crimson : CSS.muted, { bold: true });
        self.T(x + 7, y + ch - 3, c[2], F.small - 7, CSS.muted, { origin: [0, 1] });
        self.T(x + cw - 7, y + ch / 2 + 2, String(c[1]), F.big - 3, c[3] ? CSS.crimson : CSS.ink, { bold: true, origin: [1, 0.5] });
      });
      var ty = P ? 162 : 106, th = P ? 46 : 40;
      var step = this.nextStep();
      var tabs = [["palace", "Palace of Mari"], ["map", "Euphrates Map & couriers"]];
      var tws = P ? [(W - 40) / 2, (W - 40) / 2] : [190, 270];
      var tx = 16;
      tabs.forEach(function (t, i) {
        var on = self.tab === t[0];
        var nudge = !on && ((t[0] === "map" && (step.act === "map" || step.act === "tribe")) || (t[0] === "palace" && (step.act === "read" || step.act === "palace")));
        var r = self.box(tx, ty, tws[i], th, on ? C.clayLight : nudge ? C.crimson : 0x2c5585, 1, on || nudge ? C.gold : 0x5d86b8, on || nudge ? 3 : 2);
        if (nudge) self.pulse(r);
        self.T(tx + tws[i] / 2, ty + th / 2, t[1] + (nudge ? "  ▶" : ""), F.btn - (P ? 2 : 0), on ? CSS.ink : CSS.light, { bold: true, origin: [0.5, 0.5] });
        r.setInteractive({ useHandCursor: true });
        r.on("pointerup", function () { if (!self.busy) { stylus(); self.setTab(t[0]); } });
        tx += tws[i] + 8;
      });
      if (!P) this.box(16, ty + th, 190, 4, C.clayLight); // join the open tab to the page
      // the next-step button
      var nx = P ? 16 : tx + 6, ny = P ? ty + th + 6 : ty, nw = P ? W - 32 : W - 16 - nx, nh = P ? 50 : th;
      var ready = step.act === "ready";
      var nb = this.btn(nx, ny, nw, nh, step.text + "  ▶", function () { self.doStep(step); },
        { fill: ready ? C.good : C.gold, color: ready ? CSS.light : CSS.ink, size: F.small, stroke: C.ink, strokeW: 2 });
      if (!ready) this.pulse(nb);
    }

    drawFooter() {
      var s = this.s, W = this.W, H = this.H, F = this.F, P = this.portrait, self = this;
      var fh = this.L.foot, y = H - fh;
      this.box(0, y, W, fh, C.clay);
      this.box(0, y, W, 2, C.silt);
      var bw = P ? 270 : 330;
      var hv = R.harvest(s), use = R.grainUse(s), after = s.grain + hv - use;
      this.T(16, y + (P ? 10 : 8), "Harvest about +" + hv + " gur · palace and soldiers eat " + use, F.small - 2, CSS.ink, { bold: true, wrap: W - bw - 40 });
      this.T(16, y + (P ? 50 : 34), "Barley after this year: " + after + " gur" + (after < 0 ? "  (not enough!)" : ""), F.small - 2, after < 0 ? CSS.crimson : CSS.muted, { bold: after < 0, wrap: W - bw - 40 });
      if (this.flash) {
        var msg = this.T(28, 0, this.flash, F.small, CSS.light, { bold: true, wrap: W - 80 });
        var th = msg.height + 18, ty = y - th - 6;
        var strip = this.box(12, ty, W - 24, th, C.ink, 0.95);
        msg.y = ty + 9;
        this.T(W - 26, ty + 8, "✕", F.small, CSS.light, { origin: [1, 0] }).setDepth(1);
        msg.setDepth(1); strip.setDepth(0.5);
        strip.setInteractive({ useHandCursor: true });
        strip.on("pointerup", function () { self.flash = ""; self.refresh(); });
      }
      var fin = R.finalYear(s);
      var ready = this.nextStep().act === "ready";
      var cb = this.btn(W - bw - 12, y + 9, bw, fh - 18, fin ? "Answer Hammurabi  ▶" : "Seal the tablets & end the year  ▶", function () { self.doSeal(); },
        { fill: fin ? C.crimson : C.lapis, stroke: C.gold, strokeW: ready || fin ? 4 : 2, sub: fin ? "your answer ends the game" : "the year " + R.yearBC(s) + " BC ends", size: F.small });
      if (ready) this.pulse(cb);
    }

    // Before the year ends, gently point out anything that looks unfinished.
    doSeal(force) {
      var s = this.s;
      if (this.busy) return;
      this.flash = "";
      if (R.finalYear(s)) {
        var u = s.inbox.filter(function (L) { return R.letterDef(s, L).final; })[0];
        if (u) this.openTablet(u);
        return;
      }
      if (!force) {
        var reasons = [];
        var ur = R.unread(s).length, ua = R.unanswered(s).length;
        if (ur) reasons.push(R.plural(ur, "tablet") + (ur === 1 ? " is" : " are") + " still sealed on the scribe's table. Unanswered letters get the last answer on their list (often a bad one).");
        else if (ua) reasons.push(R.plural(ua, "tablet") + (ua === 1 ? " is" : " are") + " not answered yet. Unanswered letters get the last answer on their list.");
        R.pendingCaravans(s).forEach(function (k) {
          reasons.push("You promised " + R.kingRuler(s, k) + " a caravan, but it hasn't left. If it doesn't go, " + R.KING[k].name + " will be insulted (" + R.RULES.ignored + ").");
        });
        R.KINGDOMS.forEach(function (k) {
          var c = s.caravans[k.id];
          if (c && !c.asked && !c.sent && R.loadTotal(c)) reasons.push("You loaded a gift for " + R.KING[k.id].name + " but didn't send it. The goods will go back to the storehouse.");
        });
        var after = s.grain + R.harvest(s) - R.grainUse(s);
        if (after < 0) reasons.push("Barley will run out: you'll be " + (-after) + " gur short. Two hungry years in a row and the kingdom falls apart.");
        R.TRIBES.forEach(function (t) { if (s.tribes[t.id] <= 20) reasons.push("The " + t.name + " are close to revolt (loyalty " + s.tribes[t.id] + "). Visit them on the map."); });
        if (s.noOracle >= 2 && !s.oracleDone) reasons.push("You haven't asked the gods for " + R.plural(s.noOracle, "year") + ". The temples will complain (legitimacy -" + R.RULES.neglectLegit + ").");
        if (reasons.length) { this.modal = { kind: "ask", reasons: reasons }; this.refresh(); return; }
      }
      // the couriers set out: remember them for the animation
      var trips = [];
      R.KINGDOMS.forEach(function (k) { var c = s.caravans[k.id]; if (c && c.sent) trips.push(k.id); });
      var rep = R.advance(s);
      crack();
      var self = this;
      this.modal = null;
      if (trips.length) {
        this.tab = "map";
        this.seen.map = true;
        this.render();
        this.busy = true;
        this.animateCouriers(trips, rep, function () {
          self.busy = false;
          self.modal = { kind: "report" };
          horn();
          self.refresh();
        });
      } else {
        this.tab = "palace";
        this.modal = { kind: "report" };
        horn();
        this.refresh();
      }
    }

    // ---------- PALACE ----------
    drawPalace() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this, L = this.L;
      var lx = 16, lw = P ? W - 32 : 450, rx = P ? 16 : 486, rw = P ? W - 32 : W - 502;
      var y = L.top;
      this.heading(lx, y, "TABLETS ON THE SCRIBE'S TABLE  (tap one to read it)");
      y += P ? 26 : 22;
      var step = this.nextStep();
      var n = s.inbox.length;
      var chh = P ? (n > 4 ? 60 : 68) : (n > 4 ? 56 : 62);
      s.inbox.forEach(function (Lt) {
        var d = R.letterDef(s, Lt);
        var hl = step.L === Lt;
        var done = Lt.answered != null;
        var r = self.box(lx, y, lw, chh - 6, done ? C.clay : 0xe8d4ae, 1, hl ? C.crimson : C.silt, hl ? 4 : 1);
        if (hl) self.pulse(r);
        // the seal
        var sc = self.add_(self.add.circle(lx + 30, y + (chh - 6) / 2, 17, done ? C.good : Lt.read ? C.amber : d.final ? C.crimson : C.lapis));
        sc.setStrokeStyle(2, C.ink);
        self.T(lx + 30, y + (chh - 6) / 2, done ? "✓" : Lt.read ? "!" : "", F.small, CSS.light, { bold: true, origin: [0.5, 0.5] });
        if (!Lt.read) { // cylinder-seal lines on an unopened envelope
          var g = self.add_(self.add.graphics());
          g.lineStyle(1, 0xffffff, 0.6);
          for (var k = -2; k <= 2; k++) g.lineBetween(lx + 20, y + (chh - 6) / 2 + k * 5, lx + 40, y + (chh - 6) / 2 + k * 5);
        }
        self.T(lx + 58, y + 5, d.from, F.small - 1, CSS.ink, { bold: true, wrap: lw - 70 });
        var status = done ? "Answered \u201c" + d.options[Lt.answered].label + "\u201d" : Lt.read ? "Read. Choose your answer." : "Sealed. Tap to break the clay envelope.";
        self.T(lx + 58, y + chh - 10, status, F.small - 4, done ? CSS.good : Lt.read ? CSS.crimson : CSS.muted, { origin: [0, 1], bold: !done && Lt.read, wrap: lw - 70 });
        r.setInteractive({ useHandCursor: true });
        r.on("pointerup", function () { if (!self.busy) { stylus(); self.openTablet(Lt); } });
        y += chh;
      });
      if (!n) { this.T(lx, y, "No tablets this year.", F.small, CSS.muted); y += 30; }
      if (!P && L.bottom - y > 130) {
        this.drawPalaceArt(lx, y + 6, lw, Math.min(170, L.bottom - y - 12));
        this.T(lx + lw / 2, L.bottom - 4, "The archive room · the Courtyard of the Palm · the oil and grain magazines", F.small - 6, CSS.muted, { origin: [0.5, 1] });
      }
      var ry = P ? y + 6 : L.top;
      var bh = P ? 60 : 56, half = (rw - 10) / 2;
      // Oracle desk
      this.heading(rx, ry, "ORACLE DESK  (once a year)");
      ry += P ? 26 : 22;
      [["prophet", "Ask a prophet (āpilum)", "-8 oil · legitimacy +4, a warning"], ["diviner", "Ask a diviner (bārû)", "-12 silver · read a sheep's liver"]].forEach(function (o, i) {
        var on = s.oracleDone === o[0], why = R.whyNotOracle(s, o[0]);
        self.btn(rx + i * (half + 10), ry, half, bh, (on ? "✓ " : "") + o[1], function () { self.flash = R.consult(s, o[0]); },
          { fill: on ? C.gold : C.lapis, color: on ? CSS.ink : CSS.light, stroke: on ? C.ink : null, strokeW: 4, sub: o[2], enabled: !why, why: on ? "You asked the " + o[0] + " this year. Next year you can ask again." : why });
      });
      ry += bh + 10;
      // the king this year
      this.heading(rx, ry, "THE KING THIS YEAR");
      ry += P ? 26 : 22;
      [[true, "Stay in Mari", "legitimacy +" + R.RULES.homeLegit], [false, "Tour the tribes", "-" + R.RULES.tourGrain + " barley · tribes +" + R.RULES.tourTribes + ", Shibtu sends news"]].forEach(function (o, i) {
        var on = s.home === o[0];
        self.btn(rx + i * (half + 10), ry, half, bh, (on ? "✓ " : "") + o[1], function () { var m = R.setHome(s, o[0]); if (m) self.flash = m; },
          { fill: on ? C.gold : C.clay, color: CSS.ink, stroke: on ? C.ink : C.silt, strokeW: on ? 4 : 1, sub: o[2],
            enabled: on || o[0] || s.grain >= R.RULES.tourGrain, why: "The king's tour needs " + R.RULES.tourGrain + " gur of barley to feed his escort." });
      });
      ry += bh + 10;
      // palace works
      this.heading(rx, ry, "PALACE WORKS");
      ry += P ? 26 : 22;
      var third = (rw - 16) / 3;
      var wc = R.RULES.wallsCost;
      [["Repair walls", "-" + wc.grain + " barley, -" + wc.silver + " silver", R.whyNotWalls(s), function () { self.flash = R.repairWalls(s); }],
       ["Hire 10 guards", "-" + R.RULES.guardsCost + " silver", R.whyNotGuards(s), function () { self.flash = R.hireGuards(s); }],
       ["Buy 10 tin", "-" + R.RULES.tinCost + " silver", R.whyNotTin(s), function () { self.flash = R.buyTin(s); }]].forEach(function (o, i) {
        self.btn(rx + i * (third + 8), ry, third, bh, o[0], o[3], { fill: C.silt, sub: o[1], enabled: !o[2], why: o[2], size: F.small - 1, subSize: F.small - 5 });
      });
      ry += bh + 10;
      if (!P && s.report) {
        this.btn(rx, ry, rw, 38, "Read last year's report again", function () { self.modal = { kind: "report", review: true }; },
          { fill: C.clay, color: CSS.ink, stroke: C.silt, strokeW: 1, size: F.small - 1 });
      }
    }

    // ---------- THE EUPHRATES MAP ----------
    drawMapView() {
      var s = this.s, W = this.W, P = this.portrait, L = this.L;
      var mx = 16, my = L.top, mw = P ? W - 32 : 570, mh = P ? 200 : L.bottom - L.top;
      this.mapBox = { x: mx, y: my, w: mw, h: mh };
      this.drawMap(mx, my, mw, mh);
      var px = P ? 16 : mx + mw + 14, py = P ? my + mh + 8 : my, pw = P ? W - 32 : W - px - 16, ph = L.bottom - py;
      this.box(px, py, pw, ph, C.white, 0.55, C.silt, 1);
      if (R.TRIBE[this.sel]) this.drawTribePanel(px + 12, py + 8, pw - 24, ph - 16);
      else this.drawKingPanel(px + 12, py + 8, pw - 24, ph - 16);
    }
    mp(fx, fy) { var b = this.mapBox; return [b.x + fx * b.w, b.y + fy * b.h]; }

    drawMap(x, y, w, h) {
      var s = this.s, self = this, F = this.F, P = this.portrait;
      var g = this.add_(this.add.graphics());
      g.fillStyle(C.steppe, 1); g.fillRect(x, y, w, h);
      // desert to the south-west, mountains to the north
      g.fillStyle(C.desert, 1); g.fillTriangle(x, y + h, x, y + h * 0.45, x + w * 0.62, y + h);
      g.fillStyle(0xc9b48f, 1);
      for (var m = 0; m < 9; m++) { var bx = x + w * (0.36 + m * 0.07); g.fillTriangle(bx, y + 16, bx + 18, y, bx + 36, y + 16); }
      // tribal grazing lands
      ["benj", "hanean"].forEach(function (t) {
        var a = TRIBE_AREAS[t], on = self.sel === t;
        g.fillStyle(t === "benj" ? C.silt : C.amber, on ? 0.38 : 0.22);
        g.fillEllipse(x + a[0] * w, y + a[1] * h, a[2] * w * 2, a[3] * h * 2);
        if (on) { g.lineStyle(3, C.ink, 1); g.strokeEllipse(x + a[0] * w, y + a[1] * h, a[2] * w * 2, a[3] * h * 2); }
      });
      // rivers
      Object.keys(RIVERS).forEach(function (rn) {
        var pts = RIVERS[rn];
        g.lineStyle(rn === "Euphrates" || rn === "Tigris" ? 6 : 3, C.river, 1);
        g.beginPath();
        pts.forEach(function (p, i) { if (i === 0) g.moveTo(x + p[0] * w, y + p[1] * h); else g.lineTo(x + p[0] * w, y + p[1] * h); });
        g.strokePath();
      });
      this.T(x + w * 0.35, y + h * 0.33, "Euphrates", F.small - 6, "#1f4770", { italic: true, bold: true }).setAngle(22);
      this.T(x + w * 0.83, y + h * 0.45, "Tigris", F.small - 6, "#1f4770", { italic: true, bold: true }).setAngle(65);
      if (!P) this.T(x + w * 0.515, y + h * 0.1, "Khabur", F.small - 7, "#1f4770", { italic: true }).setAngle(80);
      // courier routes, dotted and colored by danger
      R.KINGDOMS.forEach(function (k) {
        var pts = ROUTES[k.id], c = s.caravans[k.id];
        var rk = R.risk(s, k.id, c ? c.escort : 1);
        var col = rk >= 0.25 ? C.crimson : rk >= 0.12 ? C.amber : C.good;
        g.fillStyle(col, self.sel === k.id ? 1 : 0.6);
        for (var i = 0; i < pts.length - 1; i++) {
          var ax = x + pts[i][0] * w, ay = y + pts[i][1] * h, bx2 = x + pts[i + 1][0] * w, by2 = y + pts[i + 1][1] * h;
          var len = Math.hypot(bx2 - ax, by2 - ay), n = Math.max(1, Math.floor(len / 9));
          for (var j = 0; j < n; j++) g.fillCircle(ax + (bx2 - ax) * j / n, ay + (by2 - ay) * j / n, self.sel === k.id ? 2.6 : 1.8);
        }
        if (c && c.sent) { // the caravan on its way
          var mid = pts[Math.floor(pts.length / 2)];
          g.fillStyle(C.ink, 1); g.fillRect(x + mid[0] * w - 9, y + mid[1] * h - 7, 18, 12);
          g.fillStyle(C.amber, 1); g.fillRect(x + mid[0] * w - 7, y + mid[1] * h - 5, 14, 8);
        }
      });
      // small towns
      TOWNS.forEach(function (t) {
        g.fillStyle(C.ink, 1); g.fillCircle(x + t[1] * w, y + t[2] * h, 3);
        self.T(x + t[1] * w + 5, y + t[2] * h - 2, t[0], F.small - 7, CSS.muted, { origin: [t[1] > 0.9 ? 1.1 : 0, 0.5] });
      });
      // tribe labels (tappable)
      ["benj", "hanean"].forEach(function (t) {
        var a = TRIBE_AREAS[t];
        var lbl = R.TRIBE[t].name + " " + s.tribes[t] + "%";
        var tt = self.T(x + a[0] * w, y + (a[1] + (t === "benj" ? 0.04 : 0.02)) * h, lbl, F.small - 4, s.tribes[t] < 30 ? CSS.crimson : CSS.ink, { bold: true, origin: [0.5, 0.5] });
        var hb = self.box(tt.x - tt.width / 2 - 6, tt.y - tt.height / 2 - 3, tt.width + 12, tt.height + 6, self.sel === t ? C.gold : C.white, self.sel === t ? 1 : 0.75, C.ink, self.sel === t ? 3 : 1);
        tt.setDepth(1);
        hb.setInteractive({ useHandCursor: true });
        hb.on("pointerup", function () { if (!self.busy) { stylus(); self.sel = t; self.flash = ""; self.refresh(); } });
        if (s.tribes[t] < 30 && !s.tribeDone[t]) self.pulse(hb);
      });
      // Mari
      var mp = this.mp(PLACES.mari[0], PLACES.mari[1]);
      g.fillStyle(C.lapis, 1); g.fillCircle(mp[0], mp[1], 13); g.lineStyle(3, C.gold, 1); g.strokeCircle(mp[0], mp[1], 13);
      this.T(mp[0] + 16, mp[1] + 4, "MARI", F.small - 3, CSS.lapis, { bold: true, display: true });
      // kingdoms (tappable)
      var pending = R.pendingCaravans(s);
      R.KINGDOMS.forEach(function (k) {
        var p = self.mp(PLACES[k.id][0], PLACES[k.id][1]), on = self.sel === k.id;
        var ring = self.add_(self.add.circle(p[0], p[1], on ? 19 : 15, self.relColor(s.rel[k.id])));
        ring.setStrokeStyle(on ? 5 : 2, on ? C.gold : C.ink);
        var right = PLACES[k.id][0] < 0.5 || k.id === "assyria";
        var lbl = self.T(p[0] + (right ? 22 : -22), p[1] - 10, k.name, F.small - 2, CSS.ink, { bold: true, display: true, origin: [right ? 0 : 1, 0.5] });
        self.T(lbl.x, p[1] + 10, s.rel[k.id] + "% friendly", F.small - 6, CSS.muted, { bold: true, origin: [right ? 0 : 1, 0.5] });
        var hit = self.box(p[0] - 30, p[1] - 26, 60, 52, 0, 0.001);
        hit.setInteractive({ useHandCursor: true });
        hit.on("pointerup", function () { if (!self.busy) { stylus(); self.sel = k.id; self.flash = ""; self.refresh(); } });
        if (pending.indexOf(k.id) >= 0) {
          var b = self.add_(self.add.circle(p[0] + 13, p[1] - 15, 10, C.crimson).setStrokeStyle(2, C.white));
          self.T(p[0] + 13, p[1] - 15, "!", F.small - 3, CSS.light, { bold: true, origin: [0.5, 0.5] });
          self.pulse(b);
        }
        if (on) self.pulse(ring);
      });
      // legend
      var lg = this.T(x + 8, y + h - 6, "Route danger:", F.small - 6, CSS.muted, { origin: [0, 1], bold: true });
      var lx = lg.x + lg.width + 8;
      [[C.good, "low"], [C.amber, "medium"], [C.crimson, "high"]].forEach(function (d) {
        g.fillStyle(d[0], 1); g.fillCircle(lx + 5, y + h - 6 - lg.height / 2, 5);
        var lt = self.T(lx + 13, y + h - 6, d[1], F.small - 6, CSS.muted, { origin: [0, 1] });
        lx += 13 + lt.width + 12;
      });
      g.lineStyle(2, C.silt, 1); g.strokeRect(x, y, w, h);
    }

    drawKingPanel(x, y, w, h) {
      var s = this.s, F = this.F, P = this.portrait, self = this, k = R.KING[this.sel], c = R.caravan(s, k.id);
      var bottom = y + h;
      var title = this.T(x, y, k.name + (k.city !== k.name ? " (" + k.city + ")" : ""), F.big - 1, CSS.lapis, { display: true, bold: true });
      this.T(x + w, y + 4, R.kingRuler(s, k.id), F.small - 4, CSS.muted, { bold: true, origin: [1, 0] });
      y += title.height + 2;
      this.T(x, y, "Friendship " + s.rel[k.id] + "%", F.small - 3, CSS.ink, { bold: true });
      this.bar(x + (P ? 190 : 150), y + 2, w - (P ? 190 : 150), 14, s.rel[k.id] / 100, this.relColor(s.rel[k.id]));
      y += P ? 26 : 22;
      if (k.id === "babylon") {
        var kn = R.knowsBabylon(s);
        this.T(x, y, kn ? "Babylon's army: about " + R.babylonArmy(s) + " strong. Mari's strength: " + R.strength(s).total + "."
          : "Babylon's army: unknown. A diviner, the king's tour or a spy can find out.", F.small - 4, kn ? CSS.crimson : CSS.muted, { bold: true, wrap: w });
        y += P ? 46 : 38;
      }
      if (R.finalYear(s)) {
        this.T(x, y, "No time for caravans: Hammurabi's army is already marching. Prepare Mari on the Palace page, then answer his tablet.", F.small - 1, CSS.crimson, { bold: true, wrap: w });
        return;
      }
      var line = c.asked ? (c.secret ? "SECRET · " : "") + "ASKED FOR: " + R.goodsList(c.asked) : "No request this year. You can send a gift of friendship.";
      var at = this.T(x, y, line, F.small - 3, c.asked ? (c.secret ? CSS.crimson : CSS.ink) : CSS.muted, { bold: !!c.asked, wrap: w });
      y += at.height + (P ? 8 : 6);
      // goods rows
      var rh = P ? 35 : 35, sb = P ? 44 : 40, sh = R.shortBy(c) || {};
      R.GOODS.forEach(function (g) {
        var asked = c.asked && c.asked[g.id] || 0, have = c.load[g.id];
        var col = asked ? (have < asked ? CSS.crimson : CSS.good) : CSS.ink;
        self.T(x, y + rh / 2 - 3, g.name + " (" + g.unit + ")", F.small - 3, CSS.ink, { bold: true, origin: [0, 0.5] });
        var bx = x + w - sb * 2 - (P ? 130 : 110);
        var wm = R.whyNotLoad(s, k.id, g.id, -1), wp = R.whyNotLoad(s, k.id, g.id, 1);
        self.btn(bx, y, sb, rh - 6, "−", function () { R.load(s, k.id, g.id, -1); }, { fill: C.silt, size: F.big, enabled: !wm, why: wm });
        self.T(bx + sb + (P ? 65 : 55), y + rh / 2 - 3, have + (asked ? " / " + asked : ""), F.small - 1, col, { bold: true, origin: [0.5, 0.5] });
        self.btn(bx + sb + (P ? 130 : 110), y, sb, rh - 6, "+", function () { R.load(s, k.id, g.id, 1); }, { fill: C.lapis, size: F.big, enabled: !wp, why: wp });
        y += rh;
      });
      if (!P) { this.T(x, y - 2, "loaded / asked · each tap moves one step (10 barley, 5 oil, 10 silver, 5 tin)", F.small - 7, CSS.muted, { wrap: w }); y += 16; }
      // escort
      if (!c.sent) {
        this.T(x, y, "ESCORT (10 soldiers per squad)", F.small - 5, CSS.crimson, { bold: true });
        y += P ? 22 : 18;
        var ew = (w - 12) / 3, eh = P ? 48 : 44;
        [0, 1, 2].forEach(function (n) {
          var on = c.escort === n, pct = Math.round(R.risk(s, k.id, n) * 100);
          var can = R.troopsHome(s) + (c.sent ? 0 : 0) >= n * R.RULES.escortSize;
          self.btn(x + n * (ew + 6), y, ew, eh, (on ? "✓ " : "") + (n ? n + (n === 1 ? " squad" : " squads") : "No escort"), function () { var m = R.setEscort(s, k.id, n); if (m) self.flash = m; },
            { fill: on ? C.gold : C.clay, color: CSS.ink, stroke: on ? C.ink : C.silt, strokeW: on ? 4 : 1, size: F.small - 2, sub: "capture " + pct + "%", subSize: F.small - 5,
              enabled: can, why: "You need " + (n * R.RULES.escortSize) + " soldiers at home for " + plural(n, "squad") + ". You have " + R.troopsHome(s) + "." });
        });
        y += eh + 8;
      }
      // the buttons
      var bh = Math.max(40, Math.min(P ? 50 : 48, bottom - y - 22));
      if (c.sent) {
        this.T(x, y, "On the road! It arrives when you end the year." + (R.shortBy(c) ? " It carries less than was asked." : ""), F.small - 1, CSS.good, { bold: true, wrap: w });
        return;
      }
      var short = R.shortBy(c);
      if (short) this.T(x, bottom - bh - 4, "Short by " + R.goodsList(short) + ": " + R.kingRuler(s, k.id).split(" ")[0] + " will be insulted!", F.small - 5, CSS.crimson, { bold: true, wrap: w, origin: [0, 1] });
      var half = (w - 10) / 2;
      var needLoad = c.asked && short;
      var lb = this.btn(x, bottom - bh, half, bh, "Load what they asked for", function () { self.flash = R.loadAsked(s, k.id); },
        { fill: needLoad ? C.gold : C.clay, color: CSS.ink, stroke: C.ink, strokeW: needLoad ? 2 : 1, size: F.small - 2,
          enabled: !!needLoad, why: !c.asked ? "Nobody asked for anything. Use + to choose a gift." : "Everything they asked for is already loaded." });
      if (needLoad && R.loadTotal(c) === 0) this.pulse(lb);
      var wd = R.whyNotDispatch(s, k.id);
      var db = this.btn(x + half + 10, bottom - bh, half, bh, "Send the caravan  ▶", function () { self.flash = R.dispatch(s, k.id); },
        { fill: C.crimson, stroke: C.gold, strokeW: 2, size: F.small - 1, enabled: !wd, why: wd });
      if (!wd && c.asked && !short) this.pulse(db);
    }

    drawTribePanel(x, y, w, h) {
      var s = this.s, F = this.F, P = this.portrait, self = this, t = R.TRIBE[this.sel];
      var title = this.T(x, y, t.name, F.big - 1, CSS.lapis, { display: true, bold: true });
      y += title.height + 2;
      this.T(x, y, "Loyalty " + s.tribes[t.id] + "%", F.small - 3, s.tribes[t.id] < 30 ? CSS.crimson : CSS.ink, { bold: true });
      this.bar(x + (P ? 160 : 130), y + 2, w - (P ? 160 : 130), 14, s.tribes[t.id] / 100, this.relColor(s.tribes[t.id]));
      y += P ? 26 : 22;
      var ab = this.T(x, y, t.about + (t.id === "benj" ? " Their loyalty keeps the road to Yamhad safe and brings river tolls." : " Their loyalty helps the harvest."), F.small - 4, CSS.ink, { wrap: w });
      y += ab.height + 4;
      this.T(x, y, "15% or less for two years = revolt. One action a year:", F.small - 5, CSS.muted, { bold: true, wrap: w });
      y += P ? 26 : 20;
      var acts = R.TRIBE_ACTS[t.id], avail = h - (y - (y - 0)) ;
      var bh = Math.min(P ? 56 : 50, Math.floor((this.L.bottom - 10 - y) / acts.length) - 6);
      acts.forEach(function (a, i) {
        var done = s.tribeDone[t.id] === a.id, why = R.whyNotTribe(s, t.id, i);
        self.btn(x, y, w, bh, (done ? "✓ " : "") + a.label, function () { self.flash = R.tribeAct(s, t.id, i); },
          { fill: done ? C.gold : i % 2 ? C.silt : C.lapis, color: done ? CSS.ink : CSS.light, stroke: done ? C.ink : null, strokeW: 4,
            sub: a.cost, subSize: F.small - 5, size: F.small - 1, enabled: !why, why: done ? "Done for this year." : why });
        y += bh + 6;
      });
    }

    // Courier caravans travel their routes. Captured ones stop and turn red.
    animateCouriers(trips, rep, done) {
      var self = this, n = 0;
      trips.forEach(function (k) {
        var res = rep.couriers.filter(function (c) { return c.k === k; })[0];
        var pts = ROUTES[k].map(function (p) { return self.mp(p[0], p[1]); });
        var dot = self.add_(self.add.rectangle(pts[0][0], pts[0][1], 16, 11, C.amber).setStrokeStyle(2, C.ink).setDepth(5));
        var caught = res && res.result === "captured";
        var stopAt = caught ? Math.max(1, Math.floor(pts.length / 2)) : pts.length - 1;
        var chain = [];
        for (var i = 1; i <= stopAt; i++) chain.push({ x: pts[i][0], y: pts[i][1], duration: 1300 / stopAt });
        n++;
        self.tweens.chain({ targets: dot, tweens: chain, onComplete: function () {
          if (caught) { dot.setFillStyle(C.crimson); self.add_(self.add.text(dot.x, dot.y - 18, "✕", { fontFamily: BODY, fontSize: "26px", color: CSS.crimson, fontStyle: "bold" }).setOrigin(0.5).setDepth(6)); }
          else self.add_(self.add.text(dot.x, dot.y - 18, res && res.result === "short" ? "!" : "✓", { fontFamily: BODY, fontSize: "24px", color: res && res.result === "short" ? CSS.crimson : CSS.good, fontStyle: "bold" }).setOrigin(0.5).setDepth(6));
          n--;
          if (n === 0) self.time.delayedCall(700, done);
        } });
      });
    }

    // ---------- MODALS ----------
    drawModal() {
      var W = this.W, H = this.H, P = this.portrait, m = this.modal;
      var blocker = this.box(0, 0, W, H, 0x000000, 0.5);
      blocker.setInteractive(); // swallow taps behind the card
      var mw = P ? W - 28 : 820, mh = P ? H - 48 : H - 32;
      if (m.kind === "ask") mh = P ? 720 : 470;
      if (m.kind === "note") mh = P ? 700 : 440;
      var mx = (W - mw) / 2, my = (H - mh) / 2;
      var tablet = m.kind === "tablet";
      this.box(mx, my, mw, mh, tablet ? C.clay : C.clayLight, 1, C.silt, 3);
      this.box(mx + 8, my + 8, mw - 16, mh - 16, 0, 0, tablet ? 0xa98a62 : 0xcdb48c);
      var card = { x: mx + 28, y: my + 22, w: mw - 56, bottom: my + mh - 20 };
      if (m.kind === "intro") this.drawIntro(card);
      else if (m.kind === "note") this.drawNote(card);
      else if (m.kind === "ask") this.drawAsk(card);
      else if (m.kind === "tablet") this.drawTablet(card);
      else if (m.kind === "report") this.drawReport(card);
      else if (m.kind === "end") this.drawEnd(card);
    }
    cardHeading(card, text, sub) {
      var F = this.F;
      var t = this.T(card.x, card.y, text, F.title, CSS.crimson, { display: true, bold: true, wrap: card.w });
      var y = card.y + t.height + 4;
      if (sub) { var st = this.T(card.x, y, sub, F.small, CSS.lapis, { bold: true, wrap: card.w }); y += st.height + 4; }
      this.box(card.x, y + 4, card.w, 3, C.lapis);
      return y + 16;
    }
    cardMsg(card, y) {
      var m = this.modal;
      if (!m.msg) return;
      var t = this.T(card.x + 12, y + 8, m.msg, this.F.small - 1, CSS.light, { bold: true, wrap: card.w - 24 });
      var b = this.box(card.x, y, card.w, t.height + 16, C.ink, 0.95);
      t.setDepth(1); b.setDepth(0.5);
    }

    drawIntro(card) {
      var F = this.F, self = this, P = this.portrait, bh = P ? 64 : 50;
      if (this.modal.page === 1) {
        var y = this.cardHeading(card, "Tablets of Mari", "Zimri-Lim and the Age of Hammurabi · 1775 BC");
        var tw = P ? card.w : card.w - 300;
        if (!P) this.pic("investiture", card.x + tw + 24, y + 4, 276, card.bottom - bh - 16 - y);
        var t = this.T(card.x, y, "Mari is a rich city on the Euphrates River, halfway between Aleppo in the west and Babylon in the south. Every boat of tin, grain and timber that passes pays a toll.\n\nYou are Zimri-Lim. You have just won back your family's throne. Your queen, Shibtu, is the daughter of the great king of Yamhad. Around you are proud tribes, rival kings and one very clever king in Babylon: Hammurabi.",
          F.body, CSS.ink, { wrap: tw, lineSpacing: 6 });
        if (P) this.pic("investiture", card.x, y + t.height + 16, card.w, card.bottom - bh - 30 - (y + t.height + 16));

        this.btn(card.x + card.w - 220, card.bottom - bh, 220, bh, "Next  ▶", function () { self.modal.page = 2; }, { fill: C.lapis });
      } else {
        var y2 = this.cardHeading(card, "How to rule Mari");
        var lines = [
          "Each turn is one year. Nothing happens until you press \"Seal the tablets & end the year.\"",
          "Read the clay tablets on the scribe's table and answer them.",
          "When a king asks for gifts, load the caravan on the Euphrates Map. Send exactly what he asked for. Choose an escort so it isn't captured.",
          "Keep the Haneans and Benjaminites loyal, keep the gods on your side, and don't run out of barley.",
          "In 1761 BC, Hammurabi of Babylon will demand that you bow to him. Be ready: strong walls, soldiers, loyal tribes and a friendly Yamhad."
        ];
        var yy = y2;
        lines.forEach(function (l, i) {
          var tt = self.T(card.x + 34, yy, l, F.body - 1, CSS.ink, { wrap: card.w - 34 });
          self.T(card.x, yy, String(i + 1), F.body, CSS.crimson, { bold: true, display: true });
          yy += tt.height + 10;
        });
        this.btn(card.x, card.bottom - bh, 130, bh, "◀ Back", function () { self.modal.page = 1; }, { fill: C.clay, color: CSS.ink, stroke: C.silt });
        var bw = P ? card.w - 150 : 320;
        this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Take the throne  ▶", function () { self.startGame(); }, { fill: C.crimson, stroke: C.gold });
      }
    }
    startGame() {
      if (this.s) return;
      this.s = R.newGame();
      this.tab = "palace";
      this.showFirstLook("palace");
    }

    drawNote(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, m.title);
      this.T(card.x, y, m.text, F.body, CSS.ink, { wrap: card.w, lineSpacing: 5 });
      var bh = P ? 60 : 50;
      this.btn(card.x + card.w - 200, card.bottom - bh, 200, bh, "Got it", function () { self.modal = null; }, { fill: C.lapis });
    }

    drawAsk(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, "End the year?");
      var it = this.T(card.x, y, "Before the scribes seal the year's tablets, a few things look unfinished:", F.body, CSS.ink, { wrap: card.w });
      y += it.height + 12;
      m.reasons.forEach(function (r) {
        var t = self.T(card.x + 24, y, r, F.small + 1, CSS.ink, { wrap: card.w - 24 });
        self.T(card.x, y, "•", F.body, CSS.crimson, { bold: true });
        y += t.height + 10;
      });
      var bh = P ? 64 : 52, bw = P ? card.w : (card.w - 16) / 2;
      this.btn(card.x, card.bottom - (P ? bh * 2 + 12 : bh), bw, bh, "Go back and fix it", function () {
        self.modal = null;
        var st = self.nextStep();
        if (st.act !== "ready") self.doStep(st);
      }, { fill: C.lapis, stroke: C.gold });
      this.btn(P ? card.x : card.x + bw + 16, card.bottom - bh, bw, bh, "End the year anyway", function () { self.modal = null; self.doSeal(true); },
        { fill: C.clay, color: CSS.ink, stroke: C.silt });
    }

    // A clay tablet: first the sealed envelope, then the letter and your choices.
    drawTablet(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, L = m.L, d = R.letterDef(s, L);
      var bh = P ? 58 : 48;
      if (m.phase === "seal") {
        var ew = Math.min(card.w, P ? 460 : 420), eh = P ? 300 : 250;
        var ex = card.x + (card.w - ew) / 2, ey = card.y + (P ? 120 : 60);
        this.T(card.x + card.w / 2, card.y + 6, "A sealed tablet from", F.small, CSS.muted, { origin: [0.5, 0], bold: true });
        this.T(card.x + card.w / 2, card.y + 32, d.from, F.big, CSS.ink, { origin: [0.5, 0], bold: true, display: true, wrap: card.w });
        var left = this.add_(this.add.container(0, 0)), right = this.add_(this.add.container(0, 0));
        var g1 = this.add.graphics(), g2 = this.add.graphics();
        [g1, g2].forEach(function (g, i) {
          var hx = ex + i * ew / 2;
          g.fillStyle(0xc9a877, 1); g.fillRoundedRect(hx, ey, ew / 2, eh, i ? { tl: 0, bl: 0, tr: 22, br: 22 } : { tl: 22, bl: 22, tr: 0, br: 0 });
          g.lineStyle(2, 0x8c7355, 1); g.strokeRoundedRect(hx, ey, ew / 2, eh, i ? { tl: 0, bl: 0, tr: 22, br: 22 } : { tl: 22, bl: 22, tr: 0, br: 0 });
          // rolled cylinder-seal pattern
          g.lineStyle(2, 0xa98a62, 1);
          for (var r = 0; r < 3; r++) for (var c = 0; c < 6; c++) {
            var px = hx + 16 + c * (ew / 2 - 30) / 5, py = ey + 40 + r * 70;
            g.lineBetween(px, py, px + 8, py + 20); g.lineBetween(px + 8, py + 20, px + 16, py);
            g.strokeCircle(px + 8, py + 34, 5);
          }
        });
        left.add(g1); right.add(g2);
        var seal = this.add_(this.add.circle(ex + ew / 2, ey + eh / 2, 30, d.final ? C.crimson : C.lapis).setStrokeStyle(3, C.ink));
        var go = function () {
          if (self.busy) return;
          self.busy = true;
          crack();
          self.tweens.add({ targets: left, x: -60, angle: -6, alpha: 0, duration: 450 });
          self.tweens.add({ targets: right, x: 60, angle: 6, alpha: 0, duration: 450 });
          self.tweens.add({ targets: seal, scale: 1.6, alpha: 0, duration: 300, onComplete: function () {
            self.time.delayedCall(200, function () {
              L.read = true; s.archive++; m.phase = "read"; self.busy = false; self.refresh();
            });
          } });
        };
        var b = this.btn(card.x + (card.w - 300) / 2, ey + eh + 26, 300, bh + 6, "Break the seal", go, { fill: C.crimson, stroke: C.gold, strokeW: 3 });
        this.pulse(b);
        var hit = this.box(ex, ey, ew, eh, 0, 0.001);
        hit.setInteractive({ useHandCursor: true }); hit.on("pointerup", go);
        this.T(card.x + card.w / 2, card.bottom - 4, "Letters traveled inside a clay envelope with the sender's seal rolled across it. Only the person it was for could break it open.", F.small - 4, CSS.muted, { origin: [0.5, 1], wrap: card.w, align: "center" });
        return;
      }
      var y = card.y;
      var side = d.pic && !P && !d.final && this.textures.exists("mari-" + d.pic);
      var tw = side ? card.w - 270 : card.w;
      var ft = this.T(card.x, y, d.from, F.big + 2, CSS.crimson, { display: true, bold: true, wrap: tw });
      y += ft.height + 6;
      var gt = this.T(card.x, y, d.greet, F.body - 1, CSS.lapis, { italic: true, bold: true, wrap: tw });
      y += gt.height + 6;
      var body = this.T(card.x, y, d.body, F.body, CSS.ink, { wrap: tw, lineSpacing: 5 });
      y += body.height + 8;
      if (d.final) y = this.drawReckoning(card, y);
      else {
        var nt = this.T(card.x + 12, y + 7, "ⓘ " + d.note, F.small - 3, CSS.muted, { wrap: tw - 24 });
        this.box(card.x, y, tw, nt.height + 14, C.clayLight, 0.7, C.silt, 1);
        nt.setDepth(1);
        y += nt.height + 22;
      }
      if (side) {
        var answeredRoom = L.answered != null ? card.bottom - bh - 70 - card.y : 300;
        var ph = this.pic(d.pic, card.x + tw + 20, card.y + 4, 250, Math.min(answeredRoom, Math.max(200, y - card.y - 12)));
        y = Math.max(y, card.y + ph + 10);
      } else if (d.pic && P && !d.final) {
        var need = L.answered != null ? 150 : d.options.length * 84;
        var room0 = card.bottom - bh - 16 - y - need;
        if (room0 >= 150) y += this.pic(d.pic, card.x, y, card.w, Math.min(room0, 300)) + 8;
      }
      if (L.answered != null) {
        var o = d.options[L.answered];
        this.T(card.x, y, "You answered \u201c" + o.label + "\u201d", F.small, CSS.good, { bold: true, wrap: card.w });
        y += P ? 30 : 26;
        if (L.result) this.T(card.x, y, L.result, F.body - 1, CSS.ink, { wrap: card.w });
        var toMap = s.caravans[d.key] && s.caravans[d.key].asked && !s.caravans[d.key].sent;
        var bw = P ? (card.w - 12) / 2 : 260;
        this.btn(card.x, card.bottom - bh, bw, bh, "Back to the palace", function () { self.modal = null; self.tab = "palace"; },
          { fill: toMap ? C.clay : C.lapis, color: toMap ? CSS.ink : CSS.light, stroke: toMap ? C.silt : null });
        if (toMap) {
          var mb = this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Go to the Euphrates Map  ▶", function () { self.modal = null; self.sel = d.key; self.setTab("map"); },
            { fill: C.crimson, stroke: C.gold, strokeW: 3 });
          this.pulse(mb);
        }
        return;
      }
      var opts = d.options;
      var oh = P ? 76 : (opts.length > 2 ? 54 : 58);
      if (d.final) oh = P ? 70 : 50;
      var room = card.bottom - bh - 10 - y;
      if (opts.length * (oh + 8) > room) oh = Math.max(46, Math.floor(room / opts.length) - 8);
      opts.forEach(function (o, i) {
        var why = R.whyNotOption(s, L, i);
        self.btn(card.x, y, card.w, oh, o.label, function () {
          R.answer(s, L, i);
          if (s.over) { self.modal = { kind: "end" }; horn(); }
        }, { enabled: !why, why: why, fill: [C.lapis, C.silt, 0x5a4326][i], sub: typeof o.cost === "function" ? o.cost(s) : o.cost, subSize: F.small - 3, size: F.small + 1 });
        y += oh + 8;
      });
      this.btn(card.x, card.bottom - bh, 200, bh, "Decide later", function () { self.modal = null; }, { fill: C.clayLight, color: CSS.ink, stroke: C.silt });
      if (m.msg) this.cardMsg({ x: card.x + 210, w: card.w - 210 }, card.bottom - bh);
    }

    // The final tablet: show the math of the reckoning.
    drawReckoning(card, y) {
      var s = this.s, F = this.F, P = this.portrait, self = this;
      var st = R.strength(s), army = R.babylonArmy(s), kn = R.knowsBabylon(s);
      var colW = P ? card.w : (card.w - 20) / 2;
      var y0 = y;
      this.T(card.x, y, "MARI'S STRENGTH: " + st.total, F.small - 1, st.total >= army ? CSS.good : CSS.crimson, { bold: true });
      y += P ? 26 : 22;
      st.parts.forEach(function (p) {
        self.T(card.x, y, p[0], F.small - 5, CSS.ink, { wrap: colW - 50 });
        self.T(card.x + colW, y, String(p[1]), F.small - 4, CSS.ink, { bold: true, origin: [1, 0] });
        y += P ? 24 : 18;
      });
      var cx = P ? card.x : card.x + colW + 20, cy = P ? y + 6 : y0;
      this.T(cx, cy, "BABYLON'S ARMY: " + (kn ? army : "about " + (Math.round(army / 10) * 10 - 20) + "–" + (Math.round(army / 10) * 10 + 20)), F.small - 1, CSS.crimson, { bold: true, wrap: colW });
      cy += P ? 26 : 22;
      var t = R.RULES.treaty;
      var checks = [["Walls " + s.walls + "% (need " + t.walls + ")", s.walls >= t.walls], ["Yamhad " + s.rel.yamhad + "% (need " + t.yamhad + ")", s.rel.yamhad >= t.yamhad],
        ["Barley " + s.grain + " gur (need " + t.grain + ")", s.grain >= t.grain], ["Babylon " + s.rel.babylon + "% (need " + t.babylon + ")", s.rel.babylon >= t.babylon]];
      this.T(cx, cy, "To negotiate a treaty:", F.small - 4, CSS.ink, { bold: true });
      cy += P ? 22 : 18;
      checks.forEach(function (c) {
        self.T(cx, cy, (c[1] ? "✓ " : "✗ ") + c[0], F.small - 5, c[1] ? CSS.good : CSS.crimson, { bold: true });
        cy += P ? 22 : 17;
      });
      if (!kn) { this.T(cx, cy + 2, "(Not sure of Babylon's army: ask a diviner this year.)", F.small - 6, CSS.muted, { wrap: colW }); cy += 18; }
      return Math.max(y, cy) + 8;
    }

    drawReport(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, rep = s.report;
      var bh = P ? 60 : 50;
      var yy = this.cardHeading(card, "The year " + rep.year + " BC is sealed", rep.name);
      var size = P ? F.small : F.small - 1;
      var bottom = card.bottom - bh - 10;
      var bullet = function (text, color, mark) {
        if (yy > bottom - 18) return;
        var t = self.T(card.x + 24, yy, text, size, color || CSS.ink, { wrap: card.w - 24, bold: color === CSS.good || color === CSS.crimson });
        self.T(card.x, yy, mark || "•", size, color || CSS.lapis, { bold: true });
        yy += t.height + 6;
      };
      rep.couriers.forEach(function (c) {
        bullet(c.text, c.result === "delivered" ? CSS.good : CSS.crimson, c.result === "delivered" ? "✓" : "✕");
      });
      rep.warn.forEach(function (l) { bullet(l, CSS.crimson, "!"); });
      rep.lines.forEach(function (l) { bullet(l); });
      rep.news.forEach(function (l) { bullet(l, CSS.lapis); });
      if (!m.fact) m.fact = R.FACTS[(rep.y * 5 + 2) % R.FACTS.length];
      if (yy < bottom - 50) { var ftx = this.T(card.x, yy + 6, "From the tablets: " + m.fact, size - 2, CSS.muted, { wrap: card.w }); yy += ftx.height + 16; }
      if (bottom - yy >= 150) this.pic(REPORT_PICS[rep.y % REPORT_PICS.length], card.x, yy, card.w, Math.min(bottom - yy, P ? 320 : 260));
      var bw = P ? card.w : 340;
      if (m.review) {
        this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Back to the palace", function () { self.modal = null; }, { fill: C.lapis });
      } else if (s.over) {
        this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Continue  ▶", function () { self.modal = { kind: "end" }; }, { fill: C.crimson, stroke: C.gold });
      } else {
        this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Begin " + R.yearBC(s) + " BC  ▶", function () { self.modal = null; self.tab = "palace"; },
          { fill: C.lapis, stroke: C.gold });
      }
    }

    drawEnd(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, o = s.over;
      var titles = {
        independent: "Mari stands free!", treaty: "An honorable treaty", golden: "The Golden Age of the Euphrates",
        burned: "The fall of Mari", refused: "Hammurabi refuses", vassal: "Mari bows to Babylon",
        famine: "The storehouses are empty", revolt: "The tribes revolt", overthrown: "The people turn away", time: "The years run out"
      };
      var texts = {
        independent: "Hammurabi's army came up the river, saw Mari's walls, its soldiers" + (s.rel.yamhad >= RULES.yamhadHelp ? ", its tribes and Yamhad's army beside it" : " and its tribes") + " and turned back. You have rewritten history: the real Mari fell in 1761 BC.",
        treaty: "Hammurabi saw strong walls, full storehouses and Yamhad's friendship, and agreed to a treaty: Mari becomes Babylon's ally, but keeps its king, its palace and its trade. History says Mari fell; in your story it bent but did not break.",
        golden: "Hammurabi of Babylon died in 1750 BC, and Mari still stands. Between Aleppo and Babylon, your river kingdom grows rich on tin and tolls.",
        burned: "Babylon's army was too strong. Hammurabi took Mari. Two years later his soldiers tore down its walls and burned the palace. That is what really happened, in 1761 and 1759 BC. The burned ruins kept the tablets safe for almost 4,000 years.",
        refused: "Mari wasn't strong enough to bargain. Hammurabi refused the treaty and took the city, as he really did in 1761 BC. The palace was burned two years later, and its buried tablets waited almost 4,000 years to be found.",
        vassal: "Zimri-Lim bowed, and Mari became a servant of Babylon. It didn't save the city: in history, Hammurabi still burned the palace two years later.",
        famine: "Two years without barley. The soldiers left, the servants fled, and the palace could not pay for gifts or couriers. A king needs full storehouses.",
        revolt: "The tribes rose up. Raiders closed the river road, and the fields went unharvested. Mari could not stand without the Haneans and Benjaminites.",
        overthrown: "The people no longer believe the gods favor their king. A rival took the throne.",
        time: "The years are over."
      };
      var y = this.cardHeading(card, titles[o.reason], o.won ? "Zimri-Lim's reign · " + (RULES.startYear) + "–" + R.yearBC(s) + " BC" : "The end of Zimri-Lim's reign");
      var t = this.T(card.x, y, texts[o.reason], F.body - 1, CSS.ink, { wrap: card.w, lineSpacing: 4 });
      y += t.height + 10;
      this.T(card.x, y, "YOUR ARCHIVE: " + s.archive + " TABLETS", F.small - 2, CSS.crimson, { bold: true });
      y += P ? 26 : 22;
      var ledger = "Caravans delivered: " + s.stats.delivered + " (exact or better: " + s.stats.exact + ", short: " + s.stats.short + ") · Captured: " + s.stats.captured +
        "\nThe real palace archive held more than 17,000 tablets. Archaeologists found them in the 1930s.";
      var lt = this.T(card.x, y, ledger, F.small - 3, CSS.ink, { wrap: card.w });
      y += lt.height + 10;
      this.T(card.x, y, "THE YEARS OF YOUR REIGN", F.small - 2, CSS.crimson, { bold: true });
      y += P ? 26 : 22;
      var names = s.yearNames.slice(-(P ? 8 : 5)).map(function (n) { return n.year + " BC: " + n.name; }).join("\n");
      var nm = this.T(card.x, y, names, F.small - 4, CSS.muted, { wrap: card.w, lineSpacing: 2 });
      var bh = P ? 58 : 48;
      y += nm.height + 12;
      if (card.bottom - bh - 10 - y >= 110) this.pic(o.won ? "investiture" : "palace", card.x, y, card.w, Math.min(card.bottom - bh - 12 - y, P ? 300 : 200));
      var summary = o.won ? titles[o.reason] + " (" + R.yearBC(s) + " BC)" : titles[o.reason] + ", " + R.yearBC(s) + " BC";
      var canExtend = o.won && !s.ext && (o.reason === "independent" || o.reason === "treaty");
      var n = canExtend ? 3 : 2, gap = 10, bw = (card.w - gap * (n - 1)) / n;
      var bx = card.x;
      if (canExtend) {
        this.btn(bx, card.bottom - bh, bw, bh, "Rule on to 1750 BC", function () { R.extend(s); self.modal = null; self.tab = "palace"; }, { fill: C.good, size: F.small });
        bx += bw + gap;
      }
      this.btn(bx, card.bottom - bh, bw, bh, "Play again", function () { self.scene.restart({ game: self.gameEntry }); }, { fill: C.crimson, size: F.small });
      bx += bw + gap;
      this.btn(bx, card.bottom - bh, bw, bh, "Back to the journeys", function () { GHG.finish(self, { won: o.won, summary: summary }); }, { fill: C.lapis, size: F.small });
    }
  }

  TabletsOfMari.rules = Rules; // for tests and curious players in the console
  GHG.registerScene(SLUG, TabletsOfMari);
})();
