/*
  The Guild's Seal: Craft & Charter
  (games/medieval-guild/scene.js)

  A walled craft town in the 1380s. Rise from Apprentice to Journeyman to Master in a
  guild that fixes every price, rations every material and inspects every piece. Make
  iron work and stained glass, sell at the fixed assize price (or risk the Whispering
  Alley), make a masterpiece and buy your charter. Time only moves when you press
  "Close Shop & Submit Ledger".

  This file has two halves:
    1. The rules (plain JavaScript, no Phaser). They also run in Node for balance tests:
       require("./scene.js") returns them.
    2. The Phaser scene, registered with the hub as "medieval-guild".

  No saving: every game starts fresh (project rule).
*/
(function () {
  "use strict";
  var SLUG = "medieval-guild";

  // =====================================================================
  // 1. RULES
  // =====================================================================

  // Every number a designer might want to tune lives here.
  var RULES = {
    startFlorins: 12,
    startStanding: 40,
    startStore: { iron: 2, charcoal: 2, glass: 1, lead: 1, silver: 0 },
    indenture: 50,            // paid when you take the Journeyman's Oath
    endowment: 150,           // paid to open your own Master Workshop
    oathMastery: 30,
    masterMastery: 80,
    masterStanding: 60,
    benchSlots: { apprentice: 2, journeyman: 3 },
    quota: { apprentice: 2, journeyman: 5 },       // of each material, per week
    duesEvery: 4,
    dues: { apprentice: 5, journeyman: 12 },
    dayWage: { apprentice: 3, journeyman: 6 },     // earned in a week your own bench is empty
    oathGift: { iron: 3, charcoal: 3, glass: 2, lead: 2 },  // your master's parting gift
    leadSurcharge: 2,         // Plumbers' Guild surcharge for apprentices
    dispensation: 8,
    inspectBase: 0.2, inspectPerSuspicion: 0.12, inspectDrive: 0.3, inspectMax: 0.8,
    rushFine: 15, rushStanding: 10,
    bustChance: 0.5, bustFine: 10, bustFinePerSuspicion: 5, bustStanding: 12,
    passStanding: 4,
    saleStanding: 1, saleStandingMax: 2,          // per week
    alleyMarkup: 1.6, alleyWarMarkup: 2.2, alleyDeals: 2, alleyMaterialDeals: 3,
    masterpieceStages: 4, masterpieceMastery: 4,
    lastWeek: 52              // a year; after that you stay a journeyman for life
  };

  var MATERIALS = [
    { id: "iron", name: "Bog iron", short: "Iron", price: 2,
      note: "Dug from marshes and smelted into iron bars." },
    { id: "charcoal", name: "Charcoal", short: "Charcoal", price: 1,
      note: "Burned wood. Makes the forge hot enough to work iron." },
    { id: "glass", name: "Colored glass", short: "Glass", price: 3,
      note: "Sheets from the glasshouses in the forest, made with wood ash (potash)." },
    { id: "lead", name: "Lead cames", short: "Lead", price: 2,
      note: "H-shaped strips of lead that hold the pieces of a window together." },
    { id: "silver", name: "Silver", short: "Silver", price: 8, journeyman: true,
      note: "Only for masterpieces: silver-gilt trim on armor, or silver stain on glass." }
  ];
  var MAT = {};
  MATERIALS.forEach(function (m) { MAT[m.id] = m; });

  var BUYERS = [
    { id: "master", name: "Master Aldric's bench", short: "Master Aldric", demand: 3,
      note: "Your own master buys your apprentice work at the guild's wholesale price." },
    { id: "watch", name: "The Town Watch quartermaster", short: "Town Watch", demand: 2, journeyman: true,
      note: "Buys armor for the men who guard the walls." },
    { id: "parish", name: "The Parish of St. Giles", short: "St. Giles", demand: 1, journeyman: true,
      note: "Buys windows for the parish church." }
  ];
  var BUYER = {};
  BUYERS.forEach(function (b) { BUYER[b.id] = b; });

  // needs: materials for Standard work. rush: the material Rushed work skips one of.
  // fine: the material Fine work needs one more of. price: the fixed assize price.
  var BLUEPRINTS = [
    { id: "buckles", name: "Iron Buckles", trade: "metal", rank: "apprentice", buyer: "master",
      needs: { iron: 1, charcoal: 1 }, rush: "charcoal", fine: "charcoal", price: 7, mastery: 1,
      what: "Buckles for belts and armor straps." },
    { id: "mail", name: "Mail Rings", trade: "metal", rank: "apprentice", buyer: "master",
      needs: { iron: 2, charcoal: 1 }, rush: "iron", fine: "charcoal", price: 11, mastery: 2,
      what: "Riveted iron rings, linked into mail by your master." },
    { id: "quarry", name: "Quarry Panes", trade: "glass", rank: "apprentice", buyer: "master",
      needs: { glass: 1, lead: 1 }, rush: "lead", fine: "lead", price: 11, mastery: 2,
      what: "Plain diamond-shaped panes for houses." },
    { id: "kettle", name: "Kettle Hat", trade: "metal", rank: "journeyman", buyer: "watch",
      needs: { iron: 2, charcoal: 2 }, rush: "iron", fine: "charcoal", price: 18, mastery: 2,
      what: "A wide-brimmed iron helmet for the Town Watch." },
    { id: "brigandine", name: "Brigandine", trade: "metal", rank: "journeyman", buyer: "watch",
      needs: { iron: 3, charcoal: 2 }, rush: "iron", fine: "charcoal", price: 26, mastery: 3,
      what: "A cloth jacket lined with small riveted iron plates." },
    { id: "lancet", name: "Lancet Window", trade: "glass", rank: "journeyman", buyer: "parish",
      needs: { glass: 2, lead: 2 }, rush: "glass", fine: "lead", price: 24, mastery: 3,
      what: "A tall, pointed window of colored glass for a church." }
  ];
  var BP = {};
  BLUEPRINTS.forEach(function (b) { BP[b.id] = b; });

  var MASTERPIECES = [
    { id: "helm", name: "Silver-Gilt Tournament Helm", trade: "metal",
      stage: { iron: 2, charcoal: 2 }, last: { iron: 2, charcoal: 2, silver: 2 },
      what: "A great helm for the jousting lists, trimmed with silver-gilt." },
    { id: "rose", name: "Cathedral Rose Window", trade: "glass",
      stage: { glass: 2, lead: 2 }, last: { glass: 2, lead: 2, silver: 2 },
      what: "A great round window of colored glass, its yellows painted with silver stain." }
  ];
  var MP = {};
  MASTERPIECES.forEach(function (m) { MP[m.id] = m; });

  var METHODS = [
    { id: "standard", name: "Standard", desc: "The guild's rules, exactly." },
    { id: "fine", name: "Fine work", desc: "1 extra material. Double mastery, +1 standing. Same price." },
    { id: "rushed", name: "Rushed", desc: "1 fewer material. No mastery. Wardens fine you if they find it." }
  ];

  // Edicts last 2 weeks. A new one may be posted every 3 weeks from week 3.
  var EDICTS = [
    { id: "embargo", name: "Iron Embargo",
      text: "The Town Watch takes half the iron in every storeroom to forge chain for the town gates. Iron sales are halved." },
    { id: "war", name: "War Price Ceiling",
      text: "The King's war in France needs armor. The Town Watch buys 2 more pieces a week, but the guild keeps the price capped. In the alley, armor sells for much more." },
    { id: "glass", name: "Glass Carts Late",
      text: "Mud on the forest roads has slowed the glass carts. Colored glass costs 2 more florins at the depot." },
    { id: "feast", name: "Feast of Corpus Christi",
      text: "Holy days: the guild forbids work. You have 1 fewer bench while it lasts, but your guild performs its play on a wagon in the street (+3 standing)." },
    { id: "drive", name: "The Wardens' Walk",
      text: "The Wardens are walking the streets with their scales and stamps. Inspections are much more likely." },
    { id: "chapel", name: "The Abbey's New Chapel",
      text: "The abbey is glazing a new chapel. St. Giles and Master Aldric each buy 1 more piece of glasswork a week." }
  ];
  var EDICT = {};
  EDICTS.forEach(function (e) { EDICT[e.id] = e; });

  var FACTS = [
    "The word \"journeyman\" comes from the French journée, a day's work: journeymen were paid by the day. In some places they traveled from town to town to learn from different masters.",
    "A \"masterpiece\" first meant the piece of work a journeyman made to prove to the guild that they were good enough to be a master.",
    "Many guilds banned working by candlelight, because work done at night was more likely to be poor.",
    "Around 1300, glaziers found that painting glass with a silver compound and firing it in a kiln turned it a bright yellow. It is called silver stain.",
    "Guilds looked after their own. They paid for funerals, helped widows and orphans of members and kept a chest of money for brothers who fell sick.",
    "In York, England, each guild performed one scene of the Bible on a wagon every Corpus Christi day. The York Mystery Plays are still performed today.",
    "Armorers in some towns stamped a town mark on armor that passed inspection. Buyers trusted the mark, the way we trust a brand today.",
    "Becoming a master was expensive. In many towns, the fees and the feast you had to throw for the guild cost more than a year's wages."
  ];

  var DECISIONS = [
    { id: "widow", title: "A guild widow",
      text: "Goodwife Matilda's husband was a guild brother. He has died, and she cannot pay for his funeral. The guild asks every member to give.",
      options: [
        { label: "Give 5 florins", ok: function (s) { return s.florins >= 5; }, why: "You need 5 florins.",
          run: function (s) { s.florins -= 5; return gain(s, 6, "You gave 5 florins. The guild remembers kindness"); } },
        { label: "Say you cannot spare it", run: function (s) { return gain(s, -2, "You kept your florins. A few brothers frown"); } }
      ] },
    { id: "chain", title: "The gate chain",
      text: "The Town Watch is short of iron for the great chain across the river gate. They ask the smiths for help.",
      options: [
        { label: "Give 2 iron", ok: function (s) { return s.store.iron >= 2; }, why: "You need 2 iron in your storeroom.",
          run: function (s) { s.store.iron -= 2; return gain(s, 6, "You gave 2 iron. The Watch captain thanks the guild by name"); } },
        { label: "Keep your iron", run: function (s) { return gain(s, -2, "You kept your iron"); } }
      ] },
    { id: "tinker", title: "A tinker at the back door",
      text: "A tinker from outside the town walls offers you 3 iron for 3 florins. That is cheap, and against the guild's rules: only the guild depot may sell to members.",
      options: [
        { label: "Buy the iron (3 florins)", ok: function (s) { return s.florins >= 3; }, why: "You need 3 florins.",
          run: function (s) { s.florins -= 3; s.store.iron += 3; s.suspicion += 1; s.stats.alley++;
            return "You bought 3 iron. Someone saw the tinker leave your door (suspicion +1)."; } },
        { label: "Send the tinker away", run: function (s) { return gain(s, 1, "You sent the tinker away"); } }
      ] },
    { id: "undercut", title: "A secret deal",
      text: "Another craftsman whispers: \"Let's sell below the assize price and steal the other workshops' buyers. We'll split the profit.\" The guild forbids selling below its price.",
      options: [
        { label: "Take the deal (+12 florins)", run: function (s) {
          s.florins += 12; s.stats.earned += 12; s.undercut = true;
          return "You took 12 florins. You hope nobody finds out."; } },
        { label: "Refuse and keep the rule", run: function (s) { return gain(s, 3, "You refused. Fair prices protect every workshop"); } }
      ] },
    { id: "watchduty", title: "Your turn on the night watch",
      text: "Every guild must send members to guard the walls at night. This week it is your turn.",
      options: [
        { label: "Stand watch on the walls", run: function (s) { return gain(s, 4, "You stood watch all night. The guild is proud of you"); } },
        { label: "Pay 4 florins for a substitute", ok: function (s) { return s.florins >= 4; }, why: "You need 4 florins.",
          run: function (s) { s.florins -= 4; return "You paid 4 florins and slept in your own bed."; } }
      ] }
  ];
  var DECISION = {};
  DECISIONS.forEach(function (d) { DECISION[d.id] = d; });

  function rand(rng, n) { return Math.floor(rng() * n); }
  function makeRng(seed) { // small seeded generator, for tests
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v) { return Math.max(0, Math.min(100, v)); }
  function gain(s, n, what) {
    s.standing = clamp(s.standing + n);
    return what + " (standing " + (n >= 0 ? "+" : "") + n + ").";
  }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function matList(needs) {
    var out = [];
    MATERIALS.forEach(function (m) { if (needs[m.id]) out.push(needs[m.id] + " " + m.short.toLowerCase()); });
    return out.join(" + ");
  }

  function newGame(name, rng) {
    var store = {};
    MATERIALS.forEach(function (m) { store[m.id] = RULES.startStore[m.id] || 0; });
    return {
      name: name || "Anvil & Rose", week: 1, rank: "apprentice",
      florins: RULES.startFlorins, mastery: 0, standing: RULES.startStanding,
      store: store, bought: {}, shelf: [], bench: [], dispensation: false,
      sold: {}, alleyDeals: 0, alleyMaterialDeals: 0, saleStanding: 0,
      suspicion: 0, edict: null, edictLeft: 0, missedDues: 0, undercut: false,
      masterpiece: null, mpStages: 0, report: null, rng: rng || Math.random,
      lastDecision: null, vote: null, over: null,
      stats: { earned: 0, made: 0, inspections: 0, passed: 0, fines: 0, alleyFines: 0, alley: 0, smashed: 0 }
    };
  }

  function isJourneyman(s) { return s.rank === "journeyman"; }
  function slots(s) {
    var n = RULES.benchSlots[s.rank];
    if (s.edict === "feast") n -= 1;
    return n;
  }
  function quota(s, id) {
    if (id === "silver") return isJourneyman(s) ? 2 : 0;
    var q = RULES.quota[s.rank];
    if (id === "iron" && s.edict === "embargo") q = Math.floor(q / 2);
    return q;
  }
  function matPrice(s, id) {
    var p = MAT[id].price;
    if (id === "lead" && !isJourneyman(s) && !s.dispensation) p += RULES.leadSurcharge;
    if (id === "glass" && s.edict === "glass") p += 2;
    return p;
  }
  function alleyMatPrice(s, id) { return matPrice(s, id) * 2; }
  function boughtOf(s, id) { return s.bought[id] || 0; }

  function demand(s, buyerId) {
    var b = BUYER[buyerId];
    if (b.journeyman && !isJourneyman(s)) return 0;
    var d = b.demand;
    if (s.edict === "war" && buyerId === "watch") d += 2;
    if (s.edict === "chapel" && (buyerId === "parish" || buyerId === "master")) d += 1;
    return Math.max(0, d - (s.sold[buyerId] || 0));
  }
  function alleyPrice(s, bpId) {
    var bp = BP[bpId];
    var k = s.edict === "war" && bp.buyer === "watch" ? RULES.alleyWarMarkup : RULES.alleyMarkup;
    return Math.round(bp.price * k);
  }
  function alleyLeft(s) { return RULES.alleyDeals - s.alleyDeals; }

  // What a blueprint needs with a given method.
  function needsFor(bpId, method) {
    var bp = BP[bpId], n = {};
    Object.keys(bp.needs).forEach(function (k) { n[k] = bp.needs[k]; });
    if (method === "rushed") n[bp.rush] -= 1;
    if (method === "fine") n[bp.fine] = (n[bp.fine] || 0) + 1;
    return n;
  }
  function mpNeeds(s) {
    var mp = MP[s.masterpiece];
    return s.mpStages + 1 >= RULES.masterpieceStages ? mp.last : mp.stage;
  }
  function mpOnBench(s) { return s.bench.some(function (b) { return b && b.bp === "masterpiece"; }); }
  function missing(s, needs) {
    var out = {};
    var any = false;
    Object.keys(needs).forEach(function (k) {
      var short = needs[k] - s.store[k];
      if (short > 0) { out[k] = short; any = true; }
    });
    return any ? out : null;
  }

  // Can this go on the bench? Returns null if yes, or the reason why not.
  function whyNotCraft(s, bpId, method) {
    if (bpId === "masterpiece") {
      if (!s.masterpiece) return "Choose your masterpiece first.";
      if (s.mpStages >= RULES.masterpieceStages) return "Your masterpiece is finished.";
      if (mpOnBench(s)) return "Your masterpiece is already on the bench. One stage a week.";
      if (method !== "standard") return "A masterpiece is judged by the whole guild: no shortcuts, and it is fine work already. Pick Standard.";
      var mm = missing(s, mpNeeds(s));
      if (mm) return "You need " + matList(mm) + " more in your storeroom. Buy what you need in the Town Square.";
      return null;
    }
    var bp = BP[bpId];
    if (bp.rank === "journeyman" && !isJourneyman(s)) return "Only a Journeyman may make the " + bp.name + ". Take the Journeyman's Oath first.";
    var m = missing(s, needsFor(bpId, method));
    if (m) return "You need " + matList(m) + " more in your storeroom. Buy what you need in the Town Square.";
    return null;
  }
  function freeSlot(s) {
    for (var i = 0; i < slots(s); i++) if (!s.bench[i]) return i;
    return -1;
  }
  // Put work on bench slot i. The materials move from the storeroom onto the bench.
  function setBench(s, i, bpId, method) {
    var why = whyNotCraft(s, bpId, method);
    if (why) return { ok: false, msg: why };
    var needs = bpId === "masterpiece" ? mpNeeds(s) : needsFor(bpId, method);
    Object.keys(needs).forEach(function (k) { s.store[k] -= needs[k]; });
    s.bench[i] = { bp: bpId, method: method, used: needs };
    return { ok: true, msg: (bpId === "masterpiece" ? "Masterpiece stage " + (s.mpStages + 1) : BP[bpId].name) + " set on bench " + (i + 1) + "." };
  }
  function clearBench(s, i) {
    var b = s.bench[i];
    if (!b) return "";
    Object.keys(b.used).forEach(function (k) { s.store[k] += b.used[k]; });
    s.bench[i] = null;
    return "Bench " + (i + 1) + " cleared. The materials went back to your storeroom.";
  }
  function benchCount(s) {
    var n = 0;
    for (var i = 0; i < slots(s); i++) if (s.bench[i]) n++;
    return n;
  }
  // Could the player fill an empty slot with what is in the storeroom right now?
  function canFillMore(s) {
    if (freeSlot(s) < 0) return false;
    if (s.masterpiece && !whyNotCraft(s, "masterpiece", "standard")) return true;
    return BLUEPRINTS.some(function (bp) { return !whyNotCraft(s, bp.id, "standard"); });
  }

  function buy(s, id) {
    var m = MAT[id];
    if (m.journeyman && !isJourneyman(s)) return "Only Journeymen may buy silver, for their masterpiece.";
    if (boughtOf(s, id) >= quota(s, id)) {
      return "You have bought your " + plural(quota(s, id), "load") + " of " + m.short.toLowerCase() + " this week. That is your rank's quota.";
    }
    var p = matPrice(s, id);
    if (s.florins < p) return "You need " + plural(p, "florin") + " to buy " + m.short.toLowerCase() + ". You have " + s.florins + ".";
    s.florins -= p;
    s.store[id] += 1;
    s.bought[id] = boughtOf(s, id) + 1;
    return "Bought 1 " + m.short.toLowerCase() + " for " + plural(p, "florin") + ".";
  }
  function alleyBuy(s, id) {
    var m = MAT[id];
    if (id === "silver") return "Even the alley won't sell silver.";
    if (s.alleyMaterialDeals >= RULES.alleyMaterialDeals) return "The smugglers have nothing more for you this week.";
    var p = alleyMatPrice(s, id);
    if (s.florins < p) return "The alley wants " + p + " florins for 1 " + m.short.toLowerCase() + ". You have " + s.florins + ".";
    s.florins -= p; s.store[id] += 1; s.alleyMaterialDeals++;
    s.suspicion++; s.stats.alley++;
    return "Bought 1 " + m.short.toLowerCase() + " in the alley for " + p + " florins. Suspicion +1.";
  }
  function buyDispensation(s) {
    if (s.dispensation || isJourneyman(s)) return "You don't need a dispensation anymore.";
    if (s.florins < RULES.dispensation) return "The dispensation costs " + RULES.dispensation + " florins. You have " + s.florins + ".";
    s.florins -= RULES.dispensation; s.dispensation = true;
    return "The Plumbers' Guild grants you a dispensation. Lead now costs " + MAT.lead.price + " florins.";
  }

  // Shelf: finished goods. Each item is { bp, rushed, fine }.
  function shelfGroups(s) {
    var groups = [];
    BLUEPRINTS.forEach(function (bp) {
      var items = s.shelf.filter(function (it) { return it.bp === bp.id; });
      if (items.length) groups.push({ bp: bp.id, count: items.length, rushed: items.filter(function (it) { return it.rushed; }).length });
    });
    return groups;
  }
  function takeFromShelf(s, bpId) {
    // sell the rushed ones first: they are the risky ones to keep
    var idx = -1;
    s.shelf.forEach(function (it, i) { if (it.bp === bpId && (idx < 0 || (it.rushed && !s.shelf[idx].rushed))) idx = i; });
    return idx >= 0 ? s.shelf.splice(idx, 1)[0] : null;
  }
  function sell(s, bpId) {
    var bp = BP[bpId], b = BUYER[bp.buyer];
    if (!s.shelf.some(function (it) { return it.bp === bpId; })) return "You have no " + bp.name + " on your shelf.";
    if (demand(s, bp.buyer) <= 0) return b.short + " won't buy any more this week. Try again next week, or try the alley.";
    takeFromShelf(s, bpId);
    s.florins += bp.price; s.stats.earned += bp.price;
    s.sold[bp.buyer] = (s.sold[bp.buyer] || 0) + 1;
    var msg = "Sold 1 \u00D7 " + bp.name + " to " + b.short + " for " + bp.price + " florins, the assize price.";
    if (s.saleStanding < RULES.saleStandingMax) {
      s.saleStanding++; s.standing = clamp(s.standing + RULES.saleStanding);
      msg += " Standing +1.";
    }
    return msg;
  }
  function alleySell(s, bpId) {
    var bp = BP[bpId];
    if (!s.shelf.some(function (it) { return it.bp === bpId; })) return "You have no " + bp.name + " on your shelf.";
    if (alleyLeft(s) <= 0) return "The alley buyers have spent their coin this week.";
    takeFromShelf(s, bpId);
    var p = alleyPrice(s, bpId);
    s.florins += p; s.stats.earned += p;
    s.alleyDeals++; s.suspicion++; s.stats.alley++;
    return "Sold 1 \u00D7 " + bp.name + " in the Whispering Alley for " + p + " florins. Suspicion +1.";
  }

  function oathReady(s) {
    return s.rank === "apprentice" && s.florins >= RULES.indenture && s.mastery >= RULES.oathMastery;
  }
  function takeOath(s) {
    if (!oathReady(s)) return "You need " + RULES.indenture + " florins and " + RULES.oathMastery + " craft mastery.";
    s.florins -= RULES.indenture;
    s.rank = "journeyman";
    Object.keys(RULES.oathGift).forEach(function (k) { s.store[k] += RULES.oathGift[k]; });
    return "You swear the Journeyman's Oath and pay off your indenture. Master Aldric gives you a parting gift of " + matList(RULES.oathGift) + ". You may now sell to the Town Watch and St. Giles, buy 5 of each material, use 3 benches and begin a masterpiece.";
  }
  function chooseMasterpiece(s, id) {
    if (!isJourneyman(s)) return "Only a Journeyman may begin a masterpiece.";
    if (s.mpStages > 0) return "You have already begun your masterpiece.";
    s.masterpiece = id;
    return "You will make a " + MP[id].name + ". It takes " + RULES.masterpieceStages + " weeks of bench work.";
  }
  function masterGoals(s) {
    var j = isJourneyman(s);
    return [
      { id: "florins", name: "Florins", have: s.florins, need: j ? RULES.endowment : RULES.indenture,
        why: j ? "for the charter endowment" : "to pay off your indenture" },
      { id: "mastery", name: "Craft mastery", have: s.mastery, need: j ? RULES.masterMastery : RULES.oathMastery },
      { id: "standing", name: "Guild standing", have: s.standing, need: RULES.masterStanding, later: !j },
      { id: "masterpiece", name: "Masterpiece", have: s.mpStages, need: RULES.masterpieceStages, later: !j }
    ];
  }
  function charterReady(s) {
    return isJourneyman(s) && s.florins >= RULES.endowment && s.mastery >= RULES.masterMastery &&
      s.standing >= RULES.masterStanding && s.mpStages >= RULES.masterpieceStages;
  }
  function presentMasterpiece(s, vote) {
    if (!charterReady(s)) return "Not yet.";
    s.florins -= RULES.endowment;
    s.rank = "master";
    s.vote = vote;
    s.over = { won: true, reason: "master" };
    return "";
  }

  function inspectionChance(s) {
    var c = RULES.inspectBase + RULES.inspectPerSuspicion * s.suspicion;
    if (s.edict === "drive") c += RULES.inspectDrive;
    return Math.min(RULES.inspectMax, c);
  }
  function fine(s, n) {
    var paid = Math.min(s.florins, n);
    s.florins -= paid; s.stats.fines += n;
    if (paid < n) { s.standing = clamp(s.standing - 5); return " You could only pay " + paid + "; the rest costs you 5 more standing."; }
    return "";
  }

  // Close Shop & Submit Ledger: the week happens, and the Clerk writes it up.
  function advance(s) {
    var rng = s.rng, lines = [], warn = [];
    var week = s.week;

    // 1. The bench: each slot turns into a finished piece.
    var made = [], mpWorked = false;
    for (var i = 0; i < s.bench.length; i++) {
      var b = s.bench[i];
      if (!b) continue;
      if (b.bp === "masterpiece") {
        mpWorked = true;
        s.mpStages++;
        s.mastery = clamp(s.mastery + RULES.masterpieceMastery);
        lines.push("Your " + MP[s.masterpiece].name + ": stage " + s.mpStages + " of " + RULES.masterpieceStages + " done (+" + RULES.masterpieceMastery + " mastery).");
        continue;
      }
      var bp = BP[b.bp];
      var item = { bp: b.bp, rushed: b.method === "rushed", fine: b.method === "fine", fresh: true };
      s.shelf.push(item); s.stats.made++;
      var mg = item.rushed ? 0 : item.fine ? bp.mastery * 2 : bp.mastery;
      s.mastery = clamp(s.mastery + mg);
      if (item.fine) s.standing = clamp(s.standing + 1);
      made.push((item.fine ? "fine " : item.rushed ? "rushed " : "") + bp.name + (mg ? " (+" + mg + " mastery" + (item.fine ? ", +1 standing" : "") + ")" : " (no mastery)"));
    }
    s.bench = [];
    if (made.length) lines.push("Made this week: " + made.join(", ") + ". " + (made.length === 1 ? "It is" : "They are") + " on your shelf, ready to sell.");
    else if (!mpWorked) {
      // An idle week isn't wasted: you hire out for day wages (the "journée" in journeyman).
      var wage = RULES.dayWage[s.rank] || 0;
      s.florins += wage; s.stats.earned += wage;
      lines.push("Your own bench sat empty, so you worked for day wages at Master Aldric's forge (+" + wage + " florins).");
    }

    // 2. A Warden may come.
    var inspected = rng() < inspectionChance(s);
    if (inspected) {
      s.stats.inspections++;
      var bad = s.shelf.filter(function (it) { return it.rushed; });
      var busted = s.suspicion > 0 && rng() < RULES.bustChance;
      if (!bad.length && !busted) {
        s.stats.passed++;
        s.standing = clamp(s.standing + RULES.passStanding);
        lines.push("A Guild Warden inspected your shelf. Every weight and joint was true (standing +" + RULES.passStanding + ").");
      }
      if (bad.length) {
        s.shelf = s.shelf.filter(function (it) { return !it.rushed; });
        s.stats.smashed += bad.length;
        s.standing = clamp(s.standing - RULES.rushStanding);
        var n1 = fine(s, RULES.rushFine);
        warn.push("A Guild Warden found " + plural(bad.length, "rushed piece") + " on your shelf and smashed " + (bad.length === 1 ? "it" : "them") + " in the square. Fine: " + RULES.rushFine + " florins, standing -" + RULES.rushStanding + "." + n1);
      }
      if (busted) {
        var f = RULES.bustFine + RULES.bustFinePerSuspicion * s.suspicion;
        s.stats.alleyFines += f;
        s.standing = clamp(s.standing - RULES.bustStanding);
        var n2 = fine(s, f);
        warn.push("The Warden asked about your deals in the Whispering Alley, and someone talked. Fine: " + f + " florins, standing -" + RULES.bustStanding + "." + n2);
      } else if (s.suspicion > 0 && !bad.length) {
        lines.push("The Warden looked hard at you, but asked nothing about the alley.");
      }
      s.suspicion = 0;
    } else {
      if (s.suspicion > 0) s.suspicion--;
      lines.push("No Warden came this week.");
    }

    // 3. A secret deal can come out.
    if (s.undercut && rng() < 0.4) {
      s.undercut = false;
      s.standing = clamp(s.standing - 15);
      var n3 = fine(s, 10);
      warn.push("The guild found out you sold below the assize price. Fine: 10 florins, standing -15." + n3);
    }

    // 4. Dues every few weeks.
    if (week % RULES.duesEvery === 0) {
      var due = RULES.dues[s.rank] || 0;
      if (s.florins >= due) {
        s.florins -= due; s.missedDues = 0;
        lines.push("Paid " + due + " florins in guild dues and rent.");
      } else {
        s.missedDues++;
        s.standing = clamp(s.standing - 8);
        warn.push("You could not pay " + due + " florins in dues and rent (standing -8)." +
          (s.missedDues >= 2 ? "" : " Miss them again next time and you will be struck from the rolls."));
      }
    }

    // 5. The week turns.
    s.week++;
    s.bought = {}; s.sold = {}; s.alleyDeals = 0; s.alleyMaterialDeals = 0; s.saleStanding = 0;
    s.shelf.forEach(function (it) { it.fresh = false; });
    var news = [];
    if (s.edict) {
      s.edictLeft--;
      if (s.edictLeft <= 0) { news.push("The edict \"" + EDICT[s.edict].name + "\" has ended."); s.edict = null; }
    }
    if (!s.edict && s.week >= 3 && s.week % 3 === 0 && rng() < 0.85) {
      var pool = EDICTS.filter(function (e) {
        if (e.id === s.lastEdict) return false;
        if (e.id === "war" && !isJourneyman(s)) return false;   // nothing for an apprentice to do with it
        return true;
      });
      var e = pool[rand(rng, pool.length)];
      s.edict = e.id; s.edictLeft = 2; s.lastEdict = e.id;
      news.push("NEW GUILD EDICT: " + e.name + ". " + e.text);
      if (e.id === "embargo") {
        var took = Math.floor(s.store.iron / 2);
        s.store.iron -= took;
        if (took) news.push("The Watch took " + took + " iron from your storeroom.");
      }
      if (e.id === "feast") s.standing = clamp(s.standing + 3);
    }
    var next = (Math.ceil(s.week / RULES.duesEvery) * RULES.duesEvery);
    if (s.week % RULES.duesEvery === 0) news.push("Dues of " + RULES.dues[s.rank] + " florins are paid when you close shop this week.");

    // 6. Maybe a choice to make.
    var decision = null;
    if (s.week >= 3 && rng() < 0.35) {
      var dpool = DECISIONS.filter(function (d) { return d.id !== s.lastDecision; });
      decision = dpool[rand(rng, dpool.length)].id;
      s.lastDecision = decision;
    }

    s.report = { week: week, lines: lines, warn: warn, news: news, decision: decision, result: null, nextDues: next };
    s.over = ending(s);
    return s.report;
  }

  function decide(s, optIndex) {
    var r = s.report, d = r && DECISION[r.decision];
    if (!d) return "";
    var o = d.options[optIndex];
    if (o.ok && !o.ok(s)) return o.why;
    r.result = o.run(s);
    r.decided = true;
    s.over = ending(s);
    return r.result;
  }

  // null while the game goes on; otherwise { won, reason }.
  function ending(s) {
    if (s.over && s.over.won) return s.over;
    if (s.standing <= 0) return { won: false, reason: "expelled" };
    if (s.missedDues >= 2) return { won: false, reason: "bankrupt" };
    if (s.week > RULES.lastWeek) return { won: false, reason: "time" };
    return null;
  }

  var Rules = {
    RULES: RULES, MATERIALS: MATERIALS, MAT: MAT, BUYERS: BUYERS, BUYER: BUYER, BLUEPRINTS: BLUEPRINTS, BP: BP,
    MASTERPIECES: MASTERPIECES, MP: MP, METHODS: METHODS, EDICTS: EDICTS, EDICT: EDICT, FACTS: FACTS,
    DECISIONS: DECISIONS, DECISION: DECISION,
    makeRng: makeRng, newGame: newGame, advance: advance, decide: decide, ending: ending,
    slots: slots, quota: quota, matPrice: matPrice, alleyMatPrice: alleyMatPrice, boughtOf: boughtOf,
    demand: demand, alleyPrice: alleyPrice, alleyLeft: alleyLeft, needsFor: needsFor, mpNeeds: mpNeeds,
    whyNotCraft: whyNotCraft, setBench: setBench, clearBench: clearBench, freeSlot: freeSlot, benchCount: benchCount,
    canFillMore: canFillMore, buy: buy, alleyBuy: alleyBuy, buyDispensation: buyDispensation,
    shelfGroups: shelfGroups, sell: sell, alleySell: alleySell, oathReady: oathReady, takeOath: takeOath,
    chooseMasterpiece: chooseMasterpiece, masterGoals: masterGoals, charterReady: charterReady,
    presentMasterpiece: presentMasterpiece, inspectionChance: inspectionChance, isJourneyman: isJourneyman,
    matList: matList, plural: plural, mpOnBench: mpOnBench
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  if (typeof Phaser === "undefined" || typeof GHG === "undefined") return;

  // =====================================================================
  // 2. THE SCENE
  // =====================================================================
  var R = Rules;
  var C = { // the spec's palette, plus a few shades
    vellum: 0xf3ead8, vellumDark: 0xe4d6b8, crimson: 0x8e2424, cobalt: 0x1e3f66, slate: 0x3b4248,
    gold: 0xc59b27, ink: 0x2a2420, rule: 0xa88f63, good: 0x3f6e3a, white: 0xffffff
  };
  var CSS = {
    vellum: "#f3ead8", crimson: "#8e2424", cobalt: "#1e3f66", slate: "#3b4248", gold: "#c59b27",
    goldLight: "#f0cf6a", ink: "#2a2420", muted: "#5f5446", light: "#f3ead8", good: "#3f6e3a"
  };
  var DISPLAY = '"Zilla Slab", Georgia, serif';
  var BODY = GHG.FONT_BODY;
  var RANK_NAME = { apprentice: "Apprentice", journeyman: "Journeyman", master: "Master" };

  class GuildSeal extends Phaser.Scene {
    create(data) {
      this.gameEntry = data && data.game;
      this.s = null;
      this.tab = "workshop";
      this.flash = "";
      this.seen = { workshop: false, town: false };
      this.modal = { kind: "intro", page: 1 };
      this.method = "standard";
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
      // Swipe left for the Town Square, right for the Workshop.
      this.input.on("pointerup", function (p) {
        if (self.modal || !self.s) return;
        var dx = p.upX - p.downX, dy = p.upY - p.downY;
        if (Math.abs(dx) > 110 && Math.abs(dy) < 70) self.setTab(dx < 0 ? "town" : "workshop");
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
      else this.scale.setGameSize(w, h);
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
      if (!this.seen[t]) this.showFirstLook(t);
      this.refresh();
    }

    // Feedback after a tap: in the open card if there is one, otherwise in the strip above the footer.
    explain(msg) {
      if (this.modal) this.modal.msg = msg; else this.flash = msg;
      this.refresh();
    }

    showFirstLook(t) {
      this.seen[t] = true;
      if (t === "workshop") {
        this.modal = { kind: "note", title: "Your Workshop & Ledger", text:
          "Soot clings to the timber rafters of your modest workshop. Here sit your anvil, your glass-cutting bench and the heavy ironbound ledger where every ounce of iron and sheet of glass must be accounted for. Remember: the Guild Wardens inspect weights, purity and prices without warning. Craft with care, balance your stock and keep your books clean.\n\n" +
          "Every week:\n1. Tap an empty bench and choose what to make.\n2. Need more materials? Buy them in the Town Square.\n3. Press \"Close shop & submit ledger.\" Your work is finished overnight.\n4. Next week, sell what you made in the Town Square.\n\nYou start with a little iron, charcoal, glass and lead: enough to fill both benches now." };
      } else {
        this.modal = { kind: "note", title: "The Town Square & Guildhall", text:
          "Beyond your workshop shutters lies the crowded market square, and the looming stone front of the Guildhall. Under the town charter, you cannot simply shout a price and sell to whoever passes by. Suppliers only sell you the material quota your rank allows, and buyers may only pay the official assize price. If you want better margins, you must either earn a higher rank or risk the shadowy alleys behind the wool market.\n\n" +
          (this.portrait ? "At the top" : "On the left") + ", buy materials. " + (this.portrait ? "Below" : "On the right") + ", sell finished goods to the guild's buyers, or in the Whispering Alley." };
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
    box(x, y, w, h, fill, alpha, stroke, strokeW) {
      var r = this.add_(this.add.rectangle(x, y, w, h, fill, alpha == null ? 1 : alpha).setOrigin(0));
      if (stroke != null) r.setStrokeStyle(strokeW || 2, stroke);
      return r;
    }
    // A button. With enabled:false it is dimmed, and tapping it says why (opts.why).
    btn(x, y, w, h, label, onClick, opts) {
      opts = opts || {};
      var enabled = opts.enabled !== false;
      var fill = opts.fill != null ? opts.fill : C.crimson;
      var r = this.box(x, y, w, h, fill, enabled ? 1 : 0.4, opts.stroke, opts.strokeW);
      var color = opts.color || CSS.light;
      var t = this.T(x + w / 2, y + h / 2, label, opts.size || this.F.btn, color,
        { bold: true, align: "center", origin: [0.5, 0.5], wrap: w - 14 });
      if (opts.sub) {
        var sub = this.T(x + w / 2, 0, opts.sub, opts.subSize || this.F.small - 2, color,
          { align: "center", origin: [0.5, 0], wrap: w - 20 });
        var total = t.height + 2 + sub.height;
        t.y = y + (h - total) / 2 + t.height / 2;
        sub.y = t.y + t.height / 2 + 2;
        if (!enabled) sub.setAlpha(0.7);
      }
      if (!enabled) t.setAlpha(0.75);
      var self = this;
      if (enabled || opts.why) {
        r.setInteractive({ useHandCursor: true });
        r.on("pointerover", function () { r.setAlpha(enabled ? 0.85 : 0.3); });
        r.on("pointerout", function () { r.setAlpha(enabled ? 1 : 0.4); });
        r.on("pointerup", function (p) {
          if (Math.abs(p.upX - p.downX) > 40) return; // that was a swipe
          if (enabled) onClick(); else self.explain(opts.why);
          self.refresh();
        });
      }
      return r;
    }
    bar(x, y, w, h, frac, color) {
      this.box(x, y, w, h, C.vellumDark, 1, C.rule);
      if (frac > 0) this.box(x + 2, y + 2, Math.max(3, (w - 4) * Math.min(1, frac)), h - 4, color);
    }
    heading(x, y, text, color) {
      return this.T(x, y, text, this.F.small, color || CSS.crimson, { bold: true });
    }

    // ---------- main render ----------
    render() {
      this.tweens.killAll();
      this.objs.forEach(function (o) { o.destroy(); });
      this.objs = [];
      var W = this.W, H = this.H, P = this.portrait;
      this.F = P ? { title: 34, big: 27, body: 23, small: 20, btn: 21 } : { title: 30, big: 24, body: 20, small: 17, btn: 18 };
      this.box(0, 0, W, H, C.vellum);
      if (this.s) {
        this.drawHeader();
        if (this.tab === "workshop") this.drawWorkshop(); else this.drawTown();
        this.drawFooter();
      } else {
        this.drawTitleBackdrop();
      }
      if (this.modal) {
        var first = this.objs.length;
        this.drawModal();
        for (var i = first; i < this.objs.length; i++) this.objs[i].setDepth(10 + this.objs[i].depth);
      }
    }

    drawTitleBackdrop() {
      var W = this.W, H = this.H;
      this.box(0, 0, W, H, C.slate);
      var g = this.add_(this.add.graphics());
      // a row of stepped gable roofs, like a town street
      g.fillStyle(0x000000, 0.18);
      for (var x = -20; x < W; x += 90) {
        g.fillTriangle(x, H, x + 45, H - 200 - (x % 3) * 30, x + 90, H);
      }
      g.fillStyle(C.gold, 0.12);
      g.fillCircle(W / 2, H * 0.3, 120);
    }

    // What the player should do next, and which tab it happens on.
    nextStep() {
      var s = this.s;
      if (R.charterReady(s)) return { tab: "workshop", text: "Present your masterpiece to the Guild Council", act: "charter" };
      if (R.oathReady(s)) return { tab: "workshop", text: "You are ready: take the Journeyman's Oath", act: "oath" };
      if (R.isJourneyman(s) && !s.masterpiece) return { tab: "workshop", text: "Choose your masterpiece", act: "masterpiece" };
      if (this.sellable()) return { tab: "town", text: "Sell your finished goods in the Town Square" };
      var slot = R.freeSlot(s);
      if (slot >= 0 && R.canFillMore(s)) return { tab: "workshop", text: "Bench " + (slot + 1) + " is empty: tap it to choose work", act: "pick", slot: slot };
      if (slot >= 0 && this.canBuyAny()) return { tab: "town", text: "Buy materials in the Town Square for bench " + (slot + 1) };
      return { tab: null, text: "Ready: press \"Close shop & submit ledger\"" };
    }
    sellable() {
      var s = this.s;
      return R.shelfGroups(s).some(function (g) { return R.demand(s, R.BP[g.bp].buyer) > 0; });
    }
    canBuyAny() {
      var s = this.s;
      return R.MATERIALS.some(function (m) {
        return R.boughtOf(s, m.id) < R.quota(s, m.id) && s.florins >= R.matPrice(s, m.id);
      });
    }
    doStep(step) {
      if (step.act === "oath") {
        var msg = R.takeOath(this.s);
        this.modal = { kind: "note", title: "The Journeyman's Oath", text: msg + "\n\nTo become a Master you now need 150 florins, 80 craft mastery, 60 guild standing and a finished masterpiece.\n\nFrom history: " + R.FACTS[0] };
      } else if (step.act === "charter") {
        this.modal = { kind: "vote" };
      } else if (step.act === "masterpiece") {
        this.modal = { kind: "masterpiece" };
      } else if (step.act === "pick") {
        this.openPicker(step.slot);
      } else if (step.tab && step.tab !== this.tab) {
        this.setTab(step.tab);
      }
    }
    openPicker(i) {
      this.method = "standard";
      this.modal = { kind: "picker", slot: i };
    }

    drawHeader() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this;
      var hh = P ? 116 : 104;
      this.box(0, 0, W, hh, C.slate);
      this.box(0, hh - 3, W, 3, C.gold);
      // the rank seal: red wax with the rank's letter
      var sx = 40, sy = P ? 32 : 28;
      this.add_(this.add.circle(sx, sy, 21, C.crimson).setStrokeStyle(3, C.gold));
      this.T(sx, sy, RANK_NAME[s.rank].charAt(0), 22, CSS.goldLight, { display: true, bold: true, origin: [0.5, 0.5] });
      var nameW = P ? W - 250 : W - 330;
      var nm = this.T(72, P ? 8 : 6, "The Sign of the " + s.name, P ? F.small + 2 : F.big - 2, CSS.light, { display: true, bold: true, wrap: nameW });
      if (nm.height > 34) nm.setFontSize((P ? F.small : F.body) - 2);
      this.T(72, P ? 36 : 32, RANK_NAME[s.rank] + " of the Guild", F.small - 2, CSS.goldLight, { bold: true });
      this.T(W - 20, P ? 8 : 8, "Week " + s.week + " of " + R.RULES.lastWeek, F.small - 1, CSS.light, { origin: [1, 0] });
      this.T(W - 20, P ? 32 : 30, s.florins + " florins", F.body, CSS.goldLight, { bold: true, origin: [1, 0] });

      var ty = P ? 64 : 58, th = P ? 46 : 40;
      var step = this.nextStep();
      var tabs = [["workshop", "Workshop & Ledger"], ["town", "Town Square"]];
      var tw = P ? (W - 40) / 2 : 250;
      tabs.forEach(function (t, i) {
        var x = 20 + i * (tw + (P ? 0 : 10));
        var on = self.tab === t[0];
        var nudge = !on && step.tab === t[0];
        var r = self.box(x, ty, tw, th, on ? C.vellum : nudge ? C.crimson : 0x4d565d, 1, on ? C.gold : nudge ? C.gold : 0x6c757c, on || nudge ? 3 : 2);
        if (nudge) self.tweens.add({ targets: r, alpha: 0.72, duration: 700, yoyo: true, repeat: -1 });
        self.T(x + tw / 2, ty + th / 2, t[1] + (nudge ? "  ▶" : ""), F.btn, on ? CSS.ink : CSS.light, { bold: true, origin: [0.5, 0.5] });
        r.setInteractive({ useHandCursor: true });
        r.on("pointerup", function () { self.setTab(t[0]); });
      });
      if (!P) this.T(W - 20, ty + th / 2, "Swipe or tap the tabs", F.small - 3, "#b9c0c4", { origin: [1, 0.5] });
    }

    drawFooter() {
      var s = this.s, W = this.W, H = this.H, F = this.F, P = this.portrait, self = this;
      var fh = P ? 90 : 66, y = H - fh;
      this.box(0, y, W, fh, C.vellumDark);
      this.box(0, y, W, 2, C.rule);
      var bw = P ? 250 : 300;
      var n = R.benchCount(s), total = R.slots(s);
      var status = "Bench: " + n + " of " + total + " set";
      if (s.shelf.length) status += P ? " · " + s.shelf.length + " on shelf" : " · " + R.plural(s.shelf.length, "piece") + " on your shelf";
      var duesNow = s.week % R.RULES.duesEvery === 0;
      var sub = duesNow ? "Dues of " + R.RULES.dues[s.rank] + " florins are paid when you close shop." : "Next dues: week " + (Math.ceil(s.week / R.RULES.duesEvery) * R.RULES.duesEvery) + ".";
      this.T(20, y + (P ? 12 : 9), status, F.small, CSS.ink, { bold: true, wrap: W - bw - 50 });
      this.T(20, y + (P ? 48 : 36), sub, F.small - 3, duesNow ? CSS.crimson : CSS.muted, { bold: duesNow, wrap: W - bw - 50 });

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
      this.btn(W - bw - 16, y + 9, bw, fh - 18, P ? "Close shop  ▶" : "Close shop & submit ledger  ▶", function () { self.doClose(); },
        { fill: C.cobalt, stroke: C.gold, sub: P ? "and submit your ledger" : null });
    }

    doClose(force) {
      var s = this.s;
      this.flash = "";
      if (!force) {
        var reasons = [];
        var n = R.benchCount(s);
        if (n === 0) reasons.push("Your workbench is empty, so nothing will be made this week. (You would earn a few florins in day wages instead.)");
        else if (R.canFillMore(s)) reasons.push("Bench " + (R.freeSlot(s) + 1) + " is empty, and your storeroom has the materials to fill it.");
        if (n === 0 && this.canBuyAny()) reasons.push("You can buy materials in the Town Square.");
        if (this.sellable()) reasons.push("Guild buyers would still take some of the goods on your shelf this week.");
        if (reasons.length && (n === 0 || R.canFillMore(s) || this.sellable())) {
          this.modal = { kind: "ask", reasons: reasons };
          return;
        }
      }
      R.advance(s);
      this.tab = "workshop";
      this.modal = { kind: "report", step: "lines" };
    }

    // ---------- WORKSHOP ----------
    drawWorkshop() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this;
      var top = P ? 128 : 114;
      var lx = 20, lw = P ? W - 40 : 440;
      var rx = P ? 20 : 480, rw = P ? W - 40 : 460;
      var y = top;

      // next step
      var step = this.nextStep();
      var stepFill = step.act === "oath" || step.act === "charter" ? C.good : step.tab ? C.cobalt : C.slate;
      this.btn(lx, y, P ? lw : W - 40, P ? 50 : 40, step.text + (step.tab || step.act ? "  ▶" : ""), function () { self.doStep(step); },
        { fill: stepFill, size: F.small + 1, stroke: step.act ? C.gold : null, strokeW: 3 });
      if (step.act === "oath" || step.act === "charter") {
        // make the big moment hard to miss
        var glow = this.objs[this.objs.length - 2];
        this.tweens.add({ targets: glow, alpha: 0.75, duration: 650, yoyo: true, repeat: -1 });
      }
      y += P ? 62 : 52;

      // rank advancement
      var goals = R.masterGoals(s);
      this.heading(lx, y, R.isJourneyman(s) ? "TO BECOME A MASTER" : "TO TAKE THE JOURNEYMAN'S OATH");
      y += P ? 28 : 24;
      var rowH = P ? 34 : 30, labW = P ? 190 : 150, valW = P ? 110 : 96;
      goals.forEach(function (g) {
        var done = !g.later && g.have >= g.need;
        self.T(lx, y + rowH / 2 - 2, (done ? "✓ " : "") + g.name, F.small, g.later ? CSS.muted : done ? CSS.good : CSS.ink, { bold: true, origin: [0, 0.5] });
        if (g.later) {
          var why = g.id === "masterpiece" ? "begins when you are a Journeyman" : "now " + g.have + ". Masters need " + g.need;
          self.T(lx + labW, y + rowH / 2 - 2, why, F.small - 3, CSS.muted, { origin: [0, 0.5], wrap: lw - labW });
        } else {
          self.bar(lx + labW, y + 2, lw - labW - valW, rowH - 10, g.have / g.need, done ? C.good : g.id === "standing" ? C.cobalt : C.gold);
          self.T(lx + lw, y + rowH / 2 - 2, g.have + " / " + g.need, F.small - 1, CSS.ink, { bold: true, origin: [1, 0.5] });
        }
        y += rowH;
      });
      y += P ? 8 : 6;

      if (P) { y = this.drawBench(lx, y, lw); y += 10; }

      // storeroom
      this.heading(lx, y, "YOUR STOREROOM (materials)");
      y += P ? 28 : 24;
      var mats = R.MATERIALS.filter(function (m) { return !m.journeyman || R.isJourneyman(s); });
      var cw = (lw - (mats.length - 1) * 6) / mats.length, ch = P ? 54 : 46;
      mats.forEach(function (m, i) {
        var x = lx + i * (cw + 6);
        var have = s.store[m.id];
        self.box(x, y, cw, ch, have ? C.white : C.vellumDark, have ? 0.7 : 1, C.rule);
        self.T(x + cw / 2, y + 4, m.short, F.small - 3, CSS.muted, { origin: [0.5, 0], bold: true });
        self.T(x + cw / 2, y + ch - 4, String(have), F.big - 2, have ? CSS.ink : CSS.muted, { origin: [0.5, 1], bold: true });
      });
      y += ch + (P ? 12 : 10);

      // shelf
      this.heading(lx, y, "YOUR SHELF (made, not sold yet)");
      y += P ? 28 : 24;
      var groups = R.shelfGroups(s);
      var shelf = groups.length ? groups.map(function (g) {
        return g.count + " \u00D7 " + R.BP[g.bp].name + (g.rushed ? " (" + g.rushed + " rushed!)" : "");
      }).join(", ") : "Empty. What you make this week appears here next week.";
      this.T(lx, y, shelf, F.small, groups.length ? CSS.ink : CSS.muted, { wrap: lw });

      if (!P) {
        this.drawBench(rx, top + 52, rw);
        if (s.report) {
          this.btn(lx, this.H - 66 - 46, lw, 36, "Read last week's Clerk's notice", function () { self.modal = { kind: "report", step: "review" }; },
            { fill: C.vellumDark, color: CSS.ink, stroke: C.rule, size: F.small - 1 });
        }
      }
    }

    drawBench(x, y, w) {
      var s = this.s, F = this.F, P = this.portrait, self = this;
      var total = R.RULES.benchSlots[s.rank] || 3;
      this.heading(x, y, "THE WORKBENCH (" + R.slots(s) + " bench" + (R.slots(s) === 1 ? "" : "es") + ")");
      y += P ? 28 : 24;
      var sh = P ? 64 : 64;
      for (var i = 0; i < total; i++) {
        (function (i) {
          var b = s.bench[i];
          if (i >= R.slots(s)) {
            self.box(x, y, w, sh, C.vellumDark, 1, C.rule);
            self.T(x + 16, y + sh / 2, "Bench " + (i + 1) + ": closed for the holy days", F.small, CSS.muted, { origin: [0, 0.5] });
          } else if (!b) {
            var r = self.box(x, y, w, sh, C.white, 0.55, C.gold, 3);
            self.T(x + 16, y + sh / 2, "Bench " + (i + 1) + " is empty. Tap to choose work  ▶", F.small + 1, CSS.cobalt, { bold: true, origin: [0, 0.5], wrap: w - 30 });
            r.setInteractive({ useHandCursor: true });
            r.on("pointerup", function (p) { if (Math.abs(p.upX - p.downX) > 40) return; self.openPicker(i); self.refresh(); });
          } else {
            var isMp = b.bp === "masterpiece";
            var fill = b.method === "rushed" ? C.crimson : C.cobalt;
            self.box(x, y, w, sh, fill, 1, b.method === "fine" || isMp ? C.gold : null, 3);
            var name = isMp ? "\u2605 Masterpiece, stage " + (s.mpStages + 1) + " of " + R.RULES.masterpieceStages : R.BP[b.bp].name;
            var how = isMp ? R.MP[s.masterpiece].name : b.method === "fine" ? "Fine work" : b.method === "rushed" ? "RUSHED (risky)" : "Standard";
            var cbw = P ? 96 : 84;
            self.T(x + 14, y + 8, "Bench " + (i + 1) + ": " + name, F.small + 1, CSS.light, { bold: true, wrap: w - cbw - 30 });
            self.T(x + 14, y + sh - 8, how + " · used " + R.matList(b.used), F.small - 3, b.method === "fine" || isMp ? CSS.goldLight : CSS.light, { origin: [0, 1], wrap: w - cbw - 30 });
            self.btn(x + w - cbw - 10, y + (sh - 38) / 2, cbw, 38, "Clear", function () { self.flash = R.clearBench(s, i); },
              { fill: C.vellum, color: CSS.ink, size: F.small - 1 });
          }
          y += sh + 8;
        })(i);
      }
      if (R.isJourneyman(s) && !(P && R.mpOnBench(s))) {
        var mp = s.masterpiece ? R.MP[s.masterpiece] : null;
        var line = !mp ? "Masterpiece: not chosen yet." :
          s.mpStages >= R.RULES.masterpieceStages ? "Masterpiece: " + mp.name + " is finished!" :
          "Masterpiece: " + mp.name + ", " + s.mpStages + " of " + R.RULES.masterpieceStages + " stages done. Next stage needs " + R.matList(R.mpNeeds(s)) + ".";
        var t = this.T(x, y + 2, line, F.small - 1, CSS.muted, { wrap: w, bold: !!mp });
        y += t.height + 10;
      }
      if (s.edict) {
        var e = R.EDICT[s.edict];
        var er = this.box(x, y, w, P ? 44 : 38, C.vellumDark, 1, C.crimson);
        this.T(x + 12, y + (P ? 22 : 19), "EDICT: " + e.name + " (" + R.plural(s.edictLeft, "week") + " left). Tap to read.", F.small - 2, CSS.crimson, { bold: true, origin: [0, 0.5], wrap: w - 20 });
        er.setInteractive({ useHandCursor: true });
        er.on("pointerup", function (p) { if (Math.abs(p.upX - p.downX) > 40) return; self.modal = { kind: "note", title: "Guild Edict: " + e.name, text: e.text }; self.refresh(); });
        y += (P ? 44 : 38) + 8;
      }
      return y;
    }

    // ---------- TOWN SQUARE ----------
    drawTown() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this;
      var top = P ? 128 : 114;
      var lx = 20, lw = P ? W - 40 : 440;
      var rx = P ? 20 : 490, rw = P ? W - 40 : 450;
      var y = top;

      // depot
      this.heading(lx, y, "GUILD SUPPLY DEPOT (buy materials)");
      y += P ? 26 : 22;
      this.T(lx, y, "As " + (R.isJourneyman(s) ? "a Journeyman" : "an Apprentice") + " you may buy " + R.RULES.quota[s.rank] + " of each per week.", F.small - 2, CSS.muted, { wrap: lw });
      y += P ? 30 : 26;
      var rh = P ? 56 : 48, bw = P ? 140 : 120;
      R.MATERIALS.forEach(function (m) {
        var q = R.quota(s, m.id), got = R.boughtOf(s, m.id), price = R.matPrice(s, m.id);
        self.box(lx, y, lw, rh - 4, C.white, 0.5, C.rule, 1);
        self.T(lx + 10, y + 5, m.name, F.small, CSS.ink, { bold: true });
        var info = "you have " + s.store[m.id];
        if (!(m.journeyman && !R.isJourneyman(s))) info += " · bought " + got + "/" + q;
        self.T(lx + 10, y + rh - 8, info, F.small - 3, CSS.muted, { origin: [0, 1] });
        var px = lx + lw - bw - 12;
        var ptxt = price + " fl";
        if (m.id === "lead" && price > R.MAT.lead.price) ptxt += "\n(+" + R.RULES.leadSurcharge + " fee)";
        if (m.id === "glass" && s.edict === "glass") ptxt += "\n(+2 edict)";
        self.T(px - 10, y + (rh - 4) / 2, ptxt, F.small - 2, CSS.ink, { bold: true, origin: [1, 0.5], align: "right" });
        var bx = lx + lw - bw - 6, by = y + 4, bh = rh - 12;
        if (m.journeyman && !R.isJourneyman(s)) {
          self.btn(bx, by, bw, bh, "Journeymen", null, { enabled: false, fill: C.slate, size: F.small - 2,
            why: "Only Journeymen may buy silver. It is for the masterpiece." });
        } else if (got >= q && m.id !== "silver") {
          self.btn(bx, by, bw, bh, "Alley: " + R.alleyMatPrice(s, m.id) + " fl", function () { self.flash = R.alleyBuy(s, m.id); },
            { fill: C.ink, color: CSS.goldLight, size: F.small - 2, stroke: C.crimson,
              enabled: s.alleyMaterialDeals < R.RULES.alleyMaterialDeals && s.florins >= R.alleyMatPrice(s, m.id),
              why: s.alleyMaterialDeals >= R.RULES.alleyMaterialDeals ? "The smugglers have nothing more for you this week." :
                "The alley wants " + R.alleyMatPrice(s, m.id) + " florins. You have " + s.florins + "." });
        } else {
          self.btn(bx, by, bw, bh, got >= q ? "Quota used" : "Buy 1", function () { self.flash = R.buy(s, m.id); },
            { fill: C.cobalt, size: F.small - 1, enabled: got < q && s.florins >= price,
              why: got >= q ? "You have bought your quota of silver this week." : "You need " + R.plural(price, "florin") + ". You have " + s.florins + "." });
        }
        y += rh;
      });
      if (!R.isJourneyman(s) && !s.dispensation) {
        this.btn(lx, y + 2, lw, P ? 48 : 38, "Buy a Plumbers' Guild dispensation: " + R.RULES.dispensation + " fl", function () { self.flash = R.buyDispensation(s); },
          { fill: C.vellumDark, color: CSS.ink, stroke: C.rule, size: F.small - 2, enabled: s.florins >= R.RULES.dispensation,
            why: "The dispensation costs " + R.RULES.dispensation + " florins. You have " + s.florins + ". It ends the lead fee for good.", sub: P ? null : null });
        y += P ? 54 : 44;
      }
      var pct = Math.round(R.inspectionChance(s) * 100);
      var dots = "";
      for (var i = 0; i < 4; i++) dots += i < s.suspicion ? "●" : "○";
      this.T(lx, y + 4, "Warden suspicion " + dots + "  ·  chance of an inspection: " + pct + "%", F.small - 2,
        s.suspicion ? CSS.crimson : CSS.muted, { bold: !!s.suspicion, wrap: lw });
      y += P ? 40 : 30;

      // selling
      if (!P) y = top;
      this.heading(rx, y, "SELL AT THE ASSIZE PRICE (fixed by the guild)");
      y += P ? 26 : 22;
      var buyerLines = R.BUYERS.map(function (b) {
        if (b.journeyman && !R.isJourneyman(s)) return b.short + ": Journeymen only";
        return b.short + " buys " + R.demand(s, b.id) + " more this week";
      });
      var bt = this.T(rx, y, buyerLines.join(P ? "  ·  " : "\n"), F.small - 2, CSS.muted, { wrap: rw, lineSpacing: 3 });
      y += bt.height + 10;

      var groups = R.shelfGroups(s);
      var srh = P ? 62 : 56, sbw = P ? 126 : 112;
      var room = (this.H - (P ? 90 : 66) - 46) - y;
      var maxRows = Math.max(1, Math.floor(room / srh));
      if (!groups.length) {
        this.box(rx, y, rw, P ? 70 : 64, C.white, 0.5, C.rule, 1);
        this.T(rx + 12, y + 10, "Your shelf is empty. Set work on your benches in the Workshop. It is finished when you close shop, and you can sell it here next week.",
          F.small - 2, CSS.muted, { wrap: rw - 24 });
        y += (P ? 70 : 64) + 8;
      }
      groups.slice(0, maxRows).forEach(function (g) {
        var bp = R.BP[g.bp], b = R.BUYER[bp.buyer];
        self.box(rx, y, rw, srh - 6, C.white, 0.5, C.rule, 1);
        var nameW = rw - sbw * 2 - 30;
        self.T(rx + 10, y + 5, g.count + " \u00D7 " + bp.name, F.small, CSS.ink, { bold: true, wrap: nameW });
        self.T(rx + 10, y + srh - 10, g.rushed ? g.rushed + " rushed: sold first" : "buyer: " + b.short, F.small - 3, g.rushed ? CSS.crimson : CSS.muted, { origin: [0, 1], bold: !!g.rushed, wrap: nameW });
        var d = R.demand(s, bp.buyer);
        self.btn(rx + rw - sbw * 2 - 12, y + 4, sbw, srh - 14, "Sell " + bp.price + " fl", function () { self.flash = R.sell(s, g.bp); },
          { fill: C.cobalt, size: F.small - 1, enabled: d > 0, sub: "guild price", subSize: F.small - 5,
            why: b.short + " won't buy any more this week. Keep it for next week, or try the alley." });
        self.btn(rx + rw - sbw - 6, y + 4, sbw, srh - 14, "Alley " + R.alleyPrice(s, g.bp) + " fl", function () { self.flash = R.alleySell(s, g.bp); },
          { fill: C.ink, color: CSS.goldLight, stroke: C.crimson, size: F.small - 1, enabled: R.alleyLeft(s) > 0, sub: "risky", subSize: F.small - 5,
            why: "The alley buyers have spent their coin this week." });
        y += srh;
      });
      if (groups.length > maxRows) {
        this.T(rx, y, "...and " + (groups.length - maxRows) + " more. Sell some to see the rest.", F.small - 3, CSS.muted);
        y += 24;
      }
      if (!P) {
        y += 6;
        this.T(rx, y, "THE WHISPERING ALLEY pays more and buys " + R.alleyLeft(s) + " more piece" + (R.alleyLeft(s) === 1 ? "" : "s") + " this week. Every alley deal adds suspicion, and suspicion brings the Wardens.",
          F.small - 3, CSS.crimson, { wrap: rw });
      }
    }

    // ---------- MODALS ----------
    drawModal() {
      var W = this.W, H = this.H, P = this.portrait, m = this.modal;
      var blocker = this.box(0, 0, W, H, 0x000000, 0.5);
      blocker.setInteractive(); // swallow taps behind the card
      var mw = P ? W - 32 : 780, mh = P ? H - 64 : H - 40;
      if (m.kind === "ask") mh = P ? 640 : 420;
      var mx = (W - mw) / 2, my = (H - mh) / 2;
      this.box(mx, my, mw, mh, C.vellum, 1, C.rule, 3);
      this.box(mx + 8, my + 8, mw - 16, mh - 16, 0, 0, 0xcdb98e);
      var card = { x: mx + 30, y: my + 26, w: mw - 60, bottom: my + mh - 24 };
      if (m.kind === "intro") this.drawIntro(card);
      else if (m.kind === "note") this.drawNote(card);
      else if (m.kind === "picker") this.drawPicker(card);
      else if (m.kind === "ask") this.drawAsk(card);
      else if (m.kind === "report") this.drawReport(card);
      else if (m.kind === "masterpiece") this.drawChooseMasterpiece(card);
      else if (m.kind === "vote") this.drawVote(card);
      else if (m.kind === "end") this.drawEnd(card);
    }

    cardHeading(card, text, sub) {
      var F = this.F;
      var t = this.T(card.x, card.y, text, F.title, CSS.crimson, { display: true, bold: true, wrap: card.w });
      var y = card.y + t.height + 4;
      if (sub) { var st = this.T(card.x, y, sub, F.small, CSS.cobalt, { bold: true, wrap: card.w }); y += st.height + 4; }
      this.box(card.x, y + 4, card.w, 2, C.gold);
      return y + 16;
    }
    // The line where a card says why something can't be done.
    cardMsg(card, y) {
      var m = this.modal;
      if (!m.msg) return;
      var t = this.T(card.x + 12, y + 8, m.msg, this.F.small - 1, CSS.light, { bold: true, wrap: card.w - 24 });
      var b = this.box(card.x, y, card.w, t.height + 16, C.ink, 0.95);
      t.setDepth(1); b.setDepth(0.5);
    }

    drawIntro(card) {
      var F = this.F, self = this, P = this.portrait;
      var bh = P ? 64 : 52;
      if (this.modal.page === 1) {
        var y = this.cardHeading(card, "The Guild's Seal: Craft & Charter", "The 1380s · A walled craft town in Europe");
        this.T(card.x, y, "In the bustling walled towns of 14th-century Europe, skill alone cannot buy your bread. Every hammer blow, furnace fire and pane of colored glass is watched over by the guild. The town fixes the price of a loaf, and the guild rations the iron in your forge and forbids an armorer from selling a single buckle without the Warden's mark.",
          F.body, CSS.ink, { wrap: card.w, lineSpacing: 6 });
        this.btn(card.x + card.w - 220, card.bottom - bh, 220, bh, "Next  ▶", function () { self.modal.page = 2; }, { fill: C.cobalt });
        this.removeNameInput();
      } else {
        var y2 = this.cardHeading(card, "Your workshop");
        var t = this.T(card.x, y2, "You begin as a humble Apprentice sweeping ash beside the bellows, bound by strict charters and heavy fees. Master the arts of forged iron and luminous stained glass, find your way through guild quotas and price caps and earn your place among the Masters of the Guild Council.",
          F.body, CSS.ink, { wrap: card.w, lineSpacing: 6 });
        var iy = y2 + t.height + 20;
        this.T(card.x, iy, "Name your workshop. Every shop hangs a painted sign:", F.small + 1, CSS.cobalt, { bold: true, wrap: card.w });
        var lab = P ? 190 : 176;
        this.nameBox = { x: card.x + lab, y: iy + (P ? 64 : 34), w: Math.min(card.w, 480) - lab, h: P ? 60 : 50 };
        this.T(card.x, this.nameBox.y + this.nameBox.h / 2, "The Sign of the", F.big - 2, CSS.ink, { origin: [0, 0.5], display: true, bold: true });
        this.box(this.nameBox.x, this.nameBox.y, this.nameBox.w, this.nameBox.h, C.white, 1, C.rule);
        this.ensureNameInput();
        var bw = P ? card.w - 150 : 340;
        this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "The morning bell is ringing  ▶", function () { self.startGame(); }, { fill: C.crimson, stroke: C.gold });
        this.btn(card.x, card.bottom - bh, 130, bh, "◀ Back", function () { self.modal.page = 1; },
          { fill: C.vellumDark, color: CSS.ink, stroke: C.rule });
      }
    }

    // A real text box over the canvas, so phones show their keyboard.
    ensureNameInput() {
      if (this.nameInput) return;
      var parent = this.game.canvas.parentElement;
      if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
      var inp = document.createElement("input");
      inp.type = "text"; inp.maxLength = 20; inp.value = this.lastName || "";
      inp.placeholder = "Anvil & Rose";
      inp.setAttribute("aria-label", "Name your workshop");
      inp.autocomplete = "off";
      inp.style.cssText = "position:absolute;z-index:5;border:0;outline:none;background:transparent;color:#2a2420;" +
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
      var raw = (this.nameInput ? this.nameInput.value : this.lastName || "").trim().replace(/^(the\s+)?sign\s+of\s+(the\s+)?/i, "");
      var name = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "Anvil & Rose";
      this.removeNameInput();
      this.s = R.newGame(name);
      this.tab = "workshop";
      this.showFirstLook("workshop");
    }

    drawNote(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, m.title);
      this.T(card.x, y, m.text, P ? F.small + 1 : F.small + 1, CSS.ink, { wrap: card.w, lineSpacing: 5 });
      var bh = P ? 60 : 50;
      this.btn(card.x + card.w - 200, card.bottom - bh, 200, bh, "Got it", function () { self.modal = null; }, { fill: C.cobalt });
    }

    drawPicker(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, "Bench " + (m.slot + 1) + ": what will you make?");
      // method
      this.T(card.x, y, "1. How will you work?", F.small, CSS.cobalt, { bold: true });
      y += P ? 30 : 26;
      var mw = (card.w - 16) / 3, mh = P ? 50 : 42;
      R.METHODS.forEach(function (me, i) {
        var on = self.method === me.id;
        self.btn(card.x + i * (mw + 8), y, mw, mh, (on ? "✓ " : "") + me.name, function () { self.method = me.id; m.msg = ""; },
          { fill: on ? C.gold : C.vellumDark, color: CSS.ink, stroke: on ? C.ink : C.rule, strokeW: on ? 4 : 2, size: F.small });
      });
      y += mh + 6;
      var cur = R.METHODS.filter(function (me) { return me.id === self.method; })[0];
      var dt = this.T(card.x, y, cur.name + ": " + cur.desc, F.small - 2, this.method === "rushed" ? CSS.crimson : CSS.muted, { wrap: card.w, bold: this.method === "rushed" });
      y += dt.height + 10;
      this.T(card.x, y, "2. Choose what to make (you have " + ["iron", "charcoal", "glass", "lead"].map(function (k) { return s.store[k] + " " + k; }).join(", ") + ")", F.small, CSS.cobalt, { bold: true, wrap: card.w });
      y += P ? 56 : 28;

      var list = R.BLUEPRINTS.slice();
      var rows = [];
      if (R.isJourneyman(s) && s.masterpiece && s.mpStages < R.RULES.masterpieceStages) rows.push("masterpiece");
      list.forEach(function (bp) { rows.push(bp.id); });
      var bh = P ? 58 : 48;
      var bottom = card.bottom - (P ? 64 : 52) - 8;
      var rh = Math.min(P ? 70 : 54, (bottom - y) / rows.length);
      var colW = card.w;
      rows.forEach(function (id) {
        var why = R.whyNotCraft(s, id, self.method);
        var label, sub;
        if (id === "masterpiece") {
          label = "★ Masterpiece: stage " + (s.mpStages + 1) + " of " + R.RULES.masterpieceStages;
          sub = "Needs " + R.matList(R.mpNeeds(s)) + " · +" + R.RULES.masterpieceMastery + " mastery";
        } else {
          var bp = R.BP[id];
          label = bp.name + ": " + R.matList(R.needsFor(id, self.method));
          var mg = self.method === "rushed" ? 0 : self.method === "fine" ? bp.mastery * 2 : bp.mastery;
          sub = bp.rank === "journeyman" && !R.isJourneyman(s) ? "Journeymen only" :
            "Sells for " + bp.price + " fl to " + R.BUYER[bp.buyer].short + " · +" + mg + " mastery";
        }
        self.btn(card.x, y, colW, rh - 6, label, function () {
          var r = R.setBench(s, m.slot, id, id === "masterpiece" ? "standard" : self.method);
          if (r.ok) { self.modal = null; self.flash = r.msg; } else m.msg = r.msg;
        }, { enabled: !why, why: why, fill: id === "masterpiece" ? C.good : self.method === "rushed" ? C.crimson : C.cobalt,
          sub: sub, size: F.small, subSize: F.small - 4 });
        y += rh;
      });
      this.btn(card.x + card.w - 180, card.bottom - (P ? 58 : 48), 180, P ? 58 : 48, "Cancel", function () { self.modal = null; },
        { fill: C.vellumDark, color: CSS.ink, stroke: C.rule });
      if (m.msg) this.cardMsg({ x: card.x, w: card.w - 192 }, card.bottom - (P ? 58 : 48) - (P ? 30 : 0));
    }

    drawAsk(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, "Close the shop for the week?");
      this.T(card.x, y, "Before the Clerk takes your ledger:", F.body, CSS.ink, { wrap: card.w });
      y += 40;
      m.reasons.forEach(function (r) {
        var t = self.T(card.x + 26, y, r, F.body, CSS.ink, { wrap: card.w - 26 });
        self.T(card.x, y, "•", F.body, CSS.crimson, { bold: true });
        y += t.height + 12;
      });
      var bh = P ? 64 : 54;
      var bw = P ? card.w : (card.w - 16) / 2;
      var goTown = this.nextStep().tab === "town";
      this.btn(card.x, card.bottom - (P ? bh * 2 + 12 : bh), bw, bh, goTown ? "Go to the Town Square" : "Go back and set up my bench", function () {
        self.modal = null;
        var st = self.nextStep();
        if (st.act === "pick") self.openPicker(st.slot); else if (st.tab) self.setTab(st.tab);
      }, { fill: C.cobalt, stroke: C.gold });
      this.btn(P ? card.x : card.x + bw + 16, card.bottom - bh, bw, bh, "Close shop anyway", function () { self.modal = null; self.doClose(true); },
        { fill: C.vellumDark, color: CSS.ink, stroke: C.rule });
    }

    drawReport(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, rep = s.report;
      var y = this.cardHeading(card, "The Guild Clerk's Notice", "Week " + rep.week + " · The Sign of the " + s.name);
      var bh = P ? 60 : 50;
      var size = F.small;
      var bullet = function (text, color) {
        var t = self.T(card.x + 22, y, text, size, color || CSS.ink, { wrap: card.w - 22 });
        self.T(card.x, y, "•", size, color || CSS.crimson, { bold: true });
        y += t.height + 8;
      };
      var d = rep.decision && R.DECISION[rep.decision];
      if (m.step === "decision") {
        y = this.cardHeading(card, d.title, "A choice for the Sign of the " + s.name);
        var t = this.T(card.x, y, d.text, F.body, CSS.ink, { wrap: card.w, lineSpacing: 5 });
        y += t.height + 20;
        d.options.forEach(function (o, i) {
          var ok = !o.ok || o.ok(s);
          self.btn(card.x, y, card.w, bh, o.label, function () {
            R.decide(s, i);
            m.step = "review";
          }, { enabled: ok, why: o.why, fill: i === 0 ? C.cobalt : C.slate });
          y += bh + 12;
        });
        this.cardMsg(card, y + 4);
        return;
      }
      rep.warn.forEach(function (l) { bullet(l, CSS.crimson); });
      rep.lines.forEach(function (l) { bullet(l); });
      rep.news.forEach(function (l) { bullet(l, CSS.cobalt); });
      if (rep.result) bullet(rep.result, CSS.good);
      if (s.over) {
        this.btn(card.x + card.w - 240, card.bottom - bh, 240, bh, "Continue  ▶", function () {
          self.modal = { kind: "end", won: s.over.won, reason: s.over.reason };
        }, { fill: C.crimson });
      } else if (d && !rep.decided) {
        this.btn(card.x + card.w - 260, card.bottom - bh, 260, bh, "A choice awaits  ▶", function () { m.step = "decision"; }, { fill: C.crimson, stroke: C.gold });
      } else {
        this.btn(card.x + card.w - (P ? card.w : 320), card.bottom - bh, P ? card.w : 320, bh, "Open the shop for week " + s.week + "  ▶", function () { self.modal = null; },
          { fill: C.cobalt, stroke: C.gold });
      }
    }

    drawChooseMasterpiece(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait;
      var y = this.cardHeading(card, "Choose your masterpiece", "The Guild Council will judge it");
      var t = this.T(card.x, y, "A masterpiece proves you are good enough to be a Master. It takes " + R.RULES.masterpieceStages + " weeks of work on one bench, and the last stage needs 2 silver (only Journeymen may buy it). You can only make one, so choose your trade.",
        F.small + 1, CSS.ink, { wrap: card.w, lineSpacing: 5 });
      y += t.height + 18;
      var bh = P ? 150 : 112;
      R.MASTERPIECES.forEach(function (mp) {
        self.btn(card.x, y, card.w, bh, mp.name, function () { self.flash = R.chooseMasterpiece(s, mp.id); self.modal = null; },
          { fill: mp.trade === "metal" ? C.slate : C.cobalt, stroke: C.gold, size: F.big - 2,
            sub: mp.what + "\nEach stage: " + R.matList(mp.stage) + ". Last stage: " + R.matList(mp.last) + ".", subSize: F.small - 2 });
        y += bh + 14;
      });
      var cb = P ? 58 : 48;
      this.btn(card.x + card.w - 180, card.bottom - cb, 180, cb, "Not yet", function () { self.modal = null; },
        { fill: C.vellumDark, color: CSS.ink, stroke: C.rule });
    }

    drawVote(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait;
      var y = this.cardHeading(card, "Your first vote on the Council", "The Guild Council accepts your " + R.MP[s.masterpiece].name);
      var t = this.T(card.x, y, "You will pay the " + R.RULES.endowment + "-florin Charter Endowment and become a Master. Before the seal is pressed, the Council asks for your first vote. Young craftsmen want looser rules. Old masters want the charter kept strict. How do you vote?",
        F.small + 1, CSS.ink, { wrap: card.w, lineSpacing: 5 });
      y += t.height + 18;
      var bh = P ? 150 : 104;
      var opts = [
        { id: "uphold", label: "Uphold the strict charter", sub: "Keep high price floors and tight quotas. Veteran artisans stay safe, but newcomers find it hard to rise.", fill: C.crimson },
        { id: "open", label: "Open the market", sub: "Loosen quotas and allow competitive prices. Young workshops get a chance, but prices and quality may become a free-for-all.", fill: C.cobalt }
      ];
      opts.forEach(function (o) {
        self.btn(card.x, y, card.w, bh, o.label, function () {
          R.presentMasterpiece(s, o.id);
          self.modal = { kind: "end", won: true, reason: "master" };
        }, { fill: o.fill, stroke: C.gold, size: F.big - 2, sub: o.sub, subSize: F.small - 1 });
        y += bh + 14;
      });
      var cb = P ? 58 : 48;
      this.btn(card.x + card.w - 180, card.bottom - cb, 180, cb, "Not yet", function () { self.modal = null; },
        { fill: C.vellumDark, color: CSS.ink, stroke: C.rule });
    }

    drawEnd(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal;
      var title = m.won ? "Master of the Guild" : m.reason === "time" ? "A Journeyman for Life" : "Struck from the Rolls";
      var y = this.cardHeading(card, title, "Week " + Math.min(s.week, R.RULES.lastWeek) + " · The Sign of the " + s.name);
      var text = m.won
        ? "The guild's seal is pressed into warm wax beside your name. From sweeping cinders beside the forge to sitting on the high council as Master of the Sign of the " + s.name + ", you have mastered both hammer and charter, proving that true skill thrives even within the tightest walls."
        : m.reason === "time"
          ? "A year has passed and the Council has not called your name. Like many real journeymen, you will work for day wages in another master's shop for the rest of your life. In most towns, only a few journeymen ever became masters."
          : "The Guild Warden breaks your workshop sign over his knee in the town square. You are struck from the rolls, and your tools are seized to pay your debts: a grim reminder that in a chartered town, no one trades outside the guild's seal." +
            (m.reason === "bankrupt" ? " (You missed your dues twice in a row.)" : " (Your guild standing fell to zero.)");
      var t = this.T(card.x, y, text, F.small + 1, CSS.ink, { wrap: card.w, lineSpacing: 4 });
      y += t.height + 12;
      var st = s.stats;
      var ledger = [
        "Florins earned: " + st.earned + " · pieces made: " + st.made,
        "Inspections: " + st.inspections + " (passed " + st.passed + ") · pieces smashed: " + st.smashed,
        "Fines paid: " + st.fines + " florins (" + st.alleyFines + " for the black market) · alley deals: " + st.alley,
        "Craft mastery " + s.mastery + " · Guild standing " + s.standing + (s.masterpiece ? " · Masterpiece: " + s.mpStages + "/" + R.RULES.masterpieceStages : "")
      ];
      if (s.vote) ledger.push("Your Council vote: " + (s.vote === "uphold" ? "Uphold the strict charter" : "Open the market"));
      this.T(card.x, y, "GUILD LEDGER SUMMARY", F.small - 1, CSS.crimson, { bold: true });
      y += 24;
      var lt = this.T(card.x, y, ledger.join("\n"), F.small - 2, CSS.ink, { wrap: card.w, lineSpacing: 3 });
      y += lt.height + 10;
      if (!this.fact) {
        this.fact = s.vote ? "Guilds kept their charters for centuries. France abolished its guilds in 1791, during the French Revolution, and many other countries followed in the 1800s."
          : Phaser.Utils.Array.GetRandom(R.FACTS);
      }
      this.T(card.x, y, "From history: " + this.fact, F.small - 2, CSS.muted, { wrap: card.w });
      var bh = P ? 60 : 50;
      var summary = m.won ? "The Sign of the " + s.name + " became a Master workshop in " + s.week + " weeks"
        : "The Sign of the " + s.name + " lasted " + Math.min(s.week, R.RULES.lastWeek) + " weeks";
      var bw1 = P ? (card.w - 12) / 2 : 220;
      this.btn(card.x, card.bottom - bh, bw1, bh, "Play again", function () {
        self.scene.restart({ game: self.gameEntry });
      }, { fill: C.crimson });
      var bw = P ? (card.w - 12) / 2 : 260;
      this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Back to the journeys", function () {
        GHG.finish(self, { won: m.won, summary: summary });
      }, { fill: C.cobalt });
    }
  }

  GuildSeal.rules = Rules; // for tests and curious players in the console
  GHG.registerScene(SLUG, GuildSeal);
})();
