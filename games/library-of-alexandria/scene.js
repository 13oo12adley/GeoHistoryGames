/*
  Scrolls & Ashes: Library of Alexandria
  (games/library-of-alexandria/scene.js)

  245 BC to AD 391. You run the scriptorium of the Mouseion, generation after generation.
  Papyrus rots in the damp sea air, patrons come and go, and wars reach the palace quarter.
  Each turn you choose which scrolls to recopy onto fresh papyrus and which to copy and
  ship to libraries in other cities. When the game ends in AD 391, only works with a copy
  outside Alexandria reach the future. Time only moves when you press "Seal Scriptorium Ledger".

  History, not myth: the Library was not lost in one fire. It faded over centuries, and the
  big blows in this game (145 BC, 48 BC, AD 272, AD 391) are real events.

  This file has two halves:
    1. The rules (plain JavaScript, no Phaser). They also run in Node for balance tests:
       require("./scene.js") returns them.
    2. The Phaser scene, registered with the hub as "library-of-alexandria".

  No saving: every game starts fresh (project rule).
*/
(function () {
  "use strict";
  var SLUG = "library-of-alexandria";

  // =====================================================================
  // 1. RULES
  // =====================================================================

  // Every number a designer might want to tune lives here.
  var RULES = {
    startFavor: 60,
    maxPapyrus: 16,           // unused papyrus carries over, up to this much
    rotMin: 7, rotMax: 15,    // condition lost per turn by a scroll that was not recopied
    outsideLoss: 0.08,        // chance per turn that one copy in another city is lost
    codexLoss: 0.04,          // the same, once books are copied into parchment codices
    regrow: [0, 0.05, 0.4, 0.6], // chance per turn that readers elsewhere make a new copy, by readers (0-3)
    maxCopies: 6,
    favorWanted: 4,           // recopying a work your patron wants
    favorOverShip: 10,        // each ship beyond what the patron allows
    lowFavor: 20, confiscate: 3,
    // The Reckoning has two tracks, each out of 6: Historical Survival (the works history kept)
    // and the Rare-Work Challenge (the works history lost). Titles need both.
  };

  var CATS = {
    epic: "epic poems", philosophy: "philosophy", science: "science and maps", drama: "plays",
    poetry: "poetry", history: "history", catalog: "catalogs"
  };

  // The shelves. survived: what really happened (hidden from the player until the end).
  // demand: how many readers want it (0-3). copies: copies already outside Alexandria at the start.
  var WORKS = [
    { id: "homer", name: "Homer's Iliad & Odyssey", short: "Homer", by: "Homer", date: "c. 700s BC", cat: "epic",
      size: 4, demand: 3, copies: 4, cond: 70, survived: true,
      desc: "The two great epic poems: the Trojan War, and Odysseus' ten-year journey home. Every Greek schoolchild learned them by heart.",
      fate: "Survived. Schools everywhere kept copying Homer. The careful text made by Alexandria's librarians is the one we still read.",
      known: "Hundreds of medieval manuscripts, plus thousands of papyrus scraps dug up in Egypt." },
    { id: "plato", name: "Plato's Dialogues", short: "Plato", by: "Plato", date: "c. 380s BC", cat: "philosophy",
      size: 3, demand: 2, copies: 2, cond: 80, survived: true,
      desc: "Conversations led by Socrates about justice, truth and how to live a good life.",
      fate: "Survived. Schools of philosophy in Athens, and later in Constantinople, kept copying every dialogue.",
      known: "Medieval manuscripts copied from ancient ones, like a copy made in Constantinople in AD 895 that still exists." },
    { id: "aristotle", name: "Aristotle's Treatises", short: "Aristotle", by: "Aristotle", date: "c. 340s BC", cat: "philosophy",
      size: 3, demand: 1, copies: 1, cond: 65, survived: true,
      desc: "Aristotle's lecture notes on logic, animals, weather, politics and the stars. Hard reading, even for scholars.",
      fate: "Mostly survived, thanks to an edition made in Rome by Andronicus of Rhodes. The polished books Aristotle wrote for the public were lost.",
      known: "Medieval manuscripts of the Roman edition. His lost public books are known from quotes, and from Cicero praising their style." },
    { id: "euclid", name: "Euclid's Elements", short: "Euclid", by: "Euclid of Alexandria", date: "c. 300 BC", cat: "science",
      size: 2, demand: 2, copies: 1, cond: 85, survived: true,
      desc: "Thirteen books of geometry, written right here in Alexandria. Useful to builders, astronomers and teachers.",
      fate: "Survived. It was taught for over 2,000 years and translated into Arabic and Latin.",
      known: "Medieval Greek manuscripts, Arabic translations, and a few scraps of papyrus." },
    { id: "plays", name: "The Great Tragedies", short: "the Great Tragedies", by: "Aeschylus, Sophocles, Euripides", date: "400s BC", cat: "drama",
      size: 2, demand: 2, copies: 2, cond: 60, survived: true,
      desc: "The best-loved plays of Athens' three great tragic poets, still performed and read everywhere.",
      fate: "Survived: 7 plays by Aeschylus, 7 by Sophocles and 18 or 19 by Euripides. Teachers picked favorites, and those were copied again and again.",
      known: "Medieval manuscripts of the plays teachers chose. Extra Euripides plays survive in one manuscript that kept part of a complete set." },
    { id: "sappho", name: "Sappho's Poems", short: "Sappho", by: "Sappho of Lesbos", date: "c. 600 BC", cat: "poetry",
      size: 1, demand: 1, copies: 2, cond: 50, survived: true,
      desc: "Nine books of songs about love, friendship and the gods, in an old dialect that later readers found hard.",
      fate: "Survived only in pieces. One complete poem was quoted by a later writer. Other bits turned up on scraps of papyrus, some as recently as 2014.",
      known: "Lines quoted by later writers, and scraps of papyrus dug up in Egypt." },
    { id: "pinakes", name: "Callimachus' Pinakes", short: "Pinakes", by: "Callimachus", date: "c. 245 BC", cat: "catalog",
      size: 4, demand: 0, copies: 0, cond: 100, survived: false,
      desc: "The \"Tables\": a list of Greek writers and all their books, 120 scrolls long, made here at the Library. Precious to librarians, dull to almost everyone else.",
      fate: "Lost. Only a few quotes in later books survive. Scholars still argue whether it listed the Library's own shelves or all of Greek literature.",
      known: "Mentions and short quotes in later writers, such as Athenaeus and a Byzantine encyclopedia called the Suda." },
    { id: "aristarchus", name: "Aristarchus' Sun-centered System", short: "Aristarchus", by: "Aristarchus of Samos", date: "c. 270 BC", cat: "science",
      size: 1, demand: 0, copies: 0, cond: 75, survived: false,
      desc: "Aristarchus argued that the Earth goes around the Sun. Almost every astronomer thought he was wrong. Even in his own day, most people heard of it only through others, like Archimedes.",
      fate: "Lost. We know the idea only secondhand: Archimedes summed it up in The Sand Reckoner. It waited 1,800 years for Copernicus.",
      known: "One passage by Archimedes, in The Sand Reckoner, written while Aristarchus was alive." },
    { id: "cycle", name: "The Epic Cycle", short: "the Epic Cycle", by: "Several early poets", date: "c. 600s BC", cat: "epic",
      size: 3, demand: 1, copies: 1, cond: 55, survived: false,
      desc: "Poems that tell the rest of the Trojan War story, before the Iliad and after it: the Cypria, the Aethiopis, the Little Iliad and the Sack of Troy.",
      fate: "Lost. Readers preferred Homer. We have only short summaries by a later scholar named Proclus, and a few quotes.",
      known: "A short summary by a later scholar named Proclus, kept in a Byzantine book, and a few quotes." },
    { id: "lostplays", name: "The Other Plays of Athens", short: "the Other Plays", by: "Many playwrights", date: "500s to 300s BC", cat: "drama",
      size: 4, demand: 1, copies: 1, cond: 45, survived: false,
      desc: "Hundreds more tragedies and comedies. Aeschylus alone wrote about 70 plays, and Menander over 100 comedies.",
      fate: "Lost. Fewer than 1 in 10 Greek plays survived. A few came back from the sands of Egypt: a nearly complete comedy by Menander was found on papyrus in 1958.",
      known: "Titles and quotes in later writers, and papyrus finds in Egypt." },
    { id: "eratosthenes", name: "Eratosthenes' Geography", short: "Eratosthenes", by: "Eratosthenes of Cyrene", date: "c. 225 BC", cat: "science",
      size: 2, demand: 1, copies: 0, cond: 100, arrive: 2, survived: false,
      desc: "The head of the Library measured the size of the whole Earth using shadows at noon, and drew a map of the known world.",
      fate: "Lost. His own books are gone. We know his method and his answer (about 250,000 stadia around the Earth) secondhand, from later writers who described them.",
      known: "Later writers who described his work: Cleomedes explained the Earth measurement, and Strabo argued with his Geography." },
    { id: "manetho", name: "Manetho's History of Egypt", short: "Manetho", by: "Manetho, an Egyptian priest", date: "c. 280 BC", cat: "history",
      size: 2, demand: 1, copies: 0, cond: 90, survived: false,
      desc: "An Egyptian priest wrote the story of the pharaohs in Greek for the Ptolemies. He split Egypt's kings into groups called dynasties.",
      fate: "Lost. Only excerpts survive, copied into other writers' books. We still number Egypt's dynasties his way.",
      known: "Excerpts copied by the historian Josephus and by Christian chroniclers such as Eusebius." }
  ];
  var WORK = {};
  WORKS.forEach(function (w) { WORK[w.id] = w; });

  // One turn per era. crisis happens when you seal that turn's ledger. threat: 0 calm .. 4 severe.
  var ERAS = [
    { year: -245, patron: "King Ptolemy III", wants: "drama", scribes: 10, papyrus: 12, ships: 2, allow: 1, threat: 0, to: "Rhodes",
      news: "The Library is at its height. The king's men search every ship that docks in Alexandria, copy any books on board, and keep the originals. The owners get the copies.",
      why: "Ptolemy III paid Athens a deposit of 15 talents of silver to borrow its official copies of the great plays. He kept the originals, sent back copies, and let Athens keep the silver.",
      threatText: "Egypt is rich and peaceful at home." },
    { year: -225, patron: "King Ptolemy III", wants: "science", scribes: 10, papyrus: 12, ships: 2, allow: 1, threat: 0, to: "Rhodes",
      news: "Eratosthenes of Cyrene is now head of the Library. His new Geography is on your shelves.",
      why: "The king is proud of Eratosthenes, who worked out the size of the whole Earth.",
      threatText: "The Library is busy and well paid." },
    { year: -200, patron: "Regents of the boy-king Ptolemy V", wants: "epic", scribes: 9, papyrus: 10, ships: 2, allow: 1, threat: 1, to: "Rhodes",
      news: "Ptolemy V became king as a small boy. In 196 BC priests carved a decree praising him in three kinds of writing. We call it the Rosetta Stone.",
      why: "The librarian Aristophanes of Byzantium is making a careful new edition of Homer.",
      threatText: "Court officials fight over who controls the boy-king." },
    { year: -170, patron: "King Ptolemy VI", wants: "history", scribes: 8, papyrus: 9, ships: 2, allow: 1, threat: 2, to: "Rhodes",
      crisis: "seleucid",
      news: "War has come to Egypt. The Seleucid king Antiochus IV has marched in from Syria.",
      why: "The king wants the history of Egypt's pharaohs read at court, to remind everyone how old his kingdom is.",
      threatText: "Antiochus IV has invaded Egypt. His army may seize the papyrus of the Nile Delta." },
    { year: -145, patron: "King Ptolemy VIII", wants: "epic", scribes: 8, papyrus: 8, ships: 4, allow: 3, threat: 3, to: "Rhodes and Pergamon",
      crisis: "purge",
      news: "Ptolemy VIII has seized the throne. He studies Homer himself, but he hates the scholars who supported his rivals.",
      why: "Ptolemy VIII writes notes on Homer. Oddly, he is also about to drive the scholars out.",
      threatText: "Scholars fear the new king. Some are packing to flee to Rhodes and Pergamon, and they offer to carry copies: you have 4 ships this turn." },
    { year: -115, patron: "King Ptolemy VIII and Queen Cleopatra III", wants: "science", scribes: 6, papyrus: 7, ships: 2, allow: 1, threat: 1, to: "Rhodes",
      world: { n: 2, text: "News from Greece: the Roman general Sulla sacked Athens (86 BC). Some copies kept there were lost. Sulla also carried Aristotle's own books off to Rome." },
      news: "The scriptorium is quieter now. Fewer scholars came back after the purge.",
      why: "The sailor Eudoxus of Cyzicus has sailed from Egypt to India and back. The court wants maps and geography.",
      threatText: "Quiet, for now. The Library is smaller than it was." },
    { year: -80, patron: "King Ptolemy XII, \"the Flute Player\"", wants: "poetry", scribes: 6, papyrus: 7, ships: 2, allow: 1, threat: 2, to: "Rhodes",
      crisis: "riot",
      news: "Ptolemy XI ruled for only 19 days. After he killed his queen, an angry crowd dragged him from the palace and killed him.",
      why: "The new king loves music and poetry. People call him the Flute Player.",
      threatText: "Crowds riot near the palace quarter, where the Library stands. Damaged scrolls are likely." },
    { year: -48, patron: "Queen Cleopatra VII", wants: "philosophy", scribes: 6, papyrus: 7, ships: 2, allow: 1, threat: 4, to: "Rhodes",
      crisis: "caesar", demand: { aristotle: 2 },
      news: "Julius Caesar has landed in Alexandria with a small Roman army, and civil war has broken out between Cleopatra and her brother.",
      why: "Cleopatra speaks many languages and invites philosophers to court. In Rome, a new edition of Aristotle has readers excited.",
      threatText: "Caesar is trapped in the palace quarter. Fighting has reached the harbor, next to the warehouses where scrolls are stored. Fire is likely." },
    { year: -20, patron: "Emperor Augustus (through his prefect)", wants: "history", scribes: 6, papyrus: 8, ships: 3, allow: 2, threat: 1, to: "Rome",
      news: "Egypt is now a province of Rome (since 30 BC). The geographer Strabo visits and describes the Mouseion: a covered walk, an arcade with seats, and a great hall where the scholars eat together.",
      why: "Rome's emperor likes history that makes Rome look good.",
      threatText: "Roman peace has come to Egypt." },
    { year: 45, patron: "Emperor Claudius", wants: "history", scribes: 7, papyrus: 9, ships: 3, allow: 2, threat: 1, to: "Rome",
      world: { n: 3, text: "News from Rome: the Great Fire of Rome (AD 64) burned for six days. Some copies kept in Rome were lost." },
      news: "Emperor Claudius has built a new wing for the Mouseion.",
      why: "Claudius wrote long histories of the Etruscans and of Carthage, in Greek. He ordered them read aloud in his new wing every year.",
      threatText: "Nothing threatens the Library right now." },
    { year: 130, patron: "Emperor Hadrian", wants: "poetry", scribes: 5, papyrus: 8, ships: 3, allow: 2, threat: 1, to: "Rome",
      world: { n: 2, text: "News from Rome: in AD 192 a fire burned the library at Rome's Temple of Peace. The doctor Galen wrote that he lost many of his own books in it." },
      news: "Emperor Hadrian visits the Mouseion and argues with the scholars. Places in the Mouseion are now often given as honors to the emperor's friends, who do little copying.",
      why: "Hadrian writes poems and loves Greek things.",
      threatText: "No danger, but the scriptorium has fewer real workers." },
    { year: 215, patron: "Emperor Caracalla", wants: null, scribes: 4, papyrus: 4, ships: 2, allow: 0, threat: 3, to: "Rome",
      crisis: "massacre", demand: { lostplays: 0, cycle: 0, sappho: 0, plays: 3 },
      news: "Across the empire, teachers now read only a few favorite plays by each playwright. Fewer people bother copying the rest. Emperor Caracalla is coming to Alexandria, and he is furious that its people mocked him.",
      why: "Caracalla cares about nothing but loyalty. He allows no copies to leave the city.",
      threatText: "Caracalla's soldiers may turn on the city, and on the Mouseion." },
    { year: 272, patron: "Emperor Aurelian", wants: null, scribes: 4, papyrus: 4, ships: 2, allow: 1, threat: 4, to: "Rome",
      crisis: "aurelian",
      news: "Queen Zenobia of Palmyra has taken Egypt from Rome. Emperor Aurelian is marching to win it back.",
      why: "The emperor is busy with war.",
      threatText: "The fighting will be in the Brucheion, the palace quarter where the Library stands. Most scrolls left there will not survive." },
    { year: 330, patron: "Emperor Constantine", wants: "epic", scribes: 3, papyrus: 4, ships: 2, allow: 2, threat: 2, to: "Constantinople", codex: true,
      news: "The great Library is gone. Its surviving scrolls are kept in the Serapeum, the \"daughter library\" in a temple across the city. Emperor Constantine has founded a new capital, Constantinople. Books are changing too: from rolls of papyrus to codices, books with pages of parchment that last much longer.",
      why: "The schools of the new capital teach Homer.",
      threatText: "The old temple religions are losing the emperor's support, and the Serapeum is a temple." },
    { year: 391, patron: "Emperor Theodosius I", wants: null, scribes: 3, papyrus: 3, ships: 2, allow: 2, threat: 4, to: "Constantinople",
      crisis: "serapeum",
      news: "The emperor has banned the old temple religions. Theophilus, the bishop of Alexandria, wants the Serapeum closed.",
      why: "The emperor does not care about old Greek books.",
      threatText: "This is the last turn. The Serapeum will fall. Only copies outside Alexandria will reach the future." }
  ];

  var CRISES = {
    seleucid: "The Roman envoy Popillius drew a circle in the sand around King Antiochus and told him to decide before he stepped out of it. Antiochus left Egypt, but his army had already seized papyrus from the Delta.",
    purge: "Ptolemy VIII drove the scholars out of Alexandria. The head librarian, Aristarchus of Samothrace, fled to Cyprus. A writer of the time said the exiles filled the islands and cities with teachers.",
    riot: "Riots reached the palace quarter. Some scrolls were trampled and soaked.",
    caesar: "Caesar set fire to the ships in the harbor, and the fire spread to the buildings at the docks. A Roman writer, Seneca, later said 40,000 scrolls burned. But the Library itself kept working: Strabo studied there twenty years later.",
    massacre: "Caracalla's soldiers killed thousands of people in Alexandria. He also took away the scholars' free meals and pay. Soldiers looted part of the Mouseion.",
    aurelian: "Aurelian's army destroyed much of the Brucheion. After this, ancient writers no longer mention the great Library. Scrolls that were saved went to the Serapeum.",
    serapeum: "A crowd led by Bishop Theophilus destroyed the Serapeum. Any scrolls still on its shelves were lost. Historians do not know how many books were still there by then."
  };

  // Small surprises when you seal a quiet turn.
  var EVENTS = [
    { id: "mold", text: "Mold spread through the lower shelves." },
    { id: "leak", text: "A winter storm drove rain through the roof." },
    { id: "dry", text: "A hot, dry year: the papyrus rotted slowly." },
    { id: "gift", text: "A rich merchant gave the Library 3 extra rolls of papyrus." },
    { id: "bookseller", text: "A bookseller in Rhodes made copies to sell." }
  ];

  var MYTHS = [
    ["The Library burned down in one great fire.",
     "It faded over 600 years: money ran short, scholars were driven out (145 BC), Caesar's fire burned the docks (48 BC), war wrecked the palace quarter (AD 272), and the Serapeum was destroyed (AD 391). All the while, papyrus rotted unless someone copied it."],
    ["Arab conquerors burned the Library in AD 642 on the Caliph's orders.",
     "That story first appears about 600 years later, and most historians think it was made up. By 642 the Library was long gone."],
    ["Parchment was invented when Egypt stopped selling papyrus to Pergamon.",
     "Roman writers told this story, but people were writing on animal skins long before."],
    ["The Library ended when the teacher Hypatia was killed in AD 415.",
     "Hypatia was a famous teacher of math and philosophy, not a librarian. The Library had already disappeared."]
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
  function clamp(v) { return Math.max(0, Math.min(100, v)); }
  function plural(n, word, irregular) { return n + " " + (n === 1 ? word : irregular || word + "s"); }
  function cap(str) { return str.charAt(0).toUpperCase() + str.slice(1); }
  function andList(a) { return a.length > 1 ? a.slice(0, -1).join(", ") + (a.length > 2 ? "," : "") + " and " + a[a.length - 1] : a.join(""); }
  function yearName(y) { return y < 0 ? -y + " BC" : "AD " + y; }
  function shuffle(rng, a) {
    for (var i = a.length - 1; i > 0; i--) { var j = rand(rng, i + 1), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  function condName(c) {
    if (c <= 0) return "Crumbled";
    if (c >= 75) return "Pristine";
    if (c >= 50) return "Frayed";
    if (c >= 25) return "Damp";
    return "Brittle";
  }
  function readersName(d) { return ["almost none", "a few", "some", "many"][Math.max(0, Math.min(3, d))]; }

  function newGame(name, rng) {
    rng = rng || Math.random;
    var works = {};
    WORKS.forEach(function (w) {
      works[w.id] = {
        cond: w.cond >= 100 ? 100 : Math.max(30, Math.min(95, w.cond + rand(rng, 11) - 5)),
        copies: w.copies, demand: w.demand, lost: false, lostTurn: 0,
        arrived: !w.arrive || w.arrive <= 1, fresh: false
      };
    });
    var s = {
      name: name || "Heron", turn: 1, favor: RULES.startFavor,
      scribes: 0, papyrus: 0, ships: 0, works: works, q: {}, codex: false,
      courtSeen: false, report: null, over: false, rng: rng,
      stats: { recopied: 0, shipped: 0, fetched: 0, over: 0 }
    };
    var e = ERAS[0];
    s.scribes = e.scribes; s.papyrus = e.papyrus; s.ships = e.ships;
    return s;
  }

  function era(s) { return ERAS[Math.min(s.turn, ERAS.length) - 1]; }
  function lastTurn() { return ERAS.length; }
  function shelfIds(s) { return WORKS.filter(function (w) { return s.works[w.id].arrived; }).map(function (w) { return w.id; }); }
  function queued(s, id) { return s.q[id] || (s.q[id] = { recopy: false, ship: false }); }
  function isQueued(s, id) { var q = s.q[id]; return !!(q && (q.recopy || q.ship)); }
  function wanted(s, id) { var e = era(s); return !!e.wants && WORK[id].cat === e.wants; }
  function shipsQueued(s) {
    var n = 0;
    Object.keys(s.q).forEach(function (k) { if (s.q[k].ship) n++; });
    return n;
  }
  function overAllowance(s) { return Math.max(0, shipsQueued(s) - era(s).allow); }
  function favorChange(s) {
    var d = 0;
    Object.keys(s.q).forEach(function (k) { if (s.q[k].recopy && wanted(s, k)) d += RULES.favorWanted; });
    return d - overAllowance(s) * RULES.favorOverShip;
  }
  function isGone(s, id) { var w = s.works[id]; return w.lost || (w.cond <= 0 && w.copies <= 0); }
  function needsFetch(s, id) { return s.works[id].cond <= 0; }

  function recopyCost(s, id) { return { scribes: WORK[id].size, papyrus: WORK[id].size, ships: needsFetch(s, id) ? 1 : 0 }; }
  function shipCost(s, id) { return { scribes: WORK[id].size, papyrus: WORK[id].size, ships: 1 }; }
  function short(s, cost) {
    if (s.scribes < cost.scribes) return "You need " + plural(cost.scribes, "scribe") + " for this. You have " + s.scribes + " free. Cancel another job, or wait for next turn.";
    if (s.papyrus < cost.papyrus) return "You need " + plural(cost.papyrus, "roll") + " of papyrus. You have " + s.papyrus + ". Pleasing your patron brings more papyrus next turn.";
    if (s.ships < cost.ships) return "You need a free ship, and all your ships are taken this turn.";
    return null;
  }

  // null if the action can be planned (or un-planned), otherwise the reason it can't.
  function whyNotRecopy(s, id) {
    if (isGone(s, id)) return "This work is lost forever. No copy is left anywhere.";
    if (s.q[id] && s.q[id].recopy) return null;
    if (s.works[id].cond >= 90) return "It is still Pristine. Copying it now would waste papyrus.";
    return short(s, recopyCost(s, id));
  }
  function whyNotShip(s, id) {
    if (isGone(s, id)) return "This work is lost forever. No copy is left anywhere.";
    if (s.q[id] && s.q[id].ship) return null;
    if (needsFetch(s, id) && !(s.q[id] && s.q[id].recopy)) return "The Library's own scroll has crumbled, so there is nothing here to copy from. Fetch a copy back and recopy it first.";
    if (s.works[id].copies >= RULES.maxCopies) return "Plenty of cities already have this one.";
    return short(s, shipCost(s, id));
  }
  function pay(s, cost, k) {
    s.scribes -= cost.scribes * k; s.papyrus -= cost.papyrus * k; s.ships -= cost.ships * k;
  }
  function toggleRecopy(s, id) {
    var why = whyNotRecopy(s, id);
    if (why) return { ok: false, msg: why };
    var q = queued(s, id), w = WORK[id];
    if (q.recopy) {
      if (q.ship && needsFetch(s, id)) { q.ship = false; pay(s, shipCost(s, id), -1); }
      q.recopy = false; pay(s, recopyCost(s, id), -1);
      return { ok: true, msg: "Cancelled. The scribes and papyrus are free again." };
    }
    q.recopy = true; pay(s, recopyCost(s, id), 1);
    return { ok: true, msg: (needsFetch(s, id) ? "A ship will fetch a copy of " : "Your scribes will recopy ") + w.short + (needsFetch(s, id) ? " back, and your scribes will recopy it." : " onto fresh papyrus.") };
  }
  function toggleShip(s, id) {
    var why = whyNotShip(s, id);
    if (why) return { ok: false, msg: why };
    var q = queued(s, id), w = WORK[id];
    if (q.ship) { q.ship = false; pay(s, shipCost(s, id), -1); return { ok: true, msg: "Cancelled. The ship and scribes are free again." }; }
    q.ship = true; pay(s, shipCost(s, id), 1);
    var over = shipsQueued(s) > era(s).allow;
    return { ok: true, msg: "A copy of " + w.short + " will sail to " + era(s).to + "." + (over ? " That is more ships than your patron allows: favor -" + RULES.favorOverShip + "." : "") };
  }
  function clearQueue(s, id) {
    var q = s.q[id];
    if (!q) return "";
    if (q.ship) toggleShip(s, id);
    if (q.recopy) toggleRecopy(s, id);
    return "Left on the shelf. Nothing will be done to " + WORK[id].short + " this turn.";
  }

  // Can any shelf work still be acted on with what is left?
  function canDoMore(s) {
    return shelfIds(s).some(function (id) {
      return (!s.q[id] || !s.q[id].recopy) && !whyNotRecopy(s, id) || (!s.q[id] || !s.q[id].ship) && !whyNotShip(s, id);
    });
  }
  function favorAfter(s) { return clamp(s.favor + favorChange(s)); }
  // How many years this turn covers (there is no year 0 between 1 BC and AD 1).
  function spanYears(s) {
    var a = era(s).year, n = ERAS[s.turn];
    if (!n) return 0;
    return n.year - a - (a < 0 && n.year > 0 ? 1 : 0);
  }
  function papyrusForecast(s, favor) {
    var next = ERAS[s.turn];
    if (!next) return 0;
    return Math.round(next.papyrus * (0.5 + favor / 100));
  }

  // Seal Scriptorium Ledger: the years pass, and the Dispatch is written.
  function advance(s) {
    var rng = s.rng, e = era(s), turn = s.turn;
    var done = [], warn = [], lines = [], news = [];
    var ids = shelfIds(s);

    // 1. Your scribes' work.
    var recopied = [], shipped = [], fetched = [];
    ids.forEach(function (id) {
      var q = s.q[id], w = s.works[id];
      w.fresh = false;
      if (!q) return;
      if (q.recopy) {
        if (w.cond <= 0) fetched.push(WORK[id].short); else recopied.push(WORK[id].short);
        w.cond = 100; w.fresh = true;
      }
      if (q.ship) { w.copies = Math.min(RULES.maxCopies, w.copies + 1); shipped.push(WORK[id].short); }
    });
    s.stats.recopied += recopied.length; s.stats.fetched += fetched.length; s.stats.shipped += shipped.length;
    if (recopied.length) done.push("Recopied onto fresh papyrus: " + recopied.join(", ") + ".");
    if (fetched.length) done.push("Fetched back from other cities and recopied: " + fetched.join(", ") + ".");
    if (shipped.length) done.push("Shipped copies to " + e.to + ": " + shipped.join(", ") + ".");
    if (!recopied.length && !fetched.length && !shipped.length) done.push("Your scribes copied nothing this turn.");
    var df = favorChange(s);
    s.stats.over += overAllowance(s);
    if (df) {
      s.favor = clamp(s.favor + df);
      done.push("Your patron's favor " + (df > 0 ? "rose by " + df : "fell by " + -df) + (overAllowance(s) ? " (too many ships left without permission)" : "") + ". It is now " + s.favor + ".");
    }

    // 2. The crisis you were warned about.
    var onShelf = ids.filter(function (id) { return s.works[id].cond > 0; });
    var hit = [];
    var papyrusCut = 0;
    if (e.crisis) {
      warn.push(CRISES[e.crisis]);
      if (e.crisis === "seleucid") papyrusCut = 4;
      if (e.crisis === "purge") s.favor = 40;
      if (e.crisis === "riot") shuffle(rng, onShelf.slice()).slice(0, 3).forEach(function (id) { s.works[id].cond = Math.max(0, s.works[id].cond - 25); hit.push(id); });
      var burnChance = { caesar: 0.35, aurelian: 0.6, serapeum: 1 }[e.crisis];
      if (burnChance) onShelf.forEach(function (id) { if (rng() < burnChance) { s.works[id].cond = 0; hit.push(id); } });
      if (e.crisis === "massacre") onShelf.forEach(function (id) { if (rng() < 0.3) { s.works[id].cond = Math.max(0, s.works[id].cond - 50); hit.push(id); } });
      if (hit.length && e.crisis !== "serapeum") warn.push("Damaged or destroyed: " + hit.map(function (id) { return WORK[id].short; }).join(", ") + ".");
      if (e.crisis === "serapeum") warn.push("Every scroll left in Alexandria is gone.");
    }

    // 3. A small surprise on quiet turns.
    var ev = null;
    if (!e.crisis && rng() < 0.6) ev = EVENTS[rand(rng, EVENTS.length)];
    var gift = 0, dry = false;
    if (ev) {
      if (ev.id === "mold" || ev.id === "leak") {
        var n = ev.id === "mold" ? 3 : 2, dmg = ev.id === "mold" ? 15 : 20;
        var victims = shuffle(rng, ids.filter(function (id) { return s.works[id].cond > 0 && !s.works[id].fresh; })).slice(0, n);
        victims.forEach(function (id) { s.works[id].cond = Math.max(0, s.works[id].cond - dmg); });
        if (victims.length) lines.push(ev.text + " Extra damage to: " + victims.map(function (id) { return WORK[id].short; }).join(", ") + ".");
      } else if (ev.id === "bookseller") {
        var pick = shuffle(rng, ids.filter(function (id) { return !isGone(s, id) && s.works[id].demand >= 1 && s.works[id].copies < RULES.maxCopies; }))[0];
        if (pick) { s.works[pick].copies++; lines.push(ev.text + " Now there is one more copy of " + WORK[pick].short + " outside Alexandria."); }
      } else {
        if (ev.id === "gift") gift = 3;
        if (ev.id === "dry") dry = true;
        lines.push(ev.text);
      }
    }

    // 4. Rot, on everything not freshly copied.
    if (e.crisis !== "serapeum") {
      var crumbled = [], brittle = [];
      ids.forEach(function (id) {
        var w = s.works[id];
        if (w.cond <= 0 || w.fresh) return;
        var r = RULES.rotMin + rand(rng, RULES.rotMax - RULES.rotMin + 1);
        if (dry) r = Math.round(r / 2);
        var before = w.cond;
        w.cond = Math.max(0, w.cond - r);
        if (w.cond <= 0) crumbled.push(id);
        else if (w.cond < 25 && before >= 25) brittle.push(WORK[id].short);
      });
      lines.push("Damp sea air: every scroll that was not recopied lost " + (dry ? "a little" : RULES.rotMin + " to " + RULES.rotMax) + " condition.");
      if (brittle.length) warn.push("Now Brittle (copy soon!): " + brittle.join(", ") + ".");
      crumbled.forEach(function (id) {
        if (hit.indexOf(id) < 0) warn.push(cap(WORK[id].short) + " crumbled to dust on the shelf." + (s.works[id].copies === 1 ? " A copy still exists in another city." : s.works[id].copies ? " Copies still exist in other cities." : ""));
      });
    }

    // 5. Copies in other cities: some are lost, and popular books get copied by others.
    var lossP = s.codex ? RULES.codexLoss : RULES.outsideLoss;
    var gained = [], dropped = [];
    var hitWorld = [];
    if (e.world) {
      var have = shuffle(rng, ids.filter(function (id) { return s.works[id].copies > 0; })).slice(0, e.world.n);
      have.forEach(function (id) { s.works[id].copies--; hitWorld.push(WORK[id].short); });
      news.push(e.world.text + (hitWorld.length ? " One copy each of: " + hitWorld.join(", ") + "." : ""));
    }
    ids.forEach(function (id) {
      var w = s.works[id];
      var lostHere = 0;
      for (var i = 0; i < w.copies; i++) if (rng() < lossP) lostHere++;
      if (lostHere) { w.copies -= lostHere; dropped.push(WORK[id].short); }
      if ((w.copies > 0 || w.cond > 0) && w.copies < RULES.maxCopies && rng() < RULES.regrow[w.demand]) { w.copies++; gained.push(WORK[id].short); }
    });
    if (gained.length) lines.push("Readers in other cities made new copies of: " + gained.join(", ") + ".");
    if (dropped.length) lines.push("Copies rotted or went missing in other cities: " + dropped.join(", ") + ".");

    // 6. Anything with no copy left anywhere is gone for good.
    ids.forEach(function (id) {
      var w = s.works[id];
      if (!w.lost && w.cond <= 0 && w.copies <= 0) {
        w.lost = true; w.lostTurn = turn;
        warn.push(WORK[id].name + " is LOST FOREVER. No copy is left anywhere in the world.");
      }
    });

    // 7. The next era.
    var report = { turn: turn, year: e.year, done: done, warn: warn, lines: lines, news: news };
    s.q = {};
    s.turn++;
    if (s.turn > ERAS.length) {
      s.over = true;
      s.report = report;
      return report;
    }
    var n2 = era(s);
    if (s.favor < RULES.lowFavor) {
      var took = Math.min(s.papyrus, RULES.confiscate);
      if (took) warn.push("Your patron does not trust you. The patron's men counted every roll and took " + plural(took, "roll") + " of papyrus.");
      s.papyrus -= took;
    }
    var fresh = Math.round(n2.papyrus * (0.5 + s.favor / 100));
    s.papyrus = Math.max(0, Math.min(RULES.maxPapyrus, s.papyrus + fresh + gift - papyrusCut));
    s.scribes = n2.scribes; s.ships = n2.ships;
    if (n2.codex) s.codex = true;
    if (n2.demand) Object.keys(n2.demand).forEach(function (k) { s.works[k].demand = n2.demand[k]; });
    WORKS.forEach(function (w) { if (w.arrive === s.turn) s.works[w.id].arrived = true; });
    s.courtSeen = false;
    report.next = { year: n2.year, news: n2.news, patron: n2.patron, papyrus: fresh, papyrusCut: papyrusCut, gift: gift };
    s.report = report;
    return report;
  }

  // The Historical Reckoning: two tracks, each out of 6.
  //   Historical Survival: the works history kept. Did they make it through your watch too?
  //   Rare-Work Challenge: the works history lost. Could you keep them alive?
  function reckoning(s) {
    var both = [], youOnly = [], vanished = [];
    var core = 0, coreMax = 0, rare = 0, rareMax = 0;
    WORKS.forEach(function (w) {
      var st = s.works[w.id];
      if (w.survived) coreMax++; else rareMax++;
      if (!st.arrived) return;
      if (st.copies > 0) {
        if (w.survived) { both.push(w.id); core++; } else { youOnly.push(w.id); rare++; }
      } else vanished.push(w.id);
    });
    var title = core >= 6 && rare >= 5 ? "Guardian of the Mouseion"
      : core >= 5 && rare >= 3 ? "Master Copyist"
      : core >= 4 && rare >= 1 ? "Careful Scribe"
      : "Keeper of a Quiet Shelf";
    var asHistory = WORKS.every(function (w) { return (s.works[w.id].copies > 0) === w.survived; });
    return { both: both, youOnly: youOnly, vanished: vanished, core: core, coreMax: coreMax, rare: rare, rareMax: rareMax,
      title: title, saved: core + rare, won: core >= 5 && rare >= 3, asHistory: asHistory };
  }

  var Rules = {
    RULES: RULES, WORKS: WORKS, WORK: WORK, ERAS: ERAS, CRISES: CRISES, EVENTS: EVENTS, MYTHS: MYTHS, CATS: CATS,
    makeRng: makeRng, newGame: newGame, advance: advance, reckoning: reckoning, era: era, lastTurn: lastTurn,
    shelfIds: shelfIds, isQueued: isQueued, wanted: wanted, shipsQueued: shipsQueued, overAllowance: overAllowance,
    favorChange: favorChange, isGone: isGone, needsFetch: needsFetch, recopyCost: recopyCost, shipCost: shipCost,
    whyNotRecopy: whyNotRecopy, whyNotShip: whyNotShip, toggleRecopy: toggleRecopy, toggleShip: toggleShip,
    clearQueue: clearQueue, canDoMore: canDoMore, papyrusForecast: papyrusForecast, favorAfter: favorAfter, spanYears: spanYears,
    condName: condName, readersName: readersName, yearName: yearName, plural: plural, cap: cap, andList: andList
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  if (typeof Phaser === "undefined" || typeof GHG === "undefined") return;

  // =====================================================================
  // 2. THE SCENE
  // =====================================================================
  var R = Rules;
  var C = { // the spec's palette, plus a few shades
    papyrus: 0xf2e6c9, papyrusDark: 0xe2d2ac, ink: 0x231f1c, lapis: 0x1f4e5f, ember: 0xa64b2a,
    gold: 0xb88b28, goldLight: 0xf0cd66, rule: 0xa89466, good: 0x3d6b3a, white: 0xffffff, dark: 0x2f3a3f,
    brittle: 0x7a2618
  };
  var CSS = {
    papyrus: "#f2e6c9", ink: "#231f1c", lapis: "#1f4e5f", ember: "#a64b2a", gold: "#b88b28",
    goldLight: "#f0cd66", muted: "#5c5243", light: "#f2e6c9", good: "#3d6b3a", brittle: "#7a2618"
  };
  var DISPLAY = '"Zilla Slab", Georgia, serif';
  var BODY = GHG.FONT_BODY;
  var THREAT = [["Calm", C.good], ["Some worry", C.lapis], ["Rising", C.gold], ["High", C.ember], ["SEVERE", C.brittle]];

  function condColor(c) {
    if (c >= 75) return C.good;
    if (c >= 50) return C.gold;
    if (c >= 25) return C.ember;
    return C.brittle;
  }

  class ScrollsAndAshes extends Phaser.Scene {
    create(data) {
      this.gameEntry = data && data.game;
      this.s = null;
      this.tab = "shelves";
      this.flash = "";
      this.seen = { shelves: false, court: false };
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
      // Swipe left for the Patron's Court, right for the Scriptorium.
      this.input.on("pointerup", function (p) {
        if (self.modal || !self.s) return;
        var dx = p.upX - p.downX, dy = p.upY - p.downY;
        if (Math.abs(dx) > 110 && Math.abs(dy) < 70) self.setTab(dx < 0 ? "court" : "shelves");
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
      if (t === "court" && this.s) this.s.courtSeen = true;
      if (!this.seen[t]) this.showFirstLook(t);
      this.refresh();
    }

    explain(msg) {
      if (this.modal) this.modal.msg = msg; else this.flash = msg;
      this.refresh();
    }

    showFirstLook(t) {
      this.seen[t] = true;
      if (t === "shelves") {
        this.modal = { kind: "note", title: "The Scriptorium & Scroll Shelves", text:
          "Sunlight falls across long tables where scribes copy text by hand onto fresh papyrus. Behind them, the shelves hold thousands of rolls. Papyrus does not last forever: in Alexandria's damp sea air, a roll slowly rots until it falls apart.\n\n" +
          "Every turn:\n1. Tap a scroll to see how it is doing.\n2. Recopy it onto fresh papyrus, or copy it and ship the copy to a library in another city.\n3. Check the Patron's Court for warnings.\n4. Press Seal Scriptorium Ledger. Then decades pass.\n\n" +
          "Your goal: when the game ends in AD 391, a work reaches the future only if a copy exists outside Alexandria." };
      } else {
        this.modal = { kind: "note", title: "The Patron's Court & Dispatch", text:
          "The Mouseion runs on a ruler's money. Your patron decides how much papyrus you get, and wants to see the kind of books they love copied. Patrons also want the best books kept in Alexandria: send out more ships than they allow, and their favor drops.\n\n" +
          "Here you also see the Threat: what may happen when you seal the ledger. When the threat is high, ship copies out of the city in time.\n\nThe Dispatch is the report of what happened last turn." };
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
    tap(r, fn) {
      var self = this;
      r.setInteractive({ useHandCursor: true });
      r.on("pointerup", function (p) {
        if (Math.abs(p.upX - p.downX) > 40) return; // that was a swipe
        fn(); self.refresh();
      });
    }
    // A button. With enabled:false it is dimmed, and tapping it says why (opts.why).
    btn(x, y, w, h, label, onClick, opts) {
      opts = opts || {};
      var enabled = opts.enabled !== false;
      var fill = opts.fill != null ? opts.fill : C.lapis;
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
        if (!enabled) sub.setAlpha(0.75);
        sub._btn = r;
      }
      t._btn = r; r._isBtn = true; // lets the layout test tell a button's own label from text running into it
      if (!enabled) t.setAlpha(0.8);
      var self = this;
      if (enabled || opts.why) {
        r.setInteractive({ useHandCursor: true });
        r.on("pointerover", function () { r.setAlpha(enabled ? 0.85 : 0.3); });
        r.on("pointerout", function () { r.setAlpha(enabled ? 1 : 0.4); });
        r.on("pointerup", function (p) {
          if (Math.abs(p.upX - p.downX) > 40) return;
          if (enabled) onClick(); else self.explain(opts.why);
          self.refresh();
        });
      }
      return r;
    }
    bar(x, y, w, h, frac, color) {
      this.box(x, y, w, h, C.papyrusDark, 1, C.rule, 1);
      if (frac > 0) this.box(x + 2, y + 2, Math.max(3, (w - 4) * Math.min(1, frac)), h - 4, color);
    }
    heading(x, y, text, color) {
      return this.T(x, y, text, this.F.small - 1, color || CSS.ember, { bold: true });
    }

    // ---------- main render ----------
    render() {
      this._card = null; this._courtLimit = null;
      this.tweens.killAll();
      this.objs.forEach(function (o) { o.destroy(); });
      this.objs = [];
      var W = this.W, H = this.H, P = this.portrait;
      this.F = P ? { title: 34, big: 27, body: 23, small: 20, btn: 21 } : { title: 30, big: 24, body: 20, small: 17, btn: 18 };
      this.box(0, 0, W, H, C.papyrus);
      if (this.s) {
        this.drawHeader();
        if (this.tab === "shelves") this.drawShelves(); else this.drawCourt();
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
      this.box(0, 0, W, H, C.lapis);
      var g = this.add_(this.add.graphics());
      // a colonnade, and the Pharos lighthouse's glow
      g.fillStyle(0x000000, 0.18);
      for (var x = 10; x < W; x += 70) g.fillRect(x, H * 0.45, 26, H * 0.55);
      g.fillRect(0, H * 0.42, W, 24);
      g.fillStyle(C.gold, 0.14);
      g.fillCircle(W * 0.8, H * 0.2, 90);
    }

    // What the player should do next, and where.
    nextStep() {
      var s = this.s, e = R.era(s), ids = R.shelfIds(s);
      if (!s.courtSeen && (s.turn === 1 || e.threat >= 2 || e.crisis)) return { tab: "court", text: e.threat >= 3 ? "Warning! Read the threat at the Patron's Court" : "Read the news at the Patron's Court" };
      var brittle = ids.filter(function (id) { return !R.isGone(s, id) && s.works[id].cond < 25 && !R.isQueued(s, id) && !R.whyNotRecopy(s, id); });
      if (brittle.length) return { tab: "shelves", text: R.cap(R.WORK[brittle[0]].short) + " is " + R.condName(s.works[brittle[0]].cond).toLowerCase() + ": tap it to save it", act: "open", id: brittle[0] };
      var alone = ids.filter(function (id) { return s.works[id].copies === 0 && !R.isQueued(s, id) && !R.whyNotShip(s, id); });
      if (alone.length) return { tab: "shelves", text: R.cap(R.WORK[alone[0]].short) + " has no copy outside Alexandria: tap it", act: "open", id: alone[0] };
      if (R.canDoMore(s)) return { tab: "shelves", text: "You still have " + R.plural(s.scribes, "scribe") + " free: tap a scroll to put them to work" };
      return { tab: null, text: "Ready: press Seal Scriptorium Ledger" };
    }
    doStep(step) {
      if (step.act === "open") this.openScroll(step.id);
      else if (step.tab && step.tab !== this.tab) this.setTab(step.tab);
      else if (!step.tab) this.explain("Everything is planned. Press the Seal button at the bottom right to let the years pass.");
      else this.explain("Tap any scroll on the shelves to see what you can do with it.");
    }
    openScroll(id) { this.modal = { kind: "scroll", id: id }; }

    drawHeader() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this, e = R.era(s);
      var hh = P ? 158 : 104;
      this.box(0, 0, W, hh, C.ink);
      this.box(0, hh - 3, W, 3, C.gold);
      var span = R.spanYears(s);
      this.T(18, 6, s.name + "'s Scriptorium", P ? F.small + 2 : F.big - 2, CSS.light, { display: true, bold: true });
      this.T(18, P ? 36 : 34, R.yearName(e.year) + " · Era " + s.turn + " of " + R.lastTurn() + " · " + (span ? "this era spans " + span + " years" : "the final era"), F.small - 4, CSS.goldLight, { bold: true });

      // resources, always visible
      var chips = [
        ["Scribes free", s.scribes + " of " + e.scribes],
        ["Papyrus", R.plural(s.papyrus, "roll")],
        ["Ships", s.ships + " of " + e.ships],
        ["Favor", String(s.favor)]
      ];
      var cw = P ? (W - 36 - 18) / 4 : 104, ch = P ? 50 : 44;
      var cx0 = P ? 18 : W - 18 - (cw * 4 + 18), cy = P ? 62 : 6;
      chips.forEach(function (c, i) {
        var x = cx0 + i * (cw + 6);
        var low = (i === 0 && s.scribes === 0) || (i === 1 && s.papyrus === 0) || (i === 2 && s.ships === 0) || (i === 3 && s.favor < 30);
        self.box(x, cy, cw, ch, 0x3a3430, 1, low ? C.ember : C.gold, low ? 2 : 1);
        self.T(x + cw / 2, cy + 3, c[0], F.small - 5, "#cfc3a5", { origin: [0.5, 0] });
        self.T(x + cw / 2, cy + ch - 3, c[1], F.small, low ? "#f4a07a" : CSS.goldLight, { origin: [0.5, 1], bold: true });
      });

      var ty = P ? 120 : 58, th = P ? 34 : 38;
      if (P) { ty = 118; th = 36; }
      var step = this.nextStep();
      var tabs = [["shelves", "Scriptorium & Shelves"], ["court", "Patron's Court"]];
      var tw = P ? (W - 36) / 2 : 250;
      tabs.forEach(function (t, i) {
        var x = 18 + i * (tw + (P ? 0 : 10));
        var on = self.tab === t[0];
        var nudge = !on && step.tab === t[0];
        var r = self.box(x, ty, tw, th, on ? C.papyrus : nudge ? C.ember : 0x4a433d, 1, on || nudge ? C.gold : 0x6a625a, on || nudge ? 3 : 2);
        if (nudge) self.tweens.add({ targets: r, alpha: 0.7, duration: 700, yoyo: true, repeat: -1 });
        self.T(x + tw / 2, ty + th / 2, t[1] + (nudge ? "  ▶" : ""), F.btn - (P ? 2 : 0), on ? CSS.ink : CSS.light, { bold: true, origin: [0.5, 0.5] });
        self.tap(r, function () { self.setTab(t[0]); });
      });
      // the threat, always in view
      var th0 = THREAT[e.threat];
      var tyy = P ? 6 : ty + 5, thh = P ? 28 : th - 10;
      var tag = this.T(0, tyy + thh / 2, th0[0], F.small - (P ? 3 : 1), CSS.light, { origin: [0, 0.5], bold: true });
      var tw2 = tag.width + 14, tx = W - 18 - tw2;
      var tb = this.box(tx, tyy, tw2, thh, th0[1], 1, e.threat >= 3 ? C.goldLight : null, 2);
      tag.x = tx + 7; tag.setDepth(1); tb.setDepth(0.5);
      this.T(tx - 6, tyy + thh / 2, "Threat:", F.small - (P ? 4 : 2), "#cfc3a5", { origin: [1, 0.5] });
      this.tap(tb, function () { self.setTab("court"); });
    }

    drawFooter() {
      var s = this.s, W = this.W, H = this.H, F = this.F, P = this.portrait, self = this;
      var fh = P ? 90 : 66, y = H - fh;
      this.box(0, y, W, fh, C.papyrusDark);
      this.box(0, y, W, 2, C.rule);
      var bw = P ? 250 : 300;
      var rec = 0, sh = R.shipsQueued(s);
      Object.keys(s.q).forEach(function (k) { if (s.q[k].recopy) rec++; });
      var status = "Planned: " + R.plural(rec, "recopy", "recopies") + ", " + R.plural(sh, "ship");
      var df = R.favorChange(s);
      var sub = "Favor " + s.favor + (df ? " → " + Math.max(0, Math.min(100, s.favor + df)) : "") + (P ? "" : " · next papyrus about " + R.papyrusForecast(s, Math.max(0, Math.min(100, s.favor + df))));
      if (s.turn === R.lastTurn()) sub = "Last turn! Only copies outside Alexandria will survive.";
      this.T(18, y + (P ? 12 : 9), status, F.small, CSS.ink, { bold: true, wrap: W - bw - 50 });
      this.T(18, y + (P ? 44 : 35), sub, F.small - 3, R.overAllowance(s) || s.turn === R.lastTurn() ? CSS.ember : CSS.muted, { bold: !!R.overAllowance(s), wrap: W - bw - 50 });

      if (this.flash) {
        var msg = this.T(28, 0, this.flash, F.small, CSS.light, { bold: true, wrap: W - 80 });
        var th = msg.height + 18, ty = y - th - 6;
        var strip = this.box(12, ty, W - 24, th, C.ink, 0.95);
        msg.y = ty + 9;
        this.T(W - 26, ty + 8, "✕", F.small, CSS.light, { origin: [1, 0] }).setDepth(1);
        msg.setDepth(1); strip.setDepth(0.5);
        this.tap(strip, function () { self.flash = ""; });
      }
      var ready = !this.nextStep().tab;
      var b = this.btn(W - bw - 14, y + 9, bw, fh - 18, P ? "Seal Ledger  ▶" : "Seal Scriptorium Ledger  ▶", function () { self.doSeal(); },
        { fill: C.ember, stroke: C.gold, strokeW: ready ? 4 : 2, sub: P ? "and let the years pass" : null });
      if (ready) this.tweens.add({ targets: b, alpha: 0.75, duration: 700, yoyo: true, repeat: -1 });
    }

    doSeal(force) {
      var s = this.s, e = R.era(s);
      this.flash = "";
      if (!force) {
        var reasons = [];
        if (!s.courtSeen && (e.threat >= 2 || e.crisis)) reasons.push("You have not read the warning at the Patron's Court. The threat this turn is " + THREAT[e.threat][0].toLowerCase() + ".");
        var ids = R.shelfIds(s);
        var brittle = ids.filter(function (id) { return !R.isGone(s, id) && s.works[id].cond < 25 && !R.isQueued(s, id) && !R.whyNotRecopy(s, id); });
        if (brittle.length) reasons.push(R.cap(R.andList(brittle.map(function (id) { return R.WORK[id].short; }))) + (brittle.length === 1 ? " is" : " are") + " brittle and may crumble this turn.");
        if (R.canDoMore(s)) reasons.push("You still have " + R.plural(s.scribes, "scribe") + " free, and there is work they could do.");
        var over = R.overAllowance(s);
        if (over) reasons.push("You plan " + R.plural(R.shipsQueued(s), "ship") + ", but your patron allows " + e.allow + ". The extra " + over + " × " + R.RULES.favorOverShip + " = " + over * R.RULES.favorOverShip + " favor lost.");
        if (R.favorAfter(s) < R.RULES.lowFavor && s.turn < R.lastTurn()) reasons.push("Favor will drop to " + R.favorAfter(s) + ". Below " + R.RULES.lowFavor + ", your patron's men take " + R.RULES.confiscate + " rolls of papyrus.");
        if (reasons.length) { this.modal = { kind: "ask", reasons: reasons }; return; }
      }
      R.advance(s);
      this.tab = "shelves";
      this.modal = { kind: "report", step: "done" };
    }

    // ---------- SCRIPTORIUM ----------
    drawShelves() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this, e = R.era(s);
      var top = P ? 170 : 114;
      var y = top;
      var step = this.nextStep();
      this.btn(18, y, W - 36, P ? 50 : 40, step.text + (step.tab || step.act ? "  ▶" : ""), function () { self.doStep(step); },
        { fill: step.tab === "court" ? C.ember : step.tab ? C.lapis : C.dark, size: F.small + 1, stroke: C.gold, strokeW: step.act ? 3 : 1 });
      y += P ? 60 : 48;
      var hd = this.T(18, y, (P ? "YOUR SHELVES" + (e.wants ? " · ★ = patron wants " + R.CATS[e.wants] : " · tap a scroll") : "YOUR SHELVES · tap a scroll" + (e.wants ? " · ★ = your patron wants " + R.CATS[e.wants] : "")), F.small - 1, CSS.ember, { bold: true, wrap: W - 36 });
      y += hd.height + (P ? 8 : 6);
      var ids = R.shelfIds(s);
      var bottom = this.H - (P ? 90 : 66) - 8;
      var rows = Math.ceil(ids.length / 2);
      var gap = 6, cw = (W - 36 - gap) / 2, chh = (bottom - y - gap * (rows - 1)) / rows;
      ids.forEach(function (id, i) {
        var col = i % 2, row = Math.floor(i / 2);
        self.drawCell(18 + col * (cw + gap), y + row * (chh + gap), cw, chh, id);
      });
    }

    drawCell(x, y, w, h, id) {
      var s = this.s, F = this.F, P = this.portrait, self = this;
      var st = s.works[id], wk = R.WORK[id], q = s.q[id] || {};
      var gone = R.isGone(s, id), sel = R.isQueued(s, id);
      var fill = gone ? C.papyrusDark : sel ? C.goldLight : C.white;
      var stroke = sel ? C.ink : st.cond > 0 && st.cond < 25 ? C.brittle : C.rule;
      var r = this.box(x, y, w, h, fill, gone ? 1 : sel ? 1 : 0.6, stroke, sel ? 4 : st.cond > 0 && st.cond < 25 ? 3 : 1);
      this.tap(r, function () { self.openScroll(id); });
      var star = R.wanted(s, id) ? "★ " : "";
      var badge = sel ? "✓ " + [q.recopy ? (st.cond <= 0 ? "Fetch" : "Recopy") : null, q.ship ? "Ship" : null].filter(Boolean).join(" + ") : "";
      var pad = 10;
      var nameSize = P ? F.small - 1 : F.small;
      if (P) {
        var nm = this.T(x + pad, y + 6, star + wk.name, nameSize, gone ? CSS.muted : CSS.ink, { bold: true, wrap: w - pad * 2 - (sel ? 26 : 0) });
        if (nm.height > h - 50) nm.setFontSize(nameSize - 3);
        if (sel) {
          this.add_(this.add.circle(x + w - 18, y + 18, 13, C.ink));
          this.T(x + w - 18, y + 18, "✓", 18, CSS.goldLight, { origin: [0.5, 0.5], bold: true });
        }
        var by = y + h - 44;
        if (gone) {
          this.T(x + pad, by + 4, "LOST FOREVER", F.small - 2, CSS.brittle, { bold: true });
        } else {
          this.bar(x + pad, by, 100, 16, st.cond / 100, condColor(st.cond));
          this.T(x + pad + 108, by + 8, R.condName(st.cond) + (st.cond > 0 ? " " + st.cond : ""), F.small - 4, st.cond < 25 ? CSS.brittle : CSS.ink, { origin: [0, 0.5], bold: st.cond < 25 });
          var lineTxt = sel ? badge : st.copies ? "Copies elsewhere: " + st.copies : "No copies elsewhere!";
          this.T(x + pad, by + 22, lineTxt, F.small - 4, sel ? CSS.ink : st.copies ? CSS.muted : CSS.ember, { bold: sel || !st.copies });
        }
        return;
      }
      // landscape
      if (badge) {
        var bt = this.T(x + w - pad - 6, y + 8, badge, F.small - 3, CSS.goldLight, { origin: [1, 0], bold: true });
        var bb = this.box(bt.x - bt.width - 6, y + 5, bt.width + 12, bt.height + 6, C.ink);
        bt.setDepth(1); bb.setDepth(0.5);
      }
      this.T(x + pad, y + 6, star + wk.name, nameSize, gone ? CSS.muted : CSS.ink, { bold: true });
      var ly = y + h - 22;
      if (gone) {
        this.T(x + pad, ly, "LOST FOREVER: no copy is left anywhere", F.small - 3, CSS.brittle, { bold: true });
        return;
      }
      this.bar(x + pad, ly, 96, 15, st.cond / 100, condColor(st.cond));
      var ct = this.T(x + pad + 104, ly + 7, R.condName(st.cond) + (st.cond > 0 ? " " + st.cond : ""), F.small - 3, st.cond < 25 ? CSS.brittle : CSS.ink, { origin: [0, 0.5], bold: st.cond < 25 });
      this.T(x + pad + 104 + Math.max(ct.width, 78) + 12, ly + 7, st.copies ? "Copies elsewhere: " + st.copies : "No copies elsewhere!", F.small - 3, st.copies ? CSS.muted : CSS.ember, { origin: [0, 0.5], bold: !st.copies });
    }

    // ---------- PATRON'S COURT ----------
    drawCourt() {
      var s = this.s, W = this.W, H = this.H, F = this.F, P = this.portrait, self = this, e = R.era(s);
      var top = P ? 170 : 114;
      var lx = 18, lw = P ? W - 36 : 450;
      var rx = P ? 18 : 490, rw = P ? W - 36 : W - 490 - 18;
      var y = top;

      // patron
      this.heading(lx, y, "YOUR PATRON · " + R.yearName(e.year));
      y += P ? 28 : 22;
      var pn = this.T(lx, y, e.patron, F.big - 2, CSS.lapis, { display: true, bold: true, wrap: lw });
      y += pn.height + 4;
      var wantTxt = e.wants ? "★ Wants: " + R.CATS[e.wants] + ". Recopy them for +" + R.RULES.favorWanted + " favor each." : "Wants nothing from the scriptorium.";
      var wt = this.T(lx, y, wantTxt, F.small, CSS.ink, { bold: true, wrap: lw });
      y += wt.height + 4;
      var why = this.T(lx, y, e.why, F.small - 3, CSS.muted, { wrap: lw });
      y += why.height + 10;
      this.T(lx, y, "Favor", F.small - 1, CSS.ink, { bold: true });
      this.bar(lx + 70, y + 2, lw - 70 - 60, P ? 20 : 17, s.favor / 100, s.favor < 30 ? C.ember : C.gold);
      this.T(lx + lw, y, String(s.favor), F.small, CSS.ink, { bold: true, origin: [1, 0] });
      y += P ? 30 : 26;
      // the ship math, spelled out
      var over = R.overAllowance(s), planned = R.shipsQueued(s);
      var allowTxt = "Ships allowed: " + e.allow + " · planned: " + planned +
        (over ? " · extra: " + over + " × " + R.RULES.favorOverShip + " = −" + over * R.RULES.favorOverShip + " favor"
              : planned < e.allow ? " · " + (e.allow - planned) + " more allowed free" : " · no more free");
      var at = this.T(lx, y, allowTxt, F.small - 2, over ? CSS.ember : CSS.ink, { wrap: lw, bold: true });
      y += at.height + 4;
      var after = R.favorAfter(s);
      if (after !== s.favor) {
        var ft0 = this.T(lx, y, "When you seal: favor " + s.favor + " → " + after + ".", F.small - 2, after < s.favor ? CSS.ember : CSS.good, { wrap: lw, bold: true });
        y += ft0.height + 4;
      }
      if (after < R.RULES.lowFavor + 10 && s.turn < R.lastTurn()) {
        var danger = after < R.RULES.lowFavor;
        var wtx = this.T(lx + 10, y + 6, (danger ? "Warning: favor will be below " : "Careful: favor is close to ") + R.RULES.lowFavor + ". Below " + R.RULES.lowFavor + ", your patron's men take " + R.RULES.confiscate + " rolls of papyrus when you seal.",
          F.small - 3, CSS.light, { wrap: lw - 20, bold: true });
        var wb = this.box(lx, y, lw, wtx.height + 12, danger ? C.brittle : C.ember);
        wtx.setDepth(1); wb.setDepth(0.5);
        y += wtx.height + 18;
      }
      if (s.turn < R.lastTurn() && !(P && after < R.RULES.lowFavor + 10)) {
        var pt = this.T(lx, y, "More favor means more papyrus next turn (about " + R.papyrusForecast(s, s.favor) + " rolls now).", F.small - 3, CSS.muted, { wrap: lw });
        y += pt.height + 10;
      }

      // threat
      var ty = P ? y + 6 : top;
      var th0 = THREAT[e.threat];
      this.heading(rx, ty, "THREAT WHEN YOU SEAL THE LEDGER");
      ty += P ? 28 : 22;
      var tt = this.T(rx + 12, ty + 40, e.threatText, F.small - 1, CSS.light, { wrap: rw - 24 });
      var bh = tt.height + 52;
      var tb = this.box(rx, ty, rw, bh, th0[1]);
      if (e.threat >= 3) this.tweens.add({ targets: tb, alpha: 0.85, duration: 800, yoyo: true, repeat: -1 });
      this.T(rx + 12, ty + 8, th0[0], F.big - 2, CSS.light, { bold: true, display: true }).setDepth(1);
      tt.setDepth(1); tb.setDepth(0.5);
      ty += bh + 10;
      var rt = this.T(rx, ty, (P ? "Rot: scrolls you do not recopy lose " : "Rot risk: damp sea air. Every scroll you do not recopy loses ") + R.RULES.rotMin + " to " + R.RULES.rotMax + " condition each turn.", F.small - 3, CSS.muted, { wrap: rw });
      ty += rt.height + 10;

      // dispatch
      this.heading(rx, ty, "LAST DISPATCH");
      ty += P ? 28 : 22;
      if (s.report) {
        if (!P) { // on phones there is only room for the button
          var first = (s.report.warn[0] || s.report.done[0] || "");
          var ft = this.T(rx, ty, first, F.small - 3, CSS.ink, { wrap: rw });
          if (ft.height > 58) { ft.setText(first.slice(0, 140) + "…"); }
          ty += Math.min(ft.height, 60) + 8;
        }
        this.btn(rx, ty, rw, P ? 46 : 36, "Read the full dispatch from " + R.yearName(s.report.year), function () { self.modal = { kind: "report", step: "done", review: true }; },
          { fill: C.papyrusDark, color: CSS.ink, stroke: C.rule, size: F.small - 1 });
        ty += (P ? 46 : 36) + 10;
      } else {
        var nt = this.T(rx, ty, "No dispatches yet. The first one arrives when you seal this turn's ledger.", F.small - 3, CSS.muted, { wrap: rw });
        ty += nt.height + 10;
      }

      // timeline of the turns
      var tly = H - (P ? 90 : 66) - (P ? 76 : 58);
      this._courtLimit = { idx: this.objs.length, y: tly - 8 };
      this.drawTimeline(18, tly, W - 36);
    }

    drawTimeline(x, y, w) {
      var s = this.s, F = this.F, self = this;
      var n = R.ERAS.length;
      this.box(x, y + 18, w, 3, C.rule);
      R.ERAS.forEach(function (e, i) {
        var cx = x + 10 + (i * (w - 20)) / (n - 1);
        var cur = i + 1 === s.turn, past = i + 1 < s.turn;
        var col = e.crisis ? C.ember : C.lapis;
        self.add_(self.add.circle(cx, y + 19, cur ? 11 : 7, past ? C.rule : col).setStrokeStyle(cur ? 3 : 0, C.ink));
        var nearCur = Math.abs(i + 1 - s.turn) <= (self.portrait ? 2 : 1);
        if (cur || ((i === 0 || i === n - 1) && !nearCur)) {
          self.T(cx, y + 34, R.yearName(e.year), F.small - 4, cur ? CSS.ink : CSS.muted, { origin: [i === 0 ? 0 : i === n - 1 ? 1 : 0.5, 0], bold: cur });
        }
      });
      this.T(x, y - 6, "THE CENTURIES AHEAD (red dots = known dangers)", F.small - 5, CSS.muted, { bold: true });
    }

    // ---------- MODALS ----------
    drawModal() {
      var W = this.W, H = this.H, P = this.portrait, m = this.modal;
      var blocker = this.box(0, 0, W, H, 0x000000, 0.5);
      blocker.setInteractive();
      var mw = P ? W - 32 : 800, mh = P ? H - 64 : H - 40;
      if (m.kind === "ask") mh = P ? 660 : 440;
      var mx = (W - mw) / 2, my = (H - mh) / 2;
      this.box(mx, my, mw, mh, C.papyrus, 1, C.rule, 3);
      this.box(mx + 8, my + 8, mw - 16, mh - 16, 0, 0, 0xcdb98e);
      var card = { x: mx + 30, y: my + 24, w: mw - 60, bottom: my + mh - 22 };
      this._card = card;
      if (m.kind === "intro") this.drawIntro(card);
      else if (m.kind === "note") this.drawNote(card);
      else if (m.kind === "scroll") this.drawScroll(card);
      else if (m.kind === "ask") this.drawAsk(card);
      else if (m.kind === "report") this.drawReport(card);
      else if (m.kind === "end") this.drawEnd(card);
    }

    cardHeading(card, text, sub) {
      var F = this.F;
      var t = this.T(card.x, card.y, text, F.title, CSS.ember, { display: true, bold: true, wrap: card.w });
      var y = card.y + t.height + 4;
      if (sub) { var st = this.T(card.x, y, sub, F.small, CSS.lapis, { bold: true, wrap: card.w }); y += st.height + 4; }
      this.box(card.x, y + 4, card.w, 2, C.gold);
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
      var F = this.F, self = this, P = this.portrait;
      var bh = P ? 64 : 52;
      if (this.modal.page === 1) {
        var y = this.cardHeading(card, "Scrolls & Ashes", "The Library of Alexandria · 245 BC to AD 391");
        this.T(card.x, y, "Alexandria, Egypt. In the Mouseion, the \"house of the Muses,\" stands the greatest library of the ancient world: hundreds of thousands of papyrus scrolls of poems, plays, science and history.\n\nBut papyrus rots in the damp sea air. Kings and emperors come and go, and money runs short. Wars reach the palace quarter. The Library will not burn in a single night: it will fade, slowly, over six hundred years.\n\nThis is a what-if game. In real life, which books survived depended on thousands of readers and copyists over many centuries. Here you can ask: what if one scriptorium had made different choices?",
          F.body, CSS.ink, { wrap: card.w, lineSpacing: 6 });
        this.btn(card.x + card.w - 220, card.bottom - bh, 220, bh, "Next  ▶", function () { self.modal.page = 2; }, { fill: C.lapis });
        this.removeNameInput();
      } else {
        var y2 = this.cardHeading(card, "Your scriptorium");
        var t = this.T(card.x, y2, "You lead the Library's copyists, and after you, your students and their students: each turn is a new generation. You cannot save everything. Will you copy the famous books your patrons love, or the strange, rare ones nobody else will keep?\n\nWhen the game ends, only works with a copy outside Alexandria reach the future.",
          F.small + 1, CSS.ink, { wrap: card.w, lineSpacing: 5 });
        var iy = y2 + t.height + 18;
        this.T(card.x, iy, "Name your head scribe:", F.small + 1, CSS.lapis, { bold: true, wrap: card.w });
        this.nameBox = { x: card.x, y: iy + (P ? 34 : 30), w: Math.min(card.w, 380), h: P ? 60 : 50 };
        this.box(this.nameBox.x, this.nameBox.y, this.nameBox.w, this.nameBox.h, C.white, 1, C.rule);
        this.ensureNameInput();
        var bw = P ? card.w - 150 : 340;
        this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Open the scriptorium  ▶", function () { self.startGame(); }, { fill: C.ember, stroke: C.gold });
        this.btn(card.x, card.bottom - bh, 130, bh, "◀ Back", function () { self.modal.page = 1; },
          { fill: C.papyrusDark, color: CSS.ink, stroke: C.rule });
      }
    }

    // A real text box over the canvas, so phones show their keyboard.
    ensureNameInput() {
      if (this.nameInput) return;
      var parent = this.game.canvas.parentElement;
      if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
      var inp = document.createElement("input");
      inp.type = "text"; inp.maxLength = 16; inp.value = this.lastName || "";
      inp.placeholder = "Heron";
      inp.setAttribute("aria-label", "Name your head scribe");
      inp.autocomplete = "off";
      inp.style.cssText = "position:absolute;z-index:5;border:0;outline:none;background:transparent;color:#231f1c;" +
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
      var raw = (this.nameInput ? this.nameInput.value : this.lastName || "").trim();
      var name = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "Heron";
      this.removeNameInput();
      this.s = R.newGame(name);
      this.tab = "shelves";
      this.showFirstLook("shelves");
    }

    drawNote(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, m.title);
      this.T(card.x, y, m.text, F.small + 1, CSS.ink, { wrap: card.w, lineSpacing: 5 });
      var bh = P ? 60 : 50;
      this.btn(card.x + card.w - 200, card.bottom - bh, 200, bh, "Got it", function () { self.modal = null; }, { fill: C.lapis });
    }

    // One scroll: what we know about it, and the three levers.
    drawScroll(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, id = m.id;
      var wk = R.WORK[id], st = s.works[id], q = s.q[id] || {}, e = R.era(s), cr = null;
      var y = this.cardHeading(card, (R.wanted(s, id) ? "★ " : "") + wk.name, wk.by + " · " + wk.date);
      var dt = this.T(card.x, y, wk.desc, F.small, CSS.ink, { wrap: card.w, lineSpacing: 4 });
      y += dt.height + 12;
      var gone = R.isGone(s, id);
      var lab = P ? 220 : 210;
      var row = function (label, value, color, bold) {
        self.T(card.x, y, label, F.small - 1, CSS.muted, { bold: true });
        var t = self.T(card.x + lab, y, value, F.small - 1, color || CSS.ink, { bold: bold, wrap: card.w - lab });
        y += Math.max(t.height, 22) + 6;
      };
      if (gone) {
        row("The Library's scroll", "Crumbled to dust", CSS.brittle, true);
        row("Copies elsewhere", "None. This work is lost forever.", CSS.brittle, true);
      } else {
        this.T(card.x, y, "The Library's scroll", F.small - 1, CSS.muted, { bold: true });
        if (st.cond > 0) {
          this.bar(card.x + lab, y + 1, P ? 120 : 150, 20, st.cond / 100, condColor(st.cond));
          this.T(card.x + lab + (P ? 130 : 160), y, R.condName(st.cond) + " " + st.cond, F.small - 1, st.cond < 25 ? CSS.brittle : CSS.ink, { bold: true });
        } else {
          var cr = this.T(card.x + lab, y, "Crumbled. A ship can fetch a copy back.", F.small - 1, CSS.brittle, { bold: true, wrap: card.w - lab });
        }
        y += Math.max(cr ? cr.height + 6 : 0, P ? 30 : 28);
        row("Copies elsewhere", st.copies ? st.copies + " in other cities" : "None! If the Library's scroll is lost, the work is gone.", st.copies ? CSS.ink : CSS.ember, !st.copies);
        row("Readers", R.readersName(st.demand) + (st.demand >= 2 ? ": others copy it too" : st.demand === 0 ? ": nobody else copies it" : ": others rarely copy it"));
        row("Your patron", R.wanted(s, id) ? "★ wants " + R.CATS[wk.cat] + " copied" : "is not interested in " + R.CATS[wk.cat], R.wanted(s, id) ? CSS.good : CSS.muted, R.wanted(s, id));
      }
      y += 4;
      var bh = P ? 80 : 68, bw = P ? card.w : (card.w - 24) / 3;
      var closeH = P ? 56 : 46;
      if (!gone) {
        var rc = R.recopyCost(s, id), sc = R.shipCost(s, id);
        var fetch = R.needsFetch(s, id);
        var whyR = R.whyNotRecopy(s, id), whyS = R.whyNotShip(s, id);
        var fav = R.wanted(s, id) ? " · favor +" + R.RULES.favorWanted : "";
        var overNext = !q.ship && R.shipsQueued(s) >= e.allow;
        var opts = [
          { on: !!q.recopy, label: (q.recopy ? "✓ " : "") + (fetch ? "Fetch & recopy" : "Recopy"), sub: R.plural(rc.scribes, "scribe") + ", " + rc.papyrus + " papyrus" + (fetch ? ", 1 ship" : "") + fav,
            why: whyR, run: function () { return R.toggleRecopy(s, id); } },
          { on: !!q.ship, label: (q.ship ? "✓ " : "") + "Ship copy", sub: "To " + e.to + "\n" + R.plural(sc.scribes, "scribe") + ", " + sc.papyrus + " papyrus, 1 ship" + (overNext ? " · favor −" + R.RULES.favorOverShip : ""),
            why: whyS, run: function () { return R.toggleShip(s, id); } },
          { on: !R.isQueued(s, id), label: (!R.isQueued(s, id) ? "✓ " : "") + "Leave on shelf", sub: "Costs nothing. Risky.", why: null,
            run: function () { return { ok: true, msg: R.clearQueue(s, id) || "It stays on the shelf." }; } }
        ];
        var bottomRoom = card.bottom - closeH - 12;
        var labH = P ? 30 : 26, msgRoom = P ? 70 : 56;
        var stackH = P ? 3 * (bh + 10) : bh + 8;
        var by = Math.min(y + labH, bottomRoom - msgRoom - stackH);
        this.T(card.x, by - (P ? 28 : 24), "This turn, " + wk.short + " will be:", F.small - 1, CSS.lapis, { bold: true });
        opts.forEach(function (o, i) {
          var bx = P ? card.x : card.x + i * (bw + 12), byy = P ? by + i * (bh + 10) : by;
          self.btn(bx, byy, bw, bh, o.label, function () {
            var r = o.run();
            m.msg = r.msg;
          }, { enabled: o.on || !o.why, why: o.why, fill: o.on ? C.goldLight : i === 2 ? C.papyrusDark : C.lapis,
            color: o.on || i === 2 ? CSS.ink : CSS.light, stroke: o.on ? C.ink : C.rule, strokeW: o.on ? 4 : 1,
            sub: o.sub, size: F.small + (P ? 1 : 0), subSize: F.small - (P ? 3 : 4) });
        });
        if (m.msg) this.cardMsg({ x: card.x, w: card.w }, by + stackH);
      } else {
        var ft = this.T(card.x, y + 8, "Some works that were lost in real history are known only from quotes in other books. Others are known only by their titles.", F.small - 2, CSS.muted, { wrap: card.w });
      }
      this.btn(card.x + card.w - 200, card.bottom - closeH, 200, closeH, "Done", function () { self.modal = null; }, { fill: C.ember, stroke: C.gold });
      this.T(card.x, card.bottom - closeH / 2, "Scribes free: " + s.scribes + " · Papyrus: " + s.papyrus + " · Ships: " + s.ships, F.small - 3, CSS.muted, { origin: [0, 0.5], bold: true, wrap: card.w - 220 });
    }

    drawAsk(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, "Seal the ledger now?");
      this.T(card.x, y, "Before the years pass:", F.body, CSS.ink, { wrap: card.w });
      y += 38;
      m.reasons.forEach(function (r) {
        var t = self.T(card.x + 26, y, r, F.body - 1, CSS.ink, { wrap: card.w - 26 });
        self.T(card.x, y, "•", F.body, CSS.ember, { bold: true });
        y += t.height + 12;
      });
      var bh = P ? 64 : 54;
      var bw = P ? card.w : (card.w - 16) / 2;
      var step = this.nextStep();
      var goLabel = step.tab === "court" ? "Go to the Patron's Court" : "Go back to the shelves";
      this.btn(card.x, card.bottom - (P ? bh * 2 + 12 : bh), bw, bh, goLabel, function () {
        self.modal = null;
        var st = self.nextStep();
        if (st.act === "open") { self.tab = "shelves"; self.openScroll(st.id); } else if (st.tab) self.setTab(st.tab);
      }, { fill: C.lapis, stroke: C.gold });
      this.btn(P ? card.x : card.x + bw + 16, card.bottom - bh, bw, bh, "Seal it anyway", function () { self.modal = null; self.doSeal(true); },
        { fill: C.papyrusDark, color: CSS.ink, stroke: C.rule });
    }

    drawReport(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, rep = s.report;
      var bh = P ? 60 : 50;
      var size = F.small - (P ? 1 : 1);
      var y;
      var bullet = function (text, color) {
        var t = self.T(card.x + 22, y, text, size, color || CSS.ink, { wrap: card.w - 22 });
        self.T(card.x, y, "•", size, color || CSS.ember, { bold: true });
        y += t.height + 7;
      };
      if (m.step === "news" && rep.next) {
        var nx = rep.next;
        y = this.cardHeading(card, R.yearName(nx.year), "Your patron now: " + nx.patron);
        var t = this.T(card.x, y, nx.news, F.small + 1, CSS.ink, { wrap: card.w, lineSpacing: 5 });
        y += t.height + 14;
        var e = R.era(s);
        bullet("New papyrus from your patron: " + nx.papyrus + " rolls" + (nx.gift ? ", plus " + nx.gift + " from a gift" : "") + (nx.papyrusCut ? ", minus " + nx.papyrusCut + " seized by the army" : "") + ". You now have " + s.papyrus + ".", CSS.lapis);
        bullet("Scribes this turn: " + e.scribes + " · Ships: " + e.ships + ".", CSS.lapis);
        bullet(e.wants ? "★ Your patron wants " + R.CATS[e.wants] + ". " + e.why : e.why, CSS.ink);
        if (e.threat >= 2) bullet("Threat: " + THREAT[e.threat][0] + ". Read it at the Patron's Court.", CSS.ember);
        this.btn(card.x + card.w - (P ? card.w : 340), card.bottom - bh, P ? card.w : 340, bh, "Open the scriptorium, " + R.yearName(nx.year) + "  ▶", function () { self.modal = null; },
          { fill: C.lapis, stroke: C.gold });
        return;
      }
      y = this.cardHeading(card, "The Scribe's Dispatch", R.yearName(rep.year) + " · What happened before the next generation took up the pens");
      rep.done.forEach(function (l) { bullet(l, CSS.lapis); });
      rep.warn.forEach(function (l) { bullet(l, CSS.brittle); });
      rep.lines.forEach(function (l) { bullet(l); });
      rep.news.forEach(function (l) { bullet(l, CSS.muted); });
      if (m.review) {
        this.btn(card.x + card.w - 200, card.bottom - bh, 200, bh, "Close", function () { self.modal = null; }, { fill: C.lapis });
      } else if (s.over) {
        this.btn(card.x + card.w - 300, card.bottom - bh, 300, bh, "The Historical Reckoning  ▶", function () { self.modal = { kind: "end", page: 1 }; }, { fill: C.ember, stroke: C.gold });
      } else {
        this.btn(card.x + card.w - 260, card.bottom - bh, 260, bh, "The next generation  ▶", function () { m.step = "news"; }, { fill: C.lapis, stroke: C.gold });
      }
    }

    // The end: the Reckoning, then lists that page themselves so nothing runs into the buttons.
    drawEnd(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal;
      var rk = R.reckoning(s);
      var bh = P ? 60 : 50;
      var limit = card.bottom - bh - 14;
      var names = function (ids) { return ids.length ? R.cap(ids.map(function (id) { return R.WORK[id].short; }).join(", ")) : "None"; };
      m.hist = m.hist || [];
      var go = function (page, from) { m.hist.push({ page: m.page, from: m.from || 0 }); m.page = page; m.from = from || 0; };
      var back = function () { var h = m.hist.pop(); m.page = h.page; m.from = h.from; };
      var y;
      if (m.page === 1) {
        y = this.cardHeading(card, "The Historical Reckoning", rk.title + " · " + rk.saved + " of " + R.shelfIds(s).length + " works reach the future");
        // the two tracks
        var tw = (card.w - 16) / 2, th = P ? 104 : 78;
        [["HISTORICAL SURVIVAL", rk.core, rk.coreMax, "the works history kept", C.lapis],
         ["RARE-WORK CHALLENGE", rk.rare, rk.rareMax, "the works history lost", C.good]].forEach(function (t, i) {
          var x = card.x + i * (tw + 16);
          self.box(x, y, tw, th, t[4]);
          self.T(x + 12, y + 8, t[0], F.small - 4, CSS.light, { bold: true, wrap: tw - 24 });
          self.T(x + 12, y + th - 8, t[1] + " of " + t[2], F.big + 2, CSS.goldLight, { bold: true, display: true, origin: [0, 1] });
          self.T(x + tw - 12, y + th - 10, t[3], F.small - 5, CSS.light, { origin: [1, 1], align: "right", wrap: tw / 2 });
        });
        y += th + (P ? 16 : 12);
        var sec = function (title, body, color, note) {
          var tt = self.T(card.x, y, title, F.small - 1, color, { bold: true, wrap: card.w });
          y += tt.height + 2;
          var t = self.T(card.x, y, body, F.small - 1, CSS.ink, { wrap: card.w });
          y += t.height + 2;
          if (note) { var n = self.T(card.x, y, note, F.small - 4, CSS.muted, { wrap: card.w }); y += n.height; }
          y += P ? 12 : 8;
        };
        sec("Kept by you, and by history", names(rk.both), CSS.lapis, null);
        sec("Kept by you, but lost in real history", names(rk.youOnly), CSS.good,
          rk.youOnly.length ? "In real life these were lost. In your game, they made it." : "Rare books with few readers needed you most.");
        sec("Vanished on your watch", names(rk.vanished), CSS.brittle,
          rk.vanished.length ? "Most ancient books were lost this way: not in one fire, but because nobody copied them in time." : "Nothing was lost. Real history was not so kind.");
        var note = rk.asHistory ? "Your results match real history exactly." : "Remember, this is a what-if: in real life, which books survived depended on thousands of readers and copyists over many centuries.";
        this.T(card.x, y, note, F.small - 4, rk.asHistory ? CSS.ember : CSS.muted, { bold: rk.asHistory, wrap: card.w });
        this.btn(card.x + card.w - 280, card.bottom - bh, 280, bh, "How do we know?  ▶", function () { go(2); }, { fill: C.lapis });
        return;
      }
      if (m.page === 4) {
        y = this.cardHeading(card, "Myth or history?", "Four stories people tell about the Library");
        var msz = P ? F.small - 2 : F.small - 3;
        R.MYTHS.forEach(function (my) {
          var a = self.T(card.x, y, "Myth: " + my[0], msz, CSS.ember, { bold: true, wrap: card.w });
          y += a.height + 2;
          var b = self.T(card.x, y, "History: " + my[1], msz, CSS.ink, { wrap: card.w });
          y += b.height + (P ? 14 : 9);
        });
        var summary = s.name + "'s scriptorium kept " + rk.core + " of " + rk.coreMax + " lasting works and saved " + rk.rare + " of " + rk.rareMax + " rare ones past AD 391";
        var bw1 = P ? (card.w - 12) / 2 : 200;
        this.btn(card.x, card.bottom - bh, bw1, bh, "Play again", function () {
          self.scene.restart({ game: self.gameEntry });
        }, { fill: C.ember });
        var bw = P ? (card.w - 12) / 2 : 260;
        this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Back to the journeys", function () {
          GHG.finish(self, { won: rk.won, summary: summary });
        }, { fill: C.lapis });
        return;
      }
      // pages 2 and 3: how historians know, for the lost works and then the kept ones
      var lostPage = m.page === 2;
      var list = R.WORKS.filter(function (w) { return lostPage ? !w.survived : w.survived; });
      y = this.cardHeading(card, lostPage ? "The works history lost" : "The works history kept",
        lostPage ? "What happened to them, and how historians know they existed" : "How they reached us");
      var sz = P ? F.small - 2 : F.small - 4;
      var i = m.from || 0;
      for (; i < list.length; i++) {
        var w = list[i], kept = s.works[w.id].copies > 0;
        var first = this.objs.length;
        var t1 = this.T(card.x + 24, y, w.name + (kept ? " (you kept it)" : " (lost on your watch)"), sz, kept ? CSS.good : CSS.brittle, { bold: true, wrap: card.w - 24 });
        var mk = this.T(card.x, y, kept ? "✓" : "✗", sz + 1, kept ? CSS.good : CSS.brittle, { bold: true });
        var yy = y + t1.height + 2;
        var t2 = lostPage ? this.T(card.x + 24, yy, w.fate, sz, CSS.ink, { wrap: card.w - 24 }) : null;
        if (t2) yy += t2.height + 2;
        var t3 = this.T(card.x + 24, yy, "How we know: " + w.known, sz, CSS.muted, { wrap: card.w - 24 });
        yy += t3.height;
        if (yy > limit && i > (m.from || 0)) {
          // doesn't fit: take it off this page
          this.objs.splice(first).forEach(function (o) { o.destroy(); });
          break;
        }
        y = yy + (P ? 12 : 8);
      }
      var more = i < list.length;
      this.btn(card.x, card.bottom - bh, 130, bh, "◀ Back", back, { fill: C.papyrusDark, color: CSS.ink, stroke: C.rule });
      var label = more ? "More  ▶" : lostPage ? "The works history kept  ▶" : "Myth or history?  ▶";
      var bw2 = P ? card.w - 142 : 320;
      this.btn(card.x + card.w - bw2, card.bottom - bh, bw2, bh, label, function () {
        if (more) go(m.page, i); else go(m.page + 1);
      }, { fill: C.lapis });
    }
  }

  ScrollsAndAshes.rules = Rules; // for tests and curious players in the console
  GHG.registerScene(SLUG, ScrollsAndAshes);
})();
