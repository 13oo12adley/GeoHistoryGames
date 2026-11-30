/*
  Fast Mail West: The Pony Express
  (games/pony-express/scene.js)

  April 1860. Carry the mochila (the mail saddlebag) 1,966 miles from St. Joseph, Missouri,
  to Sacramento, California, in five stretches. Each stretch has three beats:
    1. Choose your pace: a steady gallop, or push for speed (faster, but it tires the horse).
    2. Face one trail problem: the careful choice costs hours, the daring one risks the horse
       and the mail. The game always shows the chance of trouble.
    3. Reach the station and switch the mochila onto a fresh horse. Sometimes the next rider
       can't go, and you choose to ride a double stretch or wait.
  The goal is the Pony Express promise: about 10 days. The fastest real trip took 7 days and
  17 hours. The finale tells how the telegraph ended the Pony Express in October 1861.

  Built from Brad's spec "Fast Mail West", for ages 8 to 12. History notes, and what the game
  changed, are in the "About this game" pages (ABOUT below). Sources are listed there and in
  games.js.

  This file has two halves:
    1. The rules (plain JavaScript, no Phaser). They also run in Node for balance tests:
       require("./scene.js") returns them.
    2. The Phaser scene, registered with the hub as "pony-express".

  No saving: every ride starts fresh, and the trail log lives only in memory (project rule).
*/
(function () {
  "use strict";
  var SLUG = "pony-express";

  // =====================================================================
  // 1. RULES
  // =====================================================================

  // Every number a designer might want to tune lives here.
  var RULES = {
    startHour: 8,              // the clock starts at 8:00 AM on Day 1
    goalHours: 240,            // the Pony Express promise: about 10 days in summer
    trustedHours: 264,         // 11 days
    recordHours: 185,          // the fastest real trip: 7 days and 17 hours
    pace: {
      steady: { mph: 9.5, drain: 30 },
      push: { mph: 11, drain: 70, risk: 0.15 }   // pushing also makes trouble more likely
    },
    safeDrain: 5,              // energy the careful choice costs
    baseRisk: 0.25,            // chance the daring choice goes wrong
    tiredRisk: 0.25,           // extra chance when the horse is below tiredAt
    tiredAt: 60,
    slowAt: 30, slowHours: 3,  // a horse this tired at the station slowed you down
    walkHours: 8,              // the horse gave out: you walked it in
    doubleEnergy: 85,          // ride a double stretch: start the next one tired
    waitHours: 6,              // wait for the relief rider
    delays: 2,                 // stations where the next rider can't go
    switchSeconds: 120,        // the target for switching horses: about two minutes
    switchSlowHours: 0.25,     // a slow switch costs 15 minutes
    switchRate: 20             // game seconds per real second while you switch
  };

  // The route. Miles to Fort Kearny (282) and Fort Laramie (641) are from Mattes and Henderson,
  // Nebraska History 41 (1960); the total (1,966) is the figure the Pony Express National Museum
  // and the Encyclopedia of the Great Plains give. The western miles are rounded estimates.
  var STOPS = [
    { name: "St. Joseph", short: "St. Joseph", now: "Missouri", mile: 0 },
    { name: "Fort Kearny", short: "Ft. Kearny", now: "now Nebraska", mile: 282 },
    { name: "Fort Laramie", short: "Ft. Laramie", now: "now Wyoming", mile: 641 },
    { name: "Salt Lake City", short: "Salt Lake", now: "now Utah", mile: 1200 },
    { name: "Carson City", short: "Carson City", now: "now Nevada", mile: 1800 },
    { name: "Sacramento", short: "Sacramento", now: "California", mile: 1966 }
  ];

  // One trail problem is drawn from each stretch's pair, so rides differ.
  // safe: the careful choice (costs hours). risky: no time lost, unless it goes wrong.
  var LEGS = [
    { land: "Muddy river bottoms and tallgrass prairie", theme: 0, hazards: [
      { title: "The river is up!", text: "Spring rain has filled the Big Blue River. The water is brown and fast.",
        safe: { label: "Ride upstream to a shallow ford", hours: 4, text: "You find a shallow spot and splash across. The mochila stays dry." },
        risky: { label: "Swim your horse across now", ok: "Your horse swims hard and scrambles up the far bank. Not a minute lost!",
          fail: { text: "The current tugs at the mochila. One pocket of letters is soaked!", hours: 1, energy: 20, pocket: "soaked" } } },
      { title: "A lost horseshoe", text: "Clink! Your horse throws a shoe on the rocky trail.",
        safe: { label: "Slow to a walk to the next station", hours: 5, text: "You walk gently. Your horse's hoof is fine when you reach the station." },
        risky: { label: "Keep galloping on three good shoes", ok: "Your horse runs on without a limp. Lucky!",
          fail: { text: "Your horse starts to limp. You have to slow way down.", hours: 2, energy: 35 } } }
    ] },
    { land: "Rolling plains along the Platte River, past Chimney Rock", theme: 1, hazards: [
      { title: "Thunderstorm and hail", text: "Black clouds roll over the plains. Lightning cracks and hailstones start to bounce.",
        safe: { label: "Shelter in a gully until it passes", hours: 4, text: "You wait in a gully until the storm rolls away east. Then you ride on." },
        risky: { label: "Gallop through the storm", ok: "You race through the rain and come out into sunshine. Not a minute lost!",
          fail: { text: "A lightning crash scares your horse. It bolts, and the mochila slaps loose. One pocket is torn!", hours: 1, energy: 25, pocket: "torn" } } },
      { title: "Bison on the trail", text: "A huge herd of bison is crossing the trail on its way to the river.",
        safe: { label: "Wait for the herd to pass", hours: 5, text: "It takes hours, but at last the last bison wanders by." },
        risky: { label: "Ride hard around the edge of the herd", ok: "You swing wide around the herd and back onto the trail. Not a minute lost!",
          fail: { text: "The herd turns your way! You gallop hard to get clear, and your horse is worn out.", hours: 2, energy: 30 } } }
    ] },
    { land: "Up into the Rocky Mountains and over South Pass", theme: 2, hazards: [
      { title: "Snow at South Pass", text: "Even in spring, a snow squall blows across South Pass. You can barely see the trail.",
        safe: { label: "Get off and lead your horse", hours: 6, text: "Step by step, you lead your horse through the snow until the sky clears." },
        risky: { label: "Push on through the drifts", ok: "Your horse plows through the snow and finds the trail again. Not a minute lost!",
          fail: { text: "You lose the trail in the snow and wander for hours. Your horse is exhausted.", hours: 3, energy: 30 } } },
      { title: "Night in Echo Canyon", text: "It is dark in the narrow canyon. Rocks and holes hide in the shadows.",
        safe: { label: "Walk your horse carefully", hours: 4, text: "Slow and careful. You come out of the canyon safe as the sun rises." },
        risky: { label: "Gallop by moonlight", ok: "The moon lights the trail and you fly through the canyon. Not a minute lost!",
          fail: { text: "Your horse stumbles on a rock. A strap breaks and one pocket of the mochila is torn!", hours: 1, energy: 20, pocket: "torn" } } }
    ] },
    { land: "Across the dry Great Basin desert and its salty alkali flats", theme: 3, hazards: [
      { title: "Desert heat", text: "The sun blazes on the alkali flats. The spring at the last station was almost dry.",
        safe: { label: "Slow to a trot and rest at a spring", hours: 5, text: "You find water at a spring and let your horse drink. It perks right up." },
        risky: { label: "Push for the next station's well", ok: "You make it to the well just in time. Not a minute lost!",
          fail: { text: "The heat is too much. Your horse is nearly worn out when you reach the well.", hours: 2, energy: 40 } } },
      { title: "Dust storm", text: "A wall of white alkali dust blows across the desert. It stings your eyes.",
        safe: { label: "Wait behind the rocks", hours: 4, text: "You tie your neckerchief over your face and wait. The wind finally dies." },
        risky: { label: "Ride on with your eyes half shut", ok: "You keep the mountains on your left and ride straight through. Not a minute lost!",
          fail: { text: "You lose your way in the dust and ride in a circle for hours!", hours: 4, energy: 25 } } }
    ] },
    { land: "Over the steep Sierra Nevada and down to the Sacramento Valley", theme: 4, hazards: [
      { title: "Rockslide!", text: "Rocks have tumbled down and blocked the canyon trail. There's a narrow ledge beside them.",
        safe: { label: "Lead your horse over the rocks", hours: 4, text: "Slowly, carefully, you pick a path over the rocks." },
        risky: { label: "Jump the narrow ledge", ok: "Your horse leaps the ledge like a mountain goat. Not a minute lost!",
          fail: { text: "Your horse slips! The mochila scrapes the rocks and one pocket is torn!", hours: 1, energy: 25, pocket: "torn" } } },
      { title: "Deep snow in the Sierra", text: "The mountain pass is still deep in snow, with a thin crust on top.",
        safe: { label: "Lead your horse through the drifts", hours: 5, text: "You stamp a path through the snow and your horse follows." },
        risky: { label: "Gallop across the crust", ok: "The crust holds! You skim across the snow. Not a minute lost!",
          fail: { text: "Crunch! Your horse breaks through the crust and struggles out, exhausted.", hours: 2, energy: 35 } } }
    ] }
  ];

  var DELAYS = [
    "The next rider fell and hurt his leg. He can't ride today.",
    "The next rider hasn't come back from his last ride yet.",
    "The next rider is sick with a fever."
  ];

  // Station news: one true story at each station.
  var NEWS = [
    { title: "Fort Kearny", text: "The first Pony Express rider left St. Joseph on April 3, 1860. Was it Johnny Fry or Billy Richardson? People still argue about it.\n\nThe station here was near Fort Kearny, an army post on the Platte River. The army built it to protect wagon trains on the Oregon Trail." },
    { title: "Fort Laramie", text: "On the way here you passed Chimney Rock, a tall stone spire. Wagon trains used it as a landmark.\n\nIn 1860, Fort Laramie was in Nebraska Territory. Wyoming didn't exist yet: it became a territory in 1868." },
    { title: "Salt Lake City", text: "You crossed the Rocky Mountains at South Pass, a wide, gentle gap that wagon trains used too.\n\nThe fastest Pony Express trip ever carried President Lincoln's first speech as president, in March 1861. It took 7 days and 17 hours. Can you beat that?" },
    { title: "Carson City", text: "In May 1860, war broke out in what is now Nevada between the Paiute people and settlers. It started after men at a trading post harmed two Paiute girls. Stations were burned and station workers were killed.\n\nDuring that war, \"Pony Bob\" Haslam found no fresh rider waiting and rode on. The story is that he rode about 370 miles in a day and a half." }
  ];

  var ABOUT = [
    { title: "What's true in this game", items: [
      "The Pony Express carried mail between St. Joseph, Missouri, and Sacramento, California, from April 3, 1860, until October 1861: about 19 months.",
      "The route was 1,966 miles long. Mail took about 10 days in summer and 12 to 16 days in winter.",
      "Riders switched to a fresh horse at relay stations every 10 to 15 miles. A new rider took over every 75 to 100 miles.",
      "The mail rode in a mochila: a leather cover with four pockets, called cantinas, that slipped over the saddle.",
      "A letter cost up to $5 for half an ounce, when ordinary postage cost no more than 10 cents.",
      "Most riders were small young men in their late teens or early twenties. They swore on a Bible not to swear, fight or abuse their horses.",
      "The telegraph line was finished at Salt Lake City on October 24, 1861. Two days later, the Pony Express officially ended."
    ] },
    { title: "What we changed to make a game", items: [
      "You ride the whole way. Real riders each rode one part and then handed the mochila to the next rider. About 200 riders worked for the Pony Express in all.",
      "Your horse bar stands for all the horses on a stretch. A real rider switched horses many times.",
      "The game squeezes about 180 stations into 5 stretches.",
      "Trail problems are the kinds riders faced: rivers, storms, snow, heat and dust. The hours and chances are made up for the game.",
      "Miles are rounded. Fort Kearny and Fort Laramie come from Mattes and Henderson (1960). The western miles are estimates.",
      "Tall tale: a famous ad said \"Wanted: young, skinny, wiry fellows... orphans preferred.\" Nobody has found it in any 1860 newspaper. Historians think it was made up later."
    ] },
    { title: "Sources", items: [
      "Smithsonian National Postal Museum, \"Moving the Mail: The Pony Express\"",
      "Library of Congress, \"Today in History: October 24\" (the transcontinental telegraph and the end of the Pony Express)",
      "Encyclopedia of the Great Plains (University of Nebraska–Lincoln), \"Pony Express\"",
      "Merrill J. Mattes and Paul Henderson, \"The Pony Express: Across Nebraska from St. Joseph to Fort Laramie,\" Nebraska History 41 (1960)",
      "New York Public Library blog, \"The Pony Express: History and Myth\" (2010)",
      "Pony Express National Museum, St. Joseph, \"The Pony Express Route\"",
      "Links to these are below the game, under Dig deeper."
    ] }
  ];

  function pick(rand, list) { return list[Math.floor(rand() * list.length)]; }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function commas(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }

  // "9 days 14 hours"
  function duration(h) {
    var t = Math.round(h), d = Math.floor(t / 24), r = t % 24;
    if (!d) return plural(r, "hour");
    return plural(d, "day") + (r ? " " + plural(r, "hour") : "");
  }
  // "Day 3 · 4:00 PM"
  function clock(h) {
    var t = RULES.startHour + h, day = Math.floor(t / 24) + 1, hr = Math.floor(t % 24), min = Math.floor((t % 1) * 60 / 15) * 15;
    var ampm = hr < 12 ? "AM" : "PM", h12 = hr % 12 === 0 ? 12 : hr % 12;
    return "Day " + day + " · " + h12 + ":" + (min < 10 ? "0" : "") + min + " " + ampm;
  }
  // 0.4 -> "2 in 5"
  function chanceWords(p) {
    var opts = [[1, 10], [1, 5], [1, 4], [3, 10], [1, 3], [2, 5], [1, 2], [3, 5], [2, 3], [3, 4], [4, 5]];
    var best = opts[0];
    opts.forEach(function (o) { if (Math.abs(o[0] / o[1] - p) < Math.abs(best[0] / best[1] - p)) best = o; });
    return best[0] + " in " + best[1];
  }

  function newGame(name, rand) {
    rand = rand || Math.random;
    var s = {
      name: name || "Rider", rand: rand, leg: 0, mile: 0, hours: 0, energy: 100,
      pockets: ["ok", "ok", "ok", "ok"], doubles: 0, waits: 0, risksTaken: 0, troubles: 0,
      log: [], lost: false, done: false, pace: null
    };
    s.hazards = LEGS.map(function (l) { return pick(rand, l.hazards); });
    // which stations (0 = Fort Kearny .. 3 = Carson City) have no relief rider
    var st = [0, 1, 2, 3];
    s.delayAt = {};
    for (var i = 0; i < RULES.delays; i++) {
      var k = Math.floor(rand() * st.length);
      s.delayAt[st[k]] = pick(rand, DELAYS);
      st.splice(k, 1);
    }
    log(s, "Left St. Joseph, Missouri, with the mochila.");
    return s;
  }
  function log(s, text) { s.log.push({ at: s.hours, text: text }); }
  function legMiles(i) { return STOPS[i + 1].mile - STOPS[i].mile; }
  function legHours(i, pace) { return legMiles(i) / RULES.pace[pace].mph; }
  function goodPockets(s) { return s.pockets.filter(function (p) { return p === "ok"; }).length; }

  // Beat 1: choose a pace. Returns the hours and energy for the first half (to the trail problem).
  function choosePace(s, pace) {
    s.pace = pace;
    var h = legHours(s.leg, pace) / 2, e = RULES.pace[pace].drain / 2;
    log(s, (pace === "push" ? "Pushed for speed" : "Rode at a steady gallop") + " out of " + STOPS[s.leg].name + ".");
    return { hours: h, energy: e, miles: legMiles(s.leg) / 2 };
  }
  // Applied when the first half of the ride is over.
  function rideHalf(s, half) {
    s.hours += half.hours; s.energy = Math.max(0, s.energy - half.energy); s.mile += half.miles;
  }
  function riskChance(s) {
    var p = RULES.baseRisk;
    if (s.pace === "push") p += RULES.pace.push.risk;
    if (s.energy < RULES.tiredAt) p += RULES.tiredRisk;
    return Math.min(0.9, p);
  }
  function riskReasons(s) {
    var r = [];
    if (s.pace === "push") r.push("you pushed hard");
    if (s.energy < RULES.tiredAt) r.push("your horse is tired");
    return r;
  }

  // Beat 2: the trail problem. Returns { ok, text }.
  function resolveHazard(s, choice) {
    var hz = s.hazards[s.leg], out;
    if (choice === "safe") {
      s.hours += hz.safe.hours;
      s.energy = Math.max(0, s.energy - RULES.safeDrain);
      out = { ok: true, text: hz.safe.text + " (+" + plural(hz.safe.hours, "hour") + ")" };
      log(s, hz.title.replace(/!$/, "") + ": " + hz.safe.label.toLowerCase() + ". Lost " + plural(hz.safe.hours, "hour") + ".");
      return out;
    }
    s.risksTaken++;
    if (s.rand() >= riskChance(s)) {
      log(s, hz.title.replace(/!$/, "") + ": " + hz.risky.label.toLowerCase() + ". It worked!");
      return { ok: true, text: hz.risky.ok };
    }
    var f = hz.risky.fail;
    s.troubles++;
    s.hours += f.hours;
    s.energy = Math.max(0, s.energy - f.energy);
    var extra = [];
    if (f.hours) extra.push("+" + plural(f.hours, "hour"));
    if (f.energy) extra.push("−" + f.energy + "% energy");
    if (f.pocket) {
      var i = s.pockets.indexOf("ok");
      if (i >= 0) s.pockets[i] = f.pocket;
      if (goodPockets(s) === 0) { s.lost = true; s.done = true; }
    }
    log(s, hz.title.replace(/!$/, "") + ": " + hz.risky.label.toLowerCase() + ". Trouble! " + f.text);
    return { ok: false, text: f.text + (extra.length ? " (" + extra.join(", ") + ")" : "") };
  }

  // The second half of the ride, and what happens on arrival. Returns notes for the player.
  function arrive(s, half) {
    rideHalf(s, half);
    s.mile = STOPS[s.leg + 1].mile;
    var notes = [];
    if (s.energy <= 0) {
      s.hours += RULES.walkHours;
      notes.push("Your horse gave out. You walked it the last miles to the station (+" + plural(RULES.walkHours, "hour") + ").");
      log(s, "The horse gave out. Walked it in: +" + plural(RULES.walkHours, "hour") + ".");
    } else if (s.energy < RULES.slowAt) {
      s.hours += RULES.slowHours;
      notes.push("Your tired horse slowed down at the end (+" + plural(RULES.slowHours, "hour") + ").");
    }
    s.leg++;
    log(s, "Reached " + STOPS[s.leg].name + ".");
    if (s.leg >= LEGS.length) s.done = true;
    return notes;
  }

  // Beat 3: switch the mochila to a fresh horse. seconds = how long the switch took.
  function switchMochila(s, seconds) {
    s.energy = 100;
    var slow = seconds > RULES.switchSeconds;
    if (slow) s.hours += RULES.switchSlowHours;
    log(s, "Switched the mochila in " + secondsWords(seconds) + (slow ? " (too slow!)" : "") + ".");
    return slow;
  }
  function secondsWords(sec) {
    sec = Math.round(sec);
    var m = Math.floor(sec / 60), r = sec % 60;
    if (!m) return plural(r, "second");
    return plural(m, "minute") + (r ? " " + plural(r, "second") : "");
  }
  // The next rider can't go. choice: "double" or "wait".
  function delayChoice(s, choice) {
    if (choice === "double") {
      s.doubles++;
      s.energy = RULES.doubleEnergy;
      log(s, "No relief rider at " + STOPS[s.leg].name + ". Rode a double stretch!");
    } else {
      s.waits++;
      s.hours += RULES.waitHours;
      s.energy = 100;
      log(s, "Waited " + plural(RULES.waitHours, "hour") + " at " + STOPS[s.leg].name + " for a relief rider.");
    }
  }

  function result(s) {
    var h = s.hours, dry = goodPockets(s);
    var r = { hours: h, dry: dry, lost: s.lost, onTime: h <= RULES.goalHours, record: !s.lost && h <= RULES.recordHours };
    if (s.lost) { r.title = "The mail is lost"; r.blurb = "With every pocket soaked or torn, the mochila fell apart on the trail. Real riders were known for guarding the mail with their lives. Try again!"; }
    else if (r.onTime && dry === 4) { r.title = "Legend of the trail"; r.blurb = "On time, with every letter safe and dry. The best of the Pony Express!"; }
    else if (h <= RULES.trustedHours) { r.title = "Trusted express rider"; r.blurb = r.onTime ? "On time! But " + plural(4 - dry, "pocket") + " of mail got damaged on the way." : "A little late, but the mail got through. Customers would be glad."; }
    else { r.title = "Gritty survivor"; r.blurb = "Slow going, but you never gave up and the mail got through."; }
    r.summary = s.lost ? "The mochila was lost on the trail" : "Delivered in " + duration(h) + ": " + r.title.toLowerCase();
    return r;
  }

  var Rules = {
    RULES: RULES, STOPS: STOPS, LEGS: LEGS, NEWS: NEWS, ABOUT: ABOUT, DELAYS: DELAYS,
    newGame: newGame, legMiles: legMiles, legHours: legHours, goodPockets: goodPockets,
    choosePace: choosePace, rideHalf: rideHalf, riskChance: riskChance, riskReasons: riskReasons,
    resolveHazard: resolveHazard, arrive: arrive, switchMochila: switchMochila, delayChoice: delayChoice,
    result: result, duration: duration, clock: clock, chanceWords: chanceWords, plural: plural, cap: cap,
    commas: commas, secondsWords: secondsWords
  };
  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  if (typeof Phaser === "undefined" || typeof GHG === "undefined") return;

  // =====================================================================
  // 2. THE SCENE
  // =====================================================================
  var R = Rules;
  var C = { // the spec's palette, plus a few shades
    parchment: 0xf6ecd7, parchDark: 0xe6d6b4, leather: 0x7a4424, leatherDark: 0x4a2814, sky: 0x3b6e8c,
    ochre: 0xc98236, pine: 0x2f5238, crimson: 0xa82e25, ink: 0x221d1a, rule: 0xb49a6c, white: 0xffffff,
    good: 0x3f7d3a, amber: 0xd08a1e, hud: 0x2b2420
  };
  var CSS = {
    parchment: "#f6ecd7", leather: "#7a4424", sky: "#3b6e8c", ochre: "#c98236", pine: "#2f5238",
    crimson: "#a82e25", ink: "#221d1a", muted: "#5e5145", light: "#f6ecd7", hudMuted: "#cbbca3", gold: "#f0c96a"
  };
  var DISPLAY = '"Zilla Slab", Rockwell, Georgia, serif';
  var BODY = GHG.FONT_BODY;

  // The five landscapes: sky, far range, near hills, ground.
  var THEMES = [
    { sky: 0x9fc6dc, sky2: 0xdcebe9, far: 0x9db58a, mid: 0x7d9c55, ground: 0x8aa250, dirt: 0x9b7b4c, deco: "grass" },
    { sky: 0xa9cfe0, sky2: 0xeee5cf, far: 0xc8ab7c, mid: 0xa48a5a, ground: 0xb79e5f, dirt: 0x9b7b4c, deco: "bluffs" },
    { sky: 0x8fb2cf, sky2: 0xdfe7ee, far: 0x7e8a99, mid: 0x5e7360, ground: 0x8c8f68, dirt: 0x8a7656, deco: "peaks" },
    { sky: 0xe3b77a, sky2: 0xf6e3bd, far: 0xd59a5a, mid: 0xc98236, ground: 0xe6d0a0, dirt: 0xc9ab74, deco: "mesas" },
    { sky: 0x9cc2df, sky2: 0xe4eef0, far: 0x6f8ea0, mid: 0x3f6249, ground: 0x7d8c52, dirt: 0x8a7656, deco: "pines" }
  ];

  // Tiny Web Audio sounds (all optional, and only after the player taps something).
  var audio = null, soundOn = true;
  function ac() {
    try { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; audio = audio || new A(); if (audio.state === "suspended") audio.resume(); return audio; } catch (e) { return null; }
  }
  function tone(freq, start, len, vol, type) {
    var a = ac(); if (!a) return;
    var t0 = a.currentTime + start, o = a.createOscillator(), g = a.createGain();
    o.type = type || "sine"; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + len + 0.05);
  }
  function noise(len, freq, vol) {
    var a = ac(); if (!a) return;
    var n = Math.floor(a.sampleRate * len), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    var src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = buf; f.type = "bandpass"; f.frequency.value = freq; g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(a.destination); src.start();
  }
  var SFX = {
    hoof: function () { if (!soundOn) return; try { tone(110, 0, 0.09, 0.08, "triangle"); tone(85, 0.11, 0.09, 0.07, "triangle"); } catch (e) { /* optional */ } },
    horn: function () { if (!soundOn) return; try { [392, 523, 659].forEach(function (f, i) { tone(f, i * 0.16, i === 2 ? 0.5 : 0.18, 0.06, "square"); }); } catch (e) { /* optional */ } },
    slap: function () { if (!soundOn) return; try { noise(0.12, 260, 0.5); tone(1320, 0.08, 0.3, 0.05); } catch (e) { /* optional */ } },
    oops: function () { if (!soundOn) return; try { tone(220, 0, 0.25, 0.06, "sawtooth"); tone(165, 0.2, 0.35, 0.06, "sawtooth"); } catch (e) { /* optional */ } },
    morse: function () { // ".-- .. .-. ." (WIRE) in clicks
      if (!soundOn) return;
      try {
        var t = 0, code = ".-- .. .-. .";
        for (var i = 0; i < code.length; i++) {
          var c = code[i];
          if (c === " ") { t += 0.2; continue; }
          var len = c === "." ? 0.06 : 0.18;
          tone(780, t, len, 0.05, "square"); t += len + 0.07;
        }
      } catch (e) { /* optional */ }
    }
  };

  // A repeatable bumpy line, for hills that scroll forever.
  function ridge(x, seed, amp) {
    return amp * (0.5 * Math.sin(x * 0.006 + seed) + 0.3 * Math.sin(x * 0.017 + seed * 2.1) + 0.2 * Math.sin(x * 0.041 + seed * 3.7));
  }
  function hash(n) { var x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); }

  class FastMailWest extends Phaser.Scene {
    create(data) {
      this.gameEntry = data && data.game;
      this.s = null;
      this.phase = "title";
      this.modal = null;
      this.objs = [];
      this.dirty = true;
      this.portrait = null;
      this.scroll = 0;         // how far the world has scrolled (pixels)
      this.gallop = 0;         // gallop cycle
      this.dust = [];
      this.anim = null;        // the ride in progress: { t, dur, half }
      this.input.topOnly = true;
      this.sky = this.add.graphics();   // scenery and the rider, redrawn every frame
      this.fx = this.add.graphics().setDepth(5); // the switch countdown, drawn every frame

      var self = this;
      this.onResize = function () { self.fitLayout(); };
      window.addEventListener("resize", this.onResize);
      this.events.once("shutdown", function () {
        window.removeEventListener("resize", self.onResize);
        self.removeNameInput();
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
      // stage: where the trail is drawn. deck: where you choose.
      this.hudH = portrait ? 150 : 100;
      this.stage = { x: 0, y: this.hudH, w: w, h: portrait ? 330 : 280 };
      this.deck = { x: 0, y: this.stage.y + this.stage.h, w: w, h: h - this.stage.y - this.stage.h };
      this.dirty = true;
    }

    refresh() { this.dirty = true; }

    update(time, delta) {
      var dt = Math.min(delta, 120) / 1000;
      var a = this.anim;
      if (a) {
        a.t = Math.min(a.dur, a.t + dt);
        var speed = this.s && this.s.pace === "push" ? 340 : 270;
        if (a.slowing) speed *= Math.max(0.15, 1 - a.t / a.dur);
        this.scroll += speed * dt;
        this.gallop += dt * (this.s && this.s.pace === "push" ? 15 : 12);
        a.beat = (a.beat || 0) + dt;
        if (a.beat > 0.42) { a.beat = 0; SFX.hoof(); }
        if (Math.random() < 0.5) this.dust.push({ x: 0, y: 0, r: 3 + Math.random() * 4, life: 1, vx: -60 - Math.random() * 60 });
        a.hud = (a.hud || 0) + dt;
        if (a.hud > 0.12) { a.hud = 0; this.dirty = true; }
        if (a.t >= a.dur) { this.anim = null; a.done.call(this); this.dirty = true; }
      }
      this.dust.forEach(function (d) { d.life -= dt * 1.4; d.x += d.vx * dt; d.y -= 14 * dt; d.r += 6 * dt; });
      this.dust = this.dust.filter(function (d) { return d.life > 0; });
      this.drawWorld(time / 1000);
      this.drawSwitchTimer();
      if (this.dirty) { this.dirty = false; this.render(); }
      if (this.nameInput) this.placeNameInput();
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
    btn(x, y, w, h, label, onClick, opts) {
      opts = opts || {};
      var fill = opts.fill != null ? opts.fill : C.sky;
      var r = this.box(x, y, w, h, fill, 1, opts.stroke, opts.strokeW);
      var color = opts.color || CSS.light;
      var t = this.T(x + w / 2, y + h / 2, label, opts.size || this.F.btn, color,
        { bold: true, align: "center", origin: [0.5, 0.5], wrap: w - 16 });
      if (opts.sub) {
        var sub = this.T(x + w / 2, 0, opts.sub, opts.subSize || this.F.small - 2, color,
          { align: "center", origin: [0.5, 0], wrap: w - 20 });
        var total = t.height + 4 + sub.height;
        t.y = y + (h - total) / 2 + t.height / 2;
        sub.y = t.y + t.height / 2 + 4;
        sub._btn = r;
      }
      t._btn = r; r._isBtn = true;
      var self = this;
      r.setInteractive({ useHandCursor: true });
      r.on("pointerover", function () { r.setAlpha(0.85); });
      r.on("pointerout", function () { r.setAlpha(1); });
      r.on("pointerup", function () { ac(); onClick(); self.refresh(); });
      return r;
    }
    bar(x, y, w, h, frac, color) {
      this.box(x, y, w, h, 0x000000, 0.35, C.rule, 1);
      if (frac > 0) return this.box(x + 2, y + 2, Math.max(3, (w - 4) * Math.min(1, frac)), h - 4, color);
      return null;
    }

    // ---------- main render (everything except the moving trail) ----------
    render() {
      this.tweens.killAll();
      this.objs.forEach(function (o) { o.destroy(); });
      this.objs = [];
      var P = this.portrait;
      this.F = P ? { title: 34, big: 28, body: 23, small: 20, btn: 22, hud: 18 } : { title: 30, big: 24, body: 19, small: 16, btn: 18, hud: 15 };
      if (this.phase === "title") this.drawTitle();
      else {
        this.drawHud();
        this.drawDeck();
        this.drawSoundToggle();
      }
      if (this.modal) {
        var first = this.objs.length;
        this.drawModal();
        for (var i = first; i < this.objs.length; i++) this.objs[i].setDepth(10 + this.objs[i].depth);
      }
    }

    drawSoundToggle() {
      var self = this, st = this.stage, size = this.portrait ? 50 : 40;
      var r = this.box(st.x + st.w - size - 10, st.y + 10, size, size, C.ink, 0.55);
      this.T(r.x + size / 2, r.y + size / 2, soundOn ? "🔊" : "🔇", this.F.small, CSS.light, { origin: [0.5, 0.5] });
      r.setInteractive({ useHandCursor: true });
      r.on("pointerup", function () { soundOn = !soundOn; self.refresh(); });
    }

    // What the HUD shows, including a ride in progress.
    live() {
      var s = this.s, a = this.anim, f = a ? a.t / a.dur : 0;
      var h = a ? a.half : null;
      return {
        hours: s.hours + (h ? h.hours * f : 0),
        energy: Math.max(0, s.energy - (h ? h.energy * f : 0)),
        mile: s.mile + (h ? h.miles * f : 0)
      };
    }

    drawHud() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this, L = this.live();
      this.box(0, 0, W, this.hudH, C.hud);
      this.box(0, this.hudH - 4, W, 4, C.leather);
      // route line with the six stops
      var x0 = P ? 46 : 70, x1 = W - (P ? 46 : 70), ly = P ? 26 : 22;
      this.box(x0, ly - 2, x1 - x0, 4, 0x6a5a48);
      var mx = x0 + (x1 - x0) * (L.mile / R.STOPS[5].mile);
      this.box(x0, ly - 2, mx - x0, 4, C.amber);
      R.STOPS.forEach(function (st, i) {
        var x = x0 + (x1 - x0) * (st.mile / R.STOPS[5].mile);
        var reached = L.mile >= st.mile - 0.5;
        var dot = self.add_(self.add.circle(x, ly, P ? 7 : 6, reached ? C.amber : 0x6a5a48));
        dot.setStrokeStyle(2, C.parchment);
        var last = i === 5;
        var above = i === 4 && P; // keeps Carson City clear of Sacramento on narrow screens
        self.T(last ? x + (P ? 40 : 56) : x, above ? ly - 10 : ly + 10, st.short, F.hud - (P ? 5 : 3), reached ? CSS.gold : CSS.hudMuted,
          { origin: [last ? 1 : 0.5, above ? 1 : 0], bold: i === s.leg + 1 });
      });
      // a little rider marker
      this.T(mx, ly - 4, "🐎", P ? 18 : 16, CSS.light, { origin: [0.5, 1] });

      // second row: clock, miles, energy, mochila
      var y = P ? 66 : 58, rowH = P ? 34 : 30;
      var clockT = this.T(P ? 16 : 20, y, R.clock(L.hours), F.hud + 2, CSS.light, { bold: true });
      var target = L.hours <= R.RULES.goalHours ? CSS.hudMuted : "#ff9c8a";
      this.T(P ? 16 : 20, y + clockT.height + 1, "Goal: Day 11 · 8:00 AM (10 days)", F.hud - (P ? 4 : 3), target);
      this.T(P ? 16 : 260, P ? y + (clockT.height + 1) * 2 + 2 : y, "Mile " + R.commas(L.mile) + " of 1,966", F.hud, CSS.hudMuted, P ? {} : { bold: true });

      // horse energy
      var ex = P ? 300 : 470, ew = P ? 180 : 160, ey = P ? y : y;
      this.T(ex, ey - (P ? 0 : 0), "Horse", F.hud - 1, CSS.hudMuted, { bold: true });
      var bx = ex + (P ? 62 : 54);
      var e = L.energy, col = e > 60 ? C.good : e > 25 ? C.amber : C.crimson;
      var fill = this.bar(bx, ey, ew, rowH - 8, e / 100, col);
      this.T(bx + ew + 6, ey, Math.round(e) + "%", F.hud, CSS.light, { bold: true });
      if (fill && e <= 25) this.tweens.add({ targets: fill, alpha: 0.35, duration: 380, yoyo: true, repeat: -1 });

      // the mochila's four pockets
      var mxp = P ? 300 : 770, myp = P ? y + 42 : y;
      this.T(mxp, myp, "Mochila", F.hud - 1, CSS.hudMuted, { bold: true });
      var px = mxp + (P ? 90 : 72), pw = P ? 30 : 24, ph = rowH - 8;
      s.pockets.forEach(function (p, i) {
        var c = p === "ok" ? C.leather : p === "soaked" ? 0x4f7fa8 : C.crimson;
        var r = self.box(px + i * (pw + 5), myp, pw, ph, c, 1, p === "ok" ? 0xd8b98a : 0xffffff, 1.5);
        if (p !== "ok") self.T(r.x + pw / 2, myp + ph / 2, p === "soaked" ? "~" : "✗", F.hud - 2, CSS.light, { origin: [0.5, 0.5], bold: true });
      });
      var dry = R.goodPockets(s);
      if (P) this.T(px + 4 * (pw + 5) + 4, myp, dry === 4 ? "Safe" : dry + " of 4 safe", F.hud - 3, dry === 4 ? CSS.hudMuted : "#ff9c8a");
    }

    // ---------- the moving world ----------
    drawWorld(time) {
      var g = this.sky;
      g.clear();
      if (this.phase === "title" || !this.stage) return;
      var st = this.stage, s = this.s;
      var leg = Math.min(s ? s.leg : 0, 4);
      if (/^(arrive|switched|delay|finished)$/.test(this.phase)) leg = Math.max(0, s.leg - 1);
      var th = THEMES[R.LEGS[leg].theme], x0 = st.x, y0 = st.y, w = st.w, h = st.h;
      var horizon = y0 + h * 0.55, groundY = y0 + h * 0.8;
      // sky
      g.fillGradientStyle(th.sky, th.sky, th.sky2, th.sky2, 1);
      g.fillRect(x0, y0, w, horizon - y0 + 40);
      // sun
      g.fillStyle(0xfff3c4, th.deco === "mesas" ? 0.95 : 0.7);
      g.fillCircle(x0 + w * 0.82, y0 + h * 0.2, th.deco === "mesas" ? 34 : 26);
      // far range
      var sc = this.scroll;
      this.layer(g, th.far, horizon, sc * 0.15, 1.3, th.deco === "peaks" || th.deco === "pines" ? 90 : th.deco === "mesas" ? 30 : 26, w, x0, groundY);
      if (th.deco === "peaks") this.snowCaps(g, horizon, sc * 0.15, w, x0);
      if (th.deco === "mesas") this.mesas(g, horizon, sc * 0.3, w, x0);
      if (th.deco === "bluffs") this.bluffs(g, horizon, sc * 0.3, w, x0);
      this.layer(g, th.mid, horizon + h * 0.12, sc * 0.4, 4.2, th.deco === "mesas" ? 10 : 18, w, x0, groundY);
      if (th.deco === "pines" || th.deco === "peaks") this.pines(g, horizon + h * 0.12, sc * 0.4, w, x0, th.deco === "pines" ? 1 : 0.4);
      // ground and trail
      g.fillStyle(th.ground, 1);
      g.fillRect(x0, groundY - 22, w, y0 + h - groundY + 22);
      g.fillStyle(th.dirt, 1);
      g.fillRect(x0, groundY - 6, w, 14);
      // ground details scroll at full speed
      for (var i = -1; i < w / 40 + 2; i++) {
        var wx = Math.floor(sc / 40) + i, xx = x0 + i * 40 - (sc % 40);
        var r = hash(wx + leg * 1000);
        if (th.deco === "mesas") { g.fillStyle(0xf4ead6, 0.8); if (r < 0.3) g.fillEllipse(xx, groundY + 26, 30 + r * 40, 6); }
        else { g.fillStyle(0x4f6a2c, th.deco === "bluffs" ? 0.35 : 0.6); if (r < 0.6) g.fillTriangle(xx, groundY + 30, xx + 4, groundY + 18 - r * 10, xx + 8, groundY + 30); }
        if (r > 0.9) { g.fillStyle(0x8a8378, 1); g.fillEllipse(xx + 10, groundY + 12, 12, 7); }
      }
      if (leg === 0 || leg === 1) { // the Platte and the Big Blue: a river band in the distance
        g.fillStyle(0x6fa3c4, 0.8);
        g.fillRect(x0, horizon + h * 0.17, w, 5);
      }
      // stations: the one you left, and the one ahead at the end of a ride
      var hx = x0 + w * (this.portrait ? 0.4 : 0.34);
      var a = this.anim;
      if (this.phase === "pace" || this.phase === "news") this.station(g, hx + 150, groundY, time, true);
      else if (a && a.leaving) this.station(g, hx + 150 - (sc - a.startScroll), groundY, time, false);
      else if (a && a.slowing) this.station(g, x0 + w + 80 - (w + 80 - (hx + 150)) * Math.min(1, a.t / a.dur), groundY, time, true);
      else if (this.phase === "arrive" || this.phase === "switched" || this.phase === "delay" || this.phase === "finished") this.station(g, hx + 150, groundY, time, true);
      // dust
      var self = this;
      this.dust.forEach(function (d) {
        if (!d.x && !d.y) { d.x = hx - 30; d.y = groundY - 4; }
        g.fillStyle(th.dirt, Math.max(0, d.life) * 0.6);
        g.fillCircle(d.x, d.y, d.r);
      });
      // rider
      var moving = !!a;
      this.horse(g, hx, groundY, moving ? this.gallop : 0, moving, s, 1);
      // hazard look: storm, snow, dust
      if (this.phase === "hazard" || this.phase === "outcome") this.weather(g, leg, time);
      self = null;
    }
    layer(g, color, baseY, off, seed, amp, w, x0, bottom) {
      g.fillStyle(color, 1);
      var pts = [{ x: x0, y: bottom }];
      for (var x = 0; x <= w; x += 12) pts.push({ x: x0 + x, y: baseY - Math.abs(ridge(x + off, seed, amp)) - amp * 0.3 });
      pts.push({ x: x0 + w, y: bottom });
      g.fillPoints(pts, true);
    }
    snowCaps(g, baseY, off, w, x0) {
      g.fillStyle(0xffffff, 0.9);
      for (var x = 0; x <= w; x += 6) {
        var y = baseY - Math.abs(ridge(x + off, 1.3, 90)) - 27;
        if (y < baseY - 75) g.fillRect(x0 + x, y, 6, Math.min(12, baseY - 75 - y + 4));
      }
    }
    mesas(g, baseY, off, w, x0) {
      g.fillStyle(0xb8692c, 1);
      for (var i = -1; i < 4; i++) {
        var k = Math.floor(off / 360) + i, x = x0 + i * 360 - (off % 360) + hash(k) * 120, mw = 120 + hash(k + 7) * 120, mh = 36 + hash(k + 3) * 40;
        g.fillRect(x, baseY - mh, mw, mh + 10);
        g.fillTriangle(x - 20, baseY + 10, x, baseY - mh, x, baseY + 10);
        g.fillTriangle(x + mw, baseY - mh, x + mw + 24, baseY + 10, x + mw, baseY + 10);
      }
    }
    bluffs(g, baseY, off, w, x0) {
      g.fillStyle(0xb08f5c, 1);
      for (var i = -1; i < 3; i++) {
        var k = Math.floor(off / 520) + i, x = x0 + i * 520 - (off % 520) + hash(k) * 200;
        // Chimney Rock: a cone with a tall spire
        g.fillTriangle(x - 60, baseY + 8, x, baseY - 34, x + 60, baseY + 8);
        g.fillRect(x - 7, baseY - 80, 14, 50);
        g.fillTriangle(x - 7, baseY - 80, x, baseY - 90, x + 7, baseY - 80);
      }
    }
    pines(g, baseY, off, w, x0, density) {
      g.fillStyle(C.pine, 1);
      for (var i = -1; i < w / 26 + 2; i++) {
        var k = Math.floor(off / 26) + i, r = hash(k * 3.1);
        if (r > density * 0.85) continue;
        var x = x0 + i * 26 - (off % 26), ph = 26 + r * 30, y = baseY + 6 + hash(k) * 16;
        g.fillTriangle(x - 9, y, x, y - ph, x + 9, y);
      }
    }
    station(g, x, groundY, time, smoke) {
      // corral fence
      g.fillStyle(0x6b4a2b, 1);
      for (var i = 0; i < 5; i++) g.fillRect(x + 70 + i * 22, groundY - 30, 4, 30);
      g.fillRect(x + 66, groundY - 26, 96, 3); g.fillRect(x + 66, groundY - 14, 96, 3);
      // cabin
      g.fillStyle(0x8a5a32, 1); g.fillRect(x - 40, groundY - 56, 100, 56);
      g.fillStyle(0x6b4224, 1);
      for (var j = 0; j < 5; j++) g.fillRect(x - 40, groundY - 56 + j * 11, 100, 2);
      g.fillStyle(0x4a2c18, 1); g.fillTriangle(x - 48, groundY - 54, x + 10, groundY - 84, x + 68, groundY - 54);
      g.fillStyle(0x2b1d14, 1); g.fillRect(x - 4, groundY - 34, 20, 34); g.fillRect(x + 32, groundY - 44, 16, 14);
      g.fillStyle(0x7d6e60, 1); g.fillRect(x + 36, groundY - 92, 12, 26);
      if (smoke) {
        for (var k = 0; k < 4; k++) {
          var p = ((time * 0.4 + k * 0.25) % 1);
          g.fillStyle(0xdddddd, 0.6 * (1 - p));
          g.fillCircle(x + 42 + p * 26, groundY - 96 - p * 50, 6 + p * 10);
        }
      }
      // the fresh horse waiting in the corral
      this.horse(g, x + 120, groundY - 2, 0, false, null, 0.75, 0x9a6a3a);
    }
    // Horse and rider, drawn with shapes. phase drives the legs; rider null = no rider.
    horse(g, x, groundY, phase, moving, s, k, coat) {
      k = k || 1;
      var bob = moving ? Math.sin(phase * 2) * 3 * k : 0;
      var by = groundY - 44 * k + bob; // body center
      var body = coat || 0x5a321c;
      var leg = function (hx, off) {
        var a = moving ? Math.sin(phase + off) * 0.7 : 0.05;
        var kx = hx + Math.sin(a) * 20 * k, ky = by + 10 * k + Math.cos(a) * 18 * k;
        var a2 = moving ? a + Math.max(0, Math.sin(phase + off + 1)) * 0.9 : 0;
        var fx = kx + Math.sin(a2 - 0.2) * 18 * k, fy = Math.min(groundY, ky + Math.cos(a2 - 0.2) * 18 * k);
        g.lineStyle(6 * k, body, 1);
        g.lineBetween(hx, by + 6 * k, kx, ky);
        g.lineBetween(kx, ky, fx, fy);
        g.fillStyle(0x221d1a, 1); g.fillRect(fx - 4 * k, fy - 3 * k, 8 * k, 4 * k);
      };
      leg(x - 24 * k, 0); leg(x + 22 * k, Math.PI * 0.9);
      // tail
      g.fillStyle(0x2a1a10, 1);
      var tw = moving ? Math.sin(phase * 1.5) * 6 : 4;
      g.fillTriangle(x - 36 * k, by - 6 * k, x - 64 * k, by + 4 * k + tw * k, x - 36 * k, by + 6 * k);
      // body and neck and head
      g.fillStyle(body, 1);
      g.fillEllipse(x, by, 82 * k, 34 * k);
      g.fillTriangle(x + 22 * k, by - 10 * k, x + 46 * k, by - 40 * k, x + 38 * k, by + 4 * k);
      g.fillEllipse(x + 50 * k, by - 38 * k, 30 * k, 15 * k);
      g.fillTriangle(x + 40 * k, by - 46 * k, x + 44 * k, by - 56 * k, x + 47 * k, by - 44 * k);
      g.fillStyle(0x2a1a10, 1); // mane
      g.fillTriangle(x + 26 * k, by - 16 * k, x + 42 * k, by - 46 * k, x + 34 * k, by - 12 * k);
      leg(x - 18 * k, Math.PI * 0.45); leg(x + 28 * k, Math.PI * 1.4);
      // saddle and mochila (four pockets)
      g.fillStyle(C.leatherDark, 1);
      g.fillRect(x - 20 * k, by - 18 * k, 34 * k, 22 * k);
      if (s || coat) {
        var pk = s ? s.pockets : ["ok", "ok", "ok", "ok"];
        for (var i = 0; i < 2; i++) {
          var p = pk[i], c = p === "ok" ? 0x9a5a2e : p === "soaked" ? 0x4f7fa8 : C.crimson;
          g.fillStyle(c, 1); g.fillRect(x - 18 * k + i * 16 * k, by - 6 * k, 13 * k, 10 * k);
        }
      }
      if (!s) return;
      // rider, leaning forward when galloping
      var lean = moving ? 0.35 : 0.1;
      var hipX = x - 2 * k, hipY = by - 18 * k;
      var shX = hipX + Math.sin(lean) * 30 * k, shY = hipY - Math.cos(lean) * 30 * k;
      g.lineStyle(5 * k, 0x2e3c4c, 1); // leg in the stirrup
      g.lineBetween(hipX, hipY, hipX + 8 * k, hipY + 22 * k);
      g.lineStyle(12 * k, 0x8a6a3a, 1); // buckskin shirt
      g.lineBetween(hipX, hipY, shX, shY);
      g.lineStyle(4 * k, 0x8a6a3a, 1); // arm to the reins
      g.lineBetween(shX, shY + 4 * k, x + 34 * k, by - 22 * k);
      // neckerchief, flapping
      var flap = moving ? Math.sin(phase * 3) * 4 : 0;
      g.fillStyle(C.crimson, 1);
      g.fillTriangle(shX - 3 * k, shY - 2 * k, shX - 22 * k, shY - 4 * k + flap * k, shX + 2 * k, shY + 4 * k);
      g.fillStyle(0xe0b48a, 1); g.fillCircle(shX + 3 * k, shY - 9 * k, 7 * k); // head
      g.fillStyle(0x3a2a1c, 1); // hat
      g.fillRect(shX - 8 * k, shY - 15 * k, 22 * k, 3 * k);
      g.fillRect(shX - 3 * k, shY - 22 * k, 12 * k, 8 * k);
    }
    weather(g, leg, time) {
      var st = this.stage, hz = this.s.hazards[Math.min(leg, 4)];
      var t = hz.title;
      if (/dust/i.test(t)) {
        g.fillStyle(0xf1e6cf, 0.55); g.fillRect(st.x, st.y, st.w, st.h);
        g.fillStyle(0xffffff, 0.35);
        for (var dd = 0; dd < 14; dd++) g.fillEllipse(st.x + ((dd * 131 + time * 260) % (st.w + 200)) - 100, st.y + 40 + (dd * 47) % (st.h - 60), 160, 18);
      } else if (/storm|hail/i.test(t)) {
        g.fillStyle(0x2c3440, 0.35); g.fillRect(st.x, st.y, st.w, st.h);
        g.lineStyle(2, 0xcfe0ee, 0.6);
        for (var i = 0; i < 40; i++) { var x = st.x + ((i * 97 + time * 400) % st.w), y = st.y + ((i * 53 + time * 600) % st.h); g.lineBetween(x, y, x - 6, y + 14); }
        if ((time * 1.3) % 3 < 0.08) { g.fillStyle(0xffffff, 0.5); g.fillRect(st.x, st.y, st.w, st.h); }
      } else if (/snow/i.test(t)) {
        g.fillStyle(0xffffff, 0.25); g.fillRect(st.x, st.y, st.w, st.h);
        g.fillStyle(0xffffff, 0.9);
        for (var j = 0; j < 60; j++) { var sx = st.x + ((j * 71 + time * 90 + Math.sin(time + j) * 20) % st.w), sy = st.y + ((j * 37 + time * 70) % st.h); g.fillCircle(sx, sy, 2.5); }
      } else if (/heat/i.test(t)) {
        g.fillStyle(0xffd27a, 0.18 + 0.06 * Math.sin(time * 3)); g.fillRect(st.x, st.y, st.w, st.h);
      } else if (/night/i.test(t)) {
        g.fillStyle(0x0d1630, 0.6); g.fillRect(st.x, st.y, st.w, st.h);
        g.fillStyle(0xf3f0d0, 1); g.fillCircle(st.x + st.w * 0.15, st.y + 40, 18);
      } else if (/bison/i.test(t)) {
        var gy = st.y + st.h * 0.8;
        g.fillStyle(0x3b2a1e, 1);
        for (var b = 0; b < 9; b++) { var bx = st.x + st.w * 0.55 + b * 34 + Math.sin(time + b) * 4, bh = 16 + (b % 3) * 3; g.fillEllipse(bx, gy - 18 - (b % 2) * 10, 34, bh); g.fillCircle(bx + 14, gy - 16 - (b % 2) * 10, 8); }
      } else if (/rock/i.test(t)) {
        var ry = st.y + st.h * 0.8;
        g.fillStyle(0x7c7468, 1);
        for (var q = 0; q < 7; q++) g.fillEllipse(st.x + st.w * 0.6 + q * 22, ry - 8 - (q % 3) * 10, 30, 22);
      } else if (/river/i.test(t)) {
        var wy = st.y + st.h * 0.8;
        g.fillStyle(0x7a6a4a, 0.85); g.fillRect(st.x + st.w * 0.5, wy - 14, st.w * 0.5, 40);
        g.lineStyle(2, 0xc9b58a, 0.8);
        for (var v = 0; v < 8; v++) { var vx = st.x + st.w * 0.5 + ((v * 60 + time * 80) % (st.w * 0.5)); g.lineBetween(vx, wy - 2 + (v % 3) * 8, vx + 20, wy - 2 + (v % 3) * 8); }
      }
    }

    // ---------- the switch countdown (two minutes, sped up) ----------
    drawSwitchTimer() {
      var g = this.fx;
      g.clear();
      var sw = this.switching;
      if (!sw || !sw.box || this.phase !== "arrive" || this.modal) return;
      var sec = (this.time.now - sw.start) / 1000 * R.RULES.switchRate;
      sw.sec = sec;
      var b = sw.box, frac = Math.min(1, sec / R.RULES.switchSeconds);
      g.fillStyle(0x000000, 0.25); g.fillRect(b.x, b.y, b.w, b.h);
      g.fillStyle(frac < 0.75 ? C.good : frac < 1 ? C.amber : C.crimson, 1);
      g.fillRect(b.x + 2, b.y + 2, (b.w - 4) * frac, b.h - 4);
      if (sec > R.RULES.switchSeconds * 2.2) this.doSwitch(); // the station keeper helps you out
      else if (Math.floor(sec) !== sw.shown) { sw.shown = Math.floor(sec); if (sw.label) sw.label.setText(R.secondsWords(sec)); }
    }

    // ---------- the deck: choices for each beat ----------
    drawDeck() {
      var s = this.s, d = this.deck, F = this.F, P = this.portrait, self = this;
      this.box(d.x, d.y, d.w, d.h, C.parchment);
      this.box(d.x, d.y, d.w, 4, C.leather);
      var px = P ? 22 : 30, cw = d.w - px * 2, y = d.y + (P ? 20 : 16);
      var bh = P ? 96 : 74;
      var leg = s.leg, from = R.STOPS[leg], to = R.STOPS[Math.min(leg + 1, 5)];
      var heading = function (text, color) {
        var t = self.T(px, y, text, F.big, color || CSS.crimson, { display: true, bold: true, wrap: cw });
        y += t.height + 4;
      };
      var para = function (text, color, size) {
        var t = self.T(px, y, text, size || F.body, color || CSS.ink, { wrap: cw, lineSpacing: 5 });
        y += t.height + (P ? 12 : 8);
        return t;
      };
      var two = function (a, b) { // two choice buttons
        var gap = 14, by = d.y + d.h - (P ? bh * 2 + gap + 22 : bh + 18);
        if (P) {
          self.btn(px, by, cw, bh, a.label, a.fn, a.opts);
          self.btn(px, by + bh + gap, cw, bh, b.label, b.fn, b.opts);
        } else {
          var w = (cw - gap) / 2;
          self.btn(px, by, w, bh, a.label, a.fn, a.opts);
          self.btn(px + w + gap, by, w, bh, b.label, b.fn, b.opts);
        }
      };
      var one = function (label, fn, opts) {
        var w = P ? cw : 340, h = P ? 70 : 54;
        self.btn(px + cw - w, d.y + d.h - h - (P ? 22 : 18), w, h, label, fn, opts);
      };

      if (this.phase === "pace") {
        heading("Stretch " + (leg + 1) + " of 5: " + from.name + " to " + to.name);
        para("About " + R.commas(R.legMiles(leg)) + " miles. " + R.LEGS[leg].land + ".", CSS.muted, F.small);
        if (this.flash) para(this.flash, CSS.sky, F.small);
        var hs = R.legHours(leg, "steady"), hp = R.legHours(leg, "push");
        var start = s.energy < 100 ? " Your horse starts at " + s.energy + "%." : "";
        para("How fast will you ride?" + start, CSS.ink, F.body);
        two(
          { label: "Steady gallop", fn: function () { self.startRide("steady"); },
            opts: { fill: C.pine, sub: R.RULES.pace.steady.mph + " miles an hour: about " + R.plural(Math.round(hs), "hour") + ". Uses " + R.RULES.pace.steady.drain + "% energy." } },
          { label: "Push for speed!", fn: function () { self.startRide("push"); },
            opts: { fill: C.crimson, sub: R.RULES.pace.push.mph + " miles an hour: about " + R.plural(Math.round(hp), "hour") + ". Uses " + R.RULES.pace.push.drain + "% energy. A worn-out horse slows down, and trouble is more likely." } }
        );
      } else if (this.phase === "ride") {
        heading(this.anim && this.anim.slowing ? to.name + " station ahead!" : "Galloping west...", CSS.pine);
        para(R.LEGS[leg].land + ".", CSS.muted, F.small);
      } else if (this.phase === "hazard") {
        var hz = s.hazards[leg], p = R.riskChance(s), why = R.riskReasons(s);
        heading(hz.title);
        para(hz.text, CSS.ink, F.body);
        two(
          { label: hz.safe.label, fn: function () { self.hazardChoice("safe"); },
            opts: { fill: C.pine, sub: "Careful: +" + R.plural(hz.safe.hours, "hour") + ". Your horse and mail stay safe." } },
          { label: hz.risky.label, fn: function () { self.hazardChoice("risky"); },
            opts: { fill: C.crimson, sub: "Daring: no time lost, but a " + R.chanceWords(p) + " chance of trouble (" + Math.round(p * 100) + "%)" + (why.length ? " because " + why.join(" and ") : "") + "." } }
        );
      } else if (this.phase === "outcome") {
        heading(this.outcome.ok ? "Phew!" : "Trouble!", this.outcome.ok ? CSS.pine : CSS.crimson);
        para(this.outcome.text, CSS.ink, F.body);
        one("Ride on  ▶", function () { self.secondHalf(); }, { fill: C.sky });
      } else if (this.phase === "arrive" && this.switching) {
        heading("You reach " + R.STOPS[leg].name + "!");
        var notes = this.arriveNotes.length ? this.arriveNotes.join(" ") + " " : "";
        para(notes + "A fresh horse is saddled and waiting. Switch the mochila to the fresh horse. Real riders tried to do it in about two minutes!", CSS.ink, F.small + 1);
        var bw = P ? cw : 380, bH = P ? 76 : 60, by = d.y + d.h - bH - (P ? 22 : 18);
        var lbl = this.T(px, by - (P ? 62 : 46), "Time: 0 seconds", F.small, CSS.muted, { bold: true });
        this.switching.box = { x: px + (P ? 0 : 0), y: by - (P ? 34 : 24), w: P ? cw : cw - bw - 20, h: P ? 22 : 18 };
        if (!P) { lbl.y = by + 6; this.switching.box = { x: px, y: by + 30, w: cw - bw - 24, h: 18 }; }
        this.switching.label = lbl;
        lbl.setText("Time: " + R.secondsWords(this.switching.sec || 0));
        var orig = lbl.setText.bind(lbl);
        lbl.setText = function (t) { return orig(/^Time/.test(t) ? t : "Time: " + t); };
        this.btn(px + cw - bw, by, bw, bH, "Switch the mochila!", function () { self.doSwitch(); }, { fill: C.crimson, stroke: C.amber, size: F.btn + 4 });
      } else if (this.phase === "finished") {
        heading(s.lost ? "The mochila is lost" : "You reach Sacramento!", s.lost ? CSS.crimson : CSS.pine);
      } else if (this.phase === "switched") {
        heading(this.switchSlow ? "A slow switch" : "Fresh horse!", this.switchSlow ? CSS.crimson : CSS.pine);
        para("You switched the mochila in " + R.secondsWords(this.switchSec) + "." + (this.switchSlow ? " That's slower than two minutes: you lost 15 minutes." : " Faster than two minutes. Well done!"), CSS.ink, F.body);
        one("Station news  ▶", function () { self.afterSwitch(); }, { fill: C.sky });
      } else if (this.phase === "delay") {
        heading("No relief rider!");
        para(s.delayAt[leg - 1] + " What will you do?", CSS.ink, F.body);
        two(
          { label: "Ride a double stretch", fn: function () { R.delayChoice(s, "double"); self.flash = "You ride on yourself, like \"Pony Bob\" Haslam. You're tired, so you start at " + R.RULES.doubleEnergy + "%."; self.showNews(); },
            opts: { fill: C.crimson, sub: "No waiting. You're tired: start the next stretch at " + R.RULES.doubleEnergy + "% energy." } },
          { label: "Wait for the relief rider", fn: function () { R.delayChoice(s, "wait"); self.flash = "After " + R.plural(R.RULES.waitHours, "hour") + ", a fresh rider is ready. 100% energy."; self.showNews(); },
            opts: { fill: C.pine, sub: "+" + R.plural(R.RULES.waitHours, "hour") + ". Start fresh at 100%." } }
        );
      }
    }

    // ---------- flow ----------
    startGame() {
      var raw = (this.nameInput ? this.nameInput.value : this.lastName || "").trim();
      this.lastName = raw;
      this.removeNameInput();
      this.s = R.newGame(raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "Rider");
      this.phase = "pace";
      this.flash = "";
      this.modal = { kind: "how" };
    }
    startRide(pace) {
      var s = this.s;
      this.flash = "";
      var half = R.choosePace(s, pace);
      this.phase = "ride";
      this.anim = { t: 0, dur: 3.2, half: half, leaving: true, startScroll: this.scroll, done: function () {
        R.rideHalf(s, half);
        this.phase = "hazard";
      } };
    }
    hazardChoice(choice) {
      var out = R.resolveHazard(this.s, choice);
      this.outcome = out;
      if (!out.ok) SFX.oops();
      if (this.s.lost) { this.phase = "outcome"; this.openEnd(); return; }
      this.phase = "outcome";
    }
    secondHalf() {
      var s = this.s, leg = s.leg;
      var half = { hours: R.legHours(leg, s.pace) / 2, energy: R.RULES.pace[s.pace].drain / 2, miles: R.STOPS[leg + 1].mile - s.mile };
      this.phase = "ride";
      this.anim = { t: 0, dur: 3.6, half: half, slowing: true, done: function () {
        this.arriveNotes = R.arrive(s, half);
        SFX.horn();
        if (s.done) { this.phase = "finished"; this.openEnd(); return; }
        this.phase = "arrive";
        this.switching = { start: this.time.now, sec: 0 };
      } };
    }
    doSwitch() {
      if (this.phase !== "arrive" || !this.switching) return;
      var sec = Math.max(20, this.switching.sec || 0);
      this.switching = null;
      SFX.slap();
      this.switchSec = sec;
      this.switchSlow = R.switchMochila(this.s, sec);
      this.phase = "switched";
      this.refresh();
    }
    afterSwitch() {
      var s = this.s;
      if (s.delayAt[s.leg - 1]) { this.phase = "delay"; return; }
      this.showNews();
    }
    showNews() {
      var n = R.NEWS[this.s.leg - 1];
      this.phase = "news";
      this.modal = { kind: "news", title: "Station news: " + n.title, text: n.text };
    }
    nextLeg() {
      this.modal = null;
      this.phase = "pace";
    }
    openEnd() {
      this.modal = { kind: "end", page: 1 };
      if (this.s.lost) SFX.oops();
    }

    // ---------- title screen ----------
    drawTitle() {
      var W = this.W, H = this.H, F = this.F, P = this.portrait, self = this;
      this.box(0, 0, W, H, C.sky);
      var g = this.add_(this.add.graphics());
      g.fillStyle(0x000000, 0.12);
      if (!P) for (var i = 0; i < 8; i++) g.fillRect(0, H * 0.7 + i * 12, W, 6);
      // the poster
      var pw = P ? W - 60 : 430, ph = P ? 470 : H - 70, px = P ? 30 : 40, py = P ? 26 : 35;
      this.box(px + 6, py + 8, pw, ph, 0x000000, 0.25);
      this.box(px, py, pw, ph, C.parchment, 1, C.leather, 4);
      this.box(px + 10, py + 10, pw - 20, ph - 20, 0, 0, C.rule, 2);
      var cx = px + pw / 2, y = py + (P ? 30 : 30);
      var line = function (txt, size, color, opts) {
        opts = opts || {};
        var t = self.T(cx, y, txt, size, color, { display: opts.display !== false, bold: true, align: "center", origin: [0.5, 0], wrap: pw - 50 });
        y += t.height + (opts.gap || 6);
      };
      line("PONY EXPRESS", P ? 50 : 46, CSS.crimson, { gap: 2 });
      line("FAST MAIL WEST", P ? 26 : 22, CSS.ink, { gap: 12 });
      this.box(cx - (pw - 80) / 2, y, pw - 80, 3, C.leather); y += 14;
      line("St. Joseph, Missouri, to Sacramento, California", P ? 22 : 19, CSS.leather, { display: false, gap: 8 });
      line("1,966 MILES  ·  ABOUT 10 DAYS", P ? 26 : 22, CSS.ink, { gap: 8 });
      line("Letters: $5 per half ounce", P ? 20 : 17, CSS.muted, { display: false, gap: 16 });
      // a little rider on the poster
      var gg = this.add_(this.add.graphics());
      this.horse(gg, cx - 10, y + 112, 1.2, true, { pockets: ["ok", "ok", "ok", "ok"] }, 1.05);
      y += 126;
      line("April 1860", P ? 22 : 19, CSS.crimson, { gap: 4 });

      // right side (or below on phones): tall tale, name, buttons
      var rx = P ? 30 : 510, rw = P ? W - 60 : W - 550, ry = P ? py + ph + 24 : 40;
      var t1 = this.T(rx, ry, "Tall tale check", F.small, CSS.gold, { bold: true });
      var t2 = this.T(rx, ry + t1.height + 4, "You may have seen an old ad: \"Wanted: young, skinny, wiry fellows... orphans preferred.\" Historians have searched 1860 newspapers and never found it. It was probably made up later. This game sticks to what we know.",
        P ? F.small - 1 : F.small - 1, CSS.light, { wrap: rw, lineSpacing: 4 });
      var ny = ry + t1.height + t2.height + (P ? 24 : 22);
      this.T(rx, ny, "Your rider's name:", F.small + 1, CSS.light, { bold: true });
      this.nameBox = { x: rx, y: ny + (P ? 32 : 28), w: Math.min(rw, 340), h: P ? 56 : 46 };
      this.box(this.nameBox.x, this.nameBox.y, this.nameBox.w, this.nameBox.h, C.parchment, 1, C.leather);
      this.ensureNameInput();
      var by = this.nameBox.y + this.nameBox.h + (P ? 22 : 20), bh = P ? 64 : 54;
      this.btn(rx, by, rw, bh, "Mount up and ride west!", function () { self.startGame(); }, { fill: C.crimson, stroke: C.amber, size: F.btn + 2 });
      this.btn(rx, by + bh + 12, P ? rw : 240, P ? 56 : 46, "About this game", function () { self.openAbout(); }, { fill: C.parchment, color: CSS.ink, stroke: C.leather });
    }
    openAbout() {
      this.removeNameInput();
      this.modal = { kind: "about", page: 0, back: this.modal };
    }

    // A real text box over the canvas, so phones show their keyboard.
    ensureNameInput() {
      if (this.nameInput || this.modal) return;
      var parent = this.game.canvas.parentElement;
      if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
      var inp = document.createElement("input");
      inp.type = "text"; inp.maxLength = 16; inp.value = this.lastName || "";
      inp.placeholder = "Your name";
      inp.setAttribute("aria-label", "Your rider's name");
      inp.autocomplete = "off";
      inp.style.cssText = "position:absolute;z-index:5;border:0;outline:none;background:transparent;color:#221d1a;" +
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

    // ---------- modal cards ----------
    drawModal() {
      var W = this.W, H = this.H, P = this.portrait, m = this.modal;
      var blocker = this.box(0, 0, W, H, 0x000000, 0.5);
      blocker.setInteractive();
      var mw = P ? W - 28 : 820, mh = P ? H - 56 : H - 40;
      if (m.kind === "how" || m.kind === "news") mh = P ? 720 : 470;
      var mx = (W - mw) / 2, my = (H - mh) / 2;
      this.box(mx, my, mw, mh, C.parchment, 1, C.leather, 3);
      this.box(mx + 8, my + 8, mw - 16, mh - 16, 0, 0, C.rule);
      var card = { x: mx + (P ? 24 : 32), y: my + 24, w: mw - (P ? 48 : 64), bottom: my + mh - 22 };
      this.bh = P ? 62 : 50;
      if (m.kind === "how") this.drawHow(card);
      else if (m.kind === "news") this.drawNews(card);
      else if (m.kind === "about") this.drawAbout(card);
      else if (m.kind === "log") this.drawLog(card);
      else if (m.kind === "end") this.drawEnd(card);
    }
    cardHeading(card, text, sub) {
      var F = this.F;
      var t = this.T(card.x, card.y, text, F.title, CSS.crimson, { display: true, bold: true, wrap: card.w });
      var y = card.y + t.height + 4;
      if (sub) { var st = this.T(card.x, y, sub, F.small, CSS.sky, { bold: true, wrap: card.w }); y += st.height + 4; }
      this.box(card.x, y + 4, card.w, 2, C.leather);
      return y + 16;
    }
    drawHow(card) {
      var F = this.F, self = this, s = this.s;
      var y = this.cardHeading(card, "Ride, " + s.name + "!", "St. Joseph, Missouri · April 1860");
      this.T(card.x, y, "The mochila on your saddle holds letters going all the way to California. People paid up to $5 for each half ounce, so every letter counts!\n\n" +
        "Each of the 5 stretches has three steps:\n" +
        "1. Choose your pace. Pushing is faster but tires your horse.\n" +
        "2. Solve a trail problem. Be careful (costs hours) or daring (risky).\n" +
        "3. At the station, switch the mochila to a fresh horse. Fast!\n\n" +
        "Goal: reach Sacramento in 10 days, with all 4 mail pockets safe.",
        F.body, CSS.ink, { wrap: card.w, lineSpacing: 6 });
      this.btn(card.x + card.w - 260, card.bottom - this.bh, 260, this.bh, "Let's ride!  ▶", function () { self.modal = null; }, { fill: C.crimson });
    }
    drawNews(card) {
      var F = this.F, self = this, m = this.modal;
      var y = this.cardHeading(card, m.title, "Mile " + R.commas(this.s.mile) + " · " + R.clock(this.s.hours));
      this.T(card.x, y, m.text, F.body, CSS.ink, { wrap: card.w, lineSpacing: 6 });
      var next = R.STOPS[this.s.leg + 1];
      var bw = this.portrait ? card.w : 380;
      this.btn(card.x + card.w - bw, card.bottom - this.bh, bw, this.bh, "Ride on to " + next.name + "  ▶", function () { self.nextLeg(); }, { fill: C.sky });
    }
    drawAbout(card) {
      var F = this.F, self = this, m = this.modal, P = this.portrait;
      var pg = R.ABOUT[m.page];
      var y = this.cardHeading(card, pg.title, "About this game · page " + (m.page + 1) + " of " + R.ABOUT.length);
      var sz = P ? F.small - 1 : F.small - 1;
      var limit = card.bottom - this.bh - 10;
      for (var i = 0; i < pg.items.length; i++) {
        var last = m.page === 2 && i === pg.items.length - 1;
        var t = this.T(card.x + (last ? 0 : 22), y, pg.items[i], sz, last ? CSS.sky : CSS.ink, { wrap: card.w - (last ? 0 : 22), lineSpacing: 3, bold: last });
        if (!last) this.T(card.x, y, m.page === 2 ? (i + 1) + "." : "•", sz, CSS.crimson, { bold: true });
        y += t.height + (P ? 12 : 7);
        if (y > limit) t.setColor(CSS.crimson); // a layout warning for testers; never expected
      }
      var bw = P ? (card.w - 12) / 2 : 200;
      if (m.page > 0) this.btn(card.x, card.bottom - this.bh, bw, this.bh, "◀ Back", function () { m.page--; }, { fill: C.parchDark, color: CSS.ink, stroke: C.rule });
      else this.btn(card.x, card.bottom - this.bh, bw, this.bh, "Close", function () { self.modal = m.back || null; }, { fill: C.parchDark, color: CSS.ink, stroke: C.rule });
      if (m.page < R.ABOUT.length - 1) this.btn(card.x + card.w - bw, card.bottom - this.bh, bw, this.bh, "Next  ▶", function () { m.page++; }, { fill: C.sky });
      else this.btn(card.x + card.w - bw, card.bottom - this.bh, bw, this.bh, "Done", function () { self.modal = m.back || null; }, { fill: C.sky });
    }
    drawLog(card) {
      var F = this.F, self = this, m = this.modal, s = this.s, P = this.portrait;
      var y = this.cardHeading(card, "Trail log", s.name + "'s ride (it isn't saved anywhere)");
      var sz = P ? F.small - 2 : F.small - 2, limit = card.bottom - this.bh - 12;
      var i = m.from || 0;
      for (; i < s.log.length; i++) {
        var e = s.log[i], first = this.objs.length;
        var a = this.T(card.x, y, R.clock(e.at), sz, CSS.sky, { bold: true });
        var t = this.T(card.x + (P ? 0 : 170), y + (P ? a.height + 1 : 0), e.text, sz, CSS.ink, { wrap: card.w - (P ? 0 : 170) });
        var yy = y + (P ? a.height + 1 : 0) + t.height + (P ? 10 : 5);
        if (yy > limit && i > (m.from || 0)) { this.objs.splice(first).forEach(function (o) { o.destroy(); }); break; }
        y = yy;
      }
      var more = i < s.log.length, bw = P ? (card.w - 12) / 2 : 200, from = i;
      this.btn(card.x, card.bottom - this.bh, bw, this.bh, "◀ Back", function () { self.modal = m.back; }, { fill: C.parchDark, color: CSS.ink, stroke: C.rule });
      if (more) this.btn(card.x + card.w - bw, card.bottom - this.bh, bw, this.bh, "More  ▶", function () { m.from = from; }, { fill: C.sky });
    }
    drawEnd(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, r = R.result(s);
      var bh = this.bh;
      if (m.page === 1) {
        var y = this.cardHeading(card, s.lost ? "The mochila is lost" : "Delivered to Sacramento!", r.title);
        var rows = s.lost ? [
          ["Made it to", "Mile " + R.commas(s.mile) + " of 1,966"],
          ["Time on the trail", R.duration(s.hours)]
        ] : [
          ["Delivery time", R.duration(s.hours) + (r.onTime ? "  ✓ on time" : "  (goal: 10 days)")],
          ["The fastest real trip", "7 days 17 hours" + (r.record ? "  ✓ you beat it!" : "")],
          ["Mail pockets safe", r.dry + " of 4"],
          ["Double stretches ridden", String(s.doubles)],
          ["Daring choices", s.risksTaken + " (" + s.troubles + " went wrong)"]
        ];
        var lw = P ? card.w : 300;
        rows.forEach(function (row) {
          var a = self.T(card.x, y, row[0], F.small, CSS.muted, { bold: true });
          var b = self.T(card.x + (P ? 0 : lw), y + (P ? a.height + 2 : 0), row[1], F.body, CSS.ink, { bold: true, wrap: card.w - (P ? 0 : lw) });
          y += (P ? a.height + 2 : 0) + Math.max(P ? 0 : a.height, b.height) + (P ? 12 : 10);
        });
        y += 6;
        this.T(card.x, y, r.blurb + (s.lost ? "" : " From Sacramento, the mail went on to San Francisco by riverboat."), F.body, CSS.ink, { wrap: card.w, lineSpacing: 5 });
        var bw = P ? (card.w - 12) / 2 : 220;
        this.btn(card.x, card.bottom - bh, bw, bh, "View trail log", function () { self.modal = { kind: "log", back: m }; }, { fill: C.parchDark, color: CSS.ink, stroke: C.rule });
        var bw2 = P ? (card.w - 12) / 2 : 300;
        this.btn(card.x + card.w - bw2, card.bottom - bh, bw2, bh, P ? "What happened next" : "What happened next  ▶", function () { m.page = 2; SFX.morse(); }, { fill: C.sky });
        return;
      }
      // page 2: the telegraph
      var y2 = this.cardHeading(card, "Vanished overnight", "October 1861");
      var g = this.add_(this.add.graphics());
      var gx = card.x + card.w - (P ? 70 : 90), gy = y2 + 6;
      if (!P) {
        g.fillStyle(0x6b4a2b, 1); g.fillRect(gx, gy, 10, 170); g.fillRect(gx - 36, gy + 14, 82, 8);
        g.fillStyle(0x9ad0e8, 1); g.fillCircle(gx - 30, gy + 12, 4); g.fillCircle(gx + 40, gy + 12, 4);
        g.lineStyle(2, 0x221d1a, 0.8); g.lineBetween(gx - 140, gy + 30, gx - 30, gy + 10); g.lineBetween(gx + 40, gy + 10, gx + 80, gy + 22);
      }
      var tw = P ? card.w : card.w - 170;
      var t = this.T(card.x, y2, (s.lost ? "" : "You made it! ") + "For about 19 months in 1860 and 1861, young riders carried the mail nearly 2,000 miles in about 10 days.\n\n" +
        "Then, on October 24, 1861, the telegraph line was finished at Salt Lake City. Messages could now cross the country in minutes instead of days.\n\n" +
        "Two days later, the Pony Express officially ended. It had lost its owners about $200,000. But people never forgot the riders.",
        F.body, CSS.ink, { wrap: tw, lineSpacing: 6 });
      var by = card.bottom - bh;
      if (P) {
        var w3 = (card.w - 12) / 2;
        this.btn(card.x, by - bh - 12, w3, bh, "Ride again", function () { self.scene.restart({ game: self.gameEntry }); }, { fill: C.crimson });
        this.btn(card.x + w3 + 12, by - bh - 12, w3, bh, "About this game", function () { self.modal = { kind: "about", page: 0, back: m }; }, { fill: C.parchDark, color: CSS.ink, stroke: C.rule });
        this.btn(card.x, by, card.w, bh, "Back to the journeys", function () { GHG.finish(self, { won: !s.lost && r.onTime, summary: r.summary }); }, { fill: C.sky });
      } else {
        this.btn(card.x, by, 220, bh, "Ride again", function () { self.scene.restart({ game: self.gameEntry }); }, { fill: C.crimson });
        this.btn(card.x + 232, by, 220, bh, "About this game", function () { self.modal = { kind: "about", page: 0, back: m }; }, { fill: C.parchDark, color: CSS.ink, stroke: C.rule });
        this.btn(card.x + card.w - 260, by, 260, bh, "Back to the journeys", function () { GHG.finish(self, { won: !s.lost && r.onTime, summary: r.summary }); }, { fill: C.sky });
      }
      if (t.y + t.height > by - (P ? bh + 24 : 12)) t.setFontSize(F.small);
    }
  }

  FastMailWest.rules = Rules; // for tests and curious players in the console
  GHG.registerScene(SLUG, FastMailWest);
})();
