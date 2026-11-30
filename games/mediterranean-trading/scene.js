/*
  Mediterranean Trading: The Edge of the Bronze Age
  (games/mediterranean-trading/scene.js)

  1200 BC. Run a family merchant house: buy copper and tin, smelt bronze, sell it to the
  palaces, and fill your Redoubt with silver, stone and grain, and rescued specialists,
  before the Bronze Age world collapses. Time only moves when you press "Advance season".

  This file has two halves:
    1. The rules (plain JavaScript, no Phaser). They also run in Node for balance tests:
       require("./scene.js") returns them.
    2. The Phaser scene, registered with the hub as "mediterranean-trading".

  No saving: every game starts fresh (project rule).
*/
(function () {
  "use strict";
  var SLUG = "mediterranean-trading";

  // =====================================================================
  // 1. RULES
  // =====================================================================

  // Every number a designer might want to tune lives here.
  var RULES = {
    startSilver: 80,
    shipCost: 60,
    maxShips: 2,
    hold: 16,                 // cargo spaces per galley
    holdQuartermaster: 20,
    passengerSpace: 2,        // a rescued specialist takes this many spaces
    goals: { vault: 250, stone: 12, grain: 12, specialists: 4 },
    stoneWithMason: 8,
    tribute: 15, tributeScribe: 8,
    vaultStep: 25, lowPurse: 20,
    escape: 0.5, escapeScribe: 0.7,
    raidHull: 40, raidHullScribe: 25,
    stormHull: 15,
    hullPerShekel: 4,         // repair rate
    darkAt: [80, 60, 40, 20], // stability levels where a port burns
    recipe: { tin: 1, copper: 9, bronze: 10, bronzeMetallurgist: 12 }
  };

  var GOODS = [
    { id: "copper", name: "Copper" },
    { id: "tin", name: "Tin" },
    { id: "bronze", name: "Bronze" },
    { id: "timber", name: "Stone & timber" },
    { id: "grain", name: "Grain" }
  ];

  // price: what one load costs (and sells for) here in good times.
  // sells: goods you can BUY here. You can sell anything on the price list.
  var PORTS = [
    { id: "home", name: "Your Redoubt", lon: 28.05, lat: 36.25, home: true, label: "below",
      note: "Your family's cliffside estate on the island of Rhodes." },
    { id: "pylos", name: "Pylos", lon: 21.7, lat: 37.0, label: "below",
      price: { copper: 6, tin: 32, bronze: 14, timber: 3, grain: 2 }, sells: ["timber", "grain"],
      note: "A palace in Greece whose scribes record everything on clay tablets." },
    { id: "mycenae", name: "Mycenae", lon: 22.75, lat: 37.73, label: "above",
      price: { copper: 6, tin: 32, bronze: 15, timber: 2, grain: 4 }, sells: ["timber"],
      note: "A fortress palace in Greece behind walls of giant stones. Hungry for bronze." },
    { id: "knossos", name: "Knossos", lon: 25.16, lat: 35.3, label: "below",
      price: { copper: 5, tin: 30, bronze: 13, timber: 4, grain: 3 }, sells: ["grain"],
      note: "The old palace city of Crete, long past its greatest days." },
    { id: "alashiya", name: "Alashiya", sub: "Cyprus", lon: 33.9, lat: 35.15, label: "below", workshop: true,
      price: { copper: 2, tin: 28, bronze: 9, timber: 2, grain: 4 }, sells: ["copper", "bronze", "timber"],
      note: "Cyprus, the copper island. Its mines and furnaces supply the whole sea." },
    { id: "ugarit", name: "Ugarit", lon: 35.78, lat: 35.6, label: "above", workshop: true,
      price: { copper: 4, tin: 22, bronze: 10, timber: 2, grain: 3 }, sells: ["tin", "copper", "timber", "grain"],
      note: "A rich port in Syria. Tin reaches it by donkey caravan from as far away as Afghanistan." },
    { id: "egypt", name: "Pi-Ramesses", sub: "Egypt", lon: 31.85, lat: 30.8, label: "above",
      price: { copper: 5, tin: 34, bronze: 14, timber: 6, grain: 1 }, sells: ["tin", "grain"],
      note: "Pharaoh's city in the Nile delta. Grain is cheap here. Wood is not." }
  ];
  var PORT = {};
  PORTS.forEach(function (p) { PORT[p.id] = p; });

  var SPECIALISTS = [
    { id: "shipwright", role: "Shipwright", name: "Kurwanu",
      perk: "Long voyages take 1 season less.",
      plea: "I can make your hulls slip through the water like a dolphin." },
    { id: "stonemason", role: "Stonemason", name: "Tarhunta",
      perk: "Your walls need less stone and timber.",
      plea: "I raised palace walls. I can raise yours with fewer stones." },
    { id: "scribe", role: "Scribe", name: "Ilimilku",
      perk: "Forged passes: cheaper tribute, safer escapes.",
      plea: "I write letters that make raiders think twice." },
    { id: "metallurgist", role: "Metallurgist", name: "Tagi",
      perk: "Each batch of bronze makes 12 ingots, not 10.",
      plea: "My furnace wastes nothing. Give me copper and tin." },
    { id: "quartermaster", role: "Quartermaster", name: "Eumedes",
      perk: "Every galley holds 4 more loads of cargo.",
      plea: "I can pack a hold so tight a mouse could not fit." },
    { id: "diplomat", role: "Diplomat", name: "Sinaranu",
      perk: "Warns before a port falls. Marks the best bronze price with a star on the map.",
      plea: "I hear the news in every palace before the kings do." }
  ];
  var SPEC = {};
  SPECIALISTS.forEach(function (sp) { SPEC[sp.id] = sp; });

  var SHIP_NAMES = ["Swift Gull", "Blue Dolphin", "Morning Star", "Sea Swallow"];
  var SEASONS = ["Spring", "Summer", "Autumn", "Winter"];

  var CRISES = [
    "An earthquake shakes the Aegean. Palace walls crack.",
    "Drought withers the fields of the Hittite lands. Hungry people take to the roads.",
    "Raiders burn a fishing village on the coast of Cyprus.",
    "The Hittite king writes to Ugarit, begging for ships full of grain.",
    "A revolt breaks out against one of the palaces in Greece.",
    "Caravans from the east arrive late, with fewer donkeys than before."
  ];

  var OMENS = [
    [80, "The harbors are busy. Merchants laugh in the taverns."],
    [60, "Traders whisper about raiders on the coasts of Anatolia."],
    [40, "Fewer ships come in. The palaces are rationing grain."],
    [20, "Smoke on the horizon most mornings. Refugees crowd the docks."],
    [-1, "The old world is ending. Every ship that comes home feels like a miracle."]
  ];

  var FACTS = [
    "The Uluburun shipwreck, found off Turkey, sank around 1300 BC carrying about 10 tons of copper and 1 ton of tin: the 9-to-1 bronze recipe, packed in one hull.",
    "When Pylos burned around 1180 BC, the fire baked its clay tablets hard. That is why we can still read its palace records today.",
    "In the ruins of Ugarit, archaeologists found a letter from its last king: enemy ships had come and burned his towns, and his own fleet was far away.",
    "Pharaoh Ramesses III fought off the Sea Peoples around 1177 BC and carved the battle into the walls of his temple at Medinet Habu.",
    "The House of Urtenu was a real merchant family's home in Ugarit. Hundreds of their clay letters survived the city's fall."
  ];

  function rand(rng, n) { return Math.floor(rng() * n); }
  function pick(rng, list) { return list[rand(rng, list.length)]; }
  function shuffle(list, rng) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = rand(rng, i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function makeRng(seed) { // small seeded generator, for tests
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function has(s, id) { return s.specialists[id] === "home"; }
  function goals(s) {
    return {
      vault: RULES.goals.vault,
      stone: has(s, "stonemason") ? RULES.stoneWithMason : RULES.goals.stone,
      grain: RULES.goals.grain,
      specialists: RULES.goals.specialists
    };
  }
  function rescuedCount(s) {
    return SPECIALISTS.filter(function (sp) { return has(s, sp.id); }).length;
  }
  function redoubtDone(s) {
    var g = goals(s);
    return s.vault >= g.vault && s.stone >= g.stone && s.grain >= g.grain && rescuedCount(s) >= g.specialists;
  }
  function seasonName(turn) {
    return SEASONS[turn % 4] + ", " + (1200 - Math.floor(turn / 4)) + " BC";
  }
  function omen(s) {
    for (var i = 0; i < OMENS.length; i++) if (s.stability > OMENS[i][0]) return OMENS[i][1];
    return OMENS[OMENS.length - 1][1];
  }

  function emptyCargo() { return { copper: 0, tin: 0, bronze: 0, timber: 0, grain: 0 }; }
  function capacity(s) { return has(s, "quartermaster") ? RULES.holdQuartermaster : RULES.hold; }
  function used(ship) {
    var n = ship.passengers.length * RULES.passengerSpace;
    GOODS.forEach(function (g) { n += ship.cargo[g.id]; });
    return n;
  }
  function free(s, ship) { return capacity(s) - used(ship); }
  function cargoCount(ship) { return used(ship) - ship.passengers.length * RULES.passengerSpace; }
  function shipById(s, id) { return s.fleet.filter(function (sh) { return sh.id === id; })[0]; }

  function addShip(s, at) {
    var sh = {
      id: s.nextShip, name: SHIP_NAMES[s.nextShip % SHIP_NAMES.length],
      at: at, from: at, to: null, left: 0, total: 0, hull: 100,
      cargo: emptyCargo(), passengers: []
    };
    s.nextShip++;
    s.fleet.push(sh);
    return sh;
  }

  function newGame(house, rng) {
    rng = rng || Math.random;
    var s = {
      house: house || "Urtenu", turn: 0, stability: 100,
      silver: RULES.startSilver, vault: 0, stone: 0, grain: 0,
      specialists: {}, fleet: [], nextShip: 0,
      darkIndex: 0, darkOrder: [], dark: {}, noise: {},
      report: null, sinceOffer: 0, warned: {}, cooldown: {}, lastOffer: null,
      stats: { shipsLost: 0, shipsBuilt: 1, bronzeMade: 0, raids: 0, earned: 0 }
    };
    SPECIALISTS.forEach(function (sp) { s.specialists[sp.id] = "unknown"; });
    // Two Greek palaces fall first, then Ugarit, then the last Greek palace.
    // Cyprus and Egypt hold on to the end (Egypt really did).
    var greek = shuffle(["pylos", "mycenae", "knossos"], rng);
    s.darkOrder = [greek[0], greek[1], "ugarit", greek[2]];
    addShip(s, "ugarit");
    rollNoise(s, rng);
    s.ledger = {};
    notePrices(s);
    return s;
  }

  // The house scribe writes down the prices at every port where one of your ships is docked.
  function notePrices(s) {
    s.fleet.forEach(function (sh) {
      var p = sh.at && PORT[sh.at];
      if (!p || !p.price) return;
      var row = { turn: s.turn, price: {} };
      GOODS.forEach(function (g) { row.price[g.id] = price(s, p.id, g.id); });
      s.ledger[p.id] = row;
    });
  }

  function rollNoise(s, rng) {
    PORTS.forEach(function (p) {
      if (!p.price) return;
      s.noise[p.id] = {};
      GOODS.forEach(function (g) { s.noise[p.id][g.id] = 0.85 + rng() * 0.3; });
    });
  }

  // How the collapse pushes prices up (c goes from 0 in good times to 1 at the end).
  function collapseMult(s, good) {
    var c = (100 - s.stability) / 100;
    if (good === "copper") return 1 + 0.3 * c;
    if (good === "tin") return 1 + 0.8 * c + (s.dark.ugarit ? 0.5 : 0);
    if (good === "bronze") return 1 + 0.9 * c;
    if (good === "timber") return 1 + 0.6 * c;
    return 1 + 1.2 * c; // grain
  }
  function price(s, portId, good) {
    var p = PORT[portId];
    if (!p || !p.price || p.price[good] == null) return null;
    return Math.max(1, Math.round(p.price[good] * collapseMult(s, good) * s.noise[portId][good]));
  }
  function canBuyHere(portId, good) {
    var p = PORT[portId];
    return !!(p && p.sells && p.sells.indexOf(good) >= 0);
  }
  function bestBronzePort(s) {
    var best = null, bp = 0;
    PORTS.forEach(function (p) {
      if (!p.price || s.dark[p.id]) return;
      var v = price(s, p.id, "bronze");
      if (v > bp) { bp = v; best = p.id; }
    });
    return best;
  }

  function dist(a, b) {
    var A = PORT[a], B = PORT[b];
    var dx = (A.lon - B.lon) * 0.82, dy = A.lat - B.lat;
    return Math.sqrt(dx * dx + dy * dy);
  }
  function travel(s, a, b) {
    var t = Math.max(1, Math.ceil(dist(a, b) / 5));
    if (has(s, "shipwright") && t >= 2) t -= 1;
    return t;
  }

  // ---- Player actions (each returns an error string, or null when it worked) ----
  function sellersOf(s, good) {
    return PORTS.filter(function (p) { return p.sells && p.sells.indexOf(good) >= 0 && !s.dark[p.id]; })
      .map(function (p) { return p.name; });
  }
  function goodName(good) { return GOODS.filter(function (g) { return g.id === good; })[0].name; }
  function buy(s, ship, good, n) {
    n = n || 1;
    if (!ship.at) return "The ship is at sea.";
    if (!canBuyHere(ship.at, good)) {
      var where = sellersOf(s, good);
      var why = PORT[ship.at].name + " buys " + goodName(good).toLowerCase() + " but doesn't sell it.";
      if (good === "bronze") return why + " Smelt your own at a workshop" + (where.length ? ", or buy it in " + where.join(" or ") : "") + ".";
      var list = where.length > 1 ? where.slice(0, -1).join(", ") + " or " + where[where.length - 1] : where[0];
      return why + (where.length ? " Buy it in " + list + "." : " No open port sells it now.");
    }
    var p = price(s, ship.at, good);
    if (free(s, ship) < n) return "The hold is full. Sell something or unload at home first.";
    if (s.silver < p * n) return "Not enough silver: it costs " + p * n + " and you have " + s.silver + "." +
      (s.vault > 0 ? " You can take silver back out of the vault on the Home tab." : "");
    s.silver -= p * n; ship.cargo[good] += n;
    return null;
  }
  function sell(s, ship, good, n) {
    n = n || 1;
    if (!ship.at) return "The ship is at sea.";
    var p = price(s, ship.at, good);
    if (p == null) return "Nobody buys that here.";
    if (ship.cargo[good] < n) return "You have no " + goodName(good).toLowerCase() + " aboard to sell.";
    ship.cargo[good] -= n; s.silver += p * n; s.stats.earned += p * n;
    return null;
  }
  function smeltYield(s) { return has(s, "metallurgist") ? RULES.recipe.bronzeMetallurgist : RULES.recipe.bronze; }
  function canSmelt(s, ship) {
    var R = RULES.recipe;
    if (!ship.at || !PORT[ship.at].workshop) return false;
    if (ship.cargo.tin < R.tin || ship.cargo.copper < R.copper) return false;
    return free(s, ship) + R.tin + R.copper >= smeltYield(s);
  }
  function smelt(s, ship) {
    if (!canSmelt(s, ship)) {
      if (!ship.at || !PORT[ship.at].workshop) return "Smelting needs a workshop: Ugarit or Alashiya.";
      if (ship.cargo.tin < RULES.recipe.tin || ship.cargo.copper < RULES.recipe.copper)
        return "A batch needs 1 tin and 9 copper. You have " + ship.cargo.tin + " tin and " + ship.cargo.copper + " copper.";
      var need = smeltYield(s) - RULES.recipe.tin - RULES.recipe.copper - free(s, ship);
      return "No room for the new ingots. Free up " + need + (need === 1 ? " space" : " spaces") + " in the hold.";
    }
    ship.cargo.tin -= RULES.recipe.tin; ship.cargo.copper -= RULES.recipe.copper;
    ship.cargo.bronze += smeltYield(s); s.stats.bronzeMade += smeltYield(s);
    return null;
  }
  function repairCost(ship) { return Math.ceil((100 - ship.hull) / RULES.hullPerShekel); }
  function repair(s, ship) {
    if (!ship.at) return "Repairs need a harbor.";
    var c = repairCost(ship);
    if (c === 0) return "The hull is sound.";
    if (s.silver >= c) { s.silver -= c; ship.hull = 100; return null; }
    if (s.silver <= 0) return "Not enough silver.";
    ship.hull = Math.min(100, ship.hull + s.silver * RULES.hullPerShekel); s.silver = 0;
    return null;
  }
  function setCourse(s, ship, dest) {
    if (!ship.at) return "The ship is already at sea.";
    if (dest === ship.at) { ship.to = null; return null; }
    if (s.dark[dest]) return "That harbor has gone dark.";
    ship.to = dest;
    return null;
  }
  function deposit(s, amount) {
    var room = goals(s).vault - s.vault;
    var n = Math.min(amount, s.silver, room);
    if (n <= 0) return "Nothing to lock away.";
    s.silver -= n; s.vault += n;
    return null;
  }
  // Take silver back out of the vault, so a trader who locked away every shekel can keep trading.
  function withdraw(s, amount) {
    var n = Math.min(amount, s.vault);
    if (n <= 0) return "The vault is empty.";
    s.vault -= n; s.silver += n;
    return null;
  }
  // Unload stone, grain and passengers at the Redoubt. Returns what moved.
  function unload(s, ship) {
    if (ship.at !== "home") return null;
    var g = goals(s);
    var st = Math.max(0, Math.min(ship.cargo.timber, g.stone - s.stone));
    var gr = Math.max(0, Math.min(ship.cargo.grain, g.grain - s.grain));
    ship.cargo.timber -= st; s.stone += st;
    ship.cargo.grain -= gr; s.grain += gr;
    var people = ship.passengers.slice();
    people.forEach(function (id) { s.specialists[id] = "home"; });
    ship.passengers = [];
    return { stone: st, grain: gr, people: people };
  }
  function canBuildShip(s) {
    if (s.fleet.length >= RULES.maxShips) return false;
    if (s.fleet.length === 0) return s.silver + s.vault >= RULES.shipCost;
    return s.silver >= RULES.shipCost;
  }
  function buildShip(s) {
    if (!canBuildShip(s)) return "Not enough silver.";
    var c = RULES.shipCost;
    var fromPurse = Math.min(s.silver, c);
    s.silver -= fromPurse; s.vault -= (c - fromPurse);
    s.stats.shipsBuilt++;
    addShip(s, "home");
    return null;
  }
  function isRuined(s) { return s.fleet.length === 0 && s.silver + s.vault < RULES.shipCost; }

  // ---- The turn ----
  function goDark(s, pid, lines) {
    s.dark[pid] = true;
    lines.push("Smoke rises over " + PORT[pid].name + ". The palace has burned, and its harbor is closed forever.");
    s.fleet.forEach(function (sh) {
      if (sh.at === pid) {
        sh.at = null; sh.from = pid; sh.to = "home";
        sh.left = sh.total = travel(s, pid, "home");
        lines.push(sh.name + " slipped out of the burning harbor and is sailing home.");
      } else if (sh.to === pid) {
        if (sh.at) { sh.to = null; lines.push(sh.name + "'s voyage to " + PORT[pid].name + " is canceled."); }
        else {
          sh.to = "home"; sh.left = sh.total = travel(s, sh.from, "home");
          lines.push(sh.name + " turned back toward home: there is nothing left at " + PORT[pid].name + ".");
        }
      }
    });
  }

  function advance(s, rng) {
    rng = rng || Math.random;
    var lines = [], decisions = [];
    s.turn++;

    // The unseen clock.
    var drop = 2 + rand(rng, 3);
    if (rng() < 0.25) { drop += 3 + rand(rng, 4); lines.push(pick(rng, CRISES)); }
    s.stability = Math.max(0, s.stability - drop);
    while (s.darkIndex < RULES.darkAt.length && s.stability <= RULES.darkAt[s.darkIndex]) {
      goDark(s, s.darkOrder[s.darkIndex], lines);
      s.darkIndex++;
    }
    if (has(s, "diplomat") && s.darkIndex < RULES.darkAt.length) {
      var nextId = s.darkOrder[s.darkIndex];
      if (s.stability - RULES.darkAt[s.darkIndex] <= 10 && !s.warned[nextId]) {
        s.warned[nextId] = true;
        lines.push("Sinaranu the diplomat warns: " + PORT[nextId].name + " will fall soon. Get your ships out.");
      }
    }

    var raidChance = Math.min(0.45, 0.06 + (100 - s.stability) * 0.0035);
    s.fleet.forEach(function (sh) {
      if (sh.at && sh.to) { // depart
        sh.from = sh.at; sh.at = null;
        sh.left = sh.total = travel(s, sh.from, sh.to);
      }
      if (sh.at) return;
      var r = rng();
      if (r < raidChance) {
        s.stats.raids++;
        decisions.push({ type: "raid", ship: sh.id });
      } else if (r < raidChance + 0.07) {
        sh.hull = Math.max(10, sh.hull - RULES.stormHull);
        lines.push("A storm battered " + sh.name + ". Hull now " + sh.hull + "%.");
      }
      sh.left--;
      if (sh.left <= 0) {
        sh.at = sh.to; sh.to = null; sh.left = 0;
        if (sh.at === "home") {
          lines.push(sh.name + " is home at the Redoubt. Unload it on the Home tab.");
        } else {
          lines.push(sh.name + " has docked at " + PORT[sh.at].name + ".");
          // Refugees turn up now and then, more often as the world falls apart. Someone you
          // turned away (or the last person offered) won't be back for a while.
          var pool = SPECIALISTS.filter(function (sp) {
            return s.specialists[sp.id] === "unknown" && sp.id !== s.lastOffer && !((s.cooldown[sp.id] || 0) > s.turn);
          });
          if (pool.length) {
            s.sinceOffer++;
            var chance = Math.min(0.6, 0.12 + 0.05 * s.sinceOffer + (100 - s.stability) * 0.002);
            if (rng() < chance) {
              s.sinceOffer = 0;
              var who = pick(rng, pool).id;
              s.lastOffer = who;
              decisions.push({ type: "refugee", ship: sh.id, spec: who, port: sh.at });
            }
          }
        }
      }
    });

    rollNoise(s, rng);
    notePrices(s);
    s.report = { turn: s.turn, lines: lines, decisions: decisions, results: [] };
    return s.report;
  }

  // Options for a Scribe Report decision.
  function options(s, d) {
    var sh = shipById(s, d.ship);
    if (!sh) return [{ key: "ok", label: "Continue", detail: "", ok: true }];
    if (d.type === "raid") {
      var scribe = has(s, "scribe");
      var tribute = scribe ? RULES.tributeScribe : RULES.tribute;
      var esc = Math.round((scribe ? RULES.escapeScribe : RULES.escape) * 100);
      var heavy = sh.cargo.copper + sh.cargo.timber;
      var dumpText = cargoCount(sh) === 0 ? "Show them your empty hold. They let you go."
        : heavy > 0 ? "Throw all copper and stone & timber overboard (" + heavy + (heavy === 1 ? " load" : " loads") + "). Safe escape."
        : "Throw half of every cargo overboard. Safe escape.";
      return [
        { key: "pay", label: "Pay tribute: " + tribute + " shekels", detail: "Safe passage.", ok: s.silver >= tribute },
        { key: "run", label: "Outrun the raiders", ok: true,
          detail: esc + "% chance to escape. If they catch you: hull damage and half your cargo lost." },
        { key: "dump", label: cargoCount(sh) === 0 ? "Show the empty hold" : "Dump cargo", detail: dumpText, ok: true }
      ];
    }
    var room = free(s, sh);
    var need = RULES.passengerSpace - room;
    var list = [{ key: "take", label: "Take them aboard", detail: "Uses " + RULES.passengerSpace + " cargo spaces until you unload at home.", ok: room >= RULES.passengerSpace }];
    if (need > 0) list.push({ key: "room", label: "Throw " + need + (need === 1 ? " load" : " loads") + " of cargo overboard to make room", detail: "Your cheapest goods go over the side.", ok: cargoCount(sh) >= need });
    list.push({ key: "leave", label: "Leave them on the dock", detail: "Someone else may help them. Or no one will.", ok: true });
    return list;
  }

  function loseHalf(sh) {
    GOODS.forEach(function (g) { sh.cargo[g.id] -= Math.ceil(sh.cargo[g.id] / 2); });
  }
  function sinkShip(s, sh) {
    s.fleet = s.fleet.filter(function (x) { return x !== sh; });
    s.stats.shipsLost++;
    sh.passengers.forEach(function (id) { s.specialists[id] = "unknown"; });
  }
  function dumpCheapest(s, sh, n) {
    var order = ["timber", "grain", "copper", "bronze", "tin"];
    for (var i = 0; i < order.length && n > 0; i++) {
      var k = Math.min(n, sh.cargo[order[i]]); sh.cargo[order[i]] -= k; n -= k;
    }
  }

  // Apply a choice. Returns the outcome sentence for the Scribe Report.
  function resolve(s, d, key, rng) {
    rng = rng || Math.random;
    var sh = shipById(s, d.ship);
    var out;
    if (!sh) out = "The ship was lost before word could reach you.";
    else if (d.type === "raid") {
      var scribe = has(s, "scribe");
      if (key === "pay") {
        var t = scribe ? RULES.tributeScribe : RULES.tribute;
        s.silver -= t;
        out = sh.name + " paid " + t + " shekels. The raiders rowed away laughing.";
      } else if (key === "dump") {
        if (cargoCount(sh) === 0) out = "The raiders found nothing worth taking and let " + sh.name + " go.";
        else if (sh.cargo.copper + sh.cargo.timber > 0) {
          sh.cargo.copper = 0; sh.cargo.timber = 0;
          out = sh.name + " threw its heavy cargo overboard and sped away, light and fast.";
        } else { loseHalf(sh); out = sh.name + " threw half its cargo overboard and escaped."; }
      } else {
        if (rng() < (scribe ? RULES.escapeScribe : RULES.escape)) {
          out = sh.name + "'s rowers pulled hard and left the raiders behind!";
        } else {
          sh.hull -= scribe ? RULES.raidHullScribe : RULES.raidHull;
          loseHalf(sh);
          if (sh.hull <= 0) {
            var who = sh.passengers.length ? " The specialists aboard swam for shore and were lost to you." : "";
            sinkShip(s, sh);
            out = "The raiders caught " + sh.name + ", stripped it and set it on fire. It sank." + who;
          } else {
            out = "The raiders caught " + sh.name + " and took half its cargo. Hull now " + sh.hull + "%.";
          }
        }
      }
    } else {
      var sp = SPEC[d.spec];
      if (key === "room") { dumpCheapest(s, sh, RULES.passengerSpace - free(s, sh)); key = "take"; }
      if (key === "take" && free(s, sh) >= RULES.passengerSpace) {
        sh.passengers.push(sp.id); s.specialists[sp.id] = "aboard";
        out = sp.name + " the " + sp.role.toLowerCase() + " is aboard " + sh.name + ". Bring them home to the Redoubt.";
      } else {
        s.cooldown[sp.id] = s.turn + 6;
        out = sp.name + " watched " + sh.name + " sail away without them.";
      }
    }
    s.report.results.push(out);
    return out;
  }

  // null while the game goes on; otherwise { won, reason }.
  function ending(s) {
    if (s.stability <= 0) return { won: redoubtDone(s), reason: "collapse" };
    if (isRuined(s)) return { won: false, reason: "ruined" };
    return null;
  }

  var Rules = {
    RULES: RULES, GOODS: GOODS, PORTS: PORTS, PORT: PORT, SPECIALISTS: SPECIALISTS, SPEC: SPEC, FACTS: FACTS,
    makeRng: makeRng, newGame: newGame, advance: advance, options: options, resolve: resolve, ending: ending,
    buy: buy, sell: sell, smelt: smelt, canSmelt: canSmelt, smeltYield: smeltYield, repair: repair, repairCost: repairCost,
    setCourse: setCourse, deposit: deposit, withdraw: withdraw, unload: unload, buildShip: buildShip, canBuildShip: canBuildShip,
    price: price, canBuyHere: canBuyHere, travel: travel, capacity: capacity, used: used, free: free,
    goals: goals, rescuedCount: rescuedCount, redoubtDone: redoubtDone, has: has, seasonName: seasonName,
    omen: omen, bestBronzePort: bestBronzePort, notePrices: notePrices, shipById: shipById, cargoCount: cargoCount
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  if (typeof Phaser === "undefined" || typeof GHG === "undefined") return;

  // =====================================================================
  // 2. THE SCENE
  // =====================================================================
  var R = Rules;
  var C = { // the spec's palette
    parchment: 0xf4ecd8, parchmentDark: 0xe6d9b8, terracotta: 0xc85a32, aegean: 0x1b365d,
    sea: 0x2a5182, land: 0xd8c79c, landEdge: 0x9c8457, bronze: 0x8c6239, ink: 0x2b2623,
    ash: 0x6b6460, good: 0x3f7a4a
  };
  var CSS = {
    parchment: "#f4ecd8", terracotta: "#c85a32", aegean: "#1b365d", bronze: "#8c6239", ink: "#2b2623",
    muted: "#6b5d4f", light: "#f4ecd8", good: "#3f7a4a"
  };
  var DISPLAY = '"Zilla Slab", Georgia, serif';
  var BODY = GHG.FONT_BODY;

  // Land shapes as [lon, lat] points, simplified from the real coastlines.
  var LAND = [
    // Greece and the Peloponnese
    [[19.4, 41], [19.45, 40.4], [20.0, 39.6], [20.7, 39.0], [21.1, 38.4], [21.6, 38.2], [21.1, 37.8], [21.6, 37.2],
     [21.7, 36.8], [22.1, 36.9], [22.4, 36.45], [22.8, 36.6], [23.0, 36.5], [22.9, 37.2], [22.8, 37.55], [23.2, 37.55],
     [23.4, 37.4], [23.05, 37.9], [23.4, 37.95], [24.0, 37.7], [24.1, 38.2], [23.6, 38.45], [23.2, 38.9], [22.9, 39.3],
     [23.3, 39.4], [22.6, 40.0], [22.9, 40.6], [23.8, 40.2], [24.4, 40.9], [26.0, 40.8], [26.2, 41]],
    // Anatolia, the Levant, Egypt and Libya (one shape running round the bottom-right corner)
    [[26.6, 41], [26.7, 40.4], [26.2, 40.0], [26.8, 39.5], [26.9, 38.9], [26.3, 38.3], [27.2, 37.9], [27.3, 37.0],
     [28.0, 36.8], [28.4, 36.8], [29.0, 36.6], [30.0, 36.2], [30.6, 36.8], [31.5, 36.6], [32.5, 36.1], [33.5, 36.2],
     [34.6, 36.8], [35.6, 36.6], [36.2, 36.6], [35.9, 36.0], [35.75, 35.5], [35.9, 35.0], [35.6, 34.3], [35.1, 33.1],
     [34.9, 32.5], [34.5, 31.5], [34.2, 31.3], [33.0, 31.1], [32.3, 31.3], [31.9, 31.5], [31.0, 31.6], [30.3, 31.4],
     [29.9, 31.2], [29.0, 30.9], [27.3, 31.3], [25.2, 31.6], [23.0, 32.6], [21.0, 32.9], [20.0, 32.0], [19, 30.5],
     [19, 30], [37, 30], [37, 41]],
    // Crete
    [[23.5, 35.3], [23.6, 35.6], [24.2, 35.6], [25.0, 35.4], [25.8, 35.3], [26.3, 35.3], [26.2, 35.0], [25.0, 34.95],
     [24.7, 34.9], [24.0, 35.1]],
    // Cyprus
    [[32.3, 35.1], [32.9, 35.4], [33.6, 35.4], [34.6, 35.7], [34.0, 35.0], [33.9, 34.9], [33.0, 34.6], [32.5, 34.7]],
    // Rhodes
    [[27.7, 36.2], [28.2, 36.47], [28.25, 36.3], [27.8, 35.9], [27.7, 36.0]]
  ];
  var ISLETS = [[25.4, 37.1], [25.1, 37.45], [24.9, 37.05], [25.4, 36.4], [24.4, 37.6], [26.9, 37.7], [26.1, 38.4], [24.4, 36.7]];

  class MediterraneanTrading extends Phaser.Scene {
    create(data) {
      this.gameEntry = data && data.game;
      this.s = null;           // the game state, made once the house is named
      this.tab = "home";
      this.selShip = 0;
      this.flash = "";         // one-line feedback after a click
      this.seen = { home: false, sea: false };
      this.modal = { kind: "intro", page: 1 };
      this.objs = [];
      this.dirty = true;
      this.portrait = null;
      this.input.topOnly = true;

      var self = this;
      this.onResize = function () { self.fitLayout(); };
      window.addEventListener("resize", this.onResize);
      this.events.once("shutdown", function () {
        window.removeEventListener("resize", self.onResize);
        self.removeNameInput();
      });

      // Swipe left for the sea lanes, right for home.
      this.input.on("pointerup", function (p) {
        if (self.modal || !self.s) return;
        var dx = p.upX - p.downX, dy = p.upY - p.downY;
        if (Math.abs(dx) > 110 && Math.abs(dy) < 70) {
          self.setTab(dx < 0 ? "sea" : "home");
        }
      });
      this.fitLayout();
    }

    // Phones held upright get a tall canvas so the text stays big enough to read.
    fitLayout() {
      var portrait = window.innerWidth < 720 && window.innerHeight > window.innerWidth;
      if (portrait === this.portrait) return;
      this.portrait = portrait;
      var w = portrait ? 600 : 960, h = portrait ? 960 : 600;
      if (GHG.setStageSize) GHG.setStageSize(this, w, h);
      else { this.scale.setGameSize(w, h); }
      this.W = w; this.H = h;
      this.dirty = true;
    }

    update() {
      if (this.dirty) { this.dirty = false; this.render(); }
      if (this.nameInput) this.placeNameInput();
    }
    refresh() { this.dirty = true; }

    setTab(t) {
      if (this.tab === t) return;
      this.tab = t; this.flash = "";
      if ((t === "home" || t === "sea") && !this.seen[t]) this.showFirstLook(t);
      this.refresh();
    }

    showFirstLook(t) {
      this.seen[t] = true;
      if (t === "home") {
        this.modal = { kind: "note", title: "Your Redoubt", text:
          "High above the crashing surf sits your family's cliffside estate. Here your silver, stone and timber are safely tucked away from the trouble below, and the specialists you rescue gather to plan your survival.\n\nFill all four parts of the Redoubt before the old world falls: silver in the vault, stone and timber for the walls, grain for the hungry years, and at least 4 specialists.\n\nYou start with " + R.RULES.startSilver + " shekels of silver (the gold box at the top). Spend it on goods, sell them for more, and lock the profit in your vault.\n\nYour ship waits in Ugarit. Tap Sea Lanes at the top to trade and send it sailing." };
      } else {
        this.modal = { kind: "note", title: "The Sea Lanes", text:
          "Salt spray hits your face as your galley pulls away from the docks of Ugarit. Every port whispers about the \"Sea Peoples,\" raiders and refugees nobody can name. Where they came from is still one of history's great puzzles.\n\nEvery season:\n1. Buy and sell in port.\n2. Tap a port on the map to pick where your ship sails next.\n3. Press Advance season.\n\nEvery port pays different prices. Buy where a good is cheap and sell where it's dear. Your scribe writes every price your ships see in the Price Ledger tab." };
      }
    }

    // ---------- drawing helpers ----------
    add_(o) { this.objs.push(o); return o; }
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
    box(x, y, w, h, fill, alpha, stroke) {
      var r = this.add_(this.add.rectangle(x, y, w, h, fill, alpha == null ? 1 : alpha).setOrigin(0));
      if (stroke != null) r.setStrokeStyle(2, stroke);
      return r;
    }
    btn(x, y, w, h, label, onClick, opts) {
      opts = opts || {};
      var enabled = opts.enabled !== false;
      var fill = opts.fill != null ? opts.fill : C.terracotta;
      var r = this.box(x, y, w, h, fill, enabled && !opts.dim ? 1 : 0.35, opts.stroke);
      var t = this.T(x + w / 2, y + h / 2, label, opts.size || this.F.btn, opts.color || CSS.light,
        { bold: true, align: "center", origin: [0.5, 0.5], wrap: w - 12 });
      if (opts.sub) {
        var sub = this.T(x + w / 2, 0, opts.sub, this.F.small - 2, opts.color || CSS.light,
          { align: "center", origin: [0.5, 0], wrap: w - 24 });
        var total = t.height + 2 + sub.height;
        t.y = y + (h - total) / 2 + t.height / 2;
        sub.y = t.y + t.height / 2 + 2;
        sub.setAlpha(enabled ? 0.9 : 0.5);
      }
      if (!enabled) t.setAlpha(0.6);
      if (enabled) {
        var self = this;
        r.setInteractive({ useHandCursor: true });
        r.on("pointerover", function () { r.setAlpha(0.85); });
        r.on("pointerout", function () { r.setAlpha(opts.dim ? 0.35 : 1); });
        r.on("pointerup", function (p) {
          if (Math.abs(p.upX - p.downX) > 40) return; // that was a swipe
          onClick();
          self.refresh();
        });
      }
      return r;
    }
    bar(x, y, w, h, frac, color) {
      this.box(x, y, w, h, C.parchmentDark, 1, C.bronze);
      if (frac > 0) this.box(x + 2, y + 2, Math.max(2, (w - 4) * Math.min(1, frac)), h - 4, color);
    }

    // ---------- main render ----------
    render() {
      this.tweens.killAll();
      this.objs.forEach(function (o) { o.destroy(); });
      this.objs = [];
      var W = this.W, H = this.H, P = this.portrait;
      this.F = P ? { title: 34, big: 28, body: 24, small: 21, btn: 23 } : { title: 30, big: 25, body: 21, small: 18, btn: 20 };
      this.box(0, 0, W, H, C.parchment);

      if (this.s) {
        this.drawHeader();
        if (this.tab === "home") this.drawHome(); else if (this.tab === "sea") this.drawSea(); else this.drawLedger();
        this.drawFooter();
      } else {
        this.drawTitleBackdrop();
      }
      if (this.modal) {
        var first = this.objs.length;
        this.drawModal();
        // the modal sits above everything on the page, including map banners and toasts
        for (var i = first; i < this.objs.length; i++) this.objs[i].setDepth(10 + this.objs[i].depth);
      }
    }

    drawTitleBackdrop() {
      var W = this.W, H = this.H;
      this.box(0, 0, W, H, C.aegean);
      var g = this.add_(this.add.graphics());
      g.fillStyle(0xffffff, 0.06);
      for (var i = 0; i < 9; i++) g.fillRect(0, 60 + i * (H / 9), W, 3);
    }

    drawHeader() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this;
      this.box(0, 0, W, P ? 112 : 104, C.aegean);
      this.T(20, P ? 12 : 10, "House of " + s.house, F.big, CSS.light, { display: true, bold: true });
      if (!P) this.T(W - 20, 12, R.seasonName(s.turn), F.small + 1, CSS.light, { origin: [1, 0] });
      // Your silver, big and gold, on every screen.
      var silverText = this.T(0, 0, s.silver + " shekels of silver", P ? F.small + 1 : F.body, CSS.ink, { bold: true });
      var pw = silverText.width + 58, ph = P ? 42 : 40;
      var px = W - 16 - pw, py = P ? 10 : 58;
      this.box(px, py, pw, ph, 0xf2c879, 1, C.ink);
      this.add_(this.add.circle(px + 22, py + ph / 2, 11, 0xd6d6d6).setStrokeStyle(2, 0x7d7d7d));
      this.add_(this.add.circle(px + 22, py + ph / 2, 5, 0xbdbdbd));
      silverText.setPosition(px + 42, py + ph / 2).setOrigin(0, 0.5).setDepth(1);
      // tabs
      var ty = P ? 62 : 56, th = P ? 50 : 48;
      var idle = this.idleShips().length;
      var tabs = [["home", "Home"], ["sea", idle && this.tab !== "sea" ? "Sea Lanes \u25B6" : "Sea Lanes"], ["ledger", "Price Ledger"]];
      var tw = P ? (W - 40) / 3 : 170;
      tabs.forEach(function (t, i) {
        var x = 20 + i * (tw + (P ? 0 : 8));
        var on = self.tab === t[0];
        var nudge = t[0] === "sea" && idle && !on;
        var r = self.box(x, ty, tw, th - 4, on ? C.parchment : nudge ? C.terracotta : C.aegean, 1, on ? null : nudge ? 0xf2c879 : 0x5d7aa3);
        if (nudge) self.tweens.add({ targets: r, alpha: 0.7, duration: 700, yoyo: true, repeat: -1 });
        self.T(x + tw / 2, ty + (th - 4) / 2, t[1], F.btn, on ? CSS.ink : CSS.light, { bold: true, origin: [0.5, 0.5] });
        r.setInteractive({ useHandCursor: true });
        r.on("pointerup", function () { self.setTab(t[0]); });
      });
    }

    drawFooter() {
      var s = this.s, W = this.W, H = this.H, F = this.F, P = this.portrait, self = this;
      var fh = P ? 84 : 66, y = H - fh;
      this.box(0, y, W, fh, C.parchmentDark);
      this.box(0, y, W, 2, C.bronze);
      var docked = s.fleet.filter(function (sh) { return sh.at && !sh.to; });
      var hint = docked.length
        ? docked.map(function (sh) { return sh.name; }).join(" and ") + (docked.length > 1 ? " have" : " has") + " no course set."
        : "Your orders are ready.";
      var bw = P ? 250 : 260;
      if (P) {
        this.T(20, y + 10, R.seasonName(s.turn), F.small, CSS.ink, { bold: true });
        var short = docked.length > 1 ? "Both ships need a course." : docked.length ? docked[0].name + " needs a course." : "Orders ready.";
        this.T(20, y + 40, short, F.small - 3, CSS.muted, { wrap: W - bw - 50 });
      } else {
        this.T(20, y + fh / 2, hint, F.small, CSS.muted, { origin: [0, 0.5], wrap: W - bw - 50 });
      }
      // Feedback from the last tap (why something can't be done, where a ship is going)
      // sits in a strip just above the footer, so long messages always fit.
      if (this.flash) {
        var msg = this.T(28, 0, this.flash, F.small, CSS.light, { bold: true, wrap: W - 56 });
        var th = msg.height + 18;
        var ty = y - th - 6;
        var strip = this.box(12, ty, W - 24, th, C.ink, 0.94);
        msg.y = ty + 9;
        msg.setDepth(1); strip.setDepth(0.5);
        strip.setInteractive({ useHandCursor: true });
        strip.on("pointerup", function () { self.flash = ""; self.refresh(); });
      }
      this.btn(W - bw - 16, y + 10, bw, fh - 20, "Advance season  ▶", function () { self.doAdvance(); }, { fill: C.aegean });
    }

    doAdvance(force) {
      var s = this.s;
      this.flash = "";
      if (!force && this.idleShips().length) { this.modal = { kind: "idle" }; return; }
      R.advance(s);
      this.tab = "home";
      this.modal = { kind: "report", step: "lines" };
    }

    // ---------- HOME ----------
    drawHome() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this;
      var g = R.goals(s);
      var top = P ? 126 : 116;
      var colW = P ? W - 40 : 440;
      var x = 20, y = top;

      var idle = this.idleShips();
      if (idle.length) {
        var who = idle.length > 1 ? "Your ships need orders" : idle[0].name + " needs orders";
        this.btn(x, y - 4, colW, P ? 50 : 42, who + ": go to the Sea Lanes \u25B6", function () { self.goPickPort(idle[0]); },
          { fill: C.aegean, size: F.small });
      } else {
        this.T(x, y, R.omen(s), F.small, CSS.muted, { wrap: colW, display: false });
      }
      y += P ? 54 : 50;
      this.T(x, y, "THE REDOUBT", F.small, CSS.bronze, { bold: true });
      y += P ? 30 : 28;
      var rows = [
        ["Silver in the vault", s.vault, g.vault, 0xb8b8b8],
        ["Stone & timber", s.stone, g.stone, C.bronze],
        ["Grain", s.grain, g.grain, 0xc9a23c],
        ["Specialists at home", R.rescuedCount(s), g.specialists, C.terracotta]
      ];
      var rowH = P ? 56 : 52;
      rows.forEach(function (r) {
        var done = r[1] >= r[2];
        self.T(x, y, r[0], F.body, CSS.ink, { bold: true });
        self.T(x + colW, y, (done ? "✓ " : "") + r[1] + " / " + r[2], F.body, done ? CSS.good : CSS.ink, { origin: [1, 0], bold: done });
        self.bar(x, y + (P ? 32 : 28), colW, P ? 20 : 18, r[1] / r[2], r[3]);
        y += rowH;
      });

      // actions: at most two rows on wide screens, three on phones, so nothing slides under the footer
      y += 6;
      var bh = P ? 58 : 48, gap = 10;
      var bw2 = (colW - gap) / 2;
      var room = g.vault - s.vault;
      var actions = [];
      if (R.redoubtDone(s)) {
        actions.push({ label: "Seal the gates and wait out the dark", ok: true, fill: C.good, wide: true, fn: function () {
          self.modal = { kind: "end", won: true, sealed: true };
        } });
      }
      var step = R.RULES.vaultStep;
      if (room > 0) {
        actions.push({ label: "Lock " + step + " shekels in the vault", ok: s.silver > 0, fill: C.terracotta, fn: function () {
          var err = R.deposit(s, step);
          self.say(err);
          if (!err && s.silver < R.RULES.lowPurse && s.fleet.length) {
            self.flash = "Careful: your purse is almost empty, and your ships need silver to buy goods. Tap \u201cTake " + step + " shekels out\u201d to get some back.";
          }
        } });
      }
      if (s.vault > 0 && !R.redoubtDone(s)) {
        actions.push({ label: "Take " + step + " shekels out", ok: true, fill: C.parchmentDark, color: CSS.ink, fn: function () {
          var err = R.withdraw(s, step);
          self.say(err);
          if (!err) self.flash = "You took silver out of the vault. You have " + s.silver + " shekels to trade with now.";
        } });
      }
      var atHome = s.fleet.filter(function (sh) { return sh.at === "home"; });
      var toUnload = atHome.filter(function (sh) { return sh.cargo.timber + sh.cargo.grain + sh.passengers.length > 0; });
      if (toUnload.length) {
        actions.push({ label: toUnload.length > 1 ? "Unload both ships" : "Unload " + toUnload[0].name, ok: true, fn: function () {
          var st = 0, gr = 0, people = [];
          toUnload.forEach(function (sh) {
            var u = R.unload(s, sh); st += u.stone; gr += u.grain; people = people.concat(u.people);
          });
          var bits = [];
          if (st) bits.push(st + " stone & timber");
          if (gr) bits.push(gr + " grain");
          people.forEach(function (id) { bits.push(R.SPEC[id].name + " the " + R.SPEC[id].role.toLowerCase()); });
          self.flash = bits.length ? "Unloaded " + (bits.length > 1 ? bits.slice(0, -1).join(", ") + " and " + bits[bits.length - 1] : bits[0]) + "." : "The Redoubt doesn't need any more of that. It stays in the hold.";
        } });
      }
      if (s.fleet.length < R.RULES.maxShips) {
        actions.push({ label: (s.fleet.length ? "Build a second galley" : "Build a new galley") + ": " + R.RULES.shipCost + " shekels",
          ok: R.canBuildShip(s), fn: function () { self.say(R.buildShip(s)); self.selShip = s.fleet[s.fleet.length - 1].id; } });
      }
      if (P && s.report) {
        actions.push({ label: "Read the last Scribe Report", ok: true, fill: C.parchmentDark, color: CSS.ink, fn: function () {
          self.modal = { kind: "report", step: "review" };
        } });
      }
      var col = 0;
      actions.forEach(function (a) {
        if (a.wide && col === 1) { y += bh + gap; col = 0; }
        var w = a.wide ? colW : bw2;
        self.btn(x + col * (bw2 + gap), y, w, bh, a.label, a.fn,
          { enabled: a.ok, size: F.small, fill: a.fill != null ? a.fill : C.bronze, color: a.color, stroke: a.color ? C.bronze : null });
        if (a.wide || col === 1) { y += bh + gap; col = 0; } else col = 1;
      });
      if (col === 1) y += bh + gap;

      // specialists
      var sw = P ? W - 40 : W - 510;
      var sx = P ? 20 : 490, sy = P ? y + 4 : top;
      this.T(sx, sy, "SPECIALISTS (rescue " + g.specialists + " of 6)", F.small, CSS.bronze, { bold: true });
      sy += P ? 30 : 28;
      if (P) {
        // two columns on phones
        var cw = (sw - 12) / 2, ch = 62;
        R.SPECIALISTS.forEach(function (sp, i) {
          var st = s.specialists[sp.id];
          var cx = sx + (i % 2) * (cw + 12), cy = sy + Math.floor(i / 2) * ch;
          var dot = st === "home" ? C.good : st === "aboard" ? C.aegean : C.parchmentDark;
          self.add_(self.add.circle(cx + 11, cy + 13, 10, dot).setStrokeStyle(2, C.bronze));
          self.T(cx + 28, cy, sp.role, F.small, st === "unknown" ? CSS.muted : CSS.ink, { bold: st !== "unknown" });
          var boat = st === "aboard" && self.shipCarrying(sp.id);
          var sub = st === "home" ? sp.name + ", at home" : st === "aboard" ? sp.name + ", on " + (boat ? boat.name : "your ship") : "Not found yet";
          self.T(cx + 28, cy + 26, sub, F.small - 4, CSS.muted, { wrap: cw - 30 });
        });
      } else {
        var srow = 56;
        R.SPECIALISTS.forEach(function (sp) {
          var st = s.specialists[sp.id];
          var dot = st === "home" ? C.good : st === "aboard" ? C.aegean : C.parchmentDark;
          self.add_(self.add.circle(sx + 11, sy + 13, 10, dot).setStrokeStyle(2, C.bronze));
          var boat = st === "aboard" && self.shipCarrying(sp.id);
          var title = st === "unknown" ? sp.role : sp.role + ": " + sp.name + (st === "aboard" ? " (on " + (boat ? boat.name : "your ship") + ")" : "");
          self.T(sx + 30, sy, title, F.small + 1, st === "unknown" ? CSS.muted : CSS.ink, { bold: st !== "unknown" });
          self.T(sx + 30, sy + 24, sp.perk, F.small - 2, CSS.muted, { wrap: sw - 34 });
          sy += srow;
        });
        if (s.report) {
          this.btn(sx, sy + 4, 260, 42, "Read the last Scribe Report", function () {
            self.modal = { kind: "report", step: "review" };
          }, { fill: C.parchmentDark, color: CSS.ink, stroke: C.bronze, size: F.small });
        }
      }
    }

    say(err) { this.flash = err || ""; }

    // Ships sitting in a harbor with no port picked for next season.
    idleShips() { return this.s.fleet.filter(function (sh) { return sh.at && !sh.to; }); }
    shipCarrying(specId) {
      return this.s.fleet.filter(function (sh) { return sh.passengers.indexOf(specId) >= 0; })[0];
    }
    goPickPort(ship) {
      if (ship) this.selShip = ship.id;
      this.flash = "";
      this.modal = null;
      this.tab = "sea";
      if (!this.seen.sea) this.showFirstLook("sea");
    }

    // ---------- PRICE LEDGER ----------
    drawLedger() {
      var s = this.s, W = this.W, H = this.H, F = this.F, P = this.portrait, self = this;
      var x = 20, y = P ? 124 : 116, w = W - 40;
      var intro = this.T(x, y, "Your scribe writes down the prices every time one of your ships is in a port. Buy where a price is low and sell where it is high.",
        F.small, CSS.ink, { wrap: w });
      y += intro.height + 10;
      // legend
      var lg = P ? 34 : 30;
      this.box(x, y, 26, lg - 8, 0xcfe0f2, 1, C.aegean);
      var l1 = this.T(x + 34, y + (lg - 8) / 2, "cheapest place to buy", F.small - 3, CSS.ink, { origin: [0, 0.5] });
      this.box(l1.x + l1.width + 18, y, 26, lg - 8, 0xcfe8cf, 1, C.good);
      this.T(l1.x + l1.width + 52, y + (lg - 8) / 2, "best place to sell", F.small - 3, CSS.ink, { origin: [0, 0.5] });
      y += lg;

      var portCol = P ? 150 : 190;
      var cw = (w - portCol) / R.GOODS.length;
      var short = { copper: "Copper", tin: "Tin", bronze: "Bronze", timber: P ? "Stone &\ntimber" : "Stone & timber", grain: "Grain" };
      var hh = P ? 52 : 34;
      this.box(x, y, w, hh, C.aegean);
      this.T(x + 10, y + hh / 2, "Port", F.small - 1, CSS.light, { bold: true, origin: [0, 0.5] });
      R.GOODS.forEach(function (gd, i) {
        self.T(x + portCol + cw * i + cw / 2, y + hh / 2, short[gd.id], F.small - 2, CSS.light, { bold: true, origin: [0.5, 0.5], align: "center" });
      });
      y += hh;

      // best buy (among ports that sell it) and best sell, from what the scribe has seen
      var best = {};
      R.GOODS.forEach(function (gd) {
        var lo = null, hi = null;
        R.PORTS.forEach(function (p) {
          var row = s.ledger[p.id];
          if (!row || s.dark[p.id]) return;
          var v = row.price[gd.id];
          if (R.canBuyHere(p.id, gd.id) && (lo === null || v < s.ledger[lo].price[gd.id])) lo = p.id;
          if (hi === null || v > s.ledger[hi].price[gd.id]) hi = p.id;
        });
        best[gd.id] = { lo: lo, hi: hi };
      });

      var rh = P ? 64 : 46;
      var here = s.fleet.filter(function (sh) { return sh.at; }).map(function (sh) { return sh.at; });
      R.PORTS.forEach(function (p, ri) {
        if (!p.price) return;
        var row = s.ledger[p.id], dark = s.dark[p.id];
        self.box(x, y, w, rh, ri % 2 ? C.parchment : C.parchmentDark, 0.7);
        self.T(x + 10, y + 6, p.name + (here.indexOf(p.id) >= 0 ? " \u2693" : ""), F.small, dark ? CSS.muted : CSS.ink, { bold: true });
        var note = dark ? "gone dark" : row ? (row.turn === s.turn ? "prices today" : "seen " + R.seasonName(row.turn).replace(" BC", "")) : "not visited yet";
        self.T(x + 10, y + rh - 8, note, F.small - 5, CSS.muted, { origin: [0, 1] });
        R.GOODS.forEach(function (gd, i) {
          var cx = x + portCol + cw * i;
          if (!row) { self.T(cx + cw / 2, y + rh / 2, "?", F.small, CSS.muted, { origin: [0.5, 0.5] }); return; }
          var isLo = !dark && best[gd.id].lo === p.id, isHi = !dark && best[gd.id].hi === p.id && !isLo;
          if (isLo) self.box(cx + 4, y + 5, cw - 8, rh - 10, 0xcfe0f2, 1, C.aegean);
          if (isHi) self.box(cx + 4, y + 5, cw - 8, rh - 10, 0xcfe8cf, 1, C.good);
          var buyable = R.canBuyHere(p.id, gd.id);
          self.T(cx + cw / 2, y + rh / 2 - (P ? 8 : 6), String(row.price[gd.id]), F.small + 1, dark ? CSS.muted : CSS.ink, { bold: true, origin: [0.5, 0.5] });
          self.T(cx + cw / 2, y + rh / 2 + (P ? 14 : 11), buyable ? "buy or sell" : "sell only", F.small - 7, CSS.muted, { origin: [0.5, 0.5] });
        });
        y += rh;
      });
      this.T(x, y + 8, "\u2693 = one of your ships is there now. A \"?\" means no ship of yours has docked there yet.", F.small - 3, CSS.muted, { wrap: w });
    }

    // ---------- SEA ----------
    mapArea() {
      var P = this.portrait, W = this.W;
      // on phones the map gives up some height when there are two ship buttons to show
      return P ? { x: 8, y: 116, w: W - 16, h: this.s && this.s.fleet.length > 1 ? 292 : 344 } : { x: 12, y: 110, w: 568, h: 420 };
    }
    proj(lon, lat) {
      var m = this.mapGeo;
      return { x: m.ox + (lon - 19) * 0.82 * m.sc, y: m.oy + (41 - lat) * m.sc };
    }

    drawSea() {
      var s = this.s, self = this;
      if (!R.shipById(s, this.selShip) && s.fleet.length) this.selShip = s.fleet[0].id;
      var ship = R.shipById(s, this.selShip);
      this.drawMap(ship);
      this.drawShipPanel(ship);
    }

    drawMap(ship) {
      var s = this.s, F = this.F, self = this;
      var A = this.mapArea();
      var sc = Math.min(A.w / (18 * 0.82), A.h / 11);
      var mw = 18 * 0.82 * sc, mh = 11 * sc;
      this.mapGeo = { sc: sc, ox: A.x + (A.w - mw) / 2, oy: A.y + (A.h - mh) / 2, w: mw, h: mh };
      var M = this.mapGeo;
      this.box(M.ox, M.oy, mw, mh, C.sea);
      var g = this.add_(this.add.graphics());
      LAND.forEach(function (poly) {
        var pts = poly.map(function (p) { return self.proj(p[0], p[1]); });
        g.fillStyle(C.land, 1); g.fillPoints(pts, true);
        g.lineStyle(2, C.landEdge, 1); g.strokePoints(pts, true);
      });
      g.fillStyle(C.land, 1);
      ISLETS.forEach(function (p) { var q = self.proj(p[0], p[1]); g.fillCircle(q.x, q.y, 4); });
      this.box(M.ox, M.oy, mw, mh, 0, 0, C.bronze);

      // planned and active routes
      s.fleet.forEach(function (sh) {
        if (!sh.to) return;
        var a = PORT[sh.at || sh.from], b = PORT[sh.to];
        self.dashed(g, self.proj(a.lon, a.lat), self.proj(b.lon, b.lat), sh.id === self.selShip ? 0xf2c879 : 0xd9d0bd);
      });

      var best = R.has(s, "diplomat") ? R.bestBronzePort(s) : null;
      var warn = R.has(s, "diplomat") && s.darkIndex < s.darkOrder.length ? s.darkOrder[s.darkIndex] : null;
      if (warn && !s.warned[warn]) warn = null;

      PORTS.forEach(function (p) {
        var q = self.proj(p.lon, p.lat);
        var dark = s.dark[p.id];
        var isHere = ship && ship.at === p.id;
        var isDest = ship && ship.to === p.id;
        if (dark) {
          self.add_(self.add.circle(q.x, q.y, 10, C.ash).setStrokeStyle(2, 0x3b3735));
          for (var k = 0; k < 3; k++) {
            var puff = self.add_(self.add.circle(q.x + (k - 1) * 5, q.y - 8, 6, 0x8f8a86, 0.7));
            self.tweens.add({ targets: puff, y: q.y - 46, alpha: 0, scale: 2.2, duration: 2600, delay: k * 850, repeat: -1 });
          }
        } else {
          if (p.id === warn) self.add_(self.add.circle(q.x, q.y, 22, 0, 0).setStrokeStyle(3, C.terracotta));
          if (isDest) self.add_(self.add.circle(q.x, q.y, 19, 0, 0).setStrokeStyle(3, 0xf2c879));
          if (p.home) {
            self.add_(self.add.rectangle(q.x, q.y, 22, 22, C.terracotta).setStrokeStyle(3, C.parchment));
          } else {
            self.add_(self.add.circle(q.x, q.y, 11, p.workshop ? C.bronze : C.aegean).setStrokeStyle(3, C.parchment));
          }
        }
        var name = p.name + (dark ? " (dark)" : "") + (p.id === best ? " ★" : "");
        var ly = p.label === "above" ? q.y - 20 : q.y + 18;
        var t = self.T(q.x, ly, name, F.small, dark ? "#c9c2bb" : CSS.ink, { bold: true, origin: [0.5, p.label === "above" ? 1 : 0] });
        t.setStroke(dark ? "#3b3735" : "#f4ecd8", 5);
        if (t.x + t.width / 2 > M.ox + mw - 4) t.x = M.ox + mw - 4 - t.width / 2;
        if (t.x - t.width / 2 < M.ox + 4) t.x = M.ox + 4 + t.width / 2;
        // tap target: tap a port to set the selected ship's course
        var hit = self.add_(self.add.circle(q.x, q.y, 30, 0xffffff, 0.001).setInteractive({ useHandCursor: true }));
        hit.on("pointerup", function () { self.tapPort(p.id); });
      });

      // a banner on the map that says what to do next
      var banner = null, bannerFill = C.terracotta;
      if (ship && ship.at && !ship.to) banner = this.portrait ? "Tap a port for " + ship.name + " to sail" : "Tap a port to choose where " + ship.name + " sails next";
      else if (ship && ship.at && ship.to) {
        var tt = R.travel(s, ship.at, ship.to);
        banner = ship.name + " \u2192 " + PORT[ship.to].name + " (" + tt + " season" + (tt > 1 ? "s" : "") + "). Ready to sail!";
        bannerFill = C.good;
      } else if (ship) {
        banner = ship.name + " is at sea, " + ship.left + " season" + (ship.left > 1 ? "s" : "") + " from " + PORT[ship.to].name + ".";
        bannerFill = C.aegean;
      }
      if (banner) {
        var bt = this.T(M.ox + mw / 2, M.oy + 10, banner, F.small, CSS.light, { bold: true, origin: [0.5, 0], align: "center", wrap: mw - 40 });
        var bb = this.box(M.ox + 8, M.oy + 4, mw - 16, bt.height + 12, bannerFill, 0.95);
        bt.setDepth(2); bb.setDepth(1.9);
      }
      if (ship && ship.at && !ship.to) {
        PORTS.forEach(function (p) {
          if (p.id === ship.at || s.dark[p.id]) return;
          var q = self.proj(p.lon, p.lat);
          var ring = self.add_(self.add.circle(q.x, q.y, 14, 0, 0).setStrokeStyle(3, 0xf2c879));
          self.tweens.add({ targets: ring, scale: 1.9, alpha: 0, duration: 1300, repeat: -1 });
        });
      }

      // ships
      s.fleet.forEach(function (sh, i) {
        var pos;
        if (sh.at) {
          var p = PORT[sh.at]; pos = self.proj(p.lon, p.lat);
          var below = p.label === "above";
          pos = { x: pos.x + 20 + i * 8, y: pos.y + (below ? 16 + i * 12 : -14 - i * 12) };
        } else {
          var a = PORT[sh.from], b = PORT[sh.to], f = (sh.total - sh.left) / sh.total;
          f = Math.max(0.25, Math.min(0.8, f));
          var pa = self.proj(a.lon, a.lat), pb = self.proj(b.lon, b.lat);
          pos = { x: pa.x + (pb.x - pa.x) * f, y: pa.y + (pb.y - pa.y) * f };
        }
        var sel = sh.id === self.selShip;
        if (sel) self.add_(self.add.circle(pos.x, pos.y - 6, 24, 0xf2c879, 0.6).setStrokeStyle(3, C.ink));
        self.drawShipIcon(pos.x, pos.y, sel);
        if (s.fleet.length > 1) {
          var tag = self.T(pos.x, pos.y + 10, sh.name, F.small - 5, sel ? CSS.ink : CSS.light, { bold: true, origin: [0.5, 0] });
          var tb = self.box(tag.x - tag.width / 2 - 4, tag.y - 1, tag.width + 8, tag.height + 2, sel ? 0xf2c879 : C.ink, 0.9);
          tag.setDepth(1.2); tb.setDepth(1.1);
        }
        var hit = self.add_(self.add.circle(pos.x, pos.y - 6, 24, 0xffffff, 0.001).setInteractive({ useHandCursor: true }));
        hit.setDepth(1.3);
        hit.on("pointerup", function () { self.selShip = sh.id; self.flash = ""; self.refresh(); });
      });
    }

    dashed(g, a, b, color) {
      g.lineStyle(3, color, 0.95);
      var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy), n = Math.floor(len / 14);
      for (var i = 0; i < n; i += 2) {
        var f1 = i / n, f2 = Math.min(1, (i + 1) / n);
        g.lineBetween(a.x + dx * f1, a.y + dy * f1, a.x + dx * f2, a.y + dy * f2);
      }
    }

    drawShipIcon(x, y, selected) {
      var g = this.add_(this.add.graphics());
      var hull = selected ? 0xf2c879 : 0xffffff;
      g.fillStyle(C.ink, 1);
      g.fillTriangle(x - 2, y - 4, x - 2, y - 22, x + 12, y - 6);
      g.fillStyle(hull, 1);
      g.fillPoints([{ x: x - 16, y: y - 4 }, { x: x + 16, y: y - 4 }, { x: x + 10, y: y + 5 }, { x: x - 10, y: y + 5 }], true);
      g.lineStyle(2, C.ink, 1);
      g.strokePoints([{ x: x - 16, y: y - 4 }, { x: x + 16, y: y - 4 }, { x: x + 10, y: y + 5 }, { x: x - 10, y: y + 5 }], true);
    }

    tapPort(pid) {
      var s = this.s;
      var ship = R.shipById(s, this.selShip);
      var p = PORT[pid];
      if (!ship) { this.flash = "You have no galley. Build one on the Home tab."; return this.refresh(); }
      if (!ship.at) { this.flash = ship.name + " is at sea. Wait until it docks."; return this.refresh(); }
      if (s.dark[pid]) { this.flash = p.name + " has gone dark. No ships go there now."; return this.refresh(); }
      if (pid === ship.at) {
        this.flash = ship.to ? ship.name + " will stay at " + p.name + "." : p.note;
        R.setCourse(s, ship, pid);
        return this.refresh();
      }
      R.setCourse(s, ship, pid);
      var t = R.travel(s, ship.at, pid);
      this.flash = ship.name + " will sail to " + p.name + ": " + t + (t === 1 ? " season." : " seasons.");
      this.refresh();
    }

    drawShipPanel(ship) {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this;
      var A = this.mapArea();
      var x = P ? 20 : 596, y = P ? A.y + A.h + 8 : 112, w = P ? W - 40 : W - 612;

      if (s.fleet.length > 1) {
        var cw = (w - 8) / 2, chh = P ? 58 : 50;
        s.fleet.forEach(function (sh, i) {
          var on = sh.id === self.selShip;
          var status = !sh.at ? "at sea" : sh.to ? "\u2192 " + PORT[sh.to].name : "needs a port!";
          var cx = x + i * (cw + 8);
          if (on) self.box(cx - 4, y - 4, cw + 8, chh + 8, C.ink);
          self.btn(cx, y, cw, chh, (on ? "\u25B6 " : "") + sh.name, function () { self.selShip = sh.id; self.flash = ""; },
            { fill: on ? 0xf2c879 : C.parchmentDark, color: on ? CSS.ink : CSS.muted, stroke: on ? null : C.bronze, size: F.small, sub: status });
        });
        y += chh + (P ? 10 : 8);
      }
      if (!ship) {
        this.T(x, y, "You have no ships left.", F.big, CSS.terracotta, { bold: true, display: true });
        this.T(x, y + 40, "Build a new galley on the Home tab, if you can afford one.", F.body, CSS.ink, { wrap: w });
        return;
      }
      if (s.fleet.length < 2 && !P) { this.T(x, y, ship.name, F.big, CSS.aegean, { display: true, bold: true }); y += 32; }

      var where = (P && s.fleet.length < 2 ? ship.name + ": " : "") + (ship.at
        ? (ship.at === "home" ? "Docked at your Redoubt" : "Docked at " + PORT[ship.at].name + (PORT[ship.at].sub ? " (" + PORT[ship.at].sub + ")" : ""))
        : "At sea, sailing to " + PORT[ship.to].name + ": " + ship.left + (ship.left === 1 ? " season left" : " seasons left"));
      this.T(x, y, where, F.body, CSS.ink, { bold: true, wrap: w });
      y += P ? 30 : 28;
      this.T(x, y, "Hold " + R.used(ship) + "/" + R.capacity(s) + " · Hull " + ship.hull + "%", F.small, ship.hull < 50 ? CSS.terracotta : CSS.muted, { wrap: w });
      this.T(x + w, y, "Silver: " + s.silver, F.small, CSS.ink, { bold: true, origin: [1, 0] });
      y += P ? 30 : 28;

      var trading = ship.at && ship.at !== "home";
      // market / cargo table
      var colPrice = x + w * 0.45, colHave = x + w * 0.62;
      this.T(x, y, trading ? "GOODS" : "CARGO", F.small - 2, CSS.bronze, { bold: true });
      if (trading) this.T(colPrice, y, "PRICE", F.small - 2, CSS.bronze, { bold: true, origin: [1, 0] });
      this.T(colHave, y, "HAVE", F.small - 2, CSS.bronze, { bold: true, origin: [1, 0] });
      y += P ? 26 : 24;
      var rh = P ? 42 : 36, bw = P ? 92 : 58;
      R.GOODS.forEach(function (gd) {
        var pr = trading ? R.price(s, ship.at, gd.id) : null;
        var buyable = trading && R.canBuyHere(ship.at, gd.id);
        self.box(x, y, w, rh - 4, C.parchmentDark, 0.55);
        self.T(x + 8, y + (rh - 4) / 2, gd.name, F.small, CSS.ink, { origin: [0, 0.5], bold: true });
        if (trading) self.T(colPrice, y + (rh - 4) / 2, pr == null ? "-" : String(pr), F.small, CSS.ink, { origin: [1, 0.5] });
        self.T(colHave, y + (rh - 4) / 2, String(ship.cargo[gd.id]), F.small, CSS.ink, { origin: [1, 0.5], bold: true });
        if (trading) {
          self.btn(x + w - bw * 2 - 6, y + 2, bw, rh - 8, "Sell", function () { self.say(R.sell(s, ship, gd.id, 1)); },
            { dim: ship.cargo[gd.id] === 0, fill: C.bronze, size: F.small - 1 });
          if (buyable) {
            self.btn(x + w - bw, y + 2, bw, rh - 8, "Buy", function () {
              var err = R.buy(s, ship, gd.id, 1);
              self.say(err);
              if (!err && !self.hintedBuy) {
                self.hintedBuy = true;
                self.flash = "Bought 1 " + gd.name.toLowerCase() + " for " + pr + " shekels. Other ports pay different prices: sell where it's worth more. The Price Ledger tab keeps every price your ships have seen.";
              }
            },
              { dim: s.silver < pr || R.free(s, ship) < 1, fill: C.terracotta, size: F.small - 1 });
          } else {
            self.btn(x + w - bw, y + 2, bw, rh - 8, "Not sold", function () { self.say(R.buy(s, ship, gd.id, 1)); },
              { fill: C.parchmentDark, color: CSS.muted, size: F.small - 4 });
          }
        }
        y += rh;
      });

      // workshop and repairs
      y += 4;
      var abw = (w - 10) / 2, abh = P ? 50 : 44;
      if (ship.at) {
        if (PORT[ship.at].workshop) {
          this.btn(x, y, abw, abh, "Smelt: 1 tin + 9 copper = " + R.smeltYield(s) + " bronze", function () { self.say(R.smelt(s, ship)); },
            { fill: C.aegean, size: F.small - 3, dim: !R.canSmelt(s, ship) });
        }
        var rc = R.repairCost(ship);
        this.btn(x + abw + 10, y, abw, abh, rc ? "Repair hull: " + rc + " shekels" : "Hull is sound", function () { self.say(R.repair(s, ship)); },
          { enabled: rc > 0 && s.silver > 0, fill: C.bronze, size: F.small - 2 });
        y += abh + 8;
      }
      if (ship.passengers.length) {
        var names = ship.passengers.map(function (id) { return R.SPEC[id].name + " the " + R.SPEC[id].role.toLowerCase(); });
        this.T(x, y, "Aboard: " + names.join(", "), F.small, CSS.aegean, { bold: true, wrap: w });
      } else if (ship.at === "home") {
        this.T(x, y, "Unload stone, grain and passengers on the Home tab.", F.small, CSS.muted, { wrap: w });
      }
    }

    // ---------- MODALS ----------
    drawModal() {
      var W = this.W, H = this.H, P = this.portrait, m = this.modal;
      var blocker = this.box(0, 0, W, H, 0x000000, 0.45);
      blocker.setInteractive(); // swallow clicks behind the card
      var mw = P ? W - 40 : 760, mh = P ? H - 80 : H - 60;
      var mx = (W - mw) / 2, my = (H - mh) / 2;
      this.box(mx, my, mw, mh, C.parchment, 1, C.bronze);
      this.box(mx + 8, my + 8, mw - 16, mh - 16, 0, 0, 0xc9b58a);
      var card = { x: mx + 32, y: my + 28, w: mw - 64, bottom: my + mh - 24 };
      if (m.kind === "intro") this.drawIntro(card);
      else if (m.kind === "note") this.drawNote(card);
      else if (m.kind === "report") this.drawReport(card);
      else if (m.kind === "end") this.drawEnd(card);
      else if (m.kind === "idle") this.drawIdle(card);
    }

    heading(card, text, sub) {
      var F = this.F;
      var t = this.T(card.x, card.y, text, F.title, CSS.aegean, { display: true, bold: true, wrap: card.w });
      var y = card.y + t.height + 6;
      if (sub) { var st = this.T(card.x, y, sub, F.small, CSS.bronze, { bold: true, wrap: card.w }); y += st.height + 6; }
      this.box(card.x, y + 4, card.w, 2, C.bronze);
      return y + 18;
    }

    drawIntro(card) {
      var F = this.F, self = this, P = this.portrait;
      var bh = P ? 64 : 54;
      if (this.modal.page === 1) {
        var y = this.heading(card, "The Edge of the Bronze Age", "1200 BC · The eastern Mediterranean");
        this.T(card.x, y, "The world is bound together by a fragile thread, and that thread is forged in bronze. Bronze is made from two metals: copper, mined in the sun-baked hills of Cyprus, and rare tin, hauled thousands of miles to ports in the east.\n\nWithout tin, there are no axes, no chariot fittings and no swords. Without bronze, empires starve and armies shatter.",
          F.body, CSS.ink, { wrap: card.w, lineSpacing: 6 });
        this.btn(card.x + card.w - 220, card.bottom - bh, 220, bh, "Next  ▶", function () { self.modal.page = 2; }, { fill: C.aegean });
        this.removeNameInput();
      } else {
        var y2 = this.heading(card, "Your merchant house");
        var t = this.T(card.x, y2, "You lead a young family merchant house at the height of the Mediterranean's wealth. But raiders threaten the coasts, palace storehouses are running dry, and the trade routes are starting to fray.\n\nSecure your island Redoubt before the map burns to ash.",
          F.body, CSS.ink, { wrap: card.w, lineSpacing: 6 });
        var iy = y2 + t.height + 24;
        this.T(card.x, iy, "Name your house:", F.body, CSS.bronze, { bold: true });
        this.nameBox = { x: card.x, y: iy + 36, w: Math.min(card.w, 460), h: P ? 64 : 52 };
        this.T(card.x, this.nameBox.y + this.nameBox.h / 2, "House of", F.big, CSS.ink, { origin: [0, 0.5], display: true, bold: true });
        this.nameBox.x += P ? 130 : 116; this.nameBox.w -= P ? 130 : 116;
        this.box(this.nameBox.x, this.nameBox.y, this.nameBox.w, this.nameBox.h, 0xffffff, 1, C.bronze);
        this.ensureNameInput();
        this.btn(card.x + card.w - 280, card.bottom - bh, 280, bh, "Your ships are waiting  ▶", function () { self.startGame(); }, { fill: C.terracotta });
        this.btn(card.x, card.bottom - bh, 140, bh, "◀ Back", function () { self.modal.page = 1; },
          { fill: C.parchmentDark, color: CSS.ink, stroke: C.bronze });
      }
    }

    // A real text box over the canvas, so phones show their keyboard.
    ensureNameInput() {
      if (this.nameInput) return;
      var parent = this.game.canvas.parentElement;
      if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
      var inp = document.createElement("input");
      inp.type = "text"; inp.maxLength = 18; inp.value = this.lastName || "";
      inp.placeholder = "Ammurapi";
      inp.setAttribute("aria-label", "Name your house");
      inp.autocomplete = "off";
      inp.style.cssText = "position:absolute;z-index:5;border:0;outline:none;background:transparent;color:#2b2623;" +
        "font-family:" + DISPLAY.replace(/"/g, "'") + ";font-weight:700;padding:0 10px;box-sizing:border-box;";
      var self = this;
      inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { self.startGame(); self.refresh(); } });
      parent.appendChild(inp);
      this.nameInput = inp;
      this.placeNameInput();
    }
    placeNameInput() {
      var inp = this.nameInput, b = this.nameBox;
      if (!inp || !b) return;
      var cv = this.game.canvas.getBoundingClientRect(), pr = inp.parentElement.getBoundingClientRect();
      var k = cv.width / this.W;
      inp.style.left = (cv.left - pr.left + b.x * k) + "px";
      inp.style.top = (cv.top - pr.top + b.y * k) + "px";
      inp.style.width = (b.w * k) + "px";
      inp.style.height = (b.h * k) + "px";
      inp.style.fontSize = Math.max(16, this.F.big * k) + "px";
    }
    removeNameInput() {
      if (this.nameInput) {
        this.lastName = this.nameInput.value;
        this.nameInput.remove();
        this.nameInput = null;
      }
    }

    startGame() {
      if (this.s) return;
      var raw = (this.nameInput ? this.nameInput.value : this.lastName || "").trim().replace(/^house of\s+/i, "");
      var name = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "Ammurapi";
      this.removeNameInput();
      this.s = R.newGame(name);
      this.selShip = this.s.fleet[0].id;
      this.tab = "home";
      this.showFirstLook("home");
    }

    drawIdle(card) {
      var F = this.F, self = this, P = this.portrait;
      var idle = this.idleShips();
      var y = this.heading(card, idle.length > 1 ? "Your ships have no orders" : idle[0].name + " has no orders");
      var where = idle.map(function (sh) { return sh.name + " will wait at " + (sh.at === "home" ? "your Redoubt" : PORT[sh.at].name) + "."; }).join("\n");
      this.T(card.x, y, where + "\n\nShips only sail when you pick a port for them on the Sea Lanes map. A ship that waits earns nothing this season, and the world keeps falling apart.",
        F.body, CSS.ink, { wrap: card.w, lineSpacing: 6 });
      var bh = P ? 76 : 62;
      var by = card.bottom - bh * 2 - 12;
      this.btn(card.x, by, card.w, bh, "Pick a port for " + idle[0].name, function () { self.goPickPort(idle[0]); },
        { fill: C.terracotta, sub: "Go to the Sea Lanes map" });
      this.btn(card.x, by + bh + 12, card.w, bh, "Wait in port and advance", function () { self.modal = null; self.doAdvance(true); },
        { fill: C.parchmentDark, color: CSS.ink, stroke: C.bronze, sub: "The season passes anyway" });
    }

    drawNote(card) {
      var F = this.F, self = this, P = this.portrait;
      var y = this.heading(card, this.modal.title);
      this.T(card.x, y, this.modal.text, F.body, CSS.ink, { wrap: card.w, lineSpacing: 6 });
      var bh = P ? 64 : 54;
      this.btn(card.x + card.w - 200, card.bottom - bh, 200, bh, "Got it", function () { self.modal = null; }, { fill: C.aegean });
    }

    drawReport(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, rep = s.report;
      var bh = P ? 60 : 50;
      var y = this.heading(card, "Morning Scribe Report", R.seasonName(rep.turn));
      var lineGap = P ? 10 : 8;
      var bullet = function (text, color) {
        self.T(card.x, y, "•", F.body, CSS.bronze, { bold: true });
        var t = self.T(card.x + 22, y, text, F.body - (P ? 1 : 2), color || CSS.ink, { wrap: card.w - 22 });
        y += t.height + lineGap;
      };

      if (m.step === "lines" || m.step === "review") {
        if (!rep.lines.length) bullet("A quiet season. The ships sailed on and the scribes had little to write.", CSS.muted);
        rep.lines.forEach(function (l) { bullet(l); });
        if (m.step === "review") rep.results.forEach(function (l) { bullet(l, CSS.aegean); });
        bullet(R.omen(s), CSS.muted);
        var pending = rep.decisions.length;
        if (m.step === "lines" && pending) {
          this.T(card.x, card.bottom - bh - 44, pending + (pending > 1 ? " matters need" : " matter needs") + " your decision.", F.body, CSS.terracotta, { bold: true });
          this.btn(card.x + card.w - 240, card.bottom - bh, 240, bh, "Decide  ▶", function () { m.step = "decision"; }, { fill: C.terracotta });
        } else {
          this.btn(card.x + card.w - 260, card.bottom - bh, 260, bh, "Close the ledger", function () { self.closeReport(); }, { fill: C.aegean });
        }
        return;
      }

      var d = rep.decisions[0];
      var sh = R.shipById(s, d.ship);
      if (m.step === "outcome") {
        var t0 = this.T(card.x, y, m.outcome, F.big, CSS.ink, { wrap: card.w, lineSpacing: 6 });
        y += t0.height + 16;
        this.btn(card.x + card.w - 240, card.bottom - bh, 240, bh, "Continue  ▶", function () {
          rep.decisions.shift();
          if (rep.decisions.length) m.step = "decision"; else self.closeReport();
        }, { fill: C.aegean });
        return;
      }

      // a decision
      var title, body;
      if (d.type === "raid") {
        title = "Sea Peoples!";
        body = "Strange ships with bird-headed prows close in on " + (sh ? sh.name : "your galley") + ". Their warriors wear feathered helmets. They want your cargo.";
      } else {
        var sp = R.SPEC[d.spec];
        title = "A refugee on the docks";
        body = "At " + PORT[d.port].name + ", a " + sp.role.toLowerCase() + " named " + sp.name + " has fled a burning town with nothing but their tools. \"" + sp.plea + "\"\n\nIf rescued: " + sp.perk;
      }
      this.T(card.x, y, title, F.big, CSS.terracotta, { bold: true, display: true });
      y += P ? 40 : 34;
      var tb = this.T(card.x, y, body, F.body - (P ? 0 : 1), CSS.ink, { wrap: card.w, lineSpacing: 5 });
      y += tb.height + (P ? 22 : 14);
      var opts = R.options(s, d);
      var ob = P ? 104 : 76;
      ob = Math.min(ob, Math.floor((card.bottom - y) / opts.length) - 10);
      opts.forEach(function (o) {
        self.btn(card.x, y, card.w, ob, o.label, function () {
          m.outcome = R.resolve(s, d, o.key);
          m.step = "outcome";
        }, { enabled: o.ok, fill: d.type === "raid" ? C.terracotta : C.aegean, sub: o.detail });
        y += ob + 10;
      });
    }

    closeReport() {
      this.modal = null;
      var end = R.ending(this.s);
      if (end) this.modal = { kind: "end", won: end.won, reason: end.reason };
    }

    drawEnd(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.heading(card, m.won ? "The House of " + s.house + " endures" : "Swallowed by the Dark Age",
        R.seasonName(s.turn) + (m.sealed ? " · You sealed the gates" : ""));
      var text = m.won
        ? "Like the House of Urtenu in Ugarit, your House of " + s.house + " turned its trade into lasting wealth. You outlived the palaces and retreated to your fortified island estate as the Bronze Age world fell into the dark."
        : m.reason === "ruined"
          ? "Your last galley is gone, and there is not enough silver to build another. The House of " + s.house + " is swept away in the Late Bronze Age collapse, leaving only pottery shards for archaeologists to puzzle over 3,000 years later."
          : "The trade routes have shattered, and the smoke of burning palaces blots out the sun. Without a finished Redoubt, the House of " + s.house + " is swept away in the Late Bronze Age collapse, leaving only pottery shards for archaeologists to puzzle over 3,000 years later.";
      var t = this.T(card.x, y, text, F.body, CSS.ink, { wrap: card.w, lineSpacing: 5 });
      y += t.height + 14;
      var g = R.goals(s);
      var people = R.SPECIALISTS.filter(function (sp) { return R.has(s, sp.id); }).map(function (sp) { return sp.role; });
      var ledger = [
        "Seasons traded: " + s.turn,
        "Silver: " + (s.silver + s.vault) + " shekels (" + s.vault + " in the vault)",
        "Bronze ingots smelted: " + s.stats.bronzeMade,
        "Ships built: " + s.stats.shipsBuilt + " · lost: " + s.stats.shipsLost,
        "Stone & timber: " + s.stone + "/" + g.stone + " · Grain: " + s.grain + "/" + g.grain,
        "Specialists: " + (people.length ? people.join(", ") : "none")
      ];
      this.T(card.x, y, "HISTORICAL LEDGER", F.small, CSS.bronze, { bold: true });
      y += 28;
      var lt = this.T(card.x, y, ledger.join("\n"), F.small, CSS.ink, { wrap: card.w, lineSpacing: 4 });
      y += lt.height + 14;
      if (!this.fact) this.fact = Phaser.Utils.Array.GetRandom(R.FACTS);
      this.T(card.x, y, "From history: " + this.fact, F.small - 1, CSS.muted, { wrap: card.w });
      var bh = P ? 60 : 50;
      var summary = m.won ? "The House of " + s.house + " survived the collapse with " + people.length + " specialists"
        : "The House of " + s.house + " fell after " + s.turn + " seasons";
      this.btn(card.x, card.bottom - bh, P ? (card.w - 12) / 2 : 220, bh, "Play again", function () {
        self.scene.restart({ game: self.gameEntry });
      }, { fill: C.terracotta });
      var bw = P ? (card.w - 12) / 2 : 260;
      this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Back to the journeys", function () {
        GHG.finish(self, { won: m.won, summary: summary });
      }, { fill: C.aegean });
    }
  }

  MediterraneanTrading.rules = Rules; // for tests and curious players in the console
  GHG.registerScene(SLUG, MediterraneanTrading);
})();
