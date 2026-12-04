/*
  Cisterns & Incense: The Nabataean Trade Empire
  (games/nabataean-trade/scene.js)

  312 BC to AD 106 (and, for experts, on to the earthquake of AD 363). Lead a Nabataean
  clan in the desert of southern Jordan. Water is the hard limit on everything: build
  hidden cisterns, dams and pipelines; guard the Incense Road from Arabia to Gaza and
  Damascus; set tolls that make you rich without driving merchants onto Red Sea ships;
  and keep the great powers around you friendly, or at least thirsty.
  Time moves only when you press "Seal the Royal Ledger". Each turn is about 20 years.

  This file has two halves:
    1. The rules (plain JavaScript, no Phaser). They also run in Node for balance tests:
       require("./scene.js") returns them.
    2. The Phaser scene, registered with the hub as "nabataean-trade".

  No saving: every game starts fresh (project rule).
*/
(function () {
  "use strict";
  var SLUG = "nabataean-trade";

  // =====================================================================
  // 1. RULES
  // =====================================================================

  // The turns. Each one is a year the game stops at. There is no year 0: 1 BC is followed by AD 1.
  var YEARS = [-312, -300, -280, -260, -240, -220, -200, -180, -160, -140, -120, -100, -85, -62, -40, -26, -10, 10, 30, 50, 70, 90, 106];
  var LONG_YEARS = [130, 170, 210, 250, 290, 330, 363]; // the expert run to the earthquake

  var RULES = {
    start: { water: 60, treasury: 150, people: 1200, concealment: 85, monopoly: 80, cisterns: 2, riders: [1, 1, 1] },
    baseCapacity: 50, capPerCistern: 25, maxCisterns: 8,
    catchBase: 24, catchPerCistern: 6, catchDams: 15, springPerPipe: 12,
    evapBase: 0.25, evapPerCistern: 0.025, evapMin: 0.06,
    leak: 0.08, leakMortar: 0.02,
    peoplePerWater: 250,          // one unit of water a turn keeps 250 people
    caravanWater: 0.05,           // water per unit of caravan trade
    stationWater: 3,              // water each waystation uses a turn
    riderCost: 6, stationCost: 30, stationUpkeep: 2, maxRiders: 2,
    tariff: { low: 0.4, fair: 0.6, high: 0.85 },
    tariffShare: { low: 4, fair: 0, high: -7 },
    openTrade: { hidden: 0.7, balanced: 1, open: 1.3 },
    openGrowth: { hidden: 0.25, balanced: 0.4, open: 0.55 },
    openCraft: { hidden: 0.0005, balanced: 0.0015, open: 0.003 },
    openConceal: { hidden: 90, balanced: 60, open: 30 },
    decay: 4,                     // court relations fall this much each turn
    debtTurns: 2                  // a second turn in debt in a row ends the game
  };

  var OPENNESS = [
    { id: "hidden", name: "Hidden stronghold", short: "Hidden",
      desc: "Few strangers may enter. Your cisterns stay secret, but fewer caravans and craftsmen come." },
    { id: "balanced", name: "Guarded market", short: "Guarded",
      desc: "Merchants may trade, but guides keep the side valleys and cisterns secret." },
    { id: "open", name: "Open caravan city", short: "Open",
      desc: "Everyone is welcome. Big tolls and busy workshops, but spies learn your secrets." }
  ];
  var TARIFFS = [
    { id: "low", name: "Low tolls", desc: "Less silver per camel, but merchants love your road (incense share rises)." },
    { id: "fair", name: "Fair tolls", desc: "A steady price merchants accept." },
    { id: "high", name: "High tolls", desc: "More silver now, but merchants start sending cargo by sea (share falls fast)." }
  ];

  // Water works and monuments. from: the first year it can be built.
  var PROJECTS = [
    { id: "cistern", name: "Hidden rock-cut cistern", cost: 40, max: RULES.maxCisterns,
      what: "+25 storage. Catches more rain and loses less to the sun." },
    { id: "dams", name: "Check dams in the wadis", cost: 60, max: 1,
      what: "Low stone walls slow floods: +15 rain caught, half the flood damage." },
    { id: "mortar", name: "Waterproof plaster", cost: 70, max: 1,
      what: "Lines every cistern. Leaks drop from 8% to 2%. Cisterns survive earthquakes." },
    { id: "pipe", name: "Clay pipeline from the spring", cost: 80, max: 2, from: -150,
      what: "+12 water every turn from the spring at Ain Musa, rain or not." },
    { id: "tunnel", name: "Siq flood dam & tunnel", cost: 150, max: 1, from: -50, needs: "dams",
      what: "Turns flash floods into stored water, and keeps the Siq safe for caravans." },
    { id: "monument", name: "Carve a great monument", cost: 100, max: 3, from: -30,
      what: "Fame brings merchants (+4 share) and pleases kings, but strangers come to look (less hidden)." }
  ];
  var PROJECT = {};
  PROJECTS.forEach(function (p) { PROJECT[p.id] = p; });
  var MONUMENTS = [
    { name: "the Great Temple", from: -30 },
    { name: "the Treasury (Al-Khazneh)", from: 1 },
    { name: "the Monastery (Ad-Deir)", from: 40 }
  ];

  // The three legs of the Incense Road.
  var LEGS = [
    { id: "south", name: "South leg", from: "Arabia Felix", to: "Hegra", risk: 0.1,
      note: "The longest, hottest stretch, from the incense lands of Yemen and Oman north to the oasis of Hegra." },
    { id: "middle", name: "Middle leg", from: "Hegra", to: "Petra", risk: 0.05,
      note: "Desert and lava fields between Hegra and Petra. Raiders know every well." },
    { id: "north", name: "North leg", from: "Petra", to: "Gaza and Damascus", risk: 0,
      note: "From Petra to the port of Gaza on the Mediterranean, and north to Damascus." }
  ];

  // The great powers. tribute: what they ask when an army comes.
  var COURTS = {
    antigonids: { name: "Antigonus the One-Eyed", short: "Antigonids", ref: "the Antigonids", pl: true, army: 45, tribute: 60, gift: 20,
      who: "A general of Alexander the Great who wants all of Alexander's empire." },
    ptolemies: { name: "The Ptolemies of Egypt", short: "Ptolemies", ref: "the Ptolemies", pl: true, army: 50, tribute: 80, gift: 20, egypt: true,
      who: "Greek kings of Egypt. Their Red Sea ports compete with your road." },
    seleucids: { name: "The Seleucid kings", short: "Seleucids", ref: "the Seleucids", pl: true, army: 55, tribute: 100, gift: 25,
      who: "Greek kings who rule Syria from Antioch." },
    hasmoneans: { name: "The Hasmonean kings", short: "Hasmoneans", ref: "the Hasmoneans", pl: true, army: 45, tribute: 90, gift: 25, marry: true,
      who: "Jewish kings of Judea, your neighbors to the northwest." },
    herodians: { name: "King Herod's family", short: "Herodians", ref: "the Herodians", pl: true, army: 55, tribute: 120, gift: 30, marry: true,
      who: "Kings of Judea under Rome. Herod's own mother was a Nabataean." },
    rome: { name: "Rome", short: "Rome", ref: "Rome", pl: false, army: 80, tribute: 300, gift: 40,
      who: "The Republic, then the Empire, that is swallowing the whole Mediterranean." }
  };
  // ref: how a sentence names the court ("the Ptolemies", "Rome"). pl: takes a plural verb.
  function courtRef(k, cap) { var r = COURTS[k].ref; return cap ? r.charAt(0).toUpperCase() + r.slice(1) : r; }
  function courtVerb(k, plural, singular) { return COURTS[k].pl ? plural : singular; }
  function courtsAt(year) {
    if (year >= 106) return [];
    if (year < -301) return ["antigonids"];
    if (year < -200) return ["ptolemies"];
    if (year < -129) return ["seleucids", "ptolemies"];
    if (year < -63) return ["hasmoneans", "ptolemies"];
    if (year < -37) return ["rome", "hasmoneans"];
    return ["rome", "herodians"];
  }
  // Who holds the Egyptian Red Sea ports (and so pushes the sea route).
  function egyptHolder(year) { return year < -30 ? "ptolemies" : "rome"; }

  // How much incense trade passes through Arabia each turn (before your share of it).
  function tradeAt(year) {
    var pts = [[-312, 100], [-200, 140], [-100, 190], [-30, 250], [60, 260], [106, 220], [200, 150], [363, 80]];
    for (var i = 1; i < pts.length; i++) {
      if (year <= pts[i][0]) {
        var a = pts[i - 1], b = pts[i], k = (year - a[0]) / (b[0] - a[0]);
        return Math.round(a[1] + (b[1] - a[1]) * Math.max(0, k));
      }
    }
    return 80;
  }
  // Red Sea ships take this much of your share every turn.
  function seaPressure(year) {
    if (year < -280) return 0;
    if (year < -100) return 1;
    if (year < -30) return 3;
    return 5;
  }

  var FACTS = [
    "A Greek writer, Diodorus, said the Nabataeans dug cisterns with narrow mouths, sealed them and marked them with signs only they knew. Enemies chasing them into the desert died of thirst.",
    "Diodorus also wrote that early Nabataeans were forbidden to build houses or plant crops, so that no enemy could force them to stay and obey.",
    "Frankincense and myrrh are dried tree sap from southern Arabia and Somalia. They were burned in temples all over the Roman world, and worth more than their weight in many spices.",
    "Petra gets very little rain, but when it does rain, water rushes down the bare rock in flash floods. Nabataean engineers caught it with dams, channels and hundreds of cisterns.",
    "The Siq is a narrow canyon over 1 km long. It was the main way into Petra, and in places it is only about 3 meters wide.",
    "The Nabataeans wrote in their own alphabet. The Arabic alphabet grew out of Nabataean writing.",
    "A clay pipe and a rock-cut channel ran along the walls of the Siq, carrying spring water into the city.",
    "At its height, in the 1st century AD, Petra may have been home to 20,000 or more people.",
    "Hegra (Mada'in Salih, in Saudi Arabia) was the Nabataeans' great southern city. It has more than 100 carved tombs.",
    "Flash floods in Petra's canyons could drown travelers who didn't know the land. The Nabataeans turned that same water into their reservoir.",
    "Incense was the perfect desert cargo: high value and low bulk. A camel could carry a small fortune of it, and it never spoiled in the heat.",
    "Rome preferred to ship goods through its own Egyptian ports, and later along roads through Bostra and Palmyra. Petra lost trade even though its water still flowed.",
    "Greek ships sailing from Egypt's Red Sea ports learned to ride the monsoon winds to India and back. That sea route slowly took trade away from the desert caravans."
  ];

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
  function clamp(v, lo, hi) { return Math.max(lo == null ? 0 : lo, Math.min(hi == null ? 100 : hi, v)); }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function fmtYear(y) { return y < 0 ? -y + " BC" : "AD " + y; }
  function commas(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  function newGame(name, rng) {
    var st = RULES.start, rel = {};
    Object.keys(COURTS).forEach(function (k) { rel[k] = 50; });
    return {
      name: name || "House of Aretas", turn: 0, year: YEARS[0], long: false,
      water: st.water, treasury: st.treasury, people: st.people,
      concealment: st.concealment, monopoly: st.monopoly,
      openness: "hidden", tariff: "fair",
      built: { cistern: st.cisterns, dams: 0, mortar: 0, pipe: 0, tunnel: 0, monument: 0 },
      riders: st.riders.slice(), stations: [0, 0, 0],
      rel: rel, married: {}, courtDone: false, damascus: false, lentRome: false,
      debt: 0, lastRain: null, pending: null, report: null, over: null,
      rng: rng || Math.random,
      stats: { tolls: 0, crafts: 0, floods: 0, droughts: 0, armies: 0, hid: 0, paid: 0, peak: st.people }
    };
  }

  function capacity(s) {
    return RULES.baseCapacity + RULES.capPerCistern * s.built.cistern + (s.built.tunnel ? 30 : 0);
  }
  function catchNormal(s) {
    return RULES.catchBase + RULES.catchPerCistern * s.built.cistern + (s.built.dams ? RULES.catchDams : 0);
  }
  function spring(s) { return RULES.springPerPipe * s.built.pipe; }
  function evapRate(s) { return Math.max(RULES.evapMin, RULES.evapBase - RULES.evapPerCistern * s.built.cistern); }
  function leakRate(s) { return s.built.mortar ? RULES.leakMortar : RULES.leak; }
  function resilience(s) {
    return Math.min(100, 15 + 4 * s.built.cistern + (s.built.mortar ? 30 : 0) + (s.built.tunnel ? 10 : 0) + (s.built.dams ? 5 : 0));
  }
  // How many people the water works can keep in a normal year.
  function carrying(s) {
    return Math.round(RULES.peoplePerWater * (catchNormal(s) + spring(s)) * 0.85);
  }
  function legSafety(s, i) {
    var r = [0.7, 0.88, 1][s.riders[i]] + (s.stations[i] ? 0.08 : 0) - LEGS[i].risk;
    return Math.min(1, Math.max(0.4, r));
  }
  function safety(s) { return (legSafety(s, 0) + legSafety(s, 1) + legSafety(s, 2)) / 3; }
  function upkeep(s) {
    var r = s.riders[0] + s.riders[1] + s.riders[2];
    var st = s.stations[0] + s.stations[1] + s.stations[2];
    return r * RULES.riderCost + st * RULES.stationUpkeep;
  }
  function romanShare(s) { return s.year >= 106 ? 0.5 : 1; } // after 106, Rome takes half the tolls
  function caravanVolume(s) {
    return tradeAt(s.year) * (s.monopoly / 100) * RULES.openTrade[s.openness] * safety(s) * (s.damascus ? 1.1 : 1) * (s.built.tunnel ? 1.05 : 1);
  }
  function tollIncome(s) { return Math.round(caravanVolume(s) * RULES.tariff[s.tariff] * romanShare(s)); }
  function craftIncome(s) { return Math.round(s.people * RULES.openCraft[s.openness]); }
  function waterUse(s) {
    return Math.round(s.people / RULES.peoplePerWater + caravanVolume(s) * RULES.caravanWater +
      RULES.stationWater * (s.stations[0] + s.stations[1] + s.stations[2]));
  }
  function shareChange(s) {
    var d = RULES.tariffShare[s.tariff] - seaPressure(s.year);
    for (var i = 0; i < 3; i++) {
      if (legSafety(s, i) < 0.8) d -= 2;
      if (s.stations[i]) d += 1;
    }
    var eg = egyptHolder(s.year);
    if (s.year < 106 && s.year >= -280 && s.rel[eg] < 35) d -= 2;
    return d;
  }
  // What a normal year would do. Shown to the player so the math is never hidden.
  function forecast(s) {
    var cap = capacity(s);
    var w = Math.min(cap, s.water + catchNormal(s) + spring(s));
    var use = waterUse(s);
    w -= use;
    var lost = Math.round(Math.max(0, w) * (evapRate(s) + leakRate(s)));
    var water = Math.round(w - lost);
    var silver = tollIncome(s) + craftIncome(s) - upkeep(s);
    return { inflow: catchNormal(s) + spring(s), use: use, lost: lost, water: water, silver: silver,
      share: shareChange(s), dry: Math.round(water - catchNormal(s) * 0.5) };
  }

  function builtOf(s, id) { return s.built[id] || 0; }
  function projectCost(s, id) {
    var p = PROJECT[id];
    return id === "monument" ? p.cost + 40 * s.built.monument : p.cost;
  }
  function projectName(s, id) {
    if (id === "monument" && s.built.monument < 3) return "Carve " + MONUMENTS[s.built.monument].name;
    return PROJECT[id].name;
  }
  // null if it can be built now, otherwise the reason why not.
  function whyNotBuild(s, id) {
    var p = PROJECT[id];
    if (builtOf(s, id) >= p.max) return id === "cistern" ? "You have dug all " + p.max + " cisterns the valley can hold." :
      id === "monument" ? "All three great monuments are carved." : "You have already built this.";
    var from = id === "monument" ? MONUMENTS[s.built.monument].from : p.from;
    if (from != null && s.year < from) return "Your engineers don't know how yet. It can be built from " + fmtYear(from) + ".";
    if (p.needs && !s.built[p.needs]) return "Build the " + PROJECT[p.needs].name.toLowerCase() + " first.";
    if (id === "monument" && s.openness === "hidden") return "A hidden stronghold carves no monuments for strangers to see. Choose Guarded or Open first.";
    var c = projectCost(s, id);
    if (s.treasury < c) return "It costs " + c + " talents of silver. You have " + s.treasury + ".";
    return null;
  }
  function build(s, id) {
    var why = whyNotBuild(s, id);
    if (why) return { ok: false, msg: why };
    var c = projectCost(s, id), name = projectName(s, id);
    s.treasury -= c;
    s.built[id] += 1;
    if (id === "monument") {
      s.monopoly = clamp(s.monopoly + 4, 5, 95);
      s.concealment = clamp(s.concealment - 8);
      courtsAt(s.year).forEach(function (k) { s.rel[k] = clamp(s.rel[k] + 6); });
      return { ok: true, msg: "Your stonecutters " + name.replace(/^Carve /, "carve ") + " into the rose-red cliff (-" + c + " talents). Merchants and kings hear of it." };
    }
    return { ok: true, msg: "Built: " + name + " (-" + c + " talents)." };
  }

  function setRiders(s, i, n) {
    s.riders[i] = Math.max(0, Math.min(RULES.maxRiders, n));
  }
  function whyNotStation(s, i) {
    if (s.stations[i]) return "This leg already has a waystation.";
    if (s.treasury < RULES.stationCost) return "A waystation costs " + RULES.stationCost + " talents. You have " + s.treasury + ".";
    return null;
  }
  function buildStation(s, i) {
    var why = whyNotStation(s, i);
    if (why) return why;
    s.treasury -= RULES.stationCost;
    s.stations[i] = 1;
    return "A walled caravan stop with a well now guards the " + LEGS[i].name.toLowerCase() + " (-" + RULES.stationCost + " talents). It uses " + RULES.stationWater + " water a turn.";
  }

  // Court actions. One a turn, for all courts together.
  var ACTIONS = [
    { id: "gift", name: "Send gifts of incense and silver" },
    { id: "marry", name: "Arrange a royal marriage" },
    { id: "lend", name: "Lend camel riders for their wars" }
  ];
  function giftCost(k) { return COURTS[k].gift; }
  function whyNotAct(s, k, act) {
    if (s.courtDone) return "Your ambassadors have already gone out this turn. Seal the ledger to send more.";
    if (act === "gift" && s.treasury < giftCost(k)) return "Gifts cost " + giftCost(k) + " talents. You have " + s.treasury + ".";
    if (act === "marry") {
      if (!COURTS[k].marry) return k === "rome" ? "Rome makes treaties, not royal marriages." : "The " + COURTS[k].short + " won't marry a princess of a desert clan.";
      if (s.married[k]) return "A princess of your house is already married into this family.";
      if (s.rel[k] < 40) return "They won't agree while relations are below 40. Send gifts first.";
    }
    if (act === "lend") {
      if (s.riders[0] + s.riders[1] + s.riders[2] < 2) return "You need at least 2 riders guarding the road to spare some.";
      if (s.treasury < 15) return "Feeding the riders on campaign costs 15 talents. You have " + s.treasury + ".";
    }
    return null;
  }
  function act(s, k, a) {
    var why = whyNotAct(s, k, a);
    if (why) return why;
    s.courtDone = true;
    var c = COURTS[k];
    if (a === "gift") {
      s.treasury -= giftCost(k); s.rel[k] = clamp(s.rel[k] + 15);
      return "Camels loaded with frankincense and silver reach " + courtRef(k) + " (-" + giftCost(k) + " talents, relations +15).";
    }
    if (a === "marry") {
      s.married[k] = true; s.rel[k] = clamp(s.rel[k] + 25);
      return "A princess of the " + s.name + " marries into the " + c.short + " (relations +25). Family ties can help, or hurt, later.";
    }
    s.treasury -= 15; s.rel[k] = clamp(s.rel[k] + 12);
    if (k === "rome") s.lentRome = true;
    return "Your camel riders ride with " + courtRef(k) + " (-15 talents, relations +12).";
  }

  // ---------- armies and history events ----------
  function hideChance(s, k) {
    var wf = s.water / capacity(s);
    var p = (s.concealment * 0.6 + wf * 45 + s.built.cistern * 2 - COURTS[k].army * 0.5 + 15) / 100;
    return Math.max(0.05, Math.min(0.95, p));
  }
  function tributeOf(k) { return COURTS[k].tribute; }

  function armyPending(s, k, why) {
    var c = COURTS[k];
    return { kind: "army", court: k, title: courtRef(k, true) + courtVerb(k, " march", " marches") + " on Petra", text: why,
      options: [
        { id: "hide", label: "Quiet defiance: vanish into the desert", note: "Take the people, herds and silver to hidden cisterns and wait for the army to go thirsty." },
        { id: "pay", label: "Pay " + tributeOf(k) + " talents of tribute", note: "Buy peace and friendship." }
      ] };
  }

  // Scripted moments, by the year of the turn they happen in.
  function scripted(s) {
    var y = s.year;
    if (y === -312) return armyPending(s, "antigonids",
      "Antigonus the One-Eyed sends his officer Athenaeus with 4,000 foot soldiers and 600 horsemen to seize the Nabataeans' herds and silver. Then his son Demetrius comes with more. How does your clan answer?");
    if (y === -85) return { kind: "choice", id: "damascus", title: "Damascus asks for a king",
      text: "The people of Damascus are tired of the weak Seleucid kings and afraid of their neighbors. They invite your king to rule them, as Aretas III really did around 85 BC.",
      options: [
        { id: "yes", label: "Rule Damascus", note: "Caravans gain a great northern market (+10% trade), but Rome will notice you (-10 Rome)." },
        { id: "no", label: "Stay in the desert", note: "No new trade, and no new enemies." }
      ] };
    if (y === -62) return armyPending(s, "rome",
      "Pompey has conquered Syria for Rome. His officer Marcus Scaurus marches on Petra. In history, the Nabataean king paid him 300 talents of silver to leave.");
    if (y === -40 && s.rel.herodians < 60) return armyPending(s, "herodians",
      "King Herod of Judea goes to war with you over unpaid debts, around 32 BC. Then, in 31 BC, a great earthquake shakes the whole region.");
    if (y === -26) return { kind: "choice", id: "gallus", title: "Rome wants to reach Arabia Felix",
      text: "The Roman governor of Egypt, Aelius Gallus, plans to march 10,000 soldiers to the incense lands of Yemen. Rome asks for Nabataean guides and soldiers. Your minister, Syllaeus, whispers that if Rome reaches the incense, your road is finished.",
      options: [
        { id: "help", label: "Send 1,000 riders and honest guides", note: "Costs 30 talents. Rome is pleased (+15 Rome)." },
        { id: "trick", label: "Send guides who take the long way", note: "The march fails and your road is safe (+6 share), but Rome may find out (-20 Rome)." }
      ] };
    if (y === 30 && s.married.herodians) return { kind: "choice", id: "antipas", title: "An insult from Herod Antipas",
      text: "Herod Antipas, ruler of Galilee, has sent your princess home so he can marry Herodias. In history, around AD 36, King Aretas IV went to war over it and beat Antipas's army.",
      options: [
        { id: "war", label: "Go to war, as Aretas IV did", note: "Needs riders on the road. Wins honor, but Rome dislikes wars it didn't order (-10 Rome)." },
        { id: "peace", label: "Swallow the insult", note: "Keep the peace (Herodians -10)." }
      ] };
    return null;
  }
  function randomArmy(s) {
    var courts = courtsAt(s.year), rng = s.rng;
    for (var i = 0; i < courts.length; i++) {
      var k = courts[i];
      var p = s.rel[k] < 40 ? (40 - s.rel[k]) / 100 : 0;
      if (s.openness === "open" && s.treasury > 300) p += 0.06;
      if (p > 0 && rng() < p) return armyPending(s, k, courtRef(k, true) + courtVerb(k, " think", " thinks") + " you have grown rich and rude. Relations are " + s.rel[k] + ". An army is coming down the King's Highway toward Petra.");
    }
    return null;
  }

  // Seal the Royal Ledger: about 20 years pass, and the scribes write it up.
  function advance(s) {
    var rng = s.rng, lines = [], warn = [], cap = capacity(s);
    var year = s.year;
    var startWater = s.water;

    // 1. Winter rains and flash floods.
    var r = rng(), rain;
    if (s.long && year === 330) r = 0.5;
    if (r < 0.25) rain = "dry"; else if (r < 0.68) rain = "normal"; else if (r < 0.9) rain = "wet"; else rain = "flood";
    var mult = { dry: 0.4, normal: 1, wet: 1.4, flood: 1.7 }[rain];
    var caught = Math.round(catchNormal(s) * mult) + spring(s);
    s.lastRain = rain;
    if (rain === "dry") { s.stats.droughts++; warn.push("A long drought: your valleys caught only " + caught + " water."); }
    else if (rain === "flood") {
      s.stats.floods++;
      if (s.built.tunnel) { caught += 25; lines.push("Huge flash floods roared down the wadis. Your Siq dam sent them through the tunnel and into the cisterns (+25 extra)."); }
      else {
        var loss = Math.round(s.people * (s.built.dams ? 0.04 : 0.08));
        var silverLoss = s.built.dams ? 10 : 25;
        s.people -= loss; s.treasury -= silverLoss;
        warn.push("Flash floods roared through the Siq! " + commas(loss) + " people and " + silverLoss + " talents of goods were swept away" + (s.built.dams ? " (your check dams halved the damage)." : ". Check dams would have slowed the water."));
        lines.push("The floods still filled your cisterns: " + caught + " water caught.");
      }
    } else lines.push((rain === "wet" ? "A wet winter" : "Normal winter rains") + ": " + caught + " water caught" + (spring(s) ? " (with " + spring(s) + " from the spring pipeline)." : "."));
    var w = s.water + caught;
    if (w > cap) { lines.push("Your cisterns overflowed: " + (w - cap) + " water ran off into the sand. More cisterns would have kept it."); w = cap; }

    // 2. Caravans pass, and everyone drinks.
    var vol = caravanVolume(s);
    var use = waterUse(s);
    var tolls = tollIncome(s), crafts = craftIncome(s);
    if (use > w) {
      // not enough water for everyone: the caravans are turned away first
      var cw = vol * RULES.caravanWater, short = use - w;
      var cut = Math.min(1, short / Math.max(1, cw));
      tolls = Math.round(tolls * (1 - cut));
      use = Math.round(use - Math.min(short, cw));
      warn.push("Not enough water for the caravans! Many were turned away thirsty, and their tolls were lost.");
    }
    w -= use;
    // 3. Summer sun and leaks.
    var evap = Math.round(Math.max(0, w) * evapRate(s)), leak = Math.round(Math.max(0, w) * leakRate(s));
    w -= evap + leak;
    lines.push("People, herds and caravans drank " + use + ". The summer sun took " + evap + " and leaks took " + leak + (s.built.mortar ? "." : " (waterproof plaster would stop most leaks)."));
    s.water = Math.max(0, Math.round(w));

    // 4. Silver.
    var paid = upkeep(s);
    s.treasury += tolls + crafts - paid;
    s.stats.tolls += tolls; s.stats.crafts += crafts;
    lines.push("Incense tolls +" + tolls + (s.year >= 106 ? " (after Rome's half)" : "") + ", workshops +" + crafts + ", riders and waystations -" + paid + " talents.");
    for (var i = 0; i < 3; i++) {
      if (legSafety(s, i) < 0.8 && rng() < 0.6) warn.push("Raiders struck caravans on the " + LEGS[i].name.toLowerCase() + " (" + LEGS[i].from + " to " + LEGS[i].to + "). It needs riders or a waystation.");
    }

    // 5. Share of the incense trade.
    var ds = shareChange(s);
    var before = s.monopoly;
    s.monopoly = clamp(s.monopoly + ds, 5, 95);
    if (s.monopoly !== before) {
      var why = [];
      if (s.tariff === "high") why.push("your high tolls");
      if (seaPressure(year) >= 3) why.push("Red Sea ships sailing to Egypt's ports of Myos Hormos and Berenice");
      lines.push("Your share of the incense trade " + (ds > 0 ? "rose" : "fell") + " from " + before + "% to " + s.monopoly + "%" + (ds < 0 && why.length ? ", because of " + why.join(" and ") : "") + ".");
    }

    // 6. People.
    var K = carrying(s), before2 = s.people;
    var frac = s.water / capacity(s);
    if (s.water < capacity(s) * 0.05 || s.people > K) {
      s.people = Math.round(s.people * 0.88);
      warn.push("Water is too scarce: " + commas(before2 - s.people) + " people left the valley. Build more water works.");
    } else {
      var g = RULES.openGrowth[s.openness] + (s.built.pipe ? 0.05 : 0);
      s.people = Math.round(Math.min(K, s.people + g * s.people * (1 - s.people / K) + (frac > 0.3 ? 60 : 0)));
      if (s.people > before2) lines.push("Petra grew to " + commas(s.people) + " people. Your water can keep about " + commas(K) + ".");
    }
    s.stats.peak = Math.max(s.stats.peak, s.people);

    // 7. Secrets and courts.
    var target = RULES.openConceal[s.openness] - 8 * s.built.monument;
    s.concealment = Math.round(s.concealment + (target - s.concealment) * 0.4);
    courtsAt(year).forEach(function (k) { s.rel[k] = clamp(s.rel[k] - RULES.decay); });

    // 8. The long run: earthquake.
    var news = [];
    if (s.long && year === 330) {
      s.pending = { kind: "quake" };
    } else {
      s.pending = scripted(s) || randomArmy(s);
    }
    if (year === -180) news.push("Around 169 BC, a Jewish book (2 Maccabees) names \"Aretas, ruler of the Arabs\": the first Nabataean king we know by name.");
    if (s.long && year === 106) news.push("Rome builds a new paved road, the Via Nova Traiana, from Bostra to the Red Sea (AD 111–114). More trade now goes north to Bostra and Palmyra.");
    if (s.long && year === 130) news.push("Emperor Hadrian visits in AD 130 and renames the city Hadriane Petra.");

    // 9. Debt.
    if (s.treasury < 0) {
      s.debt++;
      if (s.debt < RULES.debtTurns) warn.push("Your treasury is in debt (" + s.treasury + " talents)! If it is still below 0 next turn, the kingdom goes bankrupt. Cut riders, lower costs or raise tolls.");
    } else s.debt = 0;

    var idx;
    if (!s.long) { idx = YEARS.indexOf(year); s.year = YEARS[idx + 1]; }
    else { idx = LONG_YEARS.indexOf(year); s.year = idx < 0 ? LONG_YEARS[0] : LONG_YEARS[idx + 1]; }
    s.turn++;
    s.courtDone = false;
    s.report = { from: year, to: s.year, lines: lines, warn: warn, news: news, rain: rain,
      water: [startWater, s.water], result: null, decided: !s.pending };
    checkEnd(s);
    if (s.over) s.pending = null;
    return s.report;
  }

  // Answer a pending army, choice or earthquake.
  function decide(s, optId) {
    var p = s.pending, out = "", rng = s.rng;
    if (!p) return "";
    if (p.kind === "army") {
      var k = p.court, c = COURTS[k];
      s.stats.armies++;
      if (optId === "pay") {
        var t = tributeOf(k);
        if (s.treasury < t) return "You need " + t + " talents. You have " + s.treasury + ".";
        s.treasury -= t; s.rel[k] = clamp(s.rel[k] + 10); s.stats.paid += t;
        out = "You paid " + t + " talents. " + courtRef(k, true) + courtVerb(k, " march", " marches") + " home, friendlier than before (relations +10).";
      } else {
        var ch = hideChance(s, k);
        if (rng() < ch) {
          s.stats.hid++;
          s.rel[k] = clamp(s.rel[k] - 5);
          out = "Your people vanished into the desert. The army found empty tents and dry wells, and went home thirsty and empty-handed.";
          if (k === "antigonids") out += " (In 312 BC, the Nabataeans even caught Athenaeus's tired army and destroyed it. Then they talked Demetrius into leaving.)";
        } else if (s.water < capacity(s) * 0.15 && s.concealment < 40) {
          s.over = { won: false, reason: "conquest", court: k };
          out = "The army forced the Siq. With your cisterns nearly dry and your hiding places known, Petra could not hold out.";
        } else {
          var lost = Math.round(Math.max(0, s.treasury) * 0.4);
          s.treasury -= lost; s.people = Math.round(s.people * 0.9);
          s.concealment = clamp(s.concealment - 15);
          out = "Spies led the army to some of your hiding places. They carried off " + lost + " talents and many captives before the heat drove them home. Concealment -15.";
        }
      }
    } else if (p.kind === "choice") {
      if (p.id === "damascus") {
        if (optId === "yes") { s.damascus = true; s.rel.rome = clamp(s.rel.rome - 10); out = "Your king rules Damascus. Caravans have a rich new market in the north."; }
        else out = "You stay in the desert. In history, Aretas III held Damascus for about 13 years.";
      } else if (p.id === "gallus") {
        if (optId === "help") {
          if (s.treasury < 30) return "Sending the riders costs 30 talents. You have " + s.treasury + ".";
          s.treasury -= 30; s.rel.rome = clamp(s.rel.rome + 15); s.lentRome = true;
          out = "Your guides lead Rome south. The march still goes badly: heat, thirst and sickness turn the army back, as it really did in 25 BC.";
        } else {
          s.monopoly = clamp(s.monopoly + 6, 5, 95); s.rel.rome = clamp(s.rel.rome - 20);
          out = "The Romans wander the desert for months and turn back sick and thirsty. The Greek writer Strabo later blamed Syllaeus. Rome executed him around 6 BC.";
        }
      } else if (p.id === "antipas") {
        if (optId === "war") {
          var riders = s.riders[0] + s.riders[1] + s.riders[2];
          if (riders < 2) return "You need at least 2 riders on the road to raise an army.";
          s.rel.herodians = clamp(s.rel.herodians - 30); s.rel.rome = clamp(s.rel.rome - 10);
          out = "Your riders beat Antipas's army. Rome's emperor Tiberius ordered his governor to punish you, but Tiberius died before the legions arrived.";
        } else { s.rel.herodians = clamp(s.rel.herodians - 10); out = "You keep the peace and your silver."; }
      }
    } else if (p.kind === "quake") {
      out = "";
    }
    s.pending = null;
    if (s.report) { s.report.result = out; s.report.decided = true; }
    checkEnd(s);
    return out;
  }

  function checkEnd(s) {
    if (s.over) return s.over;
    if (s.water <= 0) s.over = { won: false, reason: "dry" };
    else if (s.debt >= RULES.debtTurns) s.over = { won: false, reason: "bankrupt" };
    else if (!s.long && s.year === 106) {
      var client = s.rel.rome >= 70 && s.treasury >= 300 && s.water >= capacity(s) * 0.3;
      s.over = { won: true, reason: client ? "client" : "annexed" };
    } else if (s.long && s.year === 363 && !(s.pending && s.pending.kind === "quake")) {
      var ok = resilience(s) >= 60 && s.water >= capacity(s) * 0.3 && s.treasury >= 100;
      s.over = { won: ok, reason: ok ? "survived" : "ruin" };
    }
    return s.over;
  }

  // After winning at AD 106, the player may play on to AD 363.
  function goLong(s) {
    s.long = true; s.over = null; s.year = 106; s.pending = null;
    s.tariff = "fair";
  }

  var Rules = {
    RULES: RULES, YEARS: YEARS, LONG_YEARS: LONG_YEARS, OPENNESS: OPENNESS, TARIFFS: TARIFFS, PROJECTS: PROJECTS,
    PROJECT: PROJECT, MONUMENTS: MONUMENTS, LEGS: LEGS, COURTS: COURTS, ACTIONS: ACTIONS, FACTS: FACTS,
    makeRng: makeRng, newGame: newGame, advance: advance, decide: decide, checkEnd: checkEnd, goLong: goLong,
    courtsAt: courtsAt, courtRef: courtRef, courtVerb: courtVerb, tradeAt: tradeAt, seaPressure: seaPressure, capacity: capacity, catchNormal: catchNormal,
    spring: spring, evapRate: evapRate, leakRate: leakRate, resilience: resilience, carrying: carrying,
    legSafety: legSafety, safety: safety, upkeep: upkeep, caravanVolume: caravanVolume, tollIncome: tollIncome,
    craftIncome: craftIncome, waterUse: waterUse, shareChange: shareChange, forecast: forecast,
    projectCost: projectCost, projectName: projectName, whyNotBuild: whyNotBuild, build: build,
    setRiders: setRiders, whyNotStation: whyNotStation, buildStation: buildStation,
    giftCost: giftCost, whyNotAct: whyNotAct, act: act, hideChance: hideChance, tributeOf: tributeOf,
    fmtYear: fmtYear, commas: commas, plural: plural, rand: rand
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  if (typeof Phaser === "undefined" || typeof GHG === "undefined") return;

  // =====================================================================
  // 2. THE SCENE
  // =====================================================================
  var R = Rules;
  var C = { // the spec's palette, plus a few shades
    sand: 0xefe3c8, sandDark: 0xdccba6, rose: 0xc46d53, roseDark: 0x9e4f3a, teal: 0x2a7b88, tealDark: 0x1d5a64,
    amber: 0xc88a2e, ink: 0x261e1b, terra: 0x8f3b2e, rule: 0xa88a64, good: 0x3f6e3a, white: 0xffffff, sky: 0xf4d9a8
  };
  var CSS = {
    sand: "#efe3c8", rose: "#c46d53", teal: "#2a7b88", tealDark: "#1d5a64", amber: "#c88a2e", amberLight: "#f2c46a",
    ink: "#261e1b", terra: "#8f3b2e", muted: "#5e4f44", light: "#fbf4e4", good: "#3f6e3a", bad: "#a12f22"
  };
  var DISPLAY = GHG.FONT_DISPLAY;
  var BODY = GHG.FONT_BODY;

  // Text for the intro and the history notes Brad asked to see in the game.
  var INTRO = [
    { title: "Cisterns & Incense", sub: "312 BC · The desert of southern Jordan",
      text: "You lead a Nabataean clan: desert nomads with camels, a few hidden cisterns and a secret. You know where the water is.\n\n" +
        "Your only real advantages are that water knowledge and your place on the Incense Road. Camel caravans carry frankincense and myrrh from southern Arabia toward Gaza and the Mediterranean. Incense is light, it never spoils, and temples pay a fortune for it, so it is worth the long, dry crossing." },
    { title: "How to play", sub: "Each turn is about 20 years",
      text: "1. In Petra Valley, build water works. Water is the hard limit on everything: people, gardens and how many caravans can drink.\n" +
        "2. Choose how open Petra is. Open means wealth; hidden means safety.\n" +
        "3. On the Incense Road, set your tolls, guard the road with riders and keep the great kings friendly.\n" +
        "4. Press Seal the Royal Ledger. Twenty years pass, and your scribes report what happened.\n\n" +
        "Your goal: keep Petra watered, out of debt and free until AD 106, the year Rome took it in history. Try to end richer than history did, or play on to AD 363." }
  ];
  var VIEW_NOTES = {
    petra: { title: "Petra Valley",
      text: "This is your valley, seen from the side. Rain almost never falls here, but when it does, it races down the bare rock in flash floods that can drown a stranger in the canyons. Your engineers turn those floods into a reservoir.\n\n" +
        "Water is your real technology tree. Each cistern, dam and pipeline lets more people live here and more caravans drink. The blue in the cisterns is your stored water: if it ever runs out, the clan must leave.\n\n" +
        "The Siq, the narrow canyon into Petra, and the wadis around it turn geography into a weapon. An army can only march in a few men abreast, and it cannot find your water." },
    road: { title: "The Incense Road & Courts",
      text: "Frankincense and myrrh come from the far south of Arabia. Caravans walk them north past Hegra and through Petra to Gaza and Damascus. More reliable water and safer roads mean longer caravan routes and higher tolls.\n\n" +
        "Watch the Red Sea. Greek and Roman ships carry incense to Egypt's ports of Myos Hormos and Berenice. If your tolls are too high or your road is unsafe, merchants switch to the sea, and Petra starves of silver even while its water still flows." }
  };

  // Real photographs, so players can see the places. They live next to this file, in img/.
  // Credits and licenses: img/CREDITS.md. If a picture fails to load, the card just shows text.
  var BASE = (document.currentScript && document.currentScript.src)
    ? document.currentScript.src.replace(/[^\/?#]*([?#].*)?$/, "") : "../../games/" + SLUG + "/";
  var PICS = {
    khazneh: { file: "khazneh.jpg", caption: "The Treasury (Al-Khazneh), carved into Petra's cliff in the 1st century AD.",
      credit: "Photo: Graham Racher, CC BY-SA 2.0" },
    incense: { file: "frankincense.jpg", caption: "Frankincense: dried tree sap from southern Arabia. Light, long-lasting and worth a fortune.",
      credit: "Photo: snotch, public domain" },
    siq: { file: "siq-channel.jpg", caption: "A Nabataean water channel cut along the wall of the Siq. It carried spring water into Petra.",
      credit: "Photo: Michael Gunther, CC BY-SA 3.0" },
    hegra: { file: "hegra.jpg", caption: "Qasr al-Farid, a Nabataean tomb at Hegra (Saudi Arabia), on the Incense Road. 1st century AD.",
      credit: "Photo: Richard Mortel, CC BY 2.0" },
    temple: { file: "great-temple.jpg", caption: "Fallen columns of Petra's Great Temple. Earthquakes toppled much of the city.",
      credit: "Photo: Michael Gunther, CC BY-SA 3.0" }
  };

  class CisternsIncense extends Phaser.Scene {
    // Only the intro's picture loads before the game starts; the rest follow in the background
    // (see the end of create) so phones get to the first screen quickly.
    preload() {
      this.load.on("loaderror", function () {}); // a missing picture is fine
      if (!this.textures.exists("nab-khazneh")) this.load.image("nab-khazneh", BASE + "img/" + PICS.khazneh.file);
    }
    create(data) {
      this.gameEntry = data && data.game;
      this.s = null;
      this.view = "petra";
      this.flash = "";
      this.seen = { petra: false, road: false };
      this.visitedRoad = false;
      this.modal = { kind: "intro", page: 0 };
      this.leg = 0;
      this.objs = [];
      this.dirty = true;
      this.portrait = null;
      this.shownWater = null;
      this.input.topOnly = true;

      var self = this;
      this.onResize = function () { self.fitLayout(); };
      window.addEventListener("resize", this.onResize);
      this.events.once("shutdown", function () {
        window.removeEventListener("resize", self.onResize);
        self.removeNameInput();
      });
      this.input.on("pointerup", function (p) {
        if (self.modal || !self.s) return;
        var dx = p.upX - p.downX, dy = p.upY - p.downY;
        if (Math.abs(dx) > 110 && Math.abs(dy) < 70) self.setView(dx < 0 ? "road" : "petra");
      });
      this.fitLayout();
      GHG.loadInBackground(this, Object.keys(PICS).map(function (k) { return ["nab-" + k, BASE + "img/" + PICS[k].file]; }),
        function () { if (self.picMissing) { self.picMissing = false; self.dirty = true; } });
    }

    // Phones held upright get a tall canvas so the text stays big enough to read.
    fitLayout() {
      var portrait = window.innerWidth < 720 && window.innerHeight > window.innerWidth;
      if (portrait === this.portrait) return;
      this.portrait = portrait;
      var w = portrait ? 600 : 960, h = portrait ? 1040 : 600;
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

    setView(v) {
      if (this.view === v) return;
      this.view = v; this.flash = "";
      if (v === "road") this.visitedRoad = true;
      if (!this.seen[v]) { this.seen[v] = true; this.modal = { kind: "note", title: VIEW_NOTES[v].title, text: VIEW_NOTES[v].text, pic: v === "petra" ? "siq" : "hegra" }; }
      this.refresh();
    }
    explain(msg) {
      if (this.modal) this.modal.msg = msg; else this.flash = msg;
      this.refresh();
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
    // With on:true it is the selected choice: bright amber with a thick dark border and a check mark.
    btn(x, y, w, h, label, onClick, opts) {
      opts = opts || {};
      var enabled = opts.enabled !== false;
      var on = !!opts.on;
      var fill = on ? C.amber : opts.fill != null ? opts.fill : C.terra;
      var r = this.box(x, y, w, h, fill, enabled ? 1 : 0.4, on ? C.ink : opts.stroke, on ? 4 : opts.strokeW);
      var color = on ? CSS.ink : opts.color || CSS.light;
      var t = this.T(x + w / 2, y + h / 2, (on ? "✓ " : "") + label, opts.size || this.F.btn, color,
        { bold: true, align: "center", origin: [0.5, 0.5], wrap: w - 14 });
      if (opts.sub) {
        var sub = this.T(x + w / 2, 0, opts.sub, opts.subSize || this.F.small - 3, color,
          { align: "center", origin: [0.5, 0], wrap: w - 16 });
        var total = t.height + 2 + sub.height;
        t.y = y + (h - total) / 2 + t.height / 2;
        sub.y = t.y + t.height / 2 + 2;
        if (!enabled) sub.setAlpha(0.75);
      }
      if (!enabled) t.setAlpha(0.8);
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
    bar(x, y, w, h, frac, color, back) {
      this.box(x, y, w, h, back != null ? back : C.sandDark, 1, C.rule);
      if (frac > 0) return this.box(x + 2, y + 2, Math.max(3, (w - 4) * Math.min(1, frac)), h - 4, color);
      return null;
    }
    heading(x, y, text, color) {
      return this.T(x, y, text, this.F.small - 1, color || CSS.terra, { bold: true });
    }
    hh() { return this.portrait ? 172 : 112; }

    // ---------- main render ----------
    render() {
      this.tweens.killAll();
      this.objs.forEach(function (o) { o.destroy(); });
      this.objs = [];
      var W = this.W, H = this.H, P = this.portrait;
      this.F = P ? { title: 32, big: 26, body: 22, small: 20, btn: 20 } : { title: 28, big: 23, body: 19, small: 17, btn: 17 };
      this.box(0, 0, W, H, C.sand);
      if (this.s) {
        if (this.view === "petra") this.drawPetra(); else this.drawRoad();
        this.drawFooter();
        this.drawHeader();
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
      this.box(0, 0, W, H, C.sky);
      var g = this.add_(this.add.graphics());
      g.fillStyle(C.amber, 0.35); g.fillCircle(W * 0.75, H * 0.22, 70);
      g.fillStyle(C.rose, 1);
      g.fillPoints([{ x: 0, y: H }, { x: 0, y: H * 0.3 }, { x: W * 0.18, y: H * 0.22 }, { x: W * 0.42, y: H * 0.36 }, { x: W * 0.45, y: H }], true);
      g.fillPoints([{ x: W * 0.52, y: H }, { x: W * 0.55, y: H * 0.3 }, { x: W * 0.8, y: H * 0.4 }, { x: W, y: H * 0.28 }, { x: W, y: H }], true);
      g.fillStyle(C.roseDark, 1);
      g.fillRect(W * 0.6, H * 0.5, W * 0.16, H * 0.5);
    }

    // ---------- header: always shows water and silver ----------
    drawHeader() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this;
      var hh = this.hh();
      this.box(0, 0, W, hh, C.ink);
      this.box(0, hh - 3, W, 3, C.amber);
      var nm = this.T(16, 6, s.name, P ? F.big : F.big - 1, CSS.light, { display: true, bold: true, wrap: P ? W - 200 : 330 });
      if (nm.height > 36) nm.setFontSize(F.body - 2);
      this.T(16, P ? 40 : 36, R.fmtYear(s.year) + (s.long ? " · Roman Petra" : " · Turn " + Math.min(s.turn + 1, R.YEARS.length - 1) + " of " + (R.YEARS.length - 1)), F.small - 2, CSS.amberLight, { bold: true });

      // water: the most important number in the game
      var cap = R.capacity(s);
      var wx = P ? 16 : 360, wy = P ? 68 : 8, ww = P ? W - 32 : 330;
      var low = s.water < cap * 0.25;
      this.T(wx, wy, "WATER", F.small - 3, low ? "#ff9b8a" : "#9fd6de", { bold: true });
      this.T(wx + ww, wy, s.water + " / " + cap + (low ? "  LOW!" : ""), F.small - 1, low ? "#ff9b8a" : CSS.light, { bold: true, origin: [1, 0] });
      var bar = this.bar(wx, wy + 22, ww, 16, s.water / cap, low ? C.terra : C.teal, 0x4a3d36);
      if (bar && this.shownWater != null && this.shownWater !== s.water && !this.modal) {
        var full = bar.width;
        bar.width = Math.max(3, (ww - 4) * Math.min(1, this.shownWater / cap));
        this.tweens.add({ targets: bar, width: full, duration: 900, ease: "Sine.easeOut" });
      }
      if (!this.modal) this.shownWater = s.water;

      // silver
      var sx = P ? W - 16 : W - 16, sy = P ? 8 : 6;
      this.T(sx, sy, "SILVER", F.small - 3, CSS.amberLight, { bold: true, origin: [1, 0] });
      this.T(sx, sy + 18, s.treasury + " talents", P ? F.big - 2 : F.big - 3, s.treasury < 0 ? "#ff9b8a" : CSS.amberLight, { bold: true, origin: [1, 0] });

      // other numbers
      var line = "Incense share " + s.monopoly + "%  ·  Hidden " + s.concealment + "%  ·  " + R.commas(s.people) + " people";
      this.T(P ? 16 : 360, P ? 108 : 48, line, F.small - 3, "#d9cbb4", { wrap: P ? W - 32 : 580 });

      // view tabs
      var ty = P ? 130 : 70, th = P ? 38 : 36;
      var step = this.nextStep();
      var tabs = [["petra", "Petra Valley"], ["road", "Incense Road & Courts"]];
      var tw = P ? (W - 40) / 2 : 260;
      tabs.forEach(function (t, i) {
        var x = 16 + i * (tw + 8);
        var on = self.view === t[0];
        var nudge = !on && step.view === t[0];
        var r = self.box(x, ty, tw, th, on ? C.sand : nudge ? C.terra : 0x4a3d36, 1, on || nudge ? C.amber : 0x6d5d52, on || nudge ? 3 : 2);
        if (nudge) self.tweens.add({ targets: r, alpha: 0.7, duration: 700, yoyo: true, repeat: -1 });
        self.T(x + tw / 2, ty + th / 2, t[1] + (nudge ? "  ▶" : ""), P ? F.small - 1 : F.btn, on ? CSS.ink : CSS.light, { bold: true, origin: [0.5, 0.5] });
        r.setInteractive({ useHandCursor: true });
        r.on("pointerup", function () { self.setView(t[0]); });
      });
      if (!P) this.T(W - 16, ty + th / 2, "Swipe or tap the tabs", F.small - 4, "#b7a796", { origin: [1, 0.5] });
    }

    // What the player should do next.
    nextStep() {
      var s = this.s, f = R.forecast(s);
      if (!this.visitedRoad) return { view: "road", text: "Next: open the Incense Road to set tolls and riders" };
      if (f.water < R.capacity(s) * 0.2) {
        var cheap = R.PROJECTS.filter(function (p) { return p.id !== "monument" && !R.whyNotBuild(s, p.id); });
        if (cheap.length) return { view: "petra", text: "Water will run low: build a water work in Petra Valley" };
      }
      for (var i = 0; i < 3; i++) if (R.legSafety(s, i) < 0.8) return { view: "road", leg: i, text: "The " + R.LEGS[i].name.toLowerCase() + " needs more guards: add a rider" };
      var low = R.courtsAt(s.year).filter(function (k) { return s.rel[k] < 40; })[0];
      if (low && !s.courtDone) return { view: "road", text: R.courtRef(low, true) + R.courtVerb(low, " are unfriendly: visit their court", " is unfriendly: visit its court") };
      return { view: null, text: "Ready: Seal the Royal Ledger" };
    }

    drawFooter() {
      var s = this.s, W = this.W, H = this.H, F = this.F, P = this.portrait, self = this;
      var fh = P ? 112 : 66, y = H - fh;
      this.box(0, y, W, fh, C.sandDark);
      this.box(0, y, W, 2, C.rule);
      var bw = P ? 250 : 290;
      var f = R.forecast(s);
      var step = this.nextStep();
      var stepT = this.T(16, y + (P ? 10 : 8), step.text, F.small - 1, step.view ? CSS.terra : CSS.good, { bold: true, wrap: W - bw - 44 });
      if (step.view && step.view !== this.view) {
        var hit = this.box(10, y + 4, W - bw - 36, stepT.height + 10, 0, 0.001);
        hit.setInteractive({ useHandCursor: true });
        hit.on("pointerup", function () { self.setView(step.view); if (step.leg != null) self.leg = step.leg; self.refresh(); });
      }
      var fc = "Normal year: water " + (f.water >= s.water ? "+" : "") + (f.water - s.water) + ", silver " + (f.silver >= 0 ? "+" : "") + f.silver + ", share " + (f.share >= 0 ? "+" : "") + f.share + "%";
      this.T(16, y + (P ? 10 : 8) + stepT.height + 4, fc, F.small - 4, CSS.muted, { wrap: W - bw - 44 });

      if (this.flash) {
        var msg = this.T(28, 0, this.flash, F.small - 1, CSS.light, { bold: true, wrap: W - 80 });
        var th = msg.height + 18, ty = y - th - 6;
        var strip = this.box(12, ty, W - 24, th, C.ink, 0.95);
        msg.y = ty + 9;
        this.T(W - 26, ty + 8, "✕", F.small, CSS.light, { origin: [1, 0] }).setDepth(1);
        msg.setDepth(1); strip.setDepth(0.5);
        strip.setInteractive({ useHandCursor: true });
        strip.on("pointerup", function () { self.flash = ""; self.refresh(); });
      }
      this.btn(W - bw - 12, y + 8, bw, fh - 16, P ? "Seal the Ledger  ▶" : "Seal the Royal Ledger  ▶", function () { self.doSeal(); },
        { fill: C.teal, stroke: C.amber, strokeW: 3, sub: "20 years pass", subSize: F.small - 5 });
    }

    // A gentle check before 20 years go by. It never blocks: "Seal anyway" is always there.
    doSeal(force) {
      var s = this.s;
      this.flash = "";
      if (!force) {
        var reasons = [], f = R.forecast(s);
        if (!this.visitedRoad) reasons.push({ t: "You haven't looked at the Incense Road this turn. That is where you set tolls, guard caravans and talk to kings.", view: "road" });
        if (f.dry < R.capacity(s) * 0.1) reasons.push({ t: "In a dry year your water could fall to about " + Math.max(0, f.dry) + ". If it reaches 0, the clan must leave the valley.", view: "petra" });
        if (f.silver < 0 && s.treasury + f.silver < 0) reasons.push({ t: "Your silver could fall below 0. Riders cost " + R.RULES.riderCost + " talents each per turn.", view: "road" });
        for (var i = 0; i < 3; i++) if (R.legSafety(s, i) < 0.8) { reasons.push({ t: "The " + R.LEGS[i].name.toLowerCase() + " is only " + Math.round(R.legSafety(s, i) * 100) + "% safe. Raiders will rob caravans and merchants will leave. Add a rider or a waystation.", view: "road", leg: i }); break; }
        if (reasons.length) { this.modal = { kind: "ask", reasons: reasons }; return; }
      }
      R.advance(s);
      this.visitedRoad = false;
      this.view = "petra";
      this.modal = { kind: "report", step: s.pending ? "lines" : "lines" };
    }

    // ---------- PETRA VALLEY ----------
    drawPetra() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this;
      var top = this.hh() + 8;
      var lx = 16, lw = P ? W - 32 : 470;
      var y = top;
      var dh = P ? 220 : 260;
      this.drawValley(lx, y, lw, dh);
      y += dh + 8;

      // openness
      this.heading(lx, y, "HOW OPEN IS PETRA?");
      y += P ? 24 : 22;
      var ow = (lw - 16) / 3, oh = P ? 46 : 40;
      R.OPENNESS.forEach(function (o, i) {
        self.btn(lx + i * (ow + 8), y, ow, oh, o.short, function () { s.openness = o.id; self.flash = ""; },
          { on: s.openness === o.id, fill: C.sandDark, color: CSS.ink, stroke: C.rule, size: F.small });
      });
      y += oh + 4;
      var cur = R.OPENNESS.filter(function (o) { return o.id === s.openness; })[0];
      this.T(lx, y, cur.desc, F.small - 3, CSS.muted, { wrap: lw });

      // water works
      var rx = P ? 16 : 500, rw = P ? W - 32 : W - 516;
      var ry = P ? y + (P ? 52 : 40) : top;
      this.heading(rx, ry, "WATER WORKS & MONUMENTS (tap to build)");
      ry += P ? 24 : 22;
      var bottom = this.H - (P ? 112 : 66) - 6;
      var rh = Math.min(P ? 66 : 62, (bottom - ry) / R.PROJECTS.length);
      var bw = P ? 132 : 120;
      R.PROJECTS.forEach(function (p) {
        var why = R.whyNotBuild(s, p.id);
        var n = s.built[p.id];
        var done = n >= p.max;
        self.box(rx, ry, rw, rh - 4, C.white, done ? 0.25 : 0.55, C.rule, 1);
        var name = R.projectName(s, p.id) + (p.max > 1 ? "  (" + n + "/" + p.max + ")" : done ? "  ✓" : "");
        var nt = self.T(rx + 8, ry + 4, name, F.small - 2, done ? CSS.good : CSS.ink, { bold: true, wrap: rw - bw - 24 });
        self.T(rx + 8, ry + 5 + nt.height, p.what, F.small - 5, CSS.muted, { wrap: rw - bw - 24, lineSpacing: 1 });
        self.btn(rx + rw - bw - 4, ry + 3, bw, rh - 10, done ? "Built" : "Build " + R.projectCost(s, p.id) + " t", function () {
          var r = R.build(s, p.id); self.flash = r.msg;
        }, { enabled: !why, why: why, fill: p.id === "monument" ? C.terra : C.teal, size: F.small - 2 });
        ry += rh;
      });
    }

    // Petra in cross-section: the Siq, the cisterns underground, and the city.
    drawValley(x, y, w, h) {
      var s = this.s, F = this.F, self = this;
      var g = this.add_(this.add.graphics());
      var ground = y + h * 0.56;
      // sky
      g.fillStyle(C.sky, 1); g.fillRect(x, y, w, ground - y);
      if (s.lastRain === "dry") { g.fillStyle(C.amber, 0.55); g.fillCircle(x + w - 40, y + 30, 20); }
      if (s.lastRain === "wet" || s.lastRain === "flood") {
        g.fillStyle(0x8a8f96, 0.8); g.fillEllipse(x + w * 0.7, y + 22, 140, 30); g.fillEllipse(x + w * 0.85, y + 28, 110, 26);
        g.lineStyle(2, C.teal, 0.7);
        for (var i = 0; i < 14; i++) { var rx = x + w * 0.6 + i * 12; g.lineBetween(rx, y + 40, rx - 6, y + 62); }
      }
      // cliffs, with the Siq gap on the left
      var siqX = x + w * 0.22;
      g.fillStyle(C.rose, 1);
      g.fillPoints([{ x: x, y: ground }, { x: x, y: y + h * 0.18 }, { x: x + w * 0.1, y: y + h * 0.12 }, { x: siqX - 6, y: y + h * 0.2 }, { x: siqX - 4, y: ground }], true);
      g.fillPoints([{ x: siqX + 10, y: ground }, { x: siqX + 12, y: y + h * 0.16 }, { x: x + w * 0.4, y: y + h * 0.24 }, { x: x + w * 0.42, y: ground }], true);
      g.fillPoints([{ x: x + w * 0.78, y: ground }, { x: x + w * 0.8, y: y + h * 0.2 }, { x: x + w, y: y + h * 0.14 }, { x: x + w, y: ground }], true);
      g.fillStyle(C.roseDark, 1);
      g.fillRect(siqX - 4, y + h * 0.2, 14, ground - y - h * 0.2);
      // valley floor and underground
      g.fillStyle(0xd9b48a, 1); g.fillRect(x, ground, w, 8);
      g.fillStyle(C.roseDark, 1); g.fillRect(x, ground + 8, w, y + h - ground - 8);
      // monuments carved into the cliffs
      var mons = [[x + w * 0.85, y + h * 0.26], [x + w * 0.3, y + h * 0.27], [x + w * 0.9, y + h * 0.12]];
      for (var m = 0; m < s.built.monument; m++) {
        var mx = mons[m][0], my = mons[m][1], mw = w * 0.08, mh = ground - my - 6;
        if (m === 2) mh = h * 0.12;
        g.fillStyle(0xe0a08a, 1); g.fillRect(mx, my, mw, mh);
        g.fillStyle(C.roseDark, 1);
        for (var c = 0; c < 4; c++) g.fillRect(mx + 4 + c * (mw - 8) / 3.4, my + 10, 3, mh - 14);
        g.fillTriangle(mx - 2, my + 2, mx + mw / 2, my - 10, mx + mw + 2, my + 2);
      }
      // houses and gardens grow with people
      var houses = Math.min(14, Math.round(s.people / 1500));
      for (var hI = 0; hI < houses; hI++) {
        var hx = x + w * 0.44 + (hI % 7) * (w * 0.047), hy = ground - 12 - Math.floor(hI / 7) * 14;
        g.fillStyle(0xe8cfae, 1); g.fillRect(hx, hy, w * 0.04, 12);
      }
      if (s.built.pipe) { g.fillStyle(C.good, 0.9); for (var t = 0; t < 3 + 3 * s.built.pipe; t++) g.fillCircle(x + w * 0.46 + t * 18, ground - 4, 6); }
      // tents (early) and camels at the Siq
      if (s.openness === "hidden" && s.built.monument === 0) {
        g.fillStyle(C.ink, 0.85);
        for (var tt = 0; tt < 3; tt++) g.fillTriangle(x + w * 0.5 + tt * 34, ground, x + w * 0.5 + tt * 34 + 13, ground - 18, x + w * 0.5 + tt * 34 + 26, ground);
      }
      var camels = Math.max(1, Math.min(6, Math.round(R.caravanVolume(s) / 30)));
      g.fillStyle(C.ink, 1);
      for (var k = 0; k < camels; k++) {
        var cx = x + 8 + k * 14, cy = ground - 10;
        g.fillRect(cx, cy, 10, 5); g.fillRect(cx + 8, cy - 5, 3, 6); g.fillRect(cx + 1, cy + 5, 2, 5); g.fillRect(cx + 7, cy + 5, 2, 5);
        g.fillCircle(cx + 4, cy - 1, 3);
      }
      // dams and tunnel
      if (s.built.dams) {
        g.fillStyle(0x7d6a5c, 1);
        g.fillRect(x + w * 0.8, ground - 8, 6, 8); g.fillRect(x + w * 0.88, ground - 8, 6, 8); g.fillRect(x + w * 0.95, ground - 8, 6, 8);
      }
      if (s.built.tunnel) {
        g.fillStyle(C.ink, 1); g.fillRect(siqX - 30, ground - 22, 22, 16);
        g.fillStyle(0x7d6a5c, 1); g.fillRect(siqX - 6, ground - 26, 18, 26);
      }
      // the pipeline along the cliff
      if (s.built.pipe) {
        g.lineStyle(3, C.terra, 1);
        g.lineBetween(siqX - 30, y + h * 0.45, x + w * 0.62, ground - 18);
      }
      // cisterns underground: their blue shows stored water
      var n = s.built.cistern, cap = R.capacity(s), frac = Math.max(0, Math.min(1, s.water / cap));
      var cols = Math.min(n, 4), rows = Math.ceil(n / 4);
      var cw = (w - 40) / 4 - 10, chh = (y + h - ground - 22) / 2 - 8;
      for (var ci = 0; ci < n; ci++) {
        var col = ci % 4, row = Math.floor(ci / 4);
        var bx = x + 20 + col * (cw + 10), by = ground + 16 + row * (chh + 8);
        g.fillStyle(0x3a2b26, 1); g.fillRoundedRect(bx, by, cw, chh, 6);
        var wh = (chh - 6) * frac;
        g.fillStyle(C.teal, 1); g.fillRect(bx + 3, by + chh - 3 - wh, cw - 6, wh);
        if (!s.built.mortar) { g.lineStyle(1, 0xd9b48a, 0.8); g.lineBetween(bx + cw * 0.3, by + 3, bx + cw * 0.4, by + chh * 0.5); }
      }
      if (n === 0) this.T(x + 20, ground + 20, "No cisterns yet", F.small - 3, CSS.light);
      this.T(x + 8, y + 6, "Petra in cross-section · " + (s.lastRain ? "last winter: " + { dry: "drought", normal: "normal rain", wet: "wet", flood: "flash floods!" }[s.lastRain] : "312 BC"), F.small - 4, CSS.ink, { bold: true });
      this.T(x + w - 8, y + h - 6, "Blue = stored water (" + Math.round(frac * 100) + "% full)", F.small - 4, CSS.light, { origin: [1, 1], bold: true });
      this.T(siqX + 3, ground - h * 0.3, "S\ni\nq", F.small - 4, CSS.light, { origin: [0.5, 0.5], bold: true, align: "center", lineSpacing: -2 });
      this.box(x, y, w, h, 0, 0, C.rule, 2);
      var hit = this.box(x, y, w, h, 0, 0.001);
      hit.setInteractive({ useHandCursor: true });
      hit.on("pointerup", function (p) {
        if (Math.abs(p.upX - p.downX) > 40) return;
        var f = R.forecast(s);
        self.modal = { kind: "note", title: "Your water, explained", text:
          "Storage: " + cap + " (" + R.plural(n, "cistern") + (s.built.tunnel ? " + the Siq reservoir" : "") + ").\n" +
          "A normal winter catches " + R.catchNormal(s) + (R.spring(s) ? ", plus " + R.spring(s) + " from the spring pipeline" : "") + ". A drought catches only about 40% of that.\n" +
          "Each turn: people, herds and caravans drink about " + f.use + ". The sun takes " + Math.round(R.evapRate(s) * 100) + "% of what is left, and leaks take " + Math.round(R.leakRate(s) * 100) + "%.\n" +
          "Your water can keep about " + R.commas(R.carrying(s)) + " people. Petra has " + R.commas(s.people) + ".\n" +
          "Earthquake strength of your cisterns: " + R.resilience(s) + " / 100.\n\n" +
          "Rock-cut cisterns under the ground stay cool and covered, so the sun takes less. Enemies who don't know where they are cannot drink from them." };
        self.refresh();
      });
    }

    // ---------- INCENSE ROAD ----------
    drawRoad() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this;
      var top = this.hh() + 8;
      var mx = 16, mw = P ? W - 32 : 500, mh = P ? 370 : this.H - top - 66 - 10;
      this.drawMap(mx, top, mw, mh);

      var rx = P ? 16 : 532, rw = P ? W - 32 : W - 548;
      var y = P ? top + mh + 8 : top;
      // tolls
      this.heading(rx, y, "CARAVAN TOLLS");
      y += P ? 22 : 20;
      var tw = (rw - 16) / 3, th = P ? 42 : 36;
      R.TARIFFS.forEach(function (t, i) {
        self.btn(rx + i * (tw + 8), y, tw, th, t.name.replace(" tolls", ""), function () { s.tariff = t.id; self.flash = ""; },
          { on: s.tariff === t.id, fill: C.sandDark, color: CSS.ink, stroke: C.rule, size: F.small - 1 });
      });
      y += th + 4;
      var curT = R.TARIFFS.filter(function (t) { return t.id === s.tariff; })[0];
      var tt = this.T(rx, y, curT.desc + " Tolls this turn: about " + R.tollIncome(s) + " talents.", F.small - 4, CSS.muted, { wrap: rw });
      y += tt.height + 8;

      // the selected leg
      var L = R.LEGS[this.leg], i = this.leg;
      this.heading(rx, y, (L.name + ": " + L.from + " to " + L.to).toUpperCase());
      y += P ? 22 : 20;
      if (!P) { var nt = this.T(rx, y, L.note, F.small - 5, CSS.muted, { wrap: rw }); y += nt.height + 4; }
      var safe = Math.round(R.legSafety(s, i) * 100);
      this.T(rx, y, "Safety " + safe + "%" + (safe < 80 ? " (raiders!)" : "") + " · riders cost " + R.RULES.riderCost + " talents each a turn", F.small - 3, safe < 80 ? CSS.bad : CSS.muted, { bold: safe < 80, wrap: rw });
      y += P ? 26 : 22;
      var sb = P ? 54 : 44, sh = P ? 42 : 36;
      this.btn(rx, y, sb, sh, "−", function () { R.setRiders(s, i, s.riders[i] - 1); }, { enabled: s.riders[i] > 0, why: "No riders on this leg to call home.", fill: C.teal, size: F.big });
      this.T(rx + sb + 10, y + sh / 2, s.riders[i] + " escort rider" + (s.riders[i] === 1 ? "" : "s") + " (max 2)", F.small - 1, CSS.ink, { origin: [0, 0.5], bold: true });
      this.btn(rx + sb + (P ? 230 : 190), y, sb, sh, "+", function () { R.setRiders(s, i, s.riders[i] + 1); }, { enabled: s.riders[i] < R.RULES.maxRiders, why: "Two riders already guard this leg. That is the most it needs.", fill: C.teal, size: F.big });
      y += sh + 6;
      var stWhy = R.whyNotStation(s, i);
      this.btn(rx, y, rw, sh, s.stations[i] ? "Waystation built ✓" : "Build a waystation well: " + R.RULES.stationCost + " t", function () { self.flash = R.buildStation(s, i); },
        { enabled: !stWhy, why: stWhy, fill: C.teal, size: F.small - 2 });
      y += sh + 10;

      // courts
      var courts = R.courtsAt(s.year);
      this.heading(rx, y, s.courtDone ? "FOREIGN COURTS (ambassadors sent this turn)" : "FOREIGN COURTS (one visit a turn)");
      y += P ? 22 : 20;
      if (!courts.length) {
        this.T(rx, y, "Since AD 106, Petra has belonged to Rome's province of Arabia. The governor in Bostra makes war and peace now. Rome also takes half your tolls.", F.small - 3, CSS.muted, { wrap: rw });
        return;
      }
      var bottom = this.H - (P ? 112 : 66) - 6;
      var ch = Math.min(P ? 44 : 52, (bottom - y) / courts.length);
      courts.forEach(function (k) {
        var c = R.COURTS[k], rel = s.rel[k];
        self.T(rx, y + 2, c.short, F.small - 1, CSS.ink, { bold: true });
        self.bar(rx + (P ? 130 : 110), y + 5, rw - (P ? 130 : 110) - (P ? 130 : 110), 14, rel / 100, rel < 40 ? C.terra : C.good);
        self.T(rx + (P ? 130 : 110), y + 22, "relations " + rel + (rel < 40 ? ": an army may come!" : ""), F.small - 5, rel < 40 ? CSS.bad : CSS.muted, { bold: rel < 40 });
        self.btn(rx + rw - (P ? 120 : 100), y, P ? 120 : 100, ch - 8, "Visit ▶", function () { self.modal = { kind: "court", court: k }; },
          { fill: C.terra, size: F.small - 2 });
        y += ch;
      });
    }

    drawMap(x, y, w, h) {
      var s = this.s, F = this.F, self = this;
      var g = this.add_(this.add.graphics());
      var X = function (fx) { return x + fx * w; }, Y = function (fy) { return y + fy * h; };
      g.fillStyle(0xe6cf9f, 1); g.fillRect(x, y, w, h);
      // Mediterranean (top left), Red Sea (diagonal), Persian Gulf hint (right)
      g.fillStyle(0x8fc3c9, 1);
      g.fillPoints([{ x: X(0), y: Y(0) }, { x: X(0.34), y: Y(0) }, { x: X(0.3), y: Y(0.1) }, { x: X(0.12), y: Y(0.14) }, { x: X(0), y: Y(0.12) }], true);
      g.fillPoints([{ x: X(0.33), y: Y(0.27) }, { x: X(0.37), y: Y(0.26) }, { x: X(0.82), y: Y(0.96) }, { x: X(0.78), y: Y(1) }, { x: X(0.66), y: Y(1) }], true);
      g.fillPoints([{ x: X(0.42), y: Y(0.27) }, { x: X(0.44), y: Y(0.27) }, { x: X(0.43), y: Y(0.36) }], true); // Gulf of Aqaba
      g.fillStyle(0xd7bd8a, 1); g.fillRect(X(0), Y(0.14), w * 0.08, h * 0.86); // Nile valley edge
      g.lineStyle(3, 0x8fc3c9, 1); g.lineBetween(X(0.08), Y(0.14), X(0.12), Y(0.6));
      this.T(X(0.04), Y(0.02), "Mediterranean Sea", F.small - 5, CSS.tealDark, { bold: true });
      this.T(X(0.5), Y(0.66), "Red Sea", F.small - 4, CSS.tealDark, { bold: true, origin: [0.5, 0.5] }).setAngle(55);
      this.T(X(0.14), Y(0.68), "EGYPT", F.small - 4, CSS.muted, { bold: true });
      this.T(X(0.75), Y(0.42), "ARABIA", F.small - 4, CSS.muted, { bold: true });

      var P_ = {
        felix: [0.88, 0.88], hegra: [0.66, 0.6], petra: [0.47, 0.25], gaza: [0.3, 0.12], damascus: [0.62, 0.05],
        berenice: [0.36, 0.62], myos: [0.26, 0.46], alex: [0.07, 0.1]
      };
      // the sea route (the danger)
      var share = Math.round(100 - s.monopoly);
      g.lineStyle(3, C.tealDark, R.seaPressure(s.year) ? 0.9 : 0.25);
      var dash = function (a, b) {
        var n = 14;
        for (var i = 0; i < n; i += 2) {
          g.lineBetween(X(a[0] + (b[0] - a[0]) * i / n), Y(a[1] + (b[1] - a[1]) * i / n), X(a[0] + (b[0] - a[0]) * (i + 1) / n), Y(a[1] + (b[1] - a[1]) * (i + 1) / n));
        }
      };
      dash([0.76, 0.97], P_.berenice); dash(P_.berenice, P_.myos); dash(P_.myos, [0.12, 0.42]); dash([0.12, 0.42], P_.alex);
      this.T(X(0.04), Y(0.86), R.seaPressure(s.year) ? "Sea route to Egypt takes " + share + "% of the trade" : "No sea route yet", F.small - 5, CSS.tealDark, { bold: true, wrap: w * 0.34 });

      // the land road: three legs
      var legs = [[P_.felix, P_.hegra], [P_.hegra, P_.petra], [P_.petra, P_.gaza]];
      legs.forEach(function (L, i) {
        var safe = R.legSafety(s, i);
        var on = self.leg === i;
        if (on) { g.lineStyle(14, C.ink, 1); g.lineBetween(X(L[0][0]), Y(L[0][1]), X(L[1][0]), Y(L[1][1])); }
        g.lineStyle(on ? 8 : 6, on ? C.amber : safe < 0.8 ? C.terra : 0xa0662c, 1);
        g.lineBetween(X(L[0][0]), Y(L[0][1]), X(L[1][0]), Y(L[1][1]));
        if (i === 2) {
          if (on) { g.lineStyle(14, C.ink, 1); g.lineBetween(X(P_.petra[0]), Y(P_.petra[1]), X(P_.damascus[0]), Y(P_.damascus[1])); }
          g.lineStyle(on ? 8 : 6, on ? C.amber : safe < 0.8 ? C.terra : 0xa0662c, 1);
          g.lineBetween(X(P_.petra[0]), Y(P_.petra[1]), X(P_.damascus[0]), Y(P_.damascus[1]));
        }
      });
      // towns
      var town = function (p, name, big, dx, dy, color) {
        g.fillStyle(big ? C.terra : C.ink, 1); g.fillCircle(X(p[0]), Y(p[1]), big ? 9 : 6);
        self.T(X(p[0]) + (dx || 10), Y(p[1]) + (dy || 0), name, F.small - (big ? 2 : 4), color || CSS.ink, { bold: true, origin: [dx < 0 ? 1 : 0, 0.5] });
      };
      town(P_.felix, "Arabia Felix", false, -12, 8);
      town(P_.hegra, "Hegra", false, 12, 0);
      town(P_.petra, "PETRA", true, 14, 2, CSS.terra);
      town(P_.gaza, "Gaza", false, 10, -14);
      town(P_.damascus, "Damascus", false, 10, 4);
      town(P_.berenice, "Berenice", false, -10, 0, CSS.tealDark);
      town(P_.myos, "Myos Hormos", false, -10, -12, CSS.tealDark);
      town(P_.alex, "Alexandria", false, 8, 16, CSS.tealDark);

      // tappable leg labels
      var chips = [[0.8, 0.77], [0.6, 0.42], [0.5, 0.14]];
      legs.forEach(function (L, i) {
        var on = self.leg === i, safe = R.legSafety(s, i);
        var label = R.LEGS[i].name.replace(" leg", "") + ": " + s.riders[i] + "🐪" + (s.stations[i] ? " +well" : "");
        var cx = X(chips[i][0]), cy = Y(chips[i][1]);
        var t = self.T(cx, cy, label, F.small - 3, on ? CSS.ink : CSS.light, { bold: true, origin: [0.5, 0.5] });
        var r = self.box(cx - t.width / 2 - 10, cy - t.height / 2 - 6, t.width + 20, t.height + 12, on ? C.amber : safe < 0.8 ? C.terra : C.ink, 1, on ? C.ink : C.amber, on ? 4 : 2);
        t.setDepth(1); r.setDepth(0.5);
        r.setInteractive({ useHandCursor: true });
        r.on("pointerup", function () { self.leg = i; self.flash = ""; self.refresh(); });
      });
      this.T(x + w - 6, y + h - 4, "Tap a leg of the road · map not to scale", F.small - 6, CSS.muted, { origin: [1, 1] });
      this.box(x, y, w, h, 0, 0, C.rule, 2);
    }

    // ---------- MODALS ----------
    drawModal() {
      var W = this.W, H = this.H, P = this.portrait, m = this.modal;
      var top = this.s ? this.hh() : 0; // the header (water and silver) stays in view
      var blocker = this.box(0, 0, W, H, 0x000000, 0.001);
      blocker.setInteractive(); // swallow taps behind the card
      this.box(0, top, W, H - top, 0x000000, 0.45);
      var mw = P ? W - 24 : 800, mh = H - top - (P ? 24 : 16);
      if (m.kind === "ask") mh = Math.min(mh, P ? 620 : 420);
      var mx = (W - mw) / 2, my = top + (H - top - mh) / 2;
      this.box(mx, my, mw, mh, C.sand, 1, C.rule, 3);
      this.box(mx + 7, my + 7, mw - 14, mh - 14, 0, 0, 0xc9b28a);
      var card = { x: mx + 26, y: my + 20, w: mw - 52, bottom: my + mh - 18 };
      if (m.kind === "intro") this.drawIntro(card);
      else if (m.kind === "note") this.drawNote(card);
      else if (m.kind === "ask") this.drawAsk(card);
      else if (m.kind === "court") this.drawCourt(card);
      else if (m.kind === "report") this.drawReport(card);
      else if (m.kind === "end") this.drawEnd(card);
    }
    cardHeading(card, text, sub) {
      var F = this.F;
      var t = this.T(card.x, card.y, text, F.title, CSS.terra, { display: true, bold: true, wrap: card.w });
      var y = card.y + t.height + 2;
      if (sub) { var st = this.T(card.x, y, sub, F.small, CSS.tealDark, { bold: true, wrap: card.w }); y += st.height + 2; }
      this.box(card.x, y + 4, card.w, 2, C.amber);
      return y + 14;
    }
    cardMsg(card, y) {
      var m = this.modal;
      if (!m.msg) return;
      var t = this.T(card.x + 12, y + 8, m.msg, this.F.small - 1, CSS.light, { bold: true, wrap: card.w - 24 });
      var b = this.box(card.x, y, card.w, t.height + 16, C.ink, 0.95);
      t.setDepth(1); b.setDepth(0.5);
    }

    // Where a card's photo goes: beside the text on wide screens, under it on phones held upright.
    picLayout(card, key) {
      if (!key || !PICS[key]) return { tw: card.w, key: null };
      if (!this.textures.exists("nab-" + key)) { this.picMissing = true; return { tw: card.w, key: null }; } // redrawn when it arrives
      if (this.portrait) return { tw: card.w, key: key, below: true };
      var w = 270;
      return { tw: card.w - w - 22, key: key, x: card.x + card.w - w, w: w };
    }
    placePic(lay, card, top, textBottom, bottom) {
      if (!lay.key) return 0;
      if (lay.below) return this.pic(lay.key, card.x, textBottom + 12, card.w, bottom - textBottom - 12 - 52);
      return this.pic(lay.key, lay.x, top + 4, lay.w, Math.min(300, bottom - top - 60));
    }
    // A photo fitted into a box, with its caption underneath. Returns the height used.
    pic(key, x, y, w, h) {
      if (h < 90) return 0;
      var img = this.add_(this.add.image(0, 0, "nab-" + key));
      var k = Math.min(w / img.width, h / img.height);
      img.setScale(k);
      var iw = img.width * k, ih = img.height * k, ix = x + (w - iw) / 2;
      img.setOrigin(0).setPosition(ix, y);
      this.box(ix - 1, y - 1, iw + 2, ih + 2, 0, 0, C.ink, 2);
      var cap = this.T(x, y + ih + 6, PICS[key].caption + " (" + PICS[key].credit + ", Wikimedia Commons)", this.F.small - 5, CSS.muted, { wrap: w, lineSpacing: 1 });
      return ih + 6 + cap.height;
    }

    drawIntro(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var bh = P ? 62 : 50;
      var page = INTRO[Math.min(m.page, 1)];
      if (m.page < 2) {
        this.removeNameInput();
        var y = this.cardHeading(card, page.title, page.sub);
        var lay = this.picLayout(card, m.page === 0 ? "khazneh" : "incense");
        var it = this.T(card.x, y, page.text, P ? F.body : F.body - 1, CSS.ink, { wrap: lay.tw, lineSpacing: 5 });
        this.placePic(lay, card, y, y + it.height, card.bottom - bh - 10);
        this.btn(card.x + card.w - 200, card.bottom - bh, 200, bh, "Next  ▶", function () { m.page++; }, { fill: C.teal });
        if (m.page > 0) this.btn(card.x, card.bottom - bh, 130, bh, "◀ Back", function () { m.page--; }, { fill: C.sandDark, color: CSS.ink, stroke: C.rule });
        return;
      }
      var y2 = this.cardHeading(card, "Name your royal house");
      var t = this.T(card.x, y2, "Nabataean kings had names like Aretas, Obodas, Malichus and Rabbel. What will your dynasty be called?", F.body, CSS.ink, { wrap: card.w, lineSpacing: 5 });
      var iy = y2 + t.height + 24;
      var lab = P ? 140 : 130;
      this.nameBox = { x: card.x + lab, y: iy, w: Math.min(card.w, 470) - lab, h: P ? 58 : 50 };
      this.T(card.x, iy + this.nameBox.h / 2, "House of", F.big, CSS.ink, { origin: [0, 0.5], display: true, bold: true });
      this.box(this.nameBox.x, this.nameBox.y, this.nameBox.w, this.nameBox.h, C.white, 1, C.rule);
      this.ensureNameInput();
      var by = iy + this.nameBox.h + 20;
      this.T(card.x, by, "Or pick one:", F.small - 1, CSS.muted);
      var names = ["Aretas", "Obodas", "Malichus"];
      var nw = (card.w - 16) / 3;
      names.forEach(function (n, i) {
        self.btn(card.x + i * (nw + 8), by + 28, nw, P ? 50 : 42, n, function () { if (self.nameInput) self.nameInput.value = n; self.lastName = n; },
          { fill: C.sandDark, color: CSS.ink, stroke: C.rule, size: F.small });
      });
      var bw = P ? card.w - 142 : 320;
      this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Begin in 312 BC  ▶", function () { self.startGame(); }, { fill: C.terra, stroke: C.amber, strokeW: 3 });
      this.btn(card.x, card.bottom - bh, 130, bh, "◀ Back", function () { m.page = 1; }, { fill: C.sandDark, color: CSS.ink, stroke: C.rule });
    }

    // A real text box over the canvas, so phones show their keyboard.
    ensureNameInput() {
      if (this.nameInput) return;
      var parent = this.game.canvas.parentElement;
      if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
      var inp = document.createElement("input");
      inp.type = "text"; inp.maxLength = 16; inp.value = this.lastName || "";
      inp.placeholder = "Aretas";
      inp.setAttribute("aria-label", "Name your royal house");
      inp.autocomplete = "off";
      inp.style.cssText = "position:absolute;z-index:5;border:0;outline:none;background:transparent;color:#261e1b;" +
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
      var raw = (this.nameInput ? this.nameInput.value : this.lastName || "").trim().replace(/^(the\s+)?house\s+of\s+/i, "");
      var name = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "Aretas";
      this.removeNameInput();
      this.s = R.newGame("House of " + name);
      this.view = "petra";
      this.seen.petra = true;
      this.modal = { kind: "note", title: "312 BC: an army is coming", pic: "siq", text:
        "Antigonus the One-Eyed, one of Alexander the Great's generals, wants the Nabataeans' silver and herds. His soldiers will arrive this turn.\n\n" +
        "Your best defense is not a wall. It is water the enemy cannot find. The higher your Hidden % and the fuller your cisterns, the better your people can vanish into the desert.\n\n" +
        "This turn: look over Petra Valley (the cisterns are your water), then open the Incense Road to check your tolls and riders. Then press Seal the Royal Ledger." };
    }

    drawNote(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, m.title);
      var bh = P ? 58 : 48;
      var lay = this.picLayout(card, m.pic);
      var nt = this.T(card.x, y, m.text, P ? F.small + 1 : F.small, CSS.ink, { wrap: lay.tw, lineSpacing: 5 });
      this.placePic(lay, card, y, y + nt.height, card.bottom - bh - 10);
      this.btn(card.x + card.w - 200, card.bottom - bh, 200, bh, "Got it", function () { self.modal = null; }, { fill: C.teal });
    }

    drawAsk(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, "Seal the ledger now?");
      this.T(card.x, y, "Twenty years will pass. Your scribes noticed:", F.body, CSS.ink, { wrap: card.w });
      y += P ? 40 : 32;
      m.reasons.forEach(function (r) {
        var t = self.T(card.x + 24, y, r.t, F.small, CSS.ink, { wrap: card.w - 24 });
        self.T(card.x, y, "•", F.small, CSS.terra, { bold: true });
        y += t.height + 10;
      });
      var bh = P ? 60 : 50;
      var bw = P ? card.w : (card.w - 16) / 2;
      var first = m.reasons[0];
      this.btn(card.x, card.bottom - (P ? bh * 2 + 12 : bh), bw, bh, first.view === "road" ? "Go to the Incense Road" : "Go to Petra Valley", function () {
        self.modal = null;
        if (first.leg != null) self.leg = first.leg;
        if (first.view === "road") { self.visitedRoad = true; }
        self.setView(first.view);
      }, { fill: C.teal, stroke: C.amber, strokeW: 3 });
      this.btn(P ? card.x : card.x + bw + 16, card.bottom - bh, bw, bh, "Seal it anyway", function () { self.modal = null; self.doSeal(true); },
        { fill: C.sandDark, color: CSS.ink, stroke: C.rule });
    }

    drawCourt(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, k = m.court, c = R.COURTS[k];
      var y = this.cardHeading(card, c.name, "Relations " + s.rel[k] + " / 100" + (s.rel[k] < 40 ? " · below 40, they may send an army" : ""));
      var t = this.T(card.x, y, c.who + " Relations fall a little every turn unless you tend them.", F.small, CSS.ink, { wrap: card.w });
      y += t.height + 14;
      var bh = P ? 76 : 62;
      var subs = {
        gift: "Costs " + R.giftCost(k) + " talents. Relations +15.",
        marry: "Free, once per family. Relations +25. Family ties can lead to trouble.",
        lend: "Costs 15 talents for food. Relations +12."
      };
      R.ACTIONS.forEach(function (a) {
        var why = R.whyNotAct(s, k, a.id);
        self.btn(card.x, y, card.w, bh, a.name, function () { self.flash = R.act(s, k, a.id); self.modal = null; },
          { enabled: !why, why: why, fill: C.terra, sub: why || subs[a.id], subSize: F.small - 3 });
        y += bh + 10;
      });
      this.T(card.x, y, "If an army comes, you can still answer with quiet defiance: vanish into the desert to your hidden cisterns.", F.small - 3, CSS.muted, { wrap: card.w });
      var cb = P ? 58 : 48;
      this.btn(card.x + card.w - 180, card.bottom - cb, 180, cb, "Leave", function () { self.modal = null; },
        { fill: C.sandDark, color: CSS.ink, stroke: C.rule });
      if (m.msg) this.cardMsg({ x: card.x, w: card.w - 192 }, card.bottom - cb);
    }

    drawReport(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, rep = s.report;
      var bh = P ? 60 : 50;
      var size = P ? F.small - 1 : F.small - 2;
      var y;
      var bullet = function (text, color) {
        var t = self.T(card.x + 20, y, text, size, color || CSS.ink, { wrap: card.w - 20 });
        self.T(card.x, y, "•", size, color || CSS.terra, { bold: true });
        y += t.height + 6;
      };
      var p = s.pending;
      if (m.step === "decision" && p) {
        if (p.kind === "quake") { this.drawQuake(card); return; }
        y = this.cardHeading(card, p.title, p.kind === "army" ? "Relations with " + R.courtRef(p.court) + ": " + s.rel[p.court] : "A choice for the " + s.name);
        var t = this.T(card.x, y, p.text, F.small, CSS.ink, { wrap: card.w, lineSpacing: 4 });
        y += t.height + 14;
        var obh = P ? 92 : 70;
        p.options.forEach(function (o, i) {
          var sub = o.note, enabled = true, why = null;
          if (p.kind === "army" && o.id === "hide") sub += " Chance it works: " + Math.round(R.hideChance(s, p.court) * 100) + "% (from your Hidden %, water and cisterns).";
          if (p.kind === "army" && o.id === "pay" && s.treasury < R.tributeOf(p.court)) { enabled = false; why = "You need " + R.tributeOf(p.court) + " talents. You have " + s.treasury + "."; }
          if (p.id === "gallus" && o.id === "help" && s.treasury < 30) { enabled = false; why = "Sending the riders costs 30 talents. You have " + s.treasury + "."; }
          if (p.id === "antipas" && o.id === "war" && s.riders[0] + s.riders[1] + s.riders[2] < 2) { enabled = false; why = "You need at least 2 riders on the road to raise an army."; }
          self.btn(card.x, y, card.w, obh, o.label, function () {
            R.decide(s, o.id);
            m.step = "review";
          }, { enabled: enabled, why: why, fill: i === 0 ? C.teal : C.terra, sub: why ? why + " " : sub, subSize: F.small - 3 });
          y += obh + 10;
        });
        this.cardMsg(card, Math.min(y, card.bottom - 60));
        return;
      }
      y = this.cardHeading(card, "Royal dispatch: " + R.fmtYear(rep.from) + " to " + R.fmtYear(rep.to), "The scribes of the " + s.name + " report");
      // water, animated from where it was to where it is
      var cap = R.capacity(s);
      this.T(card.x, y, "Water " + rep.water[0] + " → " + rep.water[1], size, CSS.tealDark, { bold: true });
      var bx = card.x + (P ? 220 : 200), bw = card.w - (P ? 220 : 200);
      var fill = this.bar(bx, y + 2, bw, 16, rep.water[0] / cap, C.teal);
      if (fill) this.tweens.add({ targets: fill, width: Math.max(3, (bw - 4) * Math.min(1, rep.water[1] / cap)), duration: 1100, ease: "Sine.easeInOut" });
      y += 28;
      rep.warn.forEach(function (l) { bullet(l, CSS.bad); });
      rep.lines.forEach(function (l) { bullet(l); });
      rep.news.forEach(function (l) { bullet(l, CSS.tealDark); });
      if (rep.result) bullet(rep.result, CSS.good);
      if (!p && !s.over && !rep.fact) rep.fact = R.FACTS[(s.turn - 1) % R.FACTS.length];
      if (rep.fact && y < card.bottom - bh - 50) {
        var ft = this.T(card.x, y + 4, "From history: " + rep.fact, size - 1, CSS.muted, { wrap: card.w });
        if (y + 4 + ft.height > card.bottom - bh - 8) ft.destroy();
      }
      if (s.over) {
        this.btn(card.x + card.w - 260, card.bottom - bh, 260, bh, "Read the chronicle  ▶", function () { self.modal = { kind: "end" }; }, { fill: C.terra, stroke: C.amber, strokeW: 3 });
      } else if (p) {
        this.btn(card.x + card.w - 280, card.bottom - bh, 280, bh, p.kind === "army" ? "An army is coming!  ▶" : p.kind === "quake" ? "The ground shakes  ▶" : "A choice awaits  ▶", function () { m.step = "decision"; },
          { fill: C.terra, stroke: C.amber, strokeW: 3 });
      } else {
        var w2 = P ? card.w : 340;
        this.btn(card.x + card.w - w2, card.bottom - bh, w2, bh, "Rule on to " + R.fmtYear(s.year) + "  ▶", function () { self.modal = null; },
          { fill: C.teal, stroke: C.amber, strokeW: 3 });
      }
    }

    drawQuake(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, "May 19, AD 363: the earthquake", "A great quake shakes the whole region");
      var res = R.resilience(s);
      var bh0 = P ? 60 : 50, lay = this.picLayout(card, "temple");
      var t = this.T(card.x, y, "Before dawn the ground heaves. Columns topple, houses fall, and carved facades crack. Deep rock-cut cisterns lined with waterproof plaster survive far better than buildings on the surface.\n\n" +
        "To survive, Petra needs earthquake-strong cisterns (60+, you have " + res + "), water at least 30% full (you have " + Math.round(s.water / R.capacity(s) * 100) + "%) and 100 talents to rebuild (you have " + s.treasury + ").", F.small, CSS.ink, { wrap: lay.tw, lineSpacing: 4 });
      this.placePic(lay, card, y, y + t.height, card.bottom - bh0 - 10);
      var bh = P ? 60 : 50;
      this.btn(card.x + card.w - 280, card.bottom - bh, 280, bh, "See what survives  ▶", function () {
        R.decide(s, "quake"); R.checkEnd(s); self.modal = { kind: "end" };
      }, { fill: C.terra, stroke: C.amber, strokeW: 3 });
    }

    drawEnd(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, o = s.over || { won: false, reason: "dry" };
      var titles = {
        client: "Still a Kingdom in AD 106", annexed: "Free until AD 106", survived: "Petra Endures",
        ruin: "Fallen into Ruin", dry: "The Cisterns Ran Dry", bankrupt: "The Treasury Is Empty", conquest: "The Siq Is Breached"
      };
      var y = this.cardHeading(card, titles[o.reason], "The Chronicle of the " + s.name + " · " + R.fmtYear(s.year));
      var texts = {
        client: "Emperor Trajan's governor rides south from Syria, expecting to make Nabataea a Roman province. Instead he finds a rich, watered, loyal friend of Rome. For now, the emperor lets your house rule on as a client kingdom. That is better than history: in the real AD 106, Rome annexed Nabataea as the province of Arabia Petraea.",
        annexed: "In AD 106, as in history, Emperor Trajan makes Nabataea a Roman province, Arabia Petraea, with hardly a battle. Your house kept Petra watered, out of debt and free for over 400 years, and handed Rome one of the richest cities of the desert. That is the historical ending. Beating history means staying a kingdom past 106, or ending richer: play on to AD 363, or try again.",
        survived: "Petra is battered, but its deep cisterns hold. The city lives on, smaller, into the Byzantine age: Christians later build churches here and keep written records on papyrus scrolls. Your engineers' water outlasted the incense trade itself.",
        ruin: "With weak cisterns and empty coffers, Petra cannot rebuild. Trade had already moved to the sea and to other roads; now the water system cracks too. The earthquake of AD 363 finishes a weakened city, and Petra slowly shrinks into a quiet ruin.",
        dry: "The last cistern is scraped dry. Without water there are no caravans, no gardens and no city, and the clan must leave the valley. In the desert, water is the hard limit on everything.",
        bankrupt: "Two turns deep in debt, Petra cannot pay its riders, its engineers or its kings. Caravans take the sea route instead. Lose the incense trade and the city starves of silver, even while its water still flows.",
        conquest: "The army forces the Siq. With cisterns nearly dry and secret hiding places known to spies, Petra's geography can no longer protect it."
      };
      var t = this.T(card.x, y, texts[o.reason], F.small, CSS.ink, { wrap: card.w, lineSpacing: 4 });
      y += t.height + 10;
      var st = s.stats;
      var ledger = [
        "Water " + s.water + " / " + R.capacity(s) + " · " + R.plural(s.built.cistern, "cistern") + " · peak population " + R.commas(st.peak),
        "Silver " + s.treasury + " talents · tolls collected " + st.tolls + " · workshops " + st.crafts,
        "Incense share " + s.monopoly + "% · armies faced " + st.armies + " (vanished from " + st.hid + ", tribute paid " + st.paid + " talents)",
        "Flash floods " + st.floods + " · droughts " + st.droughts + " · monuments " + s.built.monument + "/3"
      ];
      this.T(card.x, y, "THE ROYAL LEDGER", F.small - 2, CSS.terra, { bold: true });
      y += 22;
      var lt = this.T(card.x, y, ledger.join("\n"), F.small - 3, CSS.ink, { wrap: card.w, lineSpacing: 3 });
      y += lt.height + 8;
      var hist = o.won && !s.long ? "History: water engineering was the Nabataeans' real technology. Their road made them rich until Red Sea ships and Rome's love of other ports and roads (like Bostra and Palmyra) drew the trade away."
        : s.long ? "History: the earthquake of AD 363 badly damaged Petra. People lived there for centuries more, but the city never regained its old size."
          : "History: the real Nabataeans survived armies by vanishing to hidden water, and stayed independent until AD 106.";
      this.T(card.x, y, hist, F.small - 3, CSS.muted, { wrap: card.w });

      var bh = P ? 58 : 48;
      var summary = o.won ? "The " + s.name + " " + (o.reason === "survived" ? "kept Petra alive through the AD 363 earthquake" : "kept Petra free until AD 106")
        : "The " + s.name + " ruled until " + R.fmtYear(s.year);
      var btns = [];
      if (o.won && !s.long) btns.push(["Play on to AD 363", function () { R.goLong(s); self.modal = { kind: "note", title: "Roman Petra", pic: "khazneh", text: "Petra is now part of Rome's province of Arabia (or Rome's closest friend). No more wars with kings, but Rome takes half your tolls, and trade slowly moves to the sea and to the new road through Bostra.\n\nYour goal: be ready for the great earthquake of AD 363. Earthquake-strong cisterns (waterproof plaster helps most), full water and 100 talents of silver." }; }, C.teal]);
      btns.push(["Play again", function () { self.scene.restart({ game: self.gameEntry }); }, C.terra]);
      btns.push(["Back to the journeys", function () { GHG.finish(self, { won: o.won, summary: summary }); }, C.ink]);
      if (P) {
        var by = card.bottom - bh * btns.length - 8 * (btns.length - 1);
        btns.forEach(function (b) { self.btn(card.x, by, card.w, bh, b[0], b[1], { fill: b[2], stroke: C.amber }); by += bh + 8; });
      } else {
        var bw = (card.w - 8 * (btns.length - 1)) / btns.length;
        btns.forEach(function (b, i) { self.btn(card.x + i * (bw + 8), card.bottom - bh, bw, bh, b[0], b[1], { fill: b[2], stroke: C.amber }); });
      }
    }
  }

  CisternsIncense.rules = Rules; // for tests and curious players in the console
  GHG.registerScene(SLUG, CisternsIncense);
})();
