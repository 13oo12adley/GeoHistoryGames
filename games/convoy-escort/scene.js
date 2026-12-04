/*
  Atlantic Convoy, 1917
  (games/convoy-escort/scene.js)

  February 1917. Germany has started unrestricted submarine warfare, and Britain, an island
  that buys much of its food from overseas, is losing ships faster than it can build them.
  You plan the crossings from the Admiralty's plotting room: which ships sail together in
  convoys, which destroyers guard them, which route they take, and what they carry. Time only
  moves when you press Dispatch: each turn sends your plan to sea for a fortnight (two weeks).
  The campaign runs from 1 February to the end of August 1917: Germany's admirals promised the
  Kaiser that U-boats would starve Britain out within five months, before the 1917 harvest.

  This file has two halves:
    1. The rules (plain JavaScript, no Phaser). They also run in Node for balance tests:
       require("./scene.js") returns them.
    2. The Phaser scene, registered with the hub as "convoy-escort". One scene with two
       views (the Plotting Table and the Admiralty Office) and cards drawn on top.

  No saving: every game starts fresh (project rule).
*/
(function () {
  "use strict";
  var SLUG = "convoy-escort";

  // =====================================================================
  // 1. RULES
  // =====================================================================

  // Every number a designer might want to tune lives here.
  var RULES = {
    weeks: 30,                 // 1 February to the end of August 1917: Germany's five-month deadline, and Britain's harvest
    turnWeeks: 2,              // each Dispatch sends the plan to sea for a fortnight
    shipTons: 6000,            // cargo tons carried by one merchant ship
    need: 650000,              // tons Britain needs to bring in each week (see the history notes)
    share: { grain: 0.40, steel: 0.25, oil: 0.15, munitions: 0.20 },
    startFood: 6.0,            // weeks of wheat in store (the figure the Admiralty feared in spring 1917)
    startMorale: 70,
    startTrust: 25,
    startEscorts: 6,
    basePool: 125,             // merchant ships ready to sail each week
    poolLossPerSunk: 0.18,      // each ship sunk shrinks the weekly pool a little, for good
    poolBuildFrom: 14,         // from May, new ships (many built in America) join the pool
    poolBuildPerWeek: 1.0,
    poolMin: 50,
    decrypts: 2,
    maxEscorts: 4,             // per convoy
    lineFrac: 0.75,             // the Survival Line: 80% of everything needed so far
    lineFrom: 6,               // checked from week 6
    // convoys
    findBase: 0.35,            // chance a U-boat finds a convoy (a convoy is as hard to find as one ship)
    hitBase: 0.18,             // share of ships hit if an unguarded convoy is found
    screenPerEscort: 0.2, screenMax: 0.85,
    zoneMult: 2,               // sailing through a real U-boat patrol
    fogFind: 0.6,
    zigzagHit: 0.7, tightHit: 0.85, dazzleHit: 0.9,
    escortDamage: 0.08, repairWeeks: 3,
    kiteFind: 0.85,            // kite balloons: convoys are a little harder to surprise
    qshipHelp: 0.85,           // Q-ships: ships sailing alone a little safer while they hunt
    harvestFrom: 28, harvestFood: 0.3,
    stragglerRisk: 0.3,
    // independents (ships sailing alone)
    patrolHelp: 0.012, patrolHelpMax: 0.12,
    // delays: share of a convoy's tonnage lost because the ships make fewer trips
    delay: { assembly: 0.02, large: 0.01, zigzag: 0.04, zigzagDrilled: 0.015, fog: 0.02, gale: 0.03 },
    // Britain cut back (less meat and sugar, more home-grown food), so a little below the need is livable
    foodOk: 0.96, industryOk: 0.94,
    smallMax: 12               // up to this many ships: small & fast (11 knots). More: large & slow (8 knots)
  };

  // U-boat danger to a ship sailing alone, by month (1917). April was the worst month of the war.
  var THREAT = { 1: 0.09, 2: 0.11, 3: 0.14, 4: 0.12, 5: 0.11, 6: 0.10, 7: 0.095, 8: 0.085, 9: 0.08 };

  var CARGO = [
    { id: "mixed", name: "Mixed cargo", short: "Mixed", color: 0x8a7a55, mixed: true,
      what: "A bit of everything, in the shares Britain needs." },
    { id: "grain", name: "Grain & food", short: "Grain", color: 0xb5892e,
      what: "Wheat and flour from Canada and the United States. Keeps the food reserve up." },
    { id: "steel", name: "Steel & ore", short: "Steel", color: 0x5d6b78,
      what: "Iron ore and steel for shipyards and factories. Keeps morale up." },
    { id: "oil", name: "Fuel oil", short: "Oil", color: 0x1f2429,
      what: "Oil for the Royal Navy. If too little arrives, fewer destroyers can sail next week." },
    { id: "munitions", name: "Munitions", short: "Shells", color: 0x9e2a2b,
      what: "Shells and explosives for the army in France. Keeps morale up." }
  ];
  var CARGO_BY = {};
  CARGO.forEach(function (c) { CARGO_BY[c.id] = c; });
  var GOODS = CARGO.filter(function (c) { return !c.mixed; }); // the four things Britain needs

  var LANES = [
    { id: "north", name: "Northern", port: "Glasgow", mult: 0.8, delay: 0.04, gale: 0.4, fog: 0.15,
      what: "North of Ireland to Glasgow. Fewer U-boats, but longer, with more gales." },
    { id: "central", name: "Central", port: "Liverpool", mult: 1.2, delay: 0, gale: 0.2, fog: 0.2,
      what: "South of Ireland to Liverpool. The shortest way, and the busiest U-boat hunting ground." },
    { id: "south", name: "Southern", port: "Plymouth", mult: 1.0, delay: 0.02, gale: 0.15, fog: 0.25,
      what: "Into the English Channel to Plymouth. A little longer than the Central route." }
  ];
  var LANE = {};
  LANES.forEach(function (l) { LANE[l.id] = l; });

  // The Admiralty Office: things you can spend Admiralty trust on.
  var DOCTRINE = [
    { id: "approval", name: "Ask for convoy trials", cost: 20,
      what: "Allows 2 convoys a week of up to 24 ships each." },
    { id: "petition", name: "Release destroyers from the Grand Fleet", cost: 20, repeat: 4,
      what: "+2 escorts for good. Each request costs 10 more." },
    { id: "hydro", name: "Hydrophones", cost: 15,
      what: "Microphones that hear U-boats. Escorts work 25% better." },
    { id: "depth", name: "Depth charge racks", cost: 25, from: 14,
      what: "Escorts work 25% better and sink more U-boats." },
    { id: "zigdrill", name: "Zigzag drills", cost: 10,
      what: "Captains practice zigzagging, so it wastes less time." },
    { id: "station", name: "Station-keeping drills", cost: 15,
      what: "Captains practice tight rows. Unlocks the Tight Box." },
    { id: "clearance", name: "Large convoy clearance", cost: 30,
      what: "A 3rd convoy each week, and convoys of up to 32 ships." },
    { id: "dazzle", name: "Dazzle camouflage", cost: 15, from: 27,
      what: "Bold stripes spoil a U-boat's aim. Every ship 10% safer." }
  ];
  var DOC = {};
  DOCTRINE.forEach(function (d) { DOC[d.id] = d; });

  // History, week by week. Shown in the news at the start of the fortnight that contains that week.
  // pic: a picture in img/ (see img/CREDITS.md).
  var EVENTS = {
    5: { title: "The French coal convoys", pic: "coal",
      text: "Since February, colliers carrying coal across the Channel to France have sailed in small guarded groups. Very few have been sunk. Some officers start to wonder: would convoys work in the Atlantic too?" },
    10: { title: "America declares war", pic: "wilson",
      text: "On 2 April 1917, President Woodrow Wilson asks Congress to declare war on Germany, and it does so on 6 April. U-boats sinking American ships was one of the main reasons. American help will take months to arrive." },
    11: { title: "The worst month", pic: "sinking",
      text: "April 1917 is the worst month of the whole war at sea: U-boats sink about 860,000 tons of ships. The Admiralty fears Britain has only about six weeks of wheat left." },
    12: { title: "The Admiralty's wrong count", pic: "convoy",
      text: "Commander Reginald Henderson checks the numbers. The Admiralty said 2,500 ships a week came and went, far too many to escort. But that count included small coastal boats. Only about 120 to 140 ocean-going ships a week arrive. Convoys are possible after all! (Admiralty trust +8)",
      run: function (s) { s.trust += 8; } },
    13: { title: "Convoy trials approved", pic: "jellicoe",
      text: "On 27 April 1917, the First Sea Lord, Admiral Jellicoe, agrees to try convoys. Three days later Prime Minister Lloyd George visits the Admiralty to push for them. You may now run 2 convoys of up to 24 ships each.",
      run: function (s) { s.approved = true; } },
    14: { title: "US destroyers reach Queenstown", pic: "queenstown",
      text: "On 4 May 1917, six American destroyers steam into Queenstown, Ireland, after a stormy crossing. When asked when they can start, their commander, Joseph Taussig, says they will be ready as soon as they have refueled. (+6 escorts)",
      run: function (s) { s.escorts += 6; } },
    16: { title: "The first ocean convoy arrives", pic: "convoy2",
      text: "The first test convoy left Gibraltar on 10 May 1917. On 22 May it reaches Britain safely, guarded on the last stretch by escorts and a flying boat." },
    17: { title: "Convoys from America", pic: "destroyer",
      text: "On 24 May 1917, the first convoy leaves Hampton Roads, Virginia, for Britain. Every ship arrives except one straggler that fell behind and was torpedoed. Soon convoys also leave from New York, Halifax and Sydney, Nova Scotia." },
    20: { title: "American soldiers sail for France", pic: "troops",
      text: "On 14 June 1917, the first troopships carrying American soldiers leave New York, guarded by US warships. They land at Saint-Nazaire, France, on 26 June. Over the next year, about two million more will follow." },
    23: { title: "More American destroyers", pic: "queenstown",
      text: "Through the summer of 1917, more American destroyers cross the Atlantic to work from Queenstown alongside the Royal Navy. (+4 escorts)",
      run: function (s) { s.escorts += 4; } },
    25: { title: "Sloops join the escorts", pic: "dazzle",
      text: "New escort ships built in British yards join the convoy escorts. Some are painted in bold dazzle stripes. (+2 escorts)",
      run: function (s) { s.escorts += 2; } },
    27: { title: "The Battle of Passchendaele", pic: "passchendaele",
      text: "On 31 July 1917, the British army attacks near Ypres in Belgium. The battle will last until November, in deep mud. The army needs huge numbers of shells." },
    28: { title: "The harvest comes in", pic: "landarmy",
      text: "Farmers, and the women of the new Women's Land Army, plowed extra fields in the spring to grow more food at home. As the harvest comes in, the food reserve gets a boost every week. Germany's admirals promised to starve Britain before this harvest. Hold on to the end of August!" }
  };

  // "From history" facts. Each game shuffles them and shows each one once, never repeated.
  var FACTS = [
    "In a convoy, merchant ships sailed in several side-by-side columns, a few hundred meters apart, with escorts around the outside.",
    "A U-boat in 1917 could only travel about 7 knots underwater, and only for a short time before its batteries ran down. It had to get ahead of a convoy and wait.",
    "Room 40 was the Admiralty's secret code-breaking office. It read German naval radio messages, and radio direction-finding stations worked out where U-boats were from their signals.",
    "Depth charges were drums of explosive that sank and blew up at a set depth. Early in 1917 an escort carried only a few. By 1918, escorts carried dozens.",
    "The painter Norman Wilkinson invented dazzle camouflage in 1917. Wild stripes did not hide a ship, but made it hard to tell which way it was heading.",
    "A U-boat carried only a small number of torpedoes, so many attacks on ships sailing alone were made with the U-boat's deck gun instead.",
    "Ships in convoy were sometimes lost with no U-boat near, by colliding in fog or at night with no lights showing.",
    "Food got scarce in Britain in 1917, and queues for bread and potatoes grew. Rationing of sugar, meat and butter began in 1918.",
    "In January 1917 Room 40 decoded the Zimmermann Telegram, a secret German offer to help Mexico win back Texas, New Mexico and Arizona. It helped bring America into the war.",
    "Q-ships were warships disguised as old merchant ships. When a U-boat surfaced to sink one with its gun, hidden guns appeared and fired back.",
    "Early hydrophones were simple underwater microphones. To use one, an escort often had to stop its own engines so it could hear.",
    "In May 1915 a U-boat sank the liner Lusitania. In all, 1,198 people died, 128 of them American, and Americans were furious with Germany.",
    "Germany had over 100 U-boats in early 1917, but only about a third of them were out hunting at any one time. The rest were traveling or being repaired.",
    "Some escorts towed kite balloons high above the sea. A lookout in the basket could spot a U-boat or its periscope from much farther away.",
    "U-boats hated aircraft. Of all the convoy ships sunk by U-boats in the war, only five were lost while an aircraft was helping to guard the convoy.",
    "Ships trading between Britain and the Netherlands sailed in guarded groups from 1916. In 1,861 crossings after February 1917, only six were lost.",
    "Convoys between Britain and Norway began in April 1917, carrying coal one way and timber, iron ore and food the other.",
    "The Women's Land Army was set up in 1917. Thousands of women plowed, milked and harvested to replace farm workers who had gone to war.",
    "On 2 May 1917, King George V issued a proclamation asking every family to eat less bread, so the wheat would last.",
    "A convoy could only go as fast as its slowest ship. Fast ships often sailed alone, because U-boats found it hard to catch them.",
    "Each convoy had a commodore, often a retired admiral, who sailed on one of the merchant ships and gave the orders to the whole group.",
    "Ships in convoy kept their radios quiet, because the enemy could find a ship by listening to its signals. They talked with flags and signal lamps instead.",
    "Coal-burning ships made thick smoke that could be seen from far away. Captains were told to make as little smoke as possible.",
    "About 15,000 British merchant sailors died in the First World War. Many have no grave but the sea, and are remembered at Tower Hill in London.",
    "Being on a U-boat was very dangerous too. Germany lost about half of its U-boats in the war, and about 5,000 U-boat sailors died."
  ];

  // Choices that come up every other fortnight. Each comes up once per game.
  var DECISIONS = [
    { id: "bread", title: "Eat less bread", pic: "bread", from: 7,
      text: "The Food Controller wants posters, sermons and a royal proclamation asking families to eat less bread. It would make the wheat last longer, but people are tired and hungry already.",
      options: [
        { label: "Back the campaign", run: function (s) { s.food += 0.6; s.morale = clamp(s.morale - 3, 0, 100); return "Families cut back (food reserve +0.6 weeks, morale -3)."; } },
        { label: "Leave it alone", run: function () { return "No campaign this time."; } }
      ] },
    { id: "fleet", title: "The Grand Fleet wants its destroyers", pic: "grandfleet", from: 5,
      text: "Admiral Beatty fears the German fleet may come out to fight. He asks for 2 of your destroyers back for the next fortnight.",
      options: [
        { label: "Send 2 escorts back for a fortnight", run: function (s) { s.away = 2; s.trust += 5; return "Two escorts return to the Grand Fleet for a fortnight. The Sea Lords approve (trust +5)."; } },
        { label: "Keep them on convoy duty", run: function (s) { s.trust = Math.max(0, s.trust - 5); return "You keep your escorts. Beatty is not pleased (trust -5)."; } }
      ] },
    { id: "troops", title: "Troopships for France", pic: "troops", from: 19,
      text: "American soldiers are crossing to France. The US Navy asks you to lend 2 escorts for the next fortnight to guard their troopships on the last, most dangerous stretch.",
      options: [
        { label: "Lend 2 escorts for a fortnight", run: function (s) { s.away = 2; s.trust += 6; s.morale = clamp(s.morale + 4, 0, 100); return "The troopships arrive safely (trust +6, morale +4)."; } },
        { label: "Say you can't spare them", run: function (s) { s.trust = Math.max(0, s.trust - 4); return "The Americans find other escorts (trust -4)."; } }
      ] },
    { id: "neutral", title: "Neutral ships stay in port", pic: "harbour", to: 18,
      text: "After so many sinkings, captains from neutral countries like Norway and the Netherlands are afraid to sail to Britain. They are waiting in American ports.",
      options: [
        { label: "Promise them places in convoys", run: function (s) { s.poolBonus = 10; return "The neutral captains agree to sail. +10 ships ready this fortnight."; } },
        { label: "Let them wait", run: function (s) { s.poolBonus = -10; return "They stay in port. 10 fewer ships ready this fortnight."; } }
      ] },
    { id: "qship", title: "The Q-ship plan", pic: "qship", from: 3,
      text: "A captain wants to send out Q-ships: warships disguised as old merchant ships, with hidden guns. U-boats would be warier about surfacing near lone ships. It costs 8 Admiralty trust.",
      options: [
        { label: "Back the Q-ships (8 trust)", ok: function (s) { return s.trust >= 8; }, why: "You need 8 Admiralty trust.",
          run: function (s) { s.trust -= 8; s.qship = 3; return "Q-ships sail. For the next 3 fortnights, ships sailing alone are a little safer."; } },
        { label: "Not worth the risk", run: function () { return "No Q-ships this time."; } }
      ] },
    { id: "kite", title: "Kite balloons", pic: "kite", from: 11,
      text: "An inventor offers kite balloons that escorts can tow high above the sea. A lookout in the basket can spot U-boats from far away. It costs 10 Admiralty trust.",
      options: [
        { label: "Buy kite balloons (10 trust)", ok: function (s) { return s.trust >= 10; }, why: "You need 10 Admiralty trust.",
          run: function (s) { s.trust -= 10; s.kite = true; return "Kite balloons go up. From now on, U-boats find it harder to surprise your convoys."; } },
        { label: "No thanks", run: function () { return "No balloons."; } }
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
  function binom(rng, n, p) { var c = 0; for (var i = 0; i < n; i++) if (rng() < p) c++; return c; }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function plural(n, word, many) { return n + " " + (n === 1 ? word : (many || word + "s")); }
  function tons(n) {
    if (n >= 1e6) return (Math.round(n / 1e5) / 10) + "M";
    return Math.round(n / 1000) + "k";
  }
  function tonsLong(n) { return Math.round(n / 1000).toLocaleString("en-US") + ",000"; }

  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function weekDate(w) { return new Date(Date.UTC(1917, 1, 1 + 7 * (w - 1))); }
  function dateLabel(w) { var d = weekDate(w); return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " 1917"; }
  // "1–14 February 1917", or "22 February – 7 March 1917" for a fortnight starting in week w.
  function rangeLabel(w, n) {
    var a = weekDate(w), b = weekDate(w); b.setUTCDate(b.getUTCDate() + 7 * (n || RULES.turnWeeks) - 1);
    if (a.getUTCMonth() === b.getUTCMonth()) return a.getUTCDate() + "–" + b.getUTCDate() + " " + MONTHS[a.getUTCMonth()] + " 1917";
    return a.getUTCDate() + " " + MONTHS[a.getUTCMonth()] + " – " + b.getUTCDate() + " " + MONTHS[b.getUTCMonth()] + " 1917";
  }
  function shortDate(w) { var d = weekDate(w); return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()].slice(0, 3); }
  function threat(w) { return THREAT[weekDate(w).getUTCMonth()] || 0.07; }
  function threatScale(w) { return threat(w) / 0.10; }

  function newConvoy(s, i) {
    var lanes = ["central", "north", "south"];
    return { ships: Math.min(10, maxShips(s)), escorts: 0, cargo: "mixed", lane: lanes[i % 3],
      zigzag: false, tight: false, shepherd: false };
  }

  function newGame(rng) {
    var s = {
      week: 1, food: RULES.startFood, morale: RULES.startMorale, trust: RULES.startTrust,
      escorts: RULES.startEscorts, repair: [], oilShort: 0, approved: false, petitions: 0,
      up: { hydro: false, depth: false, zigdrill: false, station: false, clearance: false, dazzle: false },
      sunkTotal: 0, landed: 0, convoys: [], decrypts: RULES.decrypts, signals: [], weather: {},
      urgent: "grain", report: null, over: null, rng: rng || Math.random, news: [],
      away: 0, poolBonus: 0, qship: 0, kite: false, decided: [], facts: FACTS.slice(),
      stats: { convoyShips: 0, convoySunk: 0, aloneShips: 0, aloneSunk: 0, attacks: 0, uboats: 0,
        stragglers: 0, stragglersLost: 0, goodConvoys: 0, convoys: 0 }
    };
    for (var i = s.facts.length - 1; i > 0; i--) { var j = rand(s.rng, i + 1); var t = s.facts[i]; s.facts[i] = s.facts[j]; s.facts[j] = t; }
    setupWeek(s);
    s.convoys.push(newConvoy(s, 0));
    return s;
  }

  // --- what the player may do ---
  function maxConvoys(s) { return s.approved ? (s.up.clearance ? 3 : 2) : 1; }
  function maxShips(s) { return s.approved ? (s.up.clearance ? 32 : 24) : RULES.smallMax; }
  function pool(s) {
    var p = RULES.basePool - s.sunkTotal * RULES.poolLossPerSunk + Math.max(0, s.week - RULES.poolBuildFrom) * RULES.poolBuildPerWeek;
    return Math.max(RULES.poolMin, Math.round(p)) + (s.poolBonus || 0);
  }
  function available(s) { return Math.max(0, s.escorts - s.repair.length - s.oilShort - s.away); }
  function convoyShips(s) { return s.convoys.reduce(function (a, c) { return a + c.ships; }, 0); }
  function assigned(s) { return s.convoys.reduce(function (a, c) { return a + c.escorts; }, 0); }
  function freeEscorts(s) { return available(s) - assigned(s); }
  function alone(s) { return Math.max(0, pool(s) - convoyShips(s)); }
  function isLarge(c) { return c.ships > RULES.smallMax; }
  function signalOn(s, lane) { return s.signals.filter(function (g) { return g.lane === lane; })[0] || null; }
  function gale(s, lane) { return s.weather[lane] === "gale"; }

  // Each of these returns null if the change is allowed, or the reason it is not.
  function whyNotShips(s, c, d) {
    if (d > 0) {
      if (c.ships + d > maxShips(s)) return s.approved
        ? (s.up.clearance ? "Thirty-two ships is the largest convoy the Admiralty allows." : "Twenty-four ships is the most for now. Large convoy clearance (Admiralty Office) allows 32.")
        : "Until convoy trials are approved, the Admiralty allows only small convoys of up to " + RULES.smallMax + " ships. Ask for trials in the Admiralty Office.";
      if (alone(s) < d) return "Every ready ship is already in a convoy.";
    } else if (c.ships + d < 4) return "A convoy needs at least 4 ships. To stop convoying them, remove the convoy.";
    return null;
  }
  function whyNotEscorts(s, c, d) {
    if (d > 0) {
      if (c.escorts >= RULES.maxEscorts) return "Four escorts is the most one convoy can use.";
      if (freeEscorts(s) <= 0) {
        var av = available(s);
        return (av === 0 ? "You have no ready escorts" : av === 1 ? "Your only ready escort is already guarding a convoy" : "All " + av + " ready escorts are already guarding convoys") +
          (s.repair.length ? " (" + s.repair.length + " in repair)" : "") +
          (av === 0 ? ". Ask for more in the Admiralty Office." : ". Take one from another convoy, or ask for more in the Admiralty Office.");
      }
    } else if (c.escorts <= 0) return "This convoy has no escorts.";
    return null;
  }
  function whyNotAddConvoy(s) {
    if (s.convoys.length >= maxConvoys(s)) return s.approved
      ? (s.up.clearance ? "Three convoys a week is the most the ports can load." : "Two convoys a week for now. Large convoy clearance (Admiralty Office) allows a 3rd.")
      : "Until convoy trials are approved, the Admiralty allows only 1 test convoy a week. Ask for trials in the Admiralty Office.";
    if (alone(s) < 4) return "There are not enough ships left to form another convoy.";
    return null;
  }
  function whyNotTight(s) { return s.up.station ? null : "Merchant captains don't trust sailing this close yet. Buy Station-keeping drills in the Admiralty Office."; }
  function whyNotShepherd(s, c) {
    if (!gale(s, c.lane)) return "No gale is forecast on this route, so ships should not fall behind.";
    if (c.escorts < 1) return "Give this convoy at least 1 escort first.";
    return null;
  }

  function addConvoy(s) {
    var why = whyNotAddConvoy(s);
    if (why) return why;
    var c = newConvoy(s, s.convoys.length);
    c.ships = Math.min(c.ships, alone(s));
    s.convoys.push(c);
    return null;
  }
  function removeConvoy(s, i) { s.convoys.splice(i, 1); }
  function setShips(s, c, d) { var why = whyNotShips(s, c, d); if (!why) c.ships += d; return why; }
  function setEscorts(s, c, d) {
    var why = whyNotEscorts(s, c, d);
    if (!why) { c.escorts += d; if (c.escorts < 1) c.shepherd = false; }
    return why;
  }

  // --- Room 40 ---
  function decode(s, i) {
    var g = s.signals[i];
    if (!g || g.known) return "Already decoded.";
    if (s.decrypts <= 0) return "Room 40's code-breakers have no time left this fortnight. They get " + RULES.decrypts + " more next fortnight.";
    s.decrypts -= 1;
    g.known = true;
    return null;
  }
  function unknownSignals(s) { return s.signals.filter(function (g) { return !g.known; }).length; }

  // --- the Admiralty Office ---
  function docCost(s, d) { return d.id === "petition" ? d.cost + 10 * s.petitions : d.cost; }
  function docDone(s, d) {
    if (d.id === "approval") return s.approved;
    if (d.id === "petition") return s.petitions >= d.repeat;
    return s.up[d.id];
  }
  function whyNotDoc(s, d) {
    if (docDone(s, d)) return d.id === "petition" ? "The Grand Fleet cannot spare any more destroyers." : "Already done.";
    if (d.from && s.week < d.from) return d.id === "depth"
      ? "Factories are not yet making enough depth charges. Ready from " + dateLabel(d.from) + " (week " + d.from + ")."
      : "Not invented yet. Ready from " + dateLabel(d.from) + " (week " + d.from + ").";
    if (d.id === "approval" && s.stats.goodConvoys < 2)
      return "The Sea Lords want proof first: bring in 2 convoys that lose almost no ships (so far: " + s.stats.goodConvoys + ").";
    if (d.id === "petition" && s.stats.goodConvoys < 1)
      return "The Sea Lords want proof first: bring in 1 convoy that loses almost no ships.";
    if (d.id === "clearance" && !s.approved) return "First the Admiralty must approve convoy trials.";
    var cost = docCost(s, d);
    if (s.trust < cost) return "You need " + cost + " Admiralty trust (you have " + s.trust + "). Convoys that arrive safely earn trust.";
    return null;
  }
  function buyDoc(s, id) {
    var d = DOC[id], why = whyNotDoc(s, d);
    if (why) return why;
    s.trust -= docCost(s, d);
    if (id === "approval") s.approved = true;
    else if (id === "petition") { s.petitions += 1; s.escorts += 2; }
    else s.up[id] = true;
    return null;
  }
  function anyDocAffordable(s) { return DOCTRINE.some(function (d) { return !whyNotDoc(s, d); }); }

  // --- risk, as the player can see it ---
  function knownZone(s, lane) {
    var g = signalOn(s, lane);
    if (!g) return 1;
    if (!g.known) return 1 + (RULES.zoneMult - 1) * 0.6;
    return g.real ? RULES.zoneMult : 1;
  }
  function escortPower(s, n) { return n * (1 + (s.up.hydro ? 0.25 : 0) + (s.up.depth ? 0.25 : 0)); }
  function findChance(s, c, zone) {
    var p = LANE[c.lane].mult * RULES.findBase * zone * threatScale(s.week);
    if (s.weather[c.lane] === "fog") p *= RULES.fogFind;
    return Math.min(0.9, p);
  }
  function guardEscorts(s, c) { return c.escorts - (c.shepherd && gale(s, c.lane) ? 1 : 0); }
  function hitRate(s, c) {
    var screen = Math.min(RULES.screenMax, escortPower(s, guardEscorts(s, c)) * RULES.screenPerEscort);
    var h = RULES.hitBase * (1 - screen);
    if (c.zigzag) h *= RULES.zigzagHit;
    if (c.tight) h *= RULES.tightHit;
    if (s.up.dazzle) h *= RULES.dazzleHit;
    return h;
  }
  function convoyDelay(s, c) {
    var D = RULES.delay, d = D.assembly + LANE[c.lane].delay;
    if (isLarge(c)) d += D.large;
    if (c.zigzag) d += s.up.zigdrill ? D.zigzagDrilled : D.zigzag;
    if (s.weather[c.lane] === "fog") d += D.fog;
    if (gale(s, c.lane)) d += D.gale;
    return d;
  }
  function expectedStragglers(s, c) {
    if (!gale(s, c.lane)) return 0;
    var n = isLarge(c) ? 2 : 0.5;
    return c.tight ? n / 2 : n;
  }
  function convoyRisk(s, c) { // expected share of ships lost
    var main = findChance(s, c, knownZone(s, c.lane)) * hitRate(s, c);
    var st = expectedStragglers(s, c);
    var stLoss = c.shepherd && c.escorts > 0 ? 0 : st * Math.min(0.6, RULES.stragglerRisk * threatScale(s.week));
    return (main * (c.ships - st) + stLoss) / c.ships;
  }
  function aloneRisk(s) {
    var patrol = Math.max(0, freeEscorts(s));
    var p = threat(s.week) * (1 - Math.min(RULES.patrolHelpMax, patrol * RULES.patrolHelp));
    if (s.up.dazzle) p *= RULES.dazzleHit;
    if (s.qship > 0) p *= RULES.qshipHelp;
    return p;
  }
  function oneIn(p) {
    if (p <= 0.004) return "almost none";
    var n = Math.round(1 / p);
    return "about 1 in " + n;
  }

  // --- the week ---
  function setupWeek(s) {
    var rng = s.rng;
    s.decrypts = RULES.decrypts;
    s.weather = {};
    LANES.forEach(function (l) {
      var r = rng();
      s.weather[l.id] = r < l.gale ? "gale" : r < l.gale + l.fog ? "fog" : "clear";
    });
    var lanes = LANES.map(function (l) { return l.id; });
    for (var i = lanes.length - 1; i > 0; i--) { var j = rand(rng, i + 1); var t = lanes[i]; lanes[i] = lanes[j]; lanes[j] = t; }
    var n = 2 + (rng() < 0.5 ? 1 : 0);
    var realP = clamp(0.45 + (threat(s.week) - 0.08) * 3, 0.35, 0.65);
    s.signals = lanes.slice(0, n).map(function (l) { return { lane: l, real: rng() < realP, known: false, pos: 0.55 + rng() * 0.25 }; });
    var pick = ["grain", "grain", "steel", "oil", "munitions"];
    var m = weekDate(s.week).getUTCMonth();
    if (m >= 6) pick = ["munitions", "munitions", "steel", "grain", "oil"]; // the Flanders offensive
    if (m === 5) pick = ["oil", "oil", "grain", "steel", "munitions"];     // the Navy's oil crisis
    s.urgent = pick[rand(rng, pick.length)];
    clampPlans(s);
  }
  // Keep the player's plans, but inside this fortnight's limits.
  function clampPlans(s) {
    var free = available(s);
    s.convoys = s.convoys.slice(0, maxConvoys(s));
    s.convoys.forEach(function (c) {
      c.ships = Math.min(c.ships, maxShips(s));
      c.escorts = Math.min(c.escorts, free); free -= c.escorts;
      if (!s.up.station) c.tight = false;
      if (!gale(s, c.lane) || c.escorts < 1) c.shepherd = false;
    });
    while (convoyShips(s) > pool(s)) { var last = s.convoys[s.convoys.length - 1]; if (last.ships > 4) last.ships -= 1; else s.convoys.pop(); }
  }

  // One week at sea, with this turn's plan. Adds into the turn's report.
  function resolveWeek(s, rep) {
    var rng = s.rng;
    var shipsAlone = alone(s), patrol = Math.max(0, freeEscorts(s));
    var got = { grain: 0, steel: 0, oil: 0, munitions: 0 }, sunkWeek = 0;
    var ts = threatScale(s.week);

    s.convoys.forEach(function (c, i) {
      var r = rep.convoys[i];
      var strag = 0, stragLost = 0, sunk = 0;
      if (gale(s, c.lane)) {
        strag = isLarge(c) ? 1 + rand(rng, 3) : rand(rng, 2);
        if (c.tight) strag = Math.floor(strag / 2);
        strag = Math.min(strag, c.ships);
        if (!(c.shepherd && c.escorts > 0)) stragLost = binom(rng, strag, Math.min(0.6, RULES.stragglerRisk * ts));
      }
      var g = signalOn(s, c.lane), zone = g && g.real ? RULES.zoneMult : 1;
      var find = findChance(s, c, zone) * (s.kite ? RULES.kiteFind : 1);
      if (rng() < find) {
        r.attacked++; s.stats.attacks++;
        sunk = binom(rng, c.ships - strag, hitRate(s, c));
        var power = escortPower(s, guardEscorts(s, c));
        if (rng() < Math.min(0.6, power * 0.05 * (s.up.depth ? 2 : 1))) { r.uboat++; s.stats.uboats++; }
        for (var e = 0; e < c.escorts; e++) if (rng() < RULES.escortDamage) { s.repair.push(RULES.repairWeeks); r.damaged++; }
      }
      var lost = sunk + stragLost, arrived = c.ships - lost, delay = convoyDelay(s, c);
      var t = arrived * RULES.shipTons;
      if (c.cargo === "mixed") GOODS.forEach(function (g) { got[g.id] += t * (1 - delay) * RULES.share[g.id]; });
      else got[c.cargo] += t * (1 - delay);
      rep.slow += t * delay;
      r.tons += Math.round(t * (1 - delay));
      r.sunk += sunk; r.strag += strag; r.stragLost += stragLost; r.sailed += c.ships;
      sunkWeek += lost;
      s.stats.convoys++; s.stats.convoyShips += c.ships; s.stats.convoySunk += lost;
      s.stats.stragglers += strag; s.stats.stragglersLost += stragLost;
      var rate = lost / c.ships;
      if (rate <= 0.05) { s.stats.goodConvoys++; var tg = lost === 0 ? 4 : 3; s.trust += tg; r.trust += tg; }
      else if (rate > 0.15) { s.trust = Math.max(0, s.trust - 3); r.trust -= 3; }
    });

    var pAlone = aloneRisk(s);
    var aloneSunk = binom(rng, shipsAlone, pAlone);
    var aloneTons = (shipsAlone - aloneSunk) * RULES.shipTons;
    GOODS.forEach(function (c) { got[c.id] += aloneTons * RULES.share[c.id]; });
    sunkWeek += aloneSunk;
    s.stats.aloneShips += shipsAlone; s.stats.aloneSunk += aloneSunk;
    rep.alone.ships += shipsAlone; rep.alone.sunk += aloneSunk; rep.alone.patrol = patrol;

    var total = 0, ratio = {};
    GOODS.forEach(function (c) { total += got[c.id]; rep.got[c.id] += got[c.id]; ratio[c.id] = got[c.id] / (RULES.need * RULES.share[c.id]); });
    s.landed += total;
    s.sunkTotal += sunkWeek;
    rep.total += total; rep.sunk += sunkWeek; rep.weeks += 1;

    // food
    var df = clamp((ratio.grain - RULES.foodOk) * 3, -1.2, 0.5);
    if (s.week >= RULES.harvestFrom) { df += RULES.harvestFood; rep.harvest = true; }
    s.food = Math.round((s.food + df) * 10) / 10;
    // morale
    var ind = (got.steel + got.munitions) / (RULES.need * (RULES.share.steel + RULES.share.munitions));
    var dm = clamp(Math.round((ind - RULES.industryOk) * 25), -5, 4);
    if (ratio[s.urgent] >= 1) { dm += 3; s.trust += 2; rep.urgentMet++; } else if (ratio[s.urgent] < 0.8) dm -= 2;
    if (s.food < 2) { dm -= 3; rep.breadLines = true; }
    s.morale = clamp(s.morale + dm, 0, 100);

    // the end?
    var line = lineAt(s, s.week);
    if (s.food <= 0) s.over = { won: false, reason: "food" };
    else if (s.morale <= 0) s.over = { won: false, reason: "morale" };
    else if (s.week >= RULES.lineFrom && s.landed < line) s.over = { won: false, reason: "line" };
    else if (s.week >= RULES.weeks) s.over = { won: true, reason: "held" };
    rep.line = line;
    s.week += 1;
  }

  // Dispatch: the plan sails for a fortnight (two weeks), then the next turn is set up.
  function advance(s) {
    if (s.over) return;
    var rep = { week: s.week, urgentId: s.urgent, convoys: [], warn: [], news: [], weeks: 0,
      got: { grain: 0, steel: 0, oil: 0, munitions: 0 }, total: 0, sunk: 0, slow: 0, urgentMet: 0,
      alone: { ships: 0, sunk: 0, patrol: 0 }, food: [s.food, s.food], morale: [s.morale, s.morale] };
    s.convoys.forEach(function (c, i) {
      rep.convoys.push({ name: "Convoy " + "ABC".charAt(i), ships: c.ships, escorts: c.escorts, lane: c.lane, cargo: c.cargo,
        sunk: 0, strag: 0, stragLost: 0, attacked: 0, uboat: 0, damaged: 0, tons: 0, trust: 0, sailed: 0 });
    });
    var start = s.week;
    for (var k = 0; k < RULES.turnWeeks && !s.over; k++) resolveWeek(s, rep);
    rep.need = RULES.need * rep.weeks;
    rep.ratio = {};
    GOODS.forEach(function (c) { rep.ratio[c.id] = rep.got[c.id] / (rep.need * RULES.share[c.id]); });
    rep.food[1] = s.food; rep.morale[1] = s.morale;
    if (rep.breadLines) rep.warn.push("Bread lines are growing: the food reserve is very low. (Morale falls each week.)");
    // oil: judged over the whole fortnight
    s.oilShort = rep.ratio.oil < 0.55 ? 2 : rep.ratio.oil < 0.8 ? 1 : 0;
    if (s.oilShort) rep.warn.push("Fuel oil is short. Next fortnight " + plural(s.oilShort, "destroyer") + " must stay in port with empty tanks.");
    // repairs, and anything that only lasted this fortnight
    s.repair = s.repair.map(function (w) { return w - RULES.turnWeeks; }).filter(function (w) { return w > 0; });
    s.away = 0; s.poolBonus = 0;
    if (s.qship > 0) s.qship -= 1;
    rep.fact = drawFact(s);
    s.report = rep;
    if (!s.over) {
      for (var w = start + 1; w <= s.week; w++) {
        var ev = EVENTS[w];
        if (ev) { if (ev.run) ev.run(s); rep.news.push(ev); }
      }
      rep.decision = pickDecision(s);
      setupWeek(s);
    }
    return rep;
  }

  // "From history" facts: each one is shown once per game, never repeated.
  function drawFact(s) { return s.facts.length ? s.facts.pop() : null; }

  // A choice every other fortnight, to break up the routine. Each one comes up once per game.
  function pickDecision(s) {
    if (turnOf(s.week) % 2 !== 1 || turnOf(s.week) < 3) return null;
    var pool = DECISIONS.filter(function (d) {
      return s.decided.indexOf(d.id) < 0 && (!d.from || s.week >= d.from) && (!d.to || s.week <= d.to);
    });
    if (!pool.length) return null;
    var d = pool[rand(s.rng, pool.length)];
    s.decided.push(d.id);
    return d.id;
  }
  function decide(s, optIndex) {
    var rep = s.report, d = DECISION[rep.decision], o = d.options[optIndex];
    if (o.ok && !o.ok(s)) return { ok: false, msg: o.why };
    rep.decided = true;
    rep.decisionResult = o.run(s);
    clampPlans(s);
    return { ok: true, msg: rep.decisionResult };
  }
  function turnOf(w) { return Math.floor((w - 1) / RULES.turnWeeks) + 1; }
  function turns() { return Math.ceil(RULES.weeks / RULES.turnWeeks); }

  // The red Survival Line: what Britain must have landed by the end of week w.
  function lineAt(s, w) { return w >= RULES.lineFrom ? RULES.lineFrac * RULES.need * w : 0; }

  var Rules = {
    RULES: RULES, CARGO: CARGO, GOODS: GOODS, CARGO_BY: CARGO_BY, LANES: LANES, LANE: LANE, DOCTRINE: DOCTRINE, DOC: DOC,
    EVENTS: EVENTS, FACTS: FACTS, DECISIONS: DECISIONS, DECISION: DECISION, decide: decide, turnOf: turnOf, turns: turns, makeRng: makeRng, newGame: newGame, advance: advance, setupWeek: setupWeek,
    maxConvoys: maxConvoys, maxShips: maxShips, pool: pool, available: available, freeEscorts: freeEscorts,
    alone: alone, isLarge: isLarge, signalOn: signalOn, gale: gale, convoyShips: convoyShips,
    whyNotShips: whyNotShips, whyNotEscorts: whyNotEscorts, whyNotAddConvoy: whyNotAddConvoy, whyNotTight: whyNotTight,
    whyNotShepherd: whyNotShepherd, addConvoy: addConvoy, removeConvoy: removeConvoy, setShips: setShips, setEscorts: setEscorts,
    decode: decode, unknownSignals: unknownSignals, docCost: docCost, docDone: docDone, whyNotDoc: whyNotDoc, buyDoc: buyDoc,
    anyDocAffordable: anyDocAffordable, convoyRisk: convoyRisk, aloneRisk: aloneRisk, convoyDelay: convoyDelay, oneIn: oneIn,
    knownZone: knownZone, threat: threat, dateLabel: dateLabel, rangeLabel: rangeLabel, shortDate: shortDate, lineAt: lineAt,
    tons: tons, tonsLong: tonsLong, plural: plural
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  if (typeof Phaser === "undefined" || typeof GHG === "undefined") return;

  // =====================================================================
  // 2. THE SCENE
  // =====================================================================
  var R = Rules;
  // Pictures live next to this file, in img/. Credits and licenses: img/CREDITS.md.
  var BASE = (document.currentScript && document.currentScript.src)
    ? document.currentScript.src.replace(/[^\/?#]*([?#].*)?$/, "") : "../../games/" + SLUG + "/";
  var PICS = {
    uboat: { file: "uboat.jpg", caption: "A U-boat meets another German submarine at sea, about 1917. (US National Archives)" },
    wilson: { file: "wilson.jpg", caption: "President Woodrow Wilson asks Congress to declare war on Germany, 2 April 1917." },
    sinking: { file: "sinking.jpg", caption: "Sailors escape a ship torpedoed by a U-boat, about 1917. (US National Archives)" },
    convoy: { file: "convoy.jpg", caption: "A convoy of dazzle-painted ships in the Channel. Painting by Norman Wilkinson, who invented dazzle paint. (IWM)" },
    convoy2: { file: "convoy2.jpg", caption: "A convoy in the Channel, painted during the war. (Imperial War Museums)" },
    jellicoe: { file: "jellicoe.jpg", caption: "Admiral Sir John Jellicoe, First Sea Lord, 1916. (James Russell and Sons)" },
    queenstown: { file: "melville.jpg", caption: "USS Melville with American destroyers at Queenstown, Ireland. (US Navy)" },
    destroyer: { file: "smoke.jpg", caption: "The destroyer HMS Henderson lays a smoke screen to hide a convoy, May 1918. (IWM Q 23359)" },
    troops: { file: "troops.jpg", caption: "An American troopship in dazzle paint, 1917–1918. (US Air Force photo)" },
    dazzle: { file: "convoy.jpg", caption: "Dazzle paint did not hide ships. Its jumbled stripes made it hard for a U-boat to judge a ship's speed and course. (Norman Wilkinson, IWM)" },
    passchendaele: { file: "passchendaele.jpg", caption: "Australian soldiers cross the shattered Chateau Wood near Ypres, October 1917. (Frank Hurley)" },
    landarmy: { file: "landarmy.jpg", caption: "Women of the Women's Land Army on a British farm. (Horace Nicholls, IWM Q 30679)" },
    bread: { file: "landarmy.jpg", caption: "With men away at the war, the Women's Land Army helped Britain grow more of its own food. (Horace Nicholls, IWM)" },
    grandfleet: { file: "smoke.jpg", caption: "A British destroyer at sea. The Grand Fleet kept about 100 destroyers in Scotland to guard its battleships. (IWM Q 23359)" },
    harbour: { file: "convoy2.jpg", caption: "Merchant ships under escort in the Channel. (Imperial War Museums)" },
    qship: { file: "uboat.jpg", caption: "A Q-ship looked like a helpless merchant ship, but hid guns to fight a U-boat that surfaced near it. (US National Archives)" },
    kite: { file: "convoy.jpg", caption: "Escorts towed kite balloons above convoys so a lookout could spot U-boats from high up. (Norman Wilkinson, IWM)" },
    coal: { file: "convoy2.jpg", caption: "Small convoys carried British coal across the Channel to France from early 1917. (Imperial War Museums)" }
  };
  // The spec's palette, plus a few shades.
  var C = {
    paper: 0xeae2ce, paperDark: 0xd9cfb4, navy: 0x18314f, ink: 0x1f2429, brass: 0xb5892e,
    crimson: 0x9e2a2b, teal: 0x2a6f68, sea: 0xc9d6d3, seaDeep: 0xb4c6c4, land: 0xd8c9a3, landEdge: 0x8a7a55,
    white: 0xffffff, gold: 0xf2c14e, grey: 0x6b7178
  };
  var CSS = {
    paper: "#eae2ce", navy: "#18314f", ink: "#1f2429", brass: "#8a6516", brassLight: "#f2c14e",
    crimson: "#9e2a2b", teal: "#2a6f68", muted: "#55595e", light: "#f4efe2", good: "#2a6f68"
  };
  var DISPLAY = GHG.FONT_DISPLAY;
  var BODY = GHG.FONT_BODY;
  var MONO = GHG.FONT_MONO;
  var LETTER = "ABC";

  // The chart, in 0..1 coordinates (x across, y down). Stretched to fit the chart box.
  var COAST = {
    america: [[0, 0.16], [0.05, 0.19], [0.1, 0.28], [0.15, 0.34], [0.19, 0.41], [0.16, 0.47], [0.11, 0.51], [0.09, 0.58],
      [0.06, 0.65], [0.05, 0.73], [0.03, 0.81], [0, 0.86]],
    newfoundland: [[0.18, 0.31], [0.24, 0.3], [0.25, 0.36], [0.21, 0.39], [0.18, 0.36]],
    greenland: [[0.25, 0], [0.43, 0], [0.4, 0.06], [0.34, 0.1], [0.29, 0.06]],
    iceland: [[0.56, 0.04], [0.63, 0.03], [0.65, 0.07], [0.59, 0.1], [0.55, 0.08]],
    ireland: [[0.75, 0.26], [0.8, 0.24], [0.83, 0.29], [0.83, 0.37], [0.79, 0.42], [0.74, 0.41], [0.73, 0.33]],
    britain: [[0.86, 0.1], [0.9, 0.1], [0.89, 0.19], [0.92, 0.26], [0.95, 0.35], [0.98, 0.45], [0.94, 0.49], [0.86, 0.52],
      [0.88, 0.46], [0.9, 0.42], [0.87, 0.36], [0.88, 0.3], [0.85, 0.24], [0.86, 0.17]],
    europe: [[1, 0.53], [0.95, 0.56], [0.9, 0.6], [0.91, 0.68], [0.85, 0.71], [0.84, 0.84], [0.87, 0.92], [0.9, 0.94], [1, 0.94]],
    africa: [[0.86, 1], [0.87, 0.96], [0.92, 0.96], [1, 0.97], [1, 1]]
  };
  var PORTS = [
    { name: "Halifax", x: 0.17, y: 0.47, side: "right" },
    { name: "New York", x: 0.085, y: 0.6, side: "right" },
    { name: "Hampton Roads", x: 0.05, y: 0.72, side: "right" },
    { name: "Glasgow", x: 0.875, y: 0.22, side: "right" },
    { name: "Liverpool", x: 0.9, y: 0.36, side: "right" },
    { name: "Plymouth", x: 0.88, y: 0.5, side: "below" },
    { name: "Queenstown", x: 0.775, y: 0.41, side: "left" },
    { name: "Gibraltar", x: 0.885, y: 0.935, side: "left" }
  ];
  var PATHS = {
    north: [[0.19, 0.51], [0.45, 0.31], [0.66, 0.19], [0.8, 0.2], [0.865, 0.23]],
    central: [[0.19, 0.55], [0.45, 0.47], [0.66, 0.44], [0.76, 0.46], [0.85, 0.41], [0.89, 0.37]],
    south: [[0.19, 0.59], [0.45, 0.62], [0.68, 0.57], [0.8, 0.53], [0.87, 0.505]]
  };

  class AtlanticConvoy extends Phaser.Scene {
    // Only the intro's picture loads before the game starts; the rest follow in the background
    // (see the end of create) so phones get to the first screen quickly.
    preload() {
      if (!this.textures.exists("ace-" + PICS.uboat.file)) this.load.image("ace-" + PICS.uboat.file, BASE + "img/" + PICS.uboat.file);
    }
    create(data) {
      this.gameEntry = data && data.game;
      this.s = null;
      this.view = "plot";
      this.sel = 0;
      this.flash = "";
      this.seen = { plot: false, office: false };
      this.modal = { kind: "intro", page: 1 };
      this.objs = [];
      this.dirty = true;
      this.portrait = null;
      this.animating = false;
      this.input.topOnly = true;
      var self = this;
      this.onResize = function () { self.fitLayout(); };
      window.addEventListener("resize", this.onResize);
      this.events.once("shutdown", function () { window.removeEventListener("resize", self.onResize); });
      this.fitLayout();
      // Textures are keyed by file, since several pictures share one file.
      var files = {};
      Object.keys(PICS).forEach(function (k) { files[PICS[k].file] = true; });
      GHG.loadInBackground(this, Object.keys(files).map(function (f) { return ["ace-" + f, BASE + "img/" + f]; }),
        function () { if (self.picMissing) { self.picMissing = false; self.dirty = true; } });
    }

    // Phones held upright get a tall canvas so the text stays big enough to read.
    fitLayout() {
      var portrait = window.innerWidth < 720 && window.innerHeight > window.innerWidth;
      if (portrait === this.portrait) return;
      this.portrait = portrait;
      var w = portrait ? 600 : 960, h = portrait ? 1180 : 600;
      if (GHG.setStageSize) GHG.setStageSize(this, w, h);
      else this.scale.setGameSize(w, h);
      this.W = w; this.H = h;
      this.dirty = true;
    }

    update() { if (this.dirty && !this.animating) { this.dirty = false; this.render(); } }
    refresh() { this.dirty = true; }

    setView(v) {
      if (this.view === v) return;
      this.view = v; this.flash = "";
      if (!this.seen[v]) this.showFirstLook(v);
      this.refresh();
    }
    explain(msg) {
      if (!msg) return;
      if (this.modal) this.modal.msg = msg; else this.flash = msg;
      this.refresh();
    }

    showFirstLook(v) {
      this.seen[v] = true;
      if (v === "plot") {
        this.modal = { kind: "note", title: "The Plotting Table", text:
          "Chalk marks cover the great chart of the North Atlantic. About 125 merchant ships a week are ready to cross to Britain. Every ship you don't put in a convoy sails alone.\n\n" +
          "Before you press Dispatch:\n" +
          "1. Visit the Admiralty Office. Room 40 can decode U-boat signals (the red rings on the chart).\n" +
          "2. Set up your convoy: how many ships, how many escorts, what they carry and which route.\n" +
          "3. The gold bar at the top always tells you what to do next. Tap it to go there.\n\n" +
          "Then press Dispatch. Your plan sails for a fortnight (two weeks), then you plan again." };
      } else {
        this.modal = { kind: "note", title: "Room 40 & the Admiralty Office", text:
          "Down the corridor from the plotting room, code-breakers in Room 40 read German radio messages. Upstairs, the Sea Lords decide how many destroyers you get.\n\n" +
          (this.portrait ? "At the top" : "On the left") + ", decode signals: each one is either a real U-boat patrol or an old, false lead. You can decode " + R.RULES.decrypts + " a fortnight.\n\n" +
          (this.portrait ? "Below" : "On the right") + ", spend Admiralty trust on more destroyers and better equipment. You earn trust when convoys arrive safely." };
      }
    }

    // ---------- drawing helpers ----------
    add_(o) { this.objs.push(o); return o; }
    T(x, y, str, size, color, opts) {
      opts = opts || {};
      var st = {
        fontFamily: opts.display ? DISPLAY : opts.mono ? MONO : BODY, fontSize: size + "px", color: color || CSS.ink,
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
    // A button. With enabled:false it is dimmed, and tapping it says why (opts.why).
    // With on:true it is drawn as the selected choice: gold, a thick ink border and a tick.
    btn(x, y, w, h, label, onClick, opts) {
      opts = opts || {};
      var enabled = opts.enabled !== false;
      var fill = opts.on ? C.gold : opts.fill != null ? opts.fill : C.navy;
      var stroke = opts.on ? C.ink : opts.stroke, strokeW = opts.on ? 4 : opts.strokeW;
      var r = this.box(x, y, w, h, fill, enabled ? 1 : 0.45, stroke, strokeW);
      var color = opts.on ? CSS.ink : opts.color || CSS.light;
      var t = this.T(x + w / 2, y + h / 2, label, opts.size || this.F.btn, color,
        { bold: true, align: "center", origin: [0.5, 0.5], wrap: w - 10 });
      if (opts.sub) {
        var sub = this.T(x + w / 2, 0, opts.sub, opts.subSize || this.F.tiny, color, { align: "center", origin: [0.5, 0], wrap: w - 12 });
        var total = t.height + 1 + sub.height;
        t.y = y + (h - total) / 2 + t.height / 2;
        sub.y = t.y + t.height / 2 + 1;
        if (!enabled) sub.setAlpha(0.8);
      }
      if (!enabled) t.setAlpha(0.8);
      if (opts.on) { // a tick badge on the selected choice
        var rr = 9;
        this.add_(this.add.circle(x + w - 3, y + 3, rr, C.ink).setStrokeStyle(2, C.gold));
        this.T(x + w - 3, y + 3, "✓", 13, CSS.brassLight, { bold: true, origin: [0.5, 0.5] });
      }
      var self = this;
      if (enabled || opts.why) {
        r.setInteractive({ useHandCursor: true });
        r.on("pointerover", function () { r.setAlpha(enabled ? 0.85 : 0.35); });
        r.on("pointerout", function () { r.setAlpha(enabled ? 1 : 0.45); });
        r.on("pointerup", function () {
          if (self.animating) return;
          if (enabled) { self.flash = ""; onClick(); } else self.explain(opts.why);
          self.refresh();
        });
      }
      return r;
    }
    bar(x, y, w, h, frac, color, mark) {
      this.box(x, y, w, h, 0x0e1c2e, 1, 0x40597a, 1);
      if (frac > 0) this.box(x + 1, y + 1, Math.max(2, (w - 2) * Math.min(1, frac)), h - 2, color);
      if (mark != null) this.box(x + (w - 2) * Math.min(1, mark), y - 3, 3, h + 6, C.crimson);
    }
    heading(x, y, text, color) { return this.T(x, y, text, this.F.tiny, color || CSS.crimson, { bold: true, mono: true }); }

    // ---------- main render ----------
    render() {
      this.tweens.killAll();
      this.objs.forEach(function (o) { o.destroy(); });
      this.objs = [];
      var W = this.W, H = this.H, P = this.portrait;
      this.F = P ? { title: 34, big: 27, body: 23, small: 21, tiny: 19, btn: 21 } : { title: 28, big: 21, body: 18, small: 16, tiny: 14, btn: 16 };
      this.box(0, 0, W, H, C.paper);
      if (this.s) {
        this.drawHud();
        this.drawStep();
        if (this.view === "plot") { this.drawChart(); this.drawDesk(); } else this.drawOffice();
        this.drawFooter();
      } else this.drawTitleBackdrop();
      if (this.modal) {
        var first = this.objs.length;
        this.drawModal();
        for (var i = first; i < this.objs.length; i++) this.objs[i].setDepth(10 + this.objs[i].depth);
      }
    }

    layout() {
      var W = this.W, H = this.H;
      if (this.portrait) return {
        hud: 150, step: { y: 156, h: 62 },
        chart: { x: 12, y: 226, w: W - 24, h: 320 },
        desk: { x: 12, y: 554, w: W - 24, h: 494 },
        foot: { y: H - 126, h: 126 }
      };
      return {
        hud: 82, step: { y: 88, h: 40 },
        chart: { x: 12, y: 136, w: 536, h: 390 },
        desk: { x: 560, y: 136, w: W - 572, h: 390 },
        foot: { y: H - 66, h: 66 }
      };
    }

    drawTitleBackdrop() {
      var W = this.W, H = this.H, g = this.add_(this.add.graphics());
      this.box(0, 0, W, H, C.navy);
      g.lineStyle(1, 0xffffff, 0.08);
      for (var x = 0; x < W; x += 60) g.lineBetween(x, 0, x, H);
      for (var y = 0; y < H; y += 60) g.lineBetween(0, y, W, y);
      g.lineStyle(3, C.brass, 0.35);
      g.strokeCircle(W * 0.78, H * 0.75, 90); g.strokeCircle(W * 0.78, H * 0.75, 60);
    }

    // What the player should do next, and where.
    nextStep() {
      var s = this.s, self = this;
      if (s.decrypts > 0 && R.unknownSignals(s) > 0)
        return { view: "office", text: "Room 40 has " + R.plural(R.unknownSignals(s), "U-boat signal") + " to decode: go to the Admiralty Office" };
      var bad = -1;
      s.convoys.forEach(function (c, i) { var g = R.signalOn(s, c.lane); if (bad < 0 && g && g.known && g.real) bad = i; });
      if (bad >= 0) return { view: "plot", sel: bad, text: "Convoy " + LETTER[bad] + " is heading into a U-boat patrol: pick another route" };
      if (!s.convoys.length) return { view: "plot", act: "add", text: "Form a convoy: ships sailing alone are easy prey" };
      var free = R.freeEscorts(s);
      var bare = -1;
      s.convoys.forEach(function (c, i) { if (bare < 0 && c.escorts === 0) bare = i; });
      if (bare >= 0 && free > 0) return { view: "plot", sel: bare, text: "Convoy " + LETTER[bare] + " has no escorts: give it some destroyers" };
      if (!R.whyNotAddConvoy(s) && s.convoys.length < 2 && s.approved)
        return { view: "plot", act: "add", text: "The Admiralty allows another convoy: form Convoy " + LETTER[s.convoys.length] };
      var room = -1;
      s.convoys.forEach(function (c, i) { if (room < 0 && c.escorts < R.RULES.maxEscorts) room = i; });
      if (free > 0 && room >= 0) return { view: "plot", sel: room, text: R.plural(free, "escort is", "escorts are") + " just patrolling: patrols rarely find U-boats. Put " + (free === 1 ? "it" : "them") + " with Convoy " + LETTER[room] };
      if (R.anyDocAffordable(s) && !this.officeSeenWeek) return { view: "office", text: "You have Admiralty trust to spend in the Admiralty Office" };
      return { view: null, text: "Ready: press Dispatch to send the convoys out for the next fortnight" };
    }
    doStep(st) {
      if (st.view && st.view !== this.view) this.setView(st.view);
      if (st.sel != null) this.sel = st.sel;
      if (st.act === "add") { var why = R.addConvoy(this.s); if (why) this.explain(why); else this.sel = this.s.convoys.length - 1; }
    }

    // ---------- HUD: the key numbers, always on screen ----------
    drawHud() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this, hh = this.layout().hud;
      this.box(0, 0, W, hh, C.navy);
      this.box(0, hh - 3, W, 3, C.brass);
      if (!P) this.T(14, 6, "ATLANTIC CONVOY 1917", F.tiny, CSS.brassLight, { bold: true, mono: true });
      this.T(W - 14, 6, "Fortnight " + Math.min(R.turnOf(s.week), R.turns()) + " of " + R.turns() + " · " + R.rangeLabel(Math.min(s.week, R.RULES.weeks - 1)), F.tiny + 1, CSS.light, { bold: true, origin: [1, 0] });
      var line = R.lineAt(s, s.week - 1);
      var chips = [
        { k: "Food reserve", v: s.food.toFixed(1) + " wks", bad: s.food < 2.5, frac: s.food / 8 },
        { k: "Morale", v: String(s.morale), bad: s.morale < 30, frac: s.morale / 100 },
        { k: "Escorts free", v: R.freeEscorts(s) + " of " + R.available(s), bad: false, sub: s.repair.length || s.oilShort ? (s.repair.length + s.oilShort) + " in port" : null },
        { k: "Admiralty trust", v: String(s.trust), bad: false },
        { k: "Ships ready", v: String(R.pool(s)), bad: R.pool(s) < 95 },
        { k: "Tons landed", v: (s.landed ? R.tons(s.landed) : "0") + (line ? " / " + R.tons(line) : ""), bad: line && s.landed < line * 1.06, line: true }
      ];
      var cols = P ? 3 : 6, cw = (W - 28 - (cols - 1) * 6) / cols, ch = P ? 58 : 50, y0 = P ? 32 : 26;
      chips.forEach(function (c, i) {
        var x = 14 + (i % cols) * (cw + 6), y = y0 + Math.floor(i / cols) * (ch + 0);
        self.T(x, y, c.k.toUpperCase(), F.tiny - 3, "#b8c4d2", { bold: true, mono: true });
        var v = self.T(x, y + 14, c.v, F.big - 2, c.bad ? "#ff9b8f" : CSS.light, { bold: true });
        if (c.sub) self.T(x + v.width + 6, y + 20, c.sub, F.tiny - 3, "#b8c4d2");
        if (c.frac != null) self.bar(x, y + ch - 12, cw - 8, 6, c.frac, c.bad ? C.crimson : C.brass);
        if (c.line) {
          var need = Math.max(line, R.RULES.need * (s.week - 1) || 1);
          self.bar(x, y + ch - 12, cw - 8, 6, line ? s.landed / (line / R.RULES.lineFrac) : 0, C.teal, line ? R.RULES.lineFrac : null);
        }
      });
    }

    drawStep() {
      var st = this.nextStep(), L = this.layout(), W = this.W, self = this;
      var ready = !st.view && !st.act;
      var b = this.btn(12, L.step.y, W - 24, L.step.h, (ready ? "✓ " : "Next: ") + st.text + (ready ? "" : "  ▶"), function () {
        if (ready) self.doDispatch(); else self.doStep(st);
      }, { fill: ready ? C.teal : C.gold, color: ready ? CSS.light : CSS.ink, stroke: C.ink, strokeW: 2, size: this.F.small });
      if (!ready) this.tweens.add({ targets: b, alpha: 0.8, duration: 800, yoyo: true, repeat: -1 });
    }

    drawFooter() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this, L = this.layout(), y = L.foot.y, fh = L.foot.h;
      this.box(0, y, W, fh, C.paperDark);
      this.box(0, y, W, 2, C.landEdge);
      var st = this.nextStep();
      var tw = P ? (W - 32) / 2 : 200, th = P ? 52 : fh - 18;
      [["plot", "Plotting Table"], ["office", "Admiralty Office"]].forEach(function (t, i) {
        var on = self.view === t[0], nudge = !on && st.view === t[0];
        var r = self.btn(12 + i * (tw + 8), y + 8, tw, th, t[1] + (nudge ? " ▶" : ""), function () { self.setView(t[0]); },
          { on: on, fill: nudge ? C.crimson : C.grey, stroke: nudge ? C.gold : null, strokeW: 3, size: F.small - 1,
            sub: t[0] === "office" ? (s.decrypts && R.unknownSignals(s) ? "Room 40: " + s.decrypts + " decodes left" : "Room 40 · " + s.trust + " trust") : "the chart" });
        if (nudge) self.tweens.add({ targets: r, alpha: 0.7, duration: 700, yoyo: true, repeat: -1 });
      });
      var bx = P ? 12 : 12 + 2 * (tw + 8) + 4, bw = W - bx - 12;
      this.btn(bx, P ? y + 66 : y + 9, bw, P ? 52 : th, P ? "Dispatch convoys: next fortnight  ▶" : "Dispatch convoys & advance 2 weeks  ▶", function () { self.doDispatch(); },
        { fill: C.crimson, stroke: C.gold, strokeW: 3, size: F.btn });
      if (this.flash) {
        var msg = this.T(26, 0, this.flash, F.small, CSS.light, { bold: true, wrap: W - 80 });
        var mh = msg.height + 18, my = y - mh - 6;
        var strip = this.box(12, my, W - 24, mh, C.ink, 0.96, C.gold, 2);
        msg.y = my + 9;
        var x = this.T(W - 24, my + 7, "✕", F.small, CSS.light, { origin: [1, 0] });
        strip.setDepth(5); msg.setDepth(6); x.setDepth(6);
        strip.setInteractive({ useHandCursor: true });
        strip.on("pointerup", function () { self.flash = ""; self.refresh(); });
      }
    }

    // ---------- the chart ----------
    pt(b, p) { return { x: b.x + p[0] * b.w, y: b.y + p[1] * b.h }; }
    lanePath(b, lane) {
      var self = this, pts = PATHS[lane].map(function (p) { return self.pt(b, p); });
      var path = new Phaser.Curves.Path(pts[0].x, pts[0].y);
      for (var i = 1; i < pts.length; i++) path.lineTo(pts[i].x, pts[i].y);
      return path;
    }
    drawChart() {
      var s = this.s, b = this.layout().chart, F = this.F, self = this, P = this.portrait;
      this.box(b.x, b.y, b.w, b.h, C.sea, 1, C.ink, 2);
      var g = this.add_(this.add.graphics());
      // grid
      g.lineStyle(1, C.navy, 0.12);
      for (var i = 1; i < 8; i++) g.lineBetween(b.x + (b.w * i) / 8, b.y, b.x + (b.w * i) / 8, b.y + b.h);
      for (var j = 1; j < 6; j++) g.lineBetween(b.x, b.y + (b.h * j) / 6, b.x + b.w, b.y + (b.h * j) / 6);
      // the Western Approaches
      g.fillStyle(C.crimson, 0.07);
      var wa = [[0.6, 0.12], [0.84, 0.12], [0.86, 0.62], [0.6, 0.66]].map(function (p) { return self.pt(b, p); });
      g.fillPoints(wa, true);
      var wl = this.pt(b, [0.605, 0.125]);
      this.T(wl.x + 2, wl.y + 2, "WESTERN\nAPPROACHES", F.tiny - 4, CSS.crimson, { bold: true, mono: true });
      // land
      Object.keys(COAST).forEach(function (k) {
        var pts = COAST[k].map(function (p) { return self.pt(b, p); });
        if (k === "america") { pts.unshift({ x: b.x, y: pts[0].y }); pts.push({ x: b.x, y: pts[pts.length - 1].y }); }
        g.fillStyle(C.land, 1); g.fillPoints(pts, true);
        g.lineStyle(1.5, C.landEdge, 1); g.strokePoints(pts, true);
      });
      var na = this.pt(b, [0.02, 0.36]);
      this.T(na.x, na.y, "NORTH\nAMERICA", F.tiny - 3, CSS.muted, { bold: true, mono: true });
      var oc = this.pt(b, [0.3, 0.8]);
      this.T(oc.x, oc.y, "NORTH ATLANTIC OCEAN", F.tiny - 2, "#4e6b80", { bold: true, mono: true });
      // lanes
      var used = {};
      s.convoys.forEach(function (c, i) { (used[c.lane] = used[c.lane] || []).push(i); });
      R.LANES.forEach(function (l) {
        var path = self.lanePath(b, l.id);
        var sel = s.convoys[self.sel] && s.convoys[self.sel].lane === l.id;
        var col = used[l.id] ? C.teal : C.navy;
        g.lineStyle(sel ? 5 : used[l.id] ? 3 : 2, col, used[l.id] ? 0.95 : 0.35);
        path.draw(g, 40);
        var lp = path.getPoint(0.3);
        self.T(lp.x, lp.y - (l.id === "south" ? -6 : 8), l.name, F.tiny - 2, used[l.id] ? CSS.teal : "#3d5570", { bold: true, origin: [0.5, l.id === "south" ? 0 : 1] });
        // weather
        var w = s.weather[l.id];
        if (w !== "clear") {
          var wp = path.getPoint(0.46);
          var wb = self.box(wp.x - 30, wp.y - 11, 60, 22, w === "gale" ? C.ink : C.white, w === "gale" ? 0.85 : 0.8, C.ink, 1);
          self.T(wp.x, wp.y, w === "gale" ? "≋ GALE" : "∴ FOG", F.tiny - 3, w === "gale" ? CSS.light : CSS.ink, { bold: true, mono: true, origin: [0.5, 0.5] });
        }
      });
      // Room 40 signals
      s.signals.forEach(function (sg) {
        if (sg.known && !sg.real) return;
        var p = self.lanePath(b, sg.lane).getPoint(sg.pos);
        var r = P ? 26 : 24;
        if (sg.known) {
          g.fillStyle(C.crimson, 0.25); g.fillCircle(p.x, p.y, r);
          g.lineStyle(3, C.crimson, 1); g.strokeCircle(p.x, p.y, r);
          self.T(p.x, p.y + r + 2, "U-BOAT", F.tiny - 3, CSS.crimson, { bold: true, mono: true, origin: [0.5, 0] });
        } else {
          for (var a = 0; a < 16; a++) { // dashed ring
            var a0 = (a / 16) * Math.PI * 2, a1 = a0 + Math.PI / 16;
            g.lineStyle(2, C.crimson, 0.9);
            g.beginPath(); g.arc(p.x, p.y, r, a0, a1); g.strokePath();
          }
          self.T(p.x, p.y, "?", F.small, CSS.crimson, { bold: true, origin: [0.5, 0.5] });
        }
      });
      // ports
      PORTS.forEach(function (pp) {
        var p = self.pt(b, [pp.x, pp.y]);
        g.fillStyle(C.ink, 1); g.fillCircle(p.x, p.y, 3.5);
        var o = pp.side === "right" ? [0, 0.5] : pp.side === "left" ? [1, 0.5] : [0.5, 0];
        var dx = pp.side === "right" ? 6 : pp.side === "left" ? -6 : 0, dy = pp.side === "below" ? 5 : 0;
        if (P && pp.name === "Hampton Roads") return;
        self.T(p.x + dx, p.y + dy, pp.name, F.tiny - 4, CSS.ink, { origin: o, bold: true });
      });
      // convoy markers at the start of their lanes
      this.convoyMarkers = [];
      s.convoys.forEach(function (c, i) {
        var p = self.lanePath(b, c.lane).getPoint(0.06 + i * 0.015);
        var on = i === self.sel;
        var mk = self.box(p.x - 13, p.y - 11, 26, 22, on ? C.gold : C.teal, 1, C.ink, on ? 3 : 1.5);
        var tx = self.T(p.x, p.y, LETTER[i], F.tiny, on ? CSS.ink : CSS.light, { bold: true, origin: [0.5, 0.5] });
        mk.setInteractive({ useHandCursor: true });
        mk.on("pointerup", function () { if (!self.animating) { self.sel = i; self.refresh(); } });
        self.convoyMarkers.push({ lane: c.lane, objs: [mk, tx], t0: 0.06 + i * 0.015 });
      });
      // legend
      var ly = b.y + b.h - (P ? 26 : 24);
      this.box(b.x + 6, ly - 2, P ? 330 : 300, P ? 24 : 22, C.white, 0.75);
      this.T(b.x + 12, ly + 1, "? = possible U-boat  ·  red ring = U-boat patrol", F.tiny - 4, CSS.ink, { bold: true });
    }

    // ---------- the plotting desk: set up the selected convoy ----------
    drawDesk() {
      var s = this.s, b = this.layout().desk, F = this.F, P = this.portrait, self = this;
      this.box(b.x, b.y, b.w, b.h, C.white, 0.55, C.landEdge, 1);
      var x = b.x + 10, w = b.w - 20, y = b.y + 8;
      // convoy tabs
      var n = s.convoys.length, tabW = P ? 136 : 96, th = P ? 48 : 34;
      s.convoys.forEach(function (c, i) {
        self.btn(x + i * (tabW + 6), y, tabW, th, "Convoy " + LETTER[i], function () { self.sel = i; }, { on: i === self.sel, fill: C.teal, size: F.small - 1 });
      });
      var whyAdd = R.whyNotAddConvoy(s);
      if (n < 3) {
        var ax = x + n * (tabW + 6);
        this.btn(ax, y, Math.min(P ? 150 : 124, x + w - ax), th, "+ New convoy", function () {
          var why = R.addConvoy(s); if (why) self.explain(why); else self.sel = s.convoys.length - 1;
        }, { enabled: !whyAdd, why: whyAdd, fill: C.navy, size: F.small - 2 });
      }
      y += th + 8;
      if (this.sel >= n) this.sel = Math.max(0, n - 1);
      var c = s.convoys[this.sel];
      var alone = R.alone(s);
      if (!c) {
        this.T(x, y + 6, "No convoys this fortnight. All " + alone + " ships will sail alone.\nAt the moment, about " + R.oneIn(R.aloneRisk(s)) + " ships sailing alone is sunk.", F.body, CSS.ink, { wrap: w });
        return;
      }
      var labW = P ? 104 : 84, rh = P ? 52 : 34, gap = P ? 8 : 6, cx = x + labW, cw = w - labW;
      var row = function (label) { self.T(x, y + rh / 2, label, F.small - 1, CSS.navy, { bold: true, origin: [0, 0.5] }); };
      var step = function (val, sub, dec, inc, whyDec, whyInc) {
        var sb = P ? 54 : 42;
        self.btn(cx, y, sb, rh, "−", dec, { enabled: !whyDec, why: whyDec, size: F.big });
        self.box(cx + sb + 4, y, P ? 70 : 52, rh, C.white, 1, C.ink, 1);
        self.T(cx + sb + 4 + (P ? 35 : 26), y + rh / 2, String(val), F.big, CSS.ink, { bold: true, origin: [0.5, 0.5] });
        self.btn(cx + sb + (P ? 78 : 60), y, sb, rh, "+", inc, { enabled: !whyInc, why: whyInc, size: F.big });
        self.T(cx + sb * 2 + (P ? 86 : 66), y + rh / 2, sub, F.tiny - 1, CSS.muted, { origin: [0, 0.5], wrap: cw - sb * 2 - (P ? 86 : 66) });
      };
      // ships
      row("Ships");
      var d = P ? 2 : 2;
      step(c.ships, (R.isLarge(c) ? "Large & slow: 8 knots" : "Small & fast: 11 knots") + "\n" + (P ? R.plural(alone, "other ship") : alone) + (alone === 1 ? " sails alone" : " sail alone"),
        function () { self.explain(R.setShips(s, c, -d)); }, function () { self.explain(R.setShips(s, c, d)); },
        R.whyNotShips(s, c, -d), R.whyNotShips(s, c, Math.min(d, Math.max(1, alone))));
      y += rh + gap;
      // escorts
      row("Escorts");
      step(c.escorts, R.freeEscorts(s) + " free" + (P ? " · destroyers that\nguard the convoy" : "\ndestroyers on guard"),
        function () { self.explain(R.setEscorts(s, c, -1)); }, function () { self.explain(R.setEscorts(s, c, 1)); },
        R.whyNotEscorts(s, c, -1), R.whyNotEscorts(s, c, 1));
      y += rh + gap;
      // cargo
      row("Cargo");
      var bw = (cw - 4 * 4) / 5;
      R.CARGO.forEach(function (cg, i) {
        var urgent = s.urgent === cg.id;
        self.btn(cx + i * (bw + 4), y, bw, rh, (urgent ? "★" : "") + cg.short, function () { c.cargo = cg.id; }, {
          on: c.cargo === cg.id, fill: urgent ? C.brass : C.grey, size: urgent && !P ? F.tiny - 2 : F.tiny });
      });
      y += rh + gap;
      // route
      row("Route");
      bw = (cw - 2 * 4) / 3;
      R.LANES.forEach(function (l, i) {
        var sg = R.signalOn(s, l.id), tag = [];
        if (sg && (!sg.known || sg.real)) tag.push(sg.known ? "U-BOAT!" : "U-boat?");
        if (s.weather[l.id] !== "clear") tag.push(s.weather[l.id]);
        self.btn(cx + i * (bw + 4), y, bw, rh, l.name, function () { c.lane = l.id; if (!R.gale(s, l.id)) c.shepherd = false; }, {
          on: c.lane === l.id, fill: sg && sg.known && sg.real ? C.crimson : C.grey, size: F.tiny,
          sub: tag.length ? tag.join(" · ") : "to " + l.port, subSize: F.tiny - 4 });
      });
      y += rh + gap;
      // tactics
      row("Orders");
      bw = (cw - 2 * 4) / 3;
      var whyT = R.whyNotTight(s), whyS = R.whyNotShepherd(s, c);
      this.btn(cx, y, bw, rh, "Zigzag", function () { c.zigzag = !c.zigzag; }, { on: c.zigzag, fill: C.grey, size: F.tiny, sub: "harder to aim at", subSize: F.tiny - 4 });
      this.btn(cx + bw + 4, y, bw, rh, "Tight box", function () { c.tight = !c.tight; }, { on: c.tight, enabled: !whyT, why: whyT, fill: C.grey, size: F.tiny, sub: whyT ? "locked" : "fewer stragglers", subSize: F.tiny - 4 });
      this.btn(cx + 2 * (bw + 4), y, bw, rh, "Stragglers", function () { c.shepherd = !c.shepherd; }, { on: c.shepherd, enabled: !whyS, why: whyS, fill: C.grey, size: F.tiny, sub: whyS ? (R.gale(s, c.lane) ? "needs 1 escort" : "only in a gale") : "1 escort guards", subSize: F.tiny - 4 });
      y += rh + gap + 2;
      // the forecast
      var risk = R.convoyRisk(s, c), del = R.convoyDelay(s, c);
      var lostTxt = risk <= 0.004 ? "almost no ships lost" : R.oneIn(risk) + " ships lost";
      var lines = "This convoy: " + lostTxt + " · slower trips cost " + Math.round(del * 100) + "%\n" +
        "Ships sailing alone: " + R.oneIn(R.aloneRisk(s)) + " sunk";
      this.box(x, y, w, b.y + b.h - y - 8, risk > 0.06 ? 0xf3d9d4 : 0xdcebe6, 1, risk > 0.06 ? C.crimson : C.teal, 1);
      this.T(x + 8, y + 6, lines, F.small - 1, CSS.ink, { wrap: w - 16, lineSpacing: 3 });
      if (n > 0) this.btn(x + w - (P ? 226 : 150), b.y + b.h - (P ? 58 : 42), P ? 218 : 142, P ? 44 : 32, "Remove this convoy", function () {
        R.removeConvoy(s, self.sel); self.sel = Math.max(0, self.sel - 1);
      }, { fill: C.paperDark, color: CSS.ink, stroke: C.landEdge, size: F.tiny - 2 });
    }

    // ---------- the Admiralty Office ----------
    drawOffice() {
      var s = this.s, L = this.layout(), F = this.F, P = this.portrait, self = this;
      this.officeSeenWeek = true;
      var top = L.chart.y, bottom = L.foot.y - 8;
      var lx = 12, lw = P ? this.W - 24 : 400, rx = P ? 12 : 424, rw = P ? this.W - 24 : this.W - 436;
      // Room 40
      var y = top;
      var rb = this.box(lx, y, lw, P ? 40 + 3 * 66 + 4 : bottom - top, C.navy, 1, C.ink, 2);
      this.T(lx + 12, y + 8, "ROOM 40 · NAVAL INTELLIGENCE", F.tiny, CSS.brassLight, { bold: true, mono: true });
      this.T(lx + lw - 12, y + 8, "Decodes left: " + s.decrypts, F.tiny, CSS.light, { bold: true, origin: [1, 0] });
      y += P ? 40 : 34;
      if (!P) {
        var t = this.T(lx + 12, y, "Radio signals hint where U-boats wait. A real patrol on a convoy's route makes an attack twice as likely. Some signals are old or false leads.", F.tiny, "#d0d8e0", { wrap: lw - 24 });
        y += t.height + 10;
      }
      var sh = P ? 58 : 62;
      s.signals.forEach(function (g, i) {
        var l = R.LANE[g.lane];
        self.box(lx + 10, y, lw - 20, sh, 0x24426a, 1, g.known ? (g.real ? C.crimson : C.teal) : 0x40597a, g.known ? 3 : 1);
        var head = "Signal " + (i + 1) + " · " + l.name + " route";
        var body = !g.known ? "Not decoded: a U-boat might be waiting here." : g.real ? "REAL: a U-boat patrol is waiting on this route." : "FALSE LEAD: an old position. The route is clear.";
        self.T(lx + 22, y + 8, head, F.small - 1, CSS.light, { bold: true });
        self.T(lx + 22, y + 8 + F.small + 4, body, F.tiny - 1, g.known ? (g.real ? "#ffb4a8" : "#9fe0d3") : "#d0d8e0", { wrap: lw - 170, bold: g.known });
        if (!g.known) {
          var why = s.decrypts > 0 ? null : "Room 40's code-breakers have no time left this fortnight. They get " + R.RULES.decrypts + " more next fortnight.";
          self.btn(lx + lw - 130, y + 10, 110, sh - 20, "Decode", function () { self.explain(R.decode(s, i)); }, { enabled: !why, why: why, fill: C.gold, color: CSS.ink, size: F.small - 1 });
        }
        y += sh + 8;
      });
      if (!s.signals.length) this.T(lx + 22, y, "No signals this fortnight.", F.small, CSS.light);
      // Doctrine & escort requests
      y = P ? top + 252 : top;
      this.box(rx, y, rw, bottom - y, C.white, 0.55, C.landEdge, 1);
      this.T(rx + 12, y + 8, P ? "THE SEA LORDS" : "THE SEA LORDS · REQUESTS & DOCTRINE", F.tiny, CSS.crimson, { bold: true, mono: true });
      this.T(rx + rw - 12, y + 8, "Admiralty trust: " + s.trust, F.tiny + 1, CSS.navy, { bold: true, origin: [1, 0] });
      y += 32;
      var rowH = Math.min(P ? 90 : 46, (bottom - y - 6) / R.DOCTRINE.length);
      var bwid = P ? 128 : 118;
      R.DOCTRINE.forEach(function (d) {
        var done = R.docDone(s, d), why = R.whyNotDoc(s, d), cost = R.docCost(s, d);
        var name = d.name + (d.id === "petition" && s.petitions ? " (" + s.petitions + " of " + d.repeat + ")" : "");
        self.T(rx + 12, y + 2, (done ? "✓ " : "") + name, F.tiny + 1, done ? CSS.teal : CSS.ink, { bold: true, wrap: rw - bwid - 30 });
        self.T(rx + 12, y + F.tiny + 5, d.what, F.tiny - 3, CSS.muted, { wrap: rw - bwid - 30 });
        if (done) self.T(rx + rw - 12 - bwid / 2, y + rowH / 2 - 2, d.id === "petition" ? "All sent" : d.id === "approval" || d.id === "clearance" ? "Approved" : d.id === "zigdrill" || d.id === "station" ? "Done" : "In service", F.tiny, CSS.teal, { bold: true, origin: [0.5, 0.5] });
        else self.btn(rx + rw - 12 - bwid, y + 3, bwid, rowH - 8, "Buy: " + cost + " trust", function () {
          self.explain(R.buyDoc(s, d.id));
          if (!R.whyNotDoc(s, d) || R.docDone(s, d) || d.id === "petition") self.flash = self.flash || ("Done: " + d.name + ".");
        }, { enabled: !why, why: why, fill: C.teal, size: F.tiny - 1, sub: why ? "Tap to see why" : null, subSize: F.tiny - 5 });
        y += rowH;
      });
    }

    // ---------- dispatch ----------
    doDispatch(force) {
      var s = this.s;
      if (this.animating) return;
      this.flash = "";
      if (!force) {
        var reasons = [], free = R.freeEscorts(s);
        if (s.decrypts > 0 && R.unknownSignals(s) > 0) reasons.push("Room 40 can still decode " + R.plural(Math.min(s.decrypts, R.unknownSignals(s)), "signal") + " (Admiralty Office).");
        s.convoys.forEach(function (c, i) {
          var g = R.signalOn(s, c.lane);
          if (g && g.known && g.real) reasons.push("Convoy " + LETTER[i] + " is sailing straight into a U-boat patrol.");
          if (c.escorts === 0 && free > 0) reasons.push("Convoy " + LETTER[i] + " has no escorts, but " + R.plural(free, "escort is", "escorts are") + " free.");
        });
        if (!s.convoys.length && !R.whyNotAddConvoy(s)) reasons.push("You have no convoys: all " + R.pool(s) + " ships will sail alone.");
        else if (free > 0 && s.convoys.some(function (c) { return c.escorts < R.RULES.maxEscorts; }))
          reasons.push(R.plural(free, "escort", "escorts") + " will only patrol. Patrols rarely find U-boats; guarding a convoy works much better.");
        if (reasons.length) { this.modal = { kind: "ask", reasons: reasons }; return; }
      }
      this.modal = null;
      this.flash = "";
      this.animate();
    }

    // Convoys sail across the chart, then the telegraph arrives.
    // The chart keeps this fortnight's weather and signals until the ships arrive; only then is
    // the fortnight played out and the next one set up behind the telegraph.
    animate() {
      var self = this, s = this.s;
      if (this.view !== "plot") { this.view = "plot"; }
      this.render();
      this.animating = true;
      var b = this.layout().chart, markers = this.convoyMarkers || [];
      var counter = { t: 0 };
      var paths = markers.map(function (m) { return self.lanePath(b, m.lane); });
      var lbl = this.T(b.x + b.w / 2, b.y + 26, "Convoys at sea…", this.F.body, CSS.navy, { bold: true, origin: [0.5, 0.5] });
      lbl.setDepth(20);
      this.tweens.add({
        targets: counter, t: 1, duration: 1600, ease: "Sine.easeInOut",
        onUpdate: function () {
          markers.forEach(function (m, i) {
            var p = paths[i].getPoint(m.t0 + (1 - m.t0) * counter.t);
            m.objs[0].setPosition(p.x - 13, p.y - 11); m.objs[1].setPosition(p.x, p.y);
          });
        },
        onComplete: function () {
          self.time.delayedCall(250, function () {
            R.advance(s);
            self.officeSeenWeek = false;
            self.animating = false;
            self.modal = { kind: "report", step: 0 };
            self.refresh();
          });
        }
      });
    }

    // ---------- cards ----------
    drawModal() {
      var W = this.W, H = this.H, P = this.portrait, m = this.modal;
      var blocker = this.box(0, 0, W, H, 0x000000, 0.55);
      blocker.setInteractive();
      // Cards use bigger type than the plotting desk, so they are easy to read from a chair.
      var desk = this.F;
      this.F = P ? { title: 36, big: 29, body: 25, small: 23, tiny: 21, btn: 24 } : { title: 32, big: 25, body: 21, small: 19, tiny: 17, btn: 20 };
      var mw = P ? W - 20 : W - 32, mh = P ? H - 24 : H - 20;
      if (m.kind === "ask") mh = P ? 760 : 470;
      var mx = (W - mw) / 2, my = (H - mh) / 2;
      this.box(mx, my, mw, mh, C.paper, 1, C.ink, 3);
      this.box(mx + 7, my + 7, mw - 14, mh - 14, 0, 0, C.brass);
      var card = { x: mx + 26, y: my + 22, w: mw - 52, bottom: my + mh - 20 };
      if (m.kind === "intro") this.drawIntro(card);
      else if (m.kind === "note") this.drawNote(card);
      else if (m.kind === "ask") this.drawAsk(card);
      else if (m.kind === "report") this.drawReport(card);
      else if (m.kind === "end") this.drawEnd(card);
      this.F = desk;
    }
    cardHeading(card, text, sub) {
      var F = this.F;
      var t = this.T(card.x, card.y, text, F.title, CSS.navy, { display: true, bold: true, wrap: card.w });
      var y = card.y + t.height + 2;
      if (sub) { var st = this.T(card.x, y, sub, F.tiny, CSS.crimson, { bold: true, mono: true, wrap: card.w }); y += st.height + 2; }
      this.box(card.x, y + 4, card.w, 2, C.brass);
      return y + 16;
    }
    cardMsg(card, y) {
      var m = this.modal;
      if (!m.msg) return;
      var t = this.T(card.x + 12, y + 8, m.msg, this.F.small, CSS.light, { bold: true, wrap: card.w - 24 });
      var b = this.box(card.x, y, card.w, t.height + 16, C.ink, 0.95);
      t.setDepth(1); b.setDepth(0.5);
    }
    // A historical picture, fitted into a box, with its caption and credit underneath.
    // Returns the height used (0 if the picture is missing).
    pic(key, x, y, w, h, opts) {
      opts = opts || {};
      var info = PICS[key];
      if (!info) return 0;
      if (!this.textures.exists("ace-" + info.file)) { this.picMissing = true; return 0; } // redrawn when it arrives
      var img = this.add_(this.add.image(0, 0, "ace-" + info.file));
      var k = Math.min(w / img.width, h / img.height);
      img.setScale(k);
      var iw = img.width * k, ih = img.height * k;
      var ix = opts.left ? x : x + (w - iw) / 2;
      img.setOrigin(0).setPosition(ix, y);
      this.box(ix - 1, y - 1, iw + 2, ih + 2, 0, 0, C.ink, 2);
      var cap = this.T(x, y + ih + 6, info.caption, this.F.tiny - 1, CSS.muted, { wrap: w, lineSpacing: 1 });
      return ih + 6 + cap.height + 4;
    }

    drawIntro(card) {
      var F = this.F, self = this, P = this.portrait, bh = P ? 66 : 52;
      var picW = P ? card.w : 300, tw = P ? card.w : card.w - picW - 24;
      if (this.modal.page === 1) {
        var y = this.cardHeading(card, "Atlantic Convoy, 1917", "FEBRUARY 1917 · THE ADMIRALTY, LONDON");
        if (P) y += this.pic("uboat", card.x, y, card.w, 260) + 6;
        else this.pic("uboat", card.x + tw + 24, y, picW, 300);
        this.T(card.x, y, "Britain is an island. Much of its bread comes across the Atlantic by ship, and so do the steel, oil and shells it needs to fight the First World War.\n\n" +
          "On 1 February 1917, Germany orders its U-boats (submarines) to sink any ship near Britain without warning. Germany's admirals have promised the Kaiser that this will starve Britain into asking for peace within five months, before the 1917 harvest comes in.\n\n" +
          "Many British admirals say convoys (merchant ships sailing together, guarded by warships) will only make bigger targets. You will find out whether they are right.",
          F.body, CSS.ink, { wrap: tw, lineSpacing: 5 });
        this.btn(card.x + card.w - 220, card.bottom - bh, 220, bh, "Next  ▶", function () { self.modal.page = 2; }, { fill: C.navy });
      } else {
        var y2 = this.cardHeading(card, "Your job: beat the five-month deadline", "THE TRADE DIVISION · PLOTTING ROOM");
        this.T(card.x, y2, "Keep Britain fed and fighting until the end of August 1917. By then Germany's five months are up and Britain's own harvest is in, so the U-boat plan has failed.\n\n" +
          "• Each turn is a fortnight (two weeks). About 125 merchant ships a week are ready to sail from North America.\n" +
          "• Put ships in convoys and give them destroyer escorts. You have only a few.\n" +
          "• Choose each convoy's cargo and route. Room 40's code-breakers can tell you where U-boats wait.\n" +
          "• Don't let the food reserve or morale reach zero, and stay above the red Survival Line.\n\n" +
          "Nothing happens until you press Dispatch. Take your time.",
          F.body, CSS.ink, { wrap: card.w, lineSpacing: 5 });
        var bw = P ? card.w - 150 : 340;
        this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Enter the plotting room  ▶", function () { self.startGame(); }, { fill: C.crimson, stroke: C.gold, strokeW: 3 });
        this.btn(card.x, card.bottom - bh, 130, bh, "◀ Back", function () { self.modal.page = 1; }, { fill: C.paperDark, color: CSS.ink, stroke: C.landEdge });
      }
    }
    startGame() {
      this.s = R.newGame();
      this.view = "plot"; this.sel = 0;
      this.showFirstLook("plot");
    }
    drawNote(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, m.title, m.sub);
      this.T(card.x, y, m.text, F.body, CSS.ink, { wrap: card.w, lineSpacing: 5 });
      var bh = P ? 64 : 52;
      this.btn(card.x + card.w - 200, card.bottom - bh, 200, bh, "Got it", function () { self.modal = null; }, { fill: C.navy });
    }
    drawAsk(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, "Dispatch the convoys now?");
      this.T(card.x, y, "Before the ships sail, you might want to check:", F.body, CSS.ink, { wrap: card.w });
      y += F.body + 20;
      m.reasons.forEach(function (r) {
        var t = self.T(card.x + 26, y, r, F.body, CSS.ink, { wrap: card.w - 26 });
        self.T(card.x, y, "•", F.body, CSS.crimson, { bold: true });
        y += t.height + 12;
      });
      var bh = P ? 66 : 54, bw = P ? card.w : (card.w - 16) / 2;
      var st = this.nextStep();
      this.btn(card.x, card.bottom - (P ? bh * 2 + 12 : bh), bw, bh, st.view === "office" ? "Go to the Admiralty Office" : "Go back and fix it", function () {
        self.modal = null; self.doStep(st);
      }, { fill: C.navy, stroke: C.gold, strokeW: 3 });
      this.btn(P ? card.x : card.x + bw + 16, card.bottom - bh, bw, bh, "Dispatch anyway", function () { self.doDispatch(true); },
        { fill: C.paperDark, color: CSS.ink, stroke: C.landEdge });
    }

    // The cards after a Dispatch, in order: the telegraph, then each news story, then a choice.
    reportSteps() {
      var s = this.s, rep = s.report, steps = [{ kind: "telegraph" }];
      if (s.over) return steps.concat([{ kind: "end" }]);
      rep.news.forEach(function (ev) { steps.push({ kind: "news", ev: ev }); });
      if (rep.decision) steps.push({ kind: "decision" });
      return steps;
    }
    nextReportStep() {
      var steps = this.reportSteps(), m = this.modal, s = this.s;
      m.step += 1; m.msg = "";
      if (m.step >= steps.length) { this.modal = null; return; }
      if (steps[m.step].kind === "end") this.modal = { kind: "end", won: s.over.won, reason: s.over.reason };
    }
    reportButton(card, label, fill) {
      var self = this, P = this.portrait, bh = P ? 66 : 52, bw = P ? card.w : 360;
      this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, label, function () { self.nextReportStep(); },
        { fill: fill || C.navy, stroke: C.gold, strokeW: 3 });
      return bh;
    }
    nextLabel() {
      var steps = this.reportSteps(), n = steps[this.modal.step + 1], s = this.s;
      if (!n) return "Plan " + R.rangeLabel(s.week) + "  ▶";
      if (n.kind === "end") return "Continue  ▶";
      if (n.kind === "news") return "Read the news  ▶";
      return "A choice awaits  ▶";
    }

    drawReport(card) {
      var steps = this.reportSteps(), st = steps[this.modal.step];
      if (st.kind === "news") return this.drawNews(card, st.ev);
      if (st.kind === "decision") return this.drawDecision(card);
      this.drawTelegraph(card);
    }

    drawNews(card, ev) {
      var F = this.F, P = this.portrait, s = this.s;
      var y = this.cardHeading(card, "News: " + ev.title, R.rangeLabel(s.week).toUpperCase());
      var bh = P ? 66 : 52, picW = P ? card.w : 380, tw = P ? card.w : card.w - picW - 26;
      if (P) y += this.pic(ev.pic, card.x, y, card.w, 360) + 8;
      else this.pic(ev.pic, card.x + tw + 26, y, picW, card.bottom - bh - y - 60);
      this.T(card.x, y, ev.text, F.body + 1, CSS.ink, { wrap: tw, lineSpacing: 6 });
      this.reportButton(card, this.nextLabel(), C.crimson);
    }

    drawDecision(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, rep = s.report;
      var d = R.DECISION[rep.decision];
      var y = this.cardHeading(card, d.title, "A CHOICE FOR THE ADMIRALTY");
      var bh = P ? 66 : 54, picW = P ? card.w : 340, tw = P ? card.w : card.w - picW - 26;
      if (P) y += this.pic(d.pic, card.x, y, card.w, 280) + 8;
      else this.pic(d.pic, card.x + tw + 26, y, picW, 300);
      var t = this.T(card.x, y, d.text, F.body, CSS.ink, { wrap: tw, lineSpacing: 5 });
      y += t.height + 18;
      if (rep.decided) {
        var r = this.T(card.x, y, rep.decisionResult, F.body, CSS.teal, { bold: true, wrap: tw });
        this.reportButton(card, this.nextLabel());
        return;
      }
      d.options.forEach(function (o, i) {
        var ok = !o.ok || o.ok(s);
        self.btn(card.x, y, tw, bh, o.label, function () {
          var res = R.decide(s, i);
          if (!res.ok) m.msg = res.msg;
        }, { enabled: ok, why: o.why, fill: i === 0 ? C.navy : C.grey, size: F.small });
        y += bh + 12;
      });
      this.cardMsg({ x: card.x, w: tw }, y + 4);
    }

    // The Admiralty Telegraph: what happened this fortnight.
    drawTelegraph(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, rep = s.report;
      var bh = P ? 66 : 52;
      var y = this.cardHeading(card, "Admiralty Telegraph", R.rangeLabel(rep.week, rep.weeks).toUpperCase());
      var picW = P ? card.w : 300, tw = P ? card.w : card.w - picW - 24;
      // the picture matches what happened
      var attacked = rep.convoys.some(function (r) { return r.attacked; });
      var lostAlone = rep.alone.ships ? rep.alone.sunk / rep.alone.ships : 0;
      var key = s.over && !s.over.won ? "bread" : lostAlone > 0.11 || !rep.convoys.length ? "sinking" : attacked ? "destroyer" : "convoy";
      if (rep.week === 1) key = "convoy2";
      var size = F.small;
      // tonnage vs need, by cargo
      var pct = Math.round((rep.total / rep.need) * 100);
      var lt0 = this.T(card.x, y, "LANDED: " + R.tonsLong(rep.total) + " tons of " + R.tonsLong(rep.need) + " needed (" + pct + "%)", F.tiny, pct >= 100 ? CSS.teal : CSS.crimson, { bold: true, mono: true, wrap: tw });
      y += lt0.height + 8;
      var cols = P ? 2 : 4, cw = (tw - (cols - 1) * 8) / cols, ch = F.tiny * 2 + 16;
      R.GOODS.forEach(function (cg, i) {
        var bx = card.x + (i % cols) * (cw + 8), by = y + Math.floor(i / cols) * (ch + 6);
        var r = rep.ratio[cg.id];
        self.box(bx, by, cw, ch, C.white, 0.7, r >= 1 ? C.teal : C.crimson, 2);
        self.T(bx + 8, by + 4, cg.short + (cg.id === rep.urgentId ? " ★" : ""), F.tiny, CSS.ink, { bold: true });
        self.T(bx + 8, by + 6 + F.tiny, R.tons(rep.got[cg.id]) + " of " + R.tons(rep.need * R.RULES.share[cg.id]) + (r >= 1 ? " ✓" : ""), F.tiny - 1, r >= 1 ? CSS.teal : CSS.crimson, { bold: true });
      });
      y += Math.ceil(4 / cols) * (ch + 6) + 6;
      var bullet = function (text, color) {
        var t = self.T(card.x + 22, y, text, size, color || CSS.ink, { wrap: tw - 22 });
        self.T(card.x, y, "•", size, color || CSS.crimson, { bold: true });
        y += t.height + (P ? 8 : 6);
      };
      rep.convoys.forEach(function (r) {
        var lost = r.sunk + r.stragLost;
        var txt = r.name + " (" + R.LANE[r.lane].name + " route, " + R.plural(r.escorts, "escort") + "): ";
        if (!r.attacked && !lost) txt += "all " + r.sailed + " ships arrived safely.";
        else {
          if (r.attacked) txt += (r.attacked === 1 ? "a U-boat attacked. " : "U-boats attacked " + (r.attacked === 2 ? "twice" : r.attacked + " times") + ". ");
          txt += lost ? R.plural(lost, "ship") + " of " + r.sailed + " sunk" + (r.stragLost ? " (" + r.stragLost + " fell behind in a gale)" : "") + "." : "The escorts drove " + (r.attacked === 1 ? "it" : "them") + " off. No ships lost.";
        }
        if (r.uboat) txt += " Your escorts damaged a U-boat!";
        if (r.damaged) txt += " " + R.plural(r.damaged, "escort") + " damaged.";
        if (r.trust) txt += " (Trust " + (r.trust > 0 ? "+" : "") + r.trust + ")";
        bullet(txt, lost > r.sailed * 0.15 ? CSS.crimson : null);
      });
      var a = rep.alone;
      if (a.ships) bullet("Sailing alone: " + a.sunk + " of " + a.ships + " ships sunk" + (a.sunk ? " (" + R.oneIn(a.sunk / a.ships) + ")" : "") + "." +
        (a.patrol ? " Patrols found almost nothing." : ""), a.sunk / a.ships > 0.08 ? CSS.crimson : null);
      var fd = Math.round((rep.food[1] - rep.food[0]) * 10) / 10, dm = rep.morale[1] - rep.morale[0];
      bullet("Food reserve " + (fd >= 0 ? "+" : "") + fd.toFixed(1) + " → " + rep.food[1].toFixed(1) + " weeks" + (rep.harvest ? " (the harvest helped)" : "") +
        ". Morale " + (dm >= 0 ? "+" : "") + dm + " → " + rep.morale[1] + "." + (rep.urgentMet ? " Urgent order met (trust +" + 2 * rep.urgentMet + ")." : ""), fd < 0 ? CSS.crimson : CSS.teal);
      rep.warn.forEach(function (l) { bullet(l, CSS.crimson); });
      // picture and the fortnight's fact
      var factY;
      if (P) {
        var ph = Math.min(260, card.bottom - bh - 20 - y - 110);
        if (ph > 120) y += this.pic(key, card.x, y + 4, card.w, ph) + 8;
        factY = y;
      } else {
        var used = this.pic(key, card.x + tw + 24, card.y + 60, picW, 230);
        factY = card.y + 60 + used + 8;
      }
      if (rep.fact) {
        var fw = P ? card.w : picW, fx = P ? card.x : card.x + tw + 24;
        var lim = card.bottom - bh - 10 - factY;
        var ft = this.T(fx, factY, "From history: " + rep.fact, F.tiny - 1, CSS.navy, { wrap: fw, lineSpacing: 2 });
        if (ft.height > lim) ft.setFontSize(F.tiny - 4);
      }
      this.reportButton(card, this.nextLabel(), s.over ? C.crimson : C.navy);
    }

    drawEnd(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, st = s.stats;
      var title = m.won ? "The lifeline held" : m.reason === "food" ? "Starved out" : "The lifeline broke";
      var lastWeek = Math.min(s.week - 1, R.RULES.weeks);
      var y = this.cardHeading(card, title, m.won ? "END OF AUGUST 1917 · GERMANY'S FIVE MONTHS ARE UP" : R.dateLabel(lastWeek).toUpperCase());
      var picW = P ? card.w : 300, tw = P ? card.w : card.w - picW - 24;
      if (P) y += this.pic(m.won ? "landarmy" : "bread", card.x, y, card.w, 230) + 6;
      else this.pic(m.won ? "landarmy" : "bread", card.x + tw + 24, y, picW, 300);
      var why = { food: "The food reserve ran out.", morale: "Morale collapsed: factories and docks went on strike.", line: "Too little cargo reached Britain: you fell below the red Survival Line." };
      var text = m.won
        ? "Germany's admirals promised to starve Britain within five months. Those months are over, the harvest is in, and Britain is still fighting. Against the old naval thinking, your convoys kept the lifeline open. The U-boat gamble has failed."
        : why[m.reason] + " Empty docks at Liverpool and bread lines across London tell the grim story. In this version of history, Britain is forced to ask for peace. (In real history, convoys came just in time.)";
      var t = this.T(card.x, y, text, F.small, CSS.ink, { wrap: tw, lineSpacing: 4 });
      y += t.height + 10;
      var cRate = st.convoyShips ? st.convoySunk / st.convoyShips : 0, aRate = st.aloneShips ? st.aloneSunk / st.aloneShips : 0;
      var pctTxt = function (r) { return (Math.round(r * 1000) / 10) + "%"; };
      this.T(card.x, y, "ADMIRALTY LEDGER", F.tiny, CSS.crimson, { bold: true, mono: true });
      y += F.tiny + 6;
      var ledger = [
        "Ships in convoy: " + st.convoyShips + ", sunk " + st.convoySunk + " (" + pctTxt(cRate) + ")",
        "Ships sailing alone: " + st.aloneShips + ", sunk " + st.aloneSunk + " (" + pctTxt(aRate) + ")",
        "Cargo landed: " + R.tonsLong(s.landed) + " tons",
        "U-boat attacks: " + st.attacks + " · U-boats damaged: " + st.uboats,
        "Food " + s.food.toFixed(1) + " weeks · Morale " + s.morale + " · " + R.plural(s.escorts, "escort")
      ];
      var lt = this.T(card.x, y, ledger.join("\n"), F.tiny, CSS.ink, { wrap: tw, lineSpacing: 3 });
      y += lt.height + 10;
      var bh = P ? 66 : 52;
      var after = "What happened next: U-boats kept fighting until November 1918, but convoys beat them. Of the 16,539 ships that crossed the Atlantic in convoy from May 1917 to the end of the war, only 154 were sunk: fewer than 1 in 100.";
      var at = this.T(card.x, y, after, F.tiny - 1, CSS.navy, { wrap: tw, lineSpacing: 2 });
      if (y + at.height > card.bottom - bh - 8) at.setFontSize(F.tiny - 4);
      var bw = P ? (card.w - 12) / 2 : 240;
      var summary = m.won ? "Britain held on to the end of August 1917 with " + R.tons(s.landed) + " tons landed"
        : "Britain held on until " + R.dateLabel(lastWeek);
      this.btn(card.x, card.bottom - bh, bw, bh, "Play again", function () { self.scene.restart({ game: self.gameEntry }); }, { fill: C.crimson });
      this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Back to the journeys", function () { GHG.finish(self, { won: m.won, summary: summary }); }, { fill: C.navy });
    }
  }

  AtlanticConvoy.rules = Rules; // for tests and curious players in the console
  GHG.registerScene(SLUG, AtlanticConvoy);
})();
