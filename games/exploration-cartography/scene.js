/*
  Padrão & Portolan: Age of Exploration Cartography
  (games/exploration-cartography/scene.js)

  You are a royal cosmographer. Each expedition cycle you pick a target on the master chart,
  outfit a small fleet, and send it out. When the ships come home, their pilots' logbooks
  (rutters) are copied onto the master chart, mistakes and all. Latitude can be measured
  from the sun and stars. Longitude cannot: it is a guess (dead reckoning) that drifts a
  little every day, and every mistake on the chart misleads the next fleet.
  Time only moves when you press "Weigh Anchor & Log Course".

  Three campaigns:
    portugal  Sagres to the Cape, 1434 to 1488 (down the coast of Africa)
    castile   The Western Gamble, 1492 to 1503 (Columbus and the Caribbean)
    strait    The Strait & the Spice Islands, 1519 to 1522 (Magellan and Elcano). Here the
              fleet does not go home between voyages: it moves on from anchorage to anchorage.

  This file has two halves:
    1. The rules (plain JavaScript, no Phaser). They also run in Node for balance tests:
       require("./scene.js") returns them.
    2. The Phaser scene, registered with the hub as "exploration-cartography".
  Coastlines come from map-data.js (built by tools/portolan-maps/build_maps.py).

  No saving: every game starts fresh (project rule).
*/
(function () {
  "use strict";
  var SLUG = "exploration-cartography";
  var BASE = (typeof document !== "undefined" && document.currentScript && document.currentScript.src)
    ? document.currentScript.src.replace(/[^\/?#]*([?#].*)?$/, "")
    : "../../games/" + SLUG + "/";

  // =====================================================================
  // 1. RULES
  // =====================================================================

  // Every number a designer might want to tune lives here.
  var RULES = {
    maxAhead: 3,             // a voyage may chart up to this many new landmarks in a row
    coastSpeed: { caravel: 58, nao: 48 },    // sea miles a day along an unknown coast (anchoring at night)
    oceanSpeed: { caravel: 95, nao: 105 },   // sea miles a day on the open sea
    coastWiggle: 1.25,       // a coast is longer than the straight line between two capes
    headwind: 1.5,           // A: coming home up the African coast against wind and current
    lonCoast: 0.08,          // longitude drift, degrees per square root of a day, along a coast
    lonOcean: 0.26,          // ... on the open sea
    marteloio: 0.7,          // the traverse table cuts drift by 30%
    latBase: 1.0, latQuadrant: 0.55, latAstrolabe: 0.4, latBoth: 0.33,
    latNoPoleStar: 2.4,      // south of about 3°N without sun tables, latitude gets this much worse
    latRough: 1.6, latRoughStaff: 1.15, staff: 0.9,
    sound: 1.5, doubtful: 3.5, // chart error (degrees) for each grade
    credit: { sound: 1, doubtful: 0.5, "false": 0.15 },
    scurvyDays: 45,          // days without fresh food before scurvy starts
    scurvyPerWeek: 7,        // crew health lost per week after that
    starvePerWeek: 12,
    wormPerWeek: 2.2,        // hull lost per week in warm seas (shipworm)
    careen: 35, shoreStores: 3,
    cards: 4,                // most event cards one voyage can show (story cards don't count)
    cap: { caravel: 10, nao: 24 },           // weeks of stores a ship can hold
    outfit: { caravel: 20, nao: 35 },        // cost to send a ship out once
    storeCost: { caravel: 1.5, nao: 2 },       // cost per week of stores, per ship
    buy: { caravel: 70, nao: 110 },          // cost of a new hull at the shipyard
    timberCost: 8, goodsCost: 20, maxHulls: 5,
    grant: 50, grantPerFavor: 0.6, favorDrift: -2,
    reward: { sound: 40, doubtful: 20, "false": 8 },
    favorFor: { sound: 5, doubtful: 3, "false": 1 },
    favorNothing: -10, favorShipLost: -7, favorAllLost: -14
  };

  // Navigation instruments. "from" is the year it can be bought; "favor" the court favor needed.
  var INSTRUMENTS = [
    { id: "marteloio", short: "Longitude drifts 30% less", name: "Toleta de marteloio", cost: 30, favor: 0, from: 1436,
      what: "A Venetian traverse table. When the wind forces a zigzag, it tells the pilot how far the ship really went. Longitude drift −30%.",
      fact: "The toleta de marteloio is a table of numbers for working out zigzag courses. The oldest copy we have is in an atlas drawn in Venice by Andrea Bianco in 1436." },
    { id: "quadrant", short: "Latitude from the Pole Star: error halves", name: "Mariner's quadrant", cost: 40, favor: 40, from: 1455,
      what: "A quarter circle with a plumb line. Sight the Pole Star along its edge to read your latitude. Latitude error halves.",
      fact: "Around 1460 the Portuguese captain Diogo Gomes wrote that he measured the height of the Pole Star with a quadrant: one of the first known uses of one at sea." },
    { id: "astrolabe", short: "Latitude from the noon sun: the sharpest", name: "Mariner's astrolabe", cost: 60, favor: 50, from: 1481,
      what: "A heavy brass ring for measuring the noon sun's height, even on a rolling deck. The sharpest latitude of all.",
      fact: "The mariner's astrolabe was a simple, heavy open wheel of brass. Being heavy helped: it hung steady while the ship rolled, and the wind blew through its open spokes." },
    { id: "regimento", short: "Latitude even south of the equator", name: "Regimento: sun tables", cost: 45, favor: 45, from: 1478,
      what: "Tables of where the sun stands each day of the year. South of the equator, where the Pole Star is gone, they let you find latitude from the noon sun.",
      fact: "In 1485 King João II sent the astronomer José Vizinho to Guinea to test finding latitude by the noon sun. Tables by Abraham Zacuto, printed in 1496, became the sailors' standard." },
    { id: "crossstaff", short: "Quick sights, even in rough seas", name: "Cross-staff", cost: 40, favor: 40, from: 1500,
      what: "A long staff with a sliding crosspiece. Quick sun and star sights even in rough seas. Latitude error is smaller, and storms spoil it less.",
      fact: "Sailors held the cross-staff to one eye and slid the crosspiece until one end touched the horizon and the other the sun. It came into use at sea in the early 1500s." }
  ];
  var INST = {};
  INSTRUMENTS.forEach(function (i) { INST[i.id] = i; });

  var HULL = {
    caravel: { name: "Lateen caravel", short: "Caravel",
      what: "Fast and nimble. Sails close to the wind and into shallow water: good for surveying a coast. Small hold: about 10 weeks of stores." },
    nao: { name: "Square-rigged nao", short: "Nao",
      what: "Big hold for water casks, biscuit and timber: about 24 weeks of stores. Slower along a coast and harder to claw off a reef." }
  };

  // ---------------------------------------------------------------------
  // The three campaigns. Landmarks: lon/lat are the true position. prev is the landmark you
  // must sail from (home if none). w is how much it counts toward the chart.
  // ocean: the hop from prev can be sailed offshore. oceanOnly: it can only be reached by sea.
  // hostile: chance a shore party meets trouble nearby. post: a friendly harbor once charted.
  // ---------------------------------------------------------------------
  var THEATERS = {};

  THEATERS.portugal = {
    id: "portugal", crown: "Crown of Portugal", short: "Portugal", title: "Sagres to the Cape",
    dates: "1434–1488", coin: "cruzados", coinShort: "cr", rival: "Castile",
    pitch: "Round Cape Bojador, chart the great bulge of West Africa, learn the Volta do Mar and reach the southern tip of Africa.",
    who: "Cosmographer to Prince Henry and the kings of Portugal",
    home: { id: "home", name: "Lagos", lon: -8.67, lat: 37.1 },
    years: [1434, 1438, 1441, 1444, 1448, 1455, 1460, 1468, 1471, 1475, 1482, 1486],
    goal: 80, rivalBase: 4, rivalPerMonth: 1.0,
    start: { treasury: 190, favor: 55, caravel: 2, nao: 0, inst: [] },
    courtWord: "Royal Council", favorWord: "Court favor", treasuryWord: "Treasury",
    views: [
      { id: "north", name: "Guinea coast", cx: -12, cy: 20, latSpan: 34 },
      { id: "south", name: "Southern Africa", cx: 6, cy: -14, latSpan: 50 },
      { id: "all", name: "All of West Africa", cx: -4, cy: 3, latSpan: 80 }
    ],
    ghosts: [
      { label: "Ptolemy's Africa", pts: [[-13, 27], [-17, 18], [-15, 8], [-5, 3], [6, 2], [10, -6], [8, -16]] },
      { label: "Ptolemy's 'Unknown Land' closes the Indian Ocean", pts: [[8, -16], [20, -18], [34, -17], [48, -15]] }
    ],
    landmarks: [
      { id: "bojador", name: "Cape Bojador", lon: -14.5, lat: 26.13, w: 2, kind: "cape", run: "africa", year: 1434, who: "Gil Eanes", hostile: 0.05,
        fact: "For years sailors said that past Cape Bojador the sea boiled and no ship could come back. About 15 voyages turned around. In 1434 Gil Eanes swung wide out to sea, around the cape's shoals, and found calm water beyond. He brought home wild plants called 'Saint Mary's roses' to prove he had landed." },
      { id: "capeblanc", name: "Cape Blanc", prev: "bojador", lon: -17.05, lat: 20.77, w: 1, kind: "cape", run: "africa", ocean: true, year: 1441, who: "Nuno Tristão", hostile: 0.15,
        fact: "Cabo Branco means 'White Cape,' for its pale sand cliffs. Nuno Tristão reached it in 1441. Around the same years, Portuguese crews began seizing African captives on this coast: the start of a slave trade that grew into one of history's great crimes." },
      { id: "arguin", name: "Arguin Island", prev: "capeblanc", lon: -16.45, lat: 20.6, w: 1, kind: "port", run: "africa", year: 1443, who: "Nuno Tristão", hostile: 0.1, post: true, trade: 2,
        fact: "Arguin Island, in a shallow bay south of Cape Blanc, became Portugal's first trading post in Africa, around 1448. Caravans from across the Sahara brought gold and gum arabic there, to swap for cloth, horses and wheat." },
      { id: "senegal", name: "Senegal River", ref: "the Senegal River", prev: "arguin", lon: -16.5, lat: 15.9, w: 1, kind: "river", run: "africa", ocean: true, year: 1445, who: "Portuguese captains", hostile: 0.3, trade: 1.5,
        fact: "Where the Senegal River meets the sea, the Sahara ends and green country begins. Sailors were amazed at the sudden change: trees, cattle and the villages of the Wolof kingdoms." },
      { id: "capeverde", name: "Cape Verde", prev: "senegal", lon: -17.53, lat: 14.72, w: 2, kind: "cape", run: "africa", year: 1444, who: "Dinis Dias", hostile: 0.25,
        fact: "Dinis Dias named Cabo Verde, the 'Green Cape,' in 1444, for its palm trees. It is the westernmost point of mainland Africa. Today the city of Dakar, in Senegal, stands there." },
      { id: "cvislands", name: "Cape Verde Islands", ref: "the Cape Verde Islands", prev: "capeverde", lon: -23.6, lat: 15.0, w: 1, kind: "isle", isle: true, oceanOnly: true, year: 1456, who: "Alvise Cadamosto, Diogo Gomes", hostile: 0, post: true,
        fact: "The Cape Verde Islands lie about 500 km out to sea. Nobody lived on them when Portuguese and Italian captains found them, between about 1456 and 1460. Later fleets stopped there for water before long voyages south." },
      { id: "sierraleone", name: "Sierra Leone", prev: "capeverde", lon: -13.23, lat: 8.48, w: 1, kind: "cape", run: "africa", ocean: true, year: 1462, who: "Pedro de Sintra", hostile: 0.2,
        fact: "Pedro de Sintra named the mountains here Serra Leoa, 'Lion Mountains,' around 1462. One story says the thunder rolling around the hills sounded like roaring lions." },
      { id: "elmina", name: "Mina (Elmina)", prev: "sierraleone", lon: -1.35, lat: 5.08, w: 2, kind: "port", run: "africa", ocean: true, year: 1471, who: "João de Santarém, Pêro Escobar", hostile: 0.1, post: true, trade: 3,
        fact: "On the coast of modern Ghana, Portuguese captains found people trading gold dust from inland mines. In 1482 Portugal built the fort of São Jorge da Mina here, from stones cut in Portugal and carried out by ship." },
      { id: "lopez", name: "Cape Lopez (the equator)", prev: "elmina", lon: 8.7, lat: -0.63, w: 1, kind: "cape", run: "africa", ocean: true, year: 1474, who: "Lopo Gonçalves", hostile: 0.15,
        fact: "Lopo Gonçalves was the first European known to sail across the equator, around 1474. South of it, the Pole Star that sailors had steered by for centuries sinks out of sight." },
      { id: "congo", name: "Congo River", ref: "the Congo River", prev: "lopez", lon: 12.3, lat: -6.0, w: 2, kind: "river", run: "africa", year: 1482, who: "Diogo Cão", hostile: 0.1,
        fact: "Diogo Cão found a river so huge it pushed fresh water far out to sea: the Congo. He set up a padrão there, a stone pillar topped with a cross, and met envoys of the powerful Kingdom of Kongo." },
      { id: "stamaria", name: "Cape Santa Maria", prev: "congo", lon: 12.55, lat: -13.4, w: 1, kind: "cape", run: "africa", ocean: true, year: 1482, who: "Diogo Cão", hostile: 0.1,
        fact: "Diogo Cão's ships carried stone padrões to mark how far Portugal had reached. One stood on Cape Santa Maria, in modern Angola. Pieces of his pillars survive in museums today." },
      { id: "capecross", name: "Cape Cross", prev: "stamaria", lon: 13.95, lat: -21.77, w: 1, kind: "cape", run: "africa", ocean: true, year: 1486, who: "Diogo Cão", hostile: 0,
        fact: "Cape Cross is on the Skeleton Coast of modern Namibia, a desert shore of fog and shipwrecks. Diogo Cão's padrão stood there for 400 years, until it was taken to Germany in 1893. A copy stands in its place." },
      { id: "goodhope", name: "Cape of Good Hope", prev: "capecross", lon: 18.47, lat: -34.36, w: 3, kind: "cape", run: "africa", ocean: true, year: 1488, who: "Bartolomeu Dias", hostile: 0.1,
        fact: "Storms pushed Bartolomeu Dias far south, out of sight of land. When he turned north again he found the coast running east: he had rounded Africa without seeing its tip! He saw the great cape only on the way home, in 1488. King João II named it the Cape of Good Hope." }
    ],
    facts: [
      "Prince Henry 'the Navigator' hardly ever went to sea himself. He paid for voyages and lived at Sagres and Lagos, on Portugal's southern tip. The famous 'School of Sagres' is a later legend: there was no navigation school there.",
      "Portolan charts were drawn on a whole sheepskin (vellum). The neck of the skin often shows at one edge of the chart.",
      "The lines that criss-cross a portolan chart are rhumb lines: they spread out from compass roses so a pilot could lay a ruler from port to port and read off the compass heading.",
      "A sandglass on deck ran for half an hour. A ship's boy turned it and rang the bell. Counting turns of the glass was how a pilot kept track of time at sea.",
      "Without a log line (not invented until the 1570s), a pilot judged the ship's speed by eye: watching foam and bits of weed slide past the hull.",
      "Portugal's kings kept their charts secret. Pilots swore oaths, and selling a chart to a foreigner could be punished by death.",
      "Ptolemy's Geography, written around AD 150, was translated into Latin around 1406. Its maps showed the Indian Ocean as a closed lake, with Africa joined to Asia by an unknown southern land.",
      "Caravels carried no fresh fruit, because nobody yet knew what caused scurvy. Fresh food from shore stops helped, though no one knew why. In the 1700s doctors showed that citrus fruit prevents scurvy, but vitamin C itself was not discovered until the 1930s.",
      "Early in the 1400s Portuguese explorers sailed small open-decked barcas. The caravel, with its triangular lateen sails, became their favorite ship in the 1440s."
    ]
  };

  THEATERS.castile = {
    id: "castile", crown: "Crown of Castile", short: "Spain", title: "The Western Gamble",
    dates: "1492–1503", coin: "ducats", coinShort: "du", rival: "Portugal",
    pitch: "Test a western crossing on the trade winds. Chart the Caribbean islands and the mainland of South and Central America.",
    who: "Cosmographer to Queen Isabella and King Ferdinand",
    home: { id: "home", name: "Palos", lon: -6.95, lat: 37.22 },
    years: [1492, 1493, 1494, 1495, 1496, 1497, 1498, 1499, 1500, 1501, 1502, 1503],
    goal: 80, rivalBase: 3.6, rivalPerMonth: 1.5,
    start: { treasury: 210, favor: 50, caravel: 2, nao: 1, inst: [] },
    courtWord: "Royal Council", favorWord: "Court favor", treasuryWord: "Treasury",
    views: [
      { id: "ocean", name: "The Ocean Sea", cx: -50, cy: 21, latSpan: 44 },
      { id: "indies", name: "The Indies", cx: -71.5, cy: 16.2, latSpan: 20 }
    ],
    ghosts: [
      { label: "Cipangu (Japan), where Columbus expected it", pts: [[-66, 31], [-58, 33], [-54, 28], [-57, 22], [-64, 22], [-67, 26], [-66, 31]] },
      { label: "Coast of Cathay (China)", pts: [[-80, 41], [-84, 34], [-88, 27], [-86, 20], [-89, 12]] },
      { label: "Antillia, a legendary island", pts: [[-38, 33], [-35, 34], [-34, 31], [-37, 30], [-38, 33]] }
    ],
    landmarks: [
      { id: "canaries", name: "Canary Islands", lon: -17.2, lat: 28.1, known: true, w: 0, kind: "isle", post: true, oceanOnly: true },
      { id: "guanahani", name: "Guanahani (San Salvador)", prev: "canaries", lon: -74.5, lat: 24.05, w: 3, kind: "isle", isle: true, oceanOnly: true, year: 1492, who: "Christopher Columbus", hostile: 0.05,
        fact: "At 2 a.m. on 12 October 1492, Rodrigo de Triana, lookout on the Pinta, shouted 'Tierra! Tierra!' The island was Guanahani, home of the Lucayan Taíno. Columbus renamed it San Salvador, and wrote in his log that its people 'would make good servants': a sign of the cruelty to come." },
      { id: "cuba", name: "Cuba", prev: "guanahani", lon: -76.0, lat: 21.1, w: 2, kind: "isle", isle: true, year: 1492, who: "Christopher Columbus", hostile: 0.1,
        fact: "Columbus was sure Cuba was part of Asia. He sent two men inland, one of them Luis de Torres, who spoke Hebrew and Arabic, to find the Great Khan of China. They found Taíno villages instead, and people smoking rolled tobacco leaves." },
      { id: "hispaniola", name: "Hispaniola", prev: "cuba", lon: -72.2, lat: 19.75, w: 2, kind: "isle", isle: true, year: 1492, who: "Christopher Columbus", hostile: 0.15, post: true,
        fact: "Late on Christmas Eve 1492 the Santa María ran onto a reef off Hispaniola while a ship's boy held the tiller. With help from the Taíno chief Guacanagarí, the crew saved the ship's cargo and built a small fort, La Navidad, from her timbers." },
      { id: "dominica", name: "Dominica", prev: "canaries", lon: -61.35, lat: 15.42, w: 2, kind: "isle", isle: true, oceanOnly: true, year: 1493, who: "Christopher Columbus", hostile: 0.3,
        fact: "On his second voyage in 1493, with 17 ships, Columbus took a more southerly route and crossed from the Canaries in just 21 days. He sighted this island on a Sunday, so he named it Dominica, from the Latin for 'the Lord's day.'" },
      { id: "puertorico", name: "Puerto Rico", prev: "dominica", lon: -66.5, lat: 18.2, w: 1, kind: "isle", isle: true, year: 1493, who: "Christopher Columbus", hostile: 0.15,
        fact: "Columbus reached this island, called Borikén by its Taíno people, on 19 November 1493 and named it San Juan Bautista. 'Puerto Rico,' rich port, was at first only the name of its harbor town." },
      { id: "jamaica", name: "Jamaica", prev: "cuba", lon: -77.3, lat: 18.1, w: 1, kind: "isle", isle: true, year: 1494, who: "Christopher Columbus", hostile: 0.2,
        fact: "Columbus reached Jamaica, Xaymaca to the Taíno, in May 1494. On his fourth voyage, his ships eaten through by shipworm, he was stranded here for a whole year, from 1503 to 1504." },
      { id: "trinidad", name: "Trinidad", prev: "canaries", lon: -61.3, lat: 10.45, w: 2, kind: "isle", isle: true, oceanOnly: true, year: 1498, who: "Christopher Columbus", hostile: 0.15,
        fact: "On his third voyage Columbus sailed far south and lay becalmed for eight days of terrible heat near the equator. On 31 July 1498 a sailor saw three hills on the horizon, so Columbus named the island Trinidad, for the Holy Trinity." },
      { id: "paria", name: "Gulf of Paria (Tierra Firme)", ref: "the Gulf of Paria", prev: "trinidad", lon: -62.3, lat: 10.62, w: 3, kind: "river", run: "paria", year: 1498, who: "Christopher Columbus", hostile: 0.15,
        fact: "In the Gulf of Paria the sea was fresh enough to drink, pushed out by the mighty Orinoco River. Columbus reasoned that only a huge land could feed such a river, and wrote that it might be 'another world.' He had reached the mainland of South America." },
      { id: "margarita", name: "Margarita", prev: "paria", lon: -64.0, lat: 11.0, w: 1, kind: "isle", isle: true, year: 1498, who: "Christopher Columbus", hostile: 0.1,
        fact: "Columbus named Margarita, from the Latin word for 'pearl,' after seeing people wearing strings of pearls. Within a few years Spanish pearl hunters were forcing local divers to work the oyster beds here." },
      { id: "gracias", name: "Cape Gracias a Dios", prev: "jamaica", lon: -83.15, lat: 15.0, w: 2, kind: "cape", run: "isthmus", oceanOnly: true, year: 1502, who: "Christopher Columbus", hostile: 0.2,
        fact: "On his fourth voyage in 1502, Columbus fought storms for weeks along the coast of Honduras. When at last the coast turned south and the wind eased, he named the point Cabo Gracias a Dios: 'Thanks be to God.'" },
      { id: "portobelo", name: "Portobelo (Panama)", prev: "gracias", lon: -79.65, lat: 9.55, w: 2, kind: "port", run: "isthmus", year: 1502, who: "Christopher Columbus", hostile: 0.3,
        fact: "Columbus named this harbor Portobelo, 'beautiful port,' in November 1502. He searched this coast for a strait to the Indian Ocean, never knowing that the Pacific lay only about 60 km away, across the narrow Isthmus of Panama." }
    ],
    facts: [
      "Columbus thought the world was much smaller than it is. He worked out that Japan was about 2,400 nautical miles west of the Canaries. The real distance is about 10,600: the Americas were in the way.",
      "Columbus kept two logs on his first voyage: a true one, and one with shorter distances to keep the crew from fearing how far from home they were. Historians later found the 'false' log was closer to the truth!",
      "Columbus measured latitude with a quadrant, but badly: he once wrote that the north coast of Cuba was at 42° north, about as far north as Boston. It is really near 21°.",
      "On 7 June 1494 Spain and Portugal signed the Treaty of Tordesillas, splitting the unknown world along a line 370 leagues west of the Cape Verde Islands. Nobody could measure longitude, so nobody knew exactly where the line ran.",
      "Juan de la Cosa sailed with Columbus. His world map of 1500 is the oldest surviving map to show the Americas.",
      "Columbus tried to find his longitude from eclipses of the moon, in 1494 and 1504, by comparing the time he saw them with the time predicted for Spain. Both times his answer was badly wrong.",
      "The Taíno slept in hanging beds of woven cotton called hamacas. Spanish sailors copied them, and hammocks were soon used on ships all over the world.",
      "Within 50 years of 1492, most of the Taíno people of the Caribbean had died, from forced labor, violence and diseases such as smallpox that Europeans brought.",
      "Martin Behaim's globe, made in Nuremberg in 1492, is the oldest globe that survives. It shows open ocean between Europe and Asia: no Americas at all."
    ]
  };

  THEATERS.strait = {
    id: "strait", crown: "Crown of Castile", short: "Magellan", title: "The Strait & the Spice Islands",
    dates: "1519–1522", coin: "trade goods", coinShort: "goods", rival: "Portugal",
    pitch: "Sail with Magellan's five ships. Find a strait through South America, cross the Pacific, reach the Spice Islands and bring the logbook home.",
    who: "Pilot and cosmographer of the Armada de Molucca",
    fleet: true, shift: true,
    home: { id: "home0", name: "Sanlúcar", lon: -6.35, lat: 36.78 },
    start: { treasury: 120, favor: 70, ships: [["nao", "Trinidad"], ["nao", "San Antonio"], ["nao", "Concepción"], ["nao", "Victoria"], ["caravel", "Santiago"]],
      inst: ["marteloio", "quadrant", "astrolabe", "regimento"], stores: 21 },
    startDate: Date.UTC(1519, 8, 20),
    goal: 65, rivalBase: 4.5, rivalPerMonth: 1.6, maxCycles: 14,
    courtWord: "Captains' council", favorWord: "Crew loyalty", treasuryWord: "Trade goods",
    views: [
      { id: "atlantic", name: "Atlantic coast", cx: -56, cy: -34, latSpan: 48 },
      { id: "pacific", name: "The Pacific", cx: -148, cy: -14, latSpan: 96 },
      { id: "spice", name: "The Spice Islands", cx: -232, cy: 6.5, latSpan: 24 }
    ],
    ghosts: [
      { label: "Asia, as Schöner's globe placed it", pts: [[-140, 30], [-148, 18], [-150, 5], [-146, -5]] },
      { label: "Terra Australis, the imagined southern continent", pts: [[-70, -55], [-95, -50], [-125, -46], [-160, -44], [-200, -42]] }
    ],
    landmarks: [
      { id: "canaries", name: "Tenerife", lon: -16.5, lat: 28.3, known: true, w: 0, kind: "isle", post: true, oceanOnly: true },
      { id: "rio", name: "Bay of Rio de Janeiro", ref: "the Bay of Rio de Janeiro", prev: "canaries", lon: -43.2, lat: -22.9, w: 2, kind: "port", run: "patagonia", oceanOnly: true, year: 1519, who: "Fernão de Magalhães (Magellan)", hostile: 0.05, market: true, stay: 13,
        fact: "The fleet anchored in the bay of Rio de Janeiro on 13 December 1519. Antonio Pigafetta, who kept a diary of the whole voyage, wrote that the Tupi people traded six chickens for one playing card, a king of diamonds." },
      { id: "plata", name: "Río de la Plata", ref: "the Río de la Plata", prev: "rio", lon: -56.2, lat: -34.9, w: 1, kind: "river", run: "patagonia", ocean: true, year: 1520, who: "Magellan", hostile: 0.25, stay: 20, forage: 2,
        fact: "This muddy estuary is so wide that Magellan hoped it was the strait to the other ocean. He spent weeks exploring it before the water turned fresh: a river, not a strait. Here, in 1516, the explorer Juan Díaz de Solís had been killed." },
      { id: "sanjulian", name: "Port San Julián", prev: "plata", lon: -67.7, lat: -49.3, w: 2, kind: "port", run: "patagonia", ocean: true, year: 1520, who: "Magellan", hostile: 0.1, stay: 145, forage: 6,
        fact: "The fleet spent the southern winter of 1520 at Port San Julián. Pigafetta described the local people as giants, and Magellan called them 'Patagones.' The name Patagonia comes from that." },
      { id: "virgins", name: "Cape of the Virgins (strait mouth)", ref: "the Cape of the Virgins", prev: "sanjulian", lon: -68.35, lat: -52.33, w: 2, kind: "cape", run: "patagonia", year: 1520, who: "Magellan", hostile: 0, forage: 1,
        fact: "On 21 October 1520, the feast of Saint Ursula and her 11,000 virgins, the fleet found the mouth of the strait at last. At night the crews saw fires burning on the southern shore, so it was called Tierra del Fuego, 'land of fire.'" },
      { id: "deseado", name: "Cape Deseado (the Pacific)", prev: "virgins", lon: -74.6, lat: -52.7, w: 3, kind: "strait", run: "patagonia", year: 1520, who: "Magellan", hostile: 0, days: 38, forage: 2,
        fact: "After 38 days winding through the strait, the ships came out into a calm ocean on 28 November 1520. Magellan called it the Mar Pacífico, the 'peaceful sea,' and named the last cape Cabo Deseado, the 'longed-for cape.'" },
      { id: "sanpablo", name: "The Unfortunate Isles", ref: "the Unfortunate Isles", prev: "deseado", lon: -138.8, lat: -14.8, w: 1, kind: "isle", isle: true, oceanOnly: true, year: 1521, who: "Magellan", hostile: 0, nofood: true,
        fact: "After two months on the open Pacific, the fleet found a small island with no water and no food, and later another. Magellan called them the Unfortunate Isles. The first was probably Puka-Puka, in French Polynesia." },
      { id: "guam", name: "Guam", prev: "sanpablo", lon: 144.8, lat: 13.45, w: 3, kind: "isle", isle: true, oceanOnly: true, year: 1521, who: "Magellan", hostile: 0.3, market: true, stay: 3,
        fact: "Crossing the Pacific took 98 days. The starving crews ate crumbs of biscuit full of worms, leather from the rigging, sawdust and rats. At Guam, the Chamorro people paddled out in sailing canoes: the fastest boats the Europeans had ever seen." },
      { id: "homonhon", name: "Homonhon (Philippines)", prev: "guam", lon: 125.72, lat: 10.73, w: 1, kind: "isle", isle: true, oceanOnly: true, year: 1521, who: "Magellan", hostile: 0.05, market: true, stay: 10,
        fact: "The fleet rested on the small island of Homonhon, in the Philippines, in March 1521. Nearby, Magellan's servant Enrique, born in Southeast Asia, could understand the local language: proof that the ships had reached Asia by sailing west." },
      { id: "cebu", name: "Cebu", prev: "homonhon", lon: 123.9, lat: 10.3, w: 2, kind: "port", isle: true, year: 1521, who: "Magellan", hostile: 0.1, market: true, stay: 30,
        fact: "At Cebu, Rajah Humabon made an alliance with Magellan and was baptized. On nearby Mactan, the chief Lapulapu refused to obey. On 27 April 1521 Magellan attacked Mactan with about 50 men and was killed in the shallows. Lapulapu is a national hero in the Philippines today." },
      { id: "brunei", name: "Brunei (Borneo)", prev: "cebu", lon: 114.9, lat: 4.9, w: 1, kind: "port", isle: true, ocean: true, year: 1521, who: "the surviving captains", hostile: 0.1, market: true, stay: 30, days: 70,
        fact: "In July 1521 the survivors visited the rich city of Brunei, on the island of Borneo. Pigafetta rode to the sultan's palace on an elephant, and described a city of houses on stilts over the water." },
      { id: "tidore", name: "Tidore (Spice Islands)", prev: "brunei", lon: 127.4, lat: 0.68, w: 3, kind: "port", isle: true, ocean: true, year: 1521, who: "the surviving captains", hostile: 0, market: true, stay: 45, days: 60,
        fact: "On 8 November 1521, two ships reached Tidore in the Moluccas, the Spice Islands, where cloves grow. Portugal already traded on Ternate, the next island. A sack of cloves bought here was worth a fortune in Europe." },
      { id: "home", name: "Home to Spain", ref: "Spain", prev: "tidore", lon: -6.35, lat: 36.78, w: 0, kind: "home", final: true, oceanOnly: true, year: 1522, who: "Juan Sebastián Elcano",
        via: [[124, -9], [20, -36], [-23, 15]],
        fact: "Juan Sebastián Elcano took the Victoria home across the Indian Ocean and around Africa, avoiding Portuguese ports. On 6 September 1522 she reached Spain with 18 men, out of about 240 who had sailed three years before. She was the first ship to sail all the way around the world." }
    ],
    facts: [
      "Magellan was Portuguese. When King Manuel of Portugal would not back his plan, he went to Spain, and the young King Charles I paid for the voyage.",
      "The fleet carried 7 astrolabes, 21 quadrants, 35 compass needles and 18 sandglasses, as well as many charts made by the best Portuguese chartmakers in Seville.",
      "Magellan's plan rested on a mistake: he believed the Spice Islands were not far west of America, because the maps of his day made the Pacific far too small.",
      "When the Victoria reached the Cape Verde Islands in July 1522, the crew found that their careful log was one day behind the calendar ashore. Sailing west around the world had 'lost' them a day.",
      "Spain and Portugal argued for years about which side of the Tordesillas line the Spice Islands lay on. In 1529 Spain sold its claim to Portugal for 350,000 ducats.",
      "Pigafetta's diary is the main record of the voyage. He wrote down hundreds of words in the languages he heard, from Tupi to Malay.",
      "Of the five ships, only the Victoria came home around the world. The San Antonio deserted and sailed back to Spain, the Santiago was wrecked, the Concepción was burned and the Trinidad was captured by the Portuguese."
    ]
  };

  var THEATER_LIST = [THEATERS.portugal, THEATERS.castile, THEATERS.strait];
  THEATER_LIST.forEach(function (t) {
    t.byId = {};
    t.landmarks.forEach(function (l) { t.byId[l.id] = l; });
    t.byId[t.home.id] = t.home;
    t.totalW = t.landmarks.reduce(function (a, l) { return a + (l.w || 0); }, 0);
  });

  // ---------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function gauss(rng) { var u = 1 - rng(), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function plural(n, word, many) { return n + " " + (n === 1 ? word : (many || word + "s")); }
  // "a 75%" but "an 80%", "an 8%", "an 11%", "an 18%"
  function aPct(n) { var t = String(n); return (/^8/.test(t) || /^1[18]$/.test(t) ? "an " : "a ") + t + "%"; }
  // A landmark's name as it reads inside a sentence ("the Senegal River").
  function ref(l) { return l.ref || l.name; }
  function capFirst(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function nm(a, b) { // sea miles between two {lon,lat}
    var r = Math.PI / 180, la1 = a.lat * r, la2 = b.lat * r, dl = (b.lon - a.lon) * r;
    var c = Math.sin(la1) * Math.sin(la2) + Math.cos(la1) * Math.cos(la2) * Math.cos(dl);
    return 3440 * Math.acos(clamp(c, -1, 1));
  }
  function fmtDeg(d) {
    var a = Math.abs(d);
    return (a < 0.95 ? a.toFixed(1) : String(Math.round(a))) + "°";
  }
  function ew(d) { return Math.abs(d) < 0.05 ? "" : (d > 0 ? " east" : " west"); }
  function ns(d) { return Math.abs(d) < 0.05 ? "" : (d > 0 ? " north" : " south"); }
  // "2° west and 1° north of where it really is", leaving out any part too small to show.
  function offsetText(lon, lat) {
    var parts = [];
    if (Math.abs(lon) >= 0.05) parts.push(fmtDeg(lon) + ew(lon));
    if (Math.abs(lat) >= 0.05) parts.push(fmtDeg(lat) + ns(lat));
    return parts.length ? parts.join(" and ") + " of where it really is" : "almost exactly where it really is";
  }
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  // ---------------------------------------------------------------------
  // New game
  // ---------------------------------------------------------------------
  function newGame(theaterId, rng) {
    var th = THEATERS[theaterId];
    var s = {
      th: th, rng: rng || Math.random, cycle: 0, treasury: th.start.treasury, favor: th.start.favor, rival: 0,
      hulls: { caravel: th.start.caravel || 0, nao: th.start.nao || 0 },
      inst: {}, lm: {}, volta: false, plan: null, voyage: null, log: [], ledger: [], usedFacts: {},
      over: null, report: null, days: 0, lastTarget: null,
      stats: { voyages: 0, shipsLost: 0, rutters: 0, worst: 0, worstName: "", corrected: 0, correctedName: "", charted: 0 }
    };
    th.start.inst.forEach(function (id) { s.inst[id] = true; });
    th.landmarks.forEach(function (l) {
      s.lm[l.id] = l.known ? { status: "known", from: null, rel: 0, lat: 0 } : null;
    });
    if (th.fleet) {
      s.fleet = {
        ships: th.start.ships.map(function (x) { return { type: x[0], name: x[1] }; }),
        at: "home0", stores: th.start.stores, health: 100, hull: 100, timber: 2, fresh: 0
      };
    }
    s.plan = defaultPlan(s);
    return s;
  }

  function year(s) {
    var th = s.th;
    if (th.fleet) return new Date(th.startDate + s.days * 864e5).getUTCFullYear();
    return th.years[Math.min(s.cycle, th.years.length - 1)];
  }
  function dateLabel(s) {
    var th = s.th;
    if (th.fleet) { var d = new Date(th.startDate + s.days * 864e5); return MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear(); }
    return String(year(s));
  }
  function maxCycles(s) { return s.th.fleet ? s.th.maxCycles : s.th.years.length; }

  // ---------------------------------------------------------------------
  // The chart: errors and grades
  // ---------------------------------------------------------------------
  function L(s, id) { return s.th.byId[id]; }
  function charted(s, id) { if (!id || id === s.th.home.id) return true; var e = s.lm[id]; return !!e; }
  // A landmark's longitude error: its own error plus the error of the landmark it was measured from.
  function lonErr(s, id, depth) {
    var e = s.lm[id];
    if (!e || e.status === "known") return 0;
    if ((depth || 0) > 30) return e.rel;
    return e.rel + (e.from ? lonErr(s, e.from, (depth || 0) + 1) : 0);
  }
  function errMag(lon, lat) { return Math.sqrt(lon * lon + (1.4 * lat) * (1.4 * lat)); }
  function grade(s, id) {
    var e = s.lm[id];
    if (!e) return "unknown";
    if (e.status === "known") return "known";
    var m = errMag(lonErr(s, id), e.lat);
    return m <= RULES.sound ? "sound" : m <= RULES.doubtful ? "doubtful" : "false";
  }
  function reliability(s) {
    var th = s.th, got = 0;
    th.landmarks.forEach(function (l) {
      if (!l.w) return;
      var g = grade(s, l.id);
      if (RULES.credit[g]) got += l.w * RULES.credit[g];
    });
    return Math.round(100 * got / th.totalW);
  }
  // Where the chart shows a landmark (true position plus its errors).
  function chartPos(s, id) {
    var l = L(s, id), e = s.lm[id];
    if (!e || e.status === "known") return { lon: l.lon, lat: l.lat };
    return { lon: l.lon + lonErr(s, id), lat: l.lat + e.lat };
  }

  // ---------------------------------------------------------------------
  // Planning a voyage
  // ---------------------------------------------------------------------
  function startId(s) { return s.th.fleet ? s.fleet.at : s.th.home.id; }

  // Landmarks you could sail to this cycle: new ones (up to maxAhead past what is charted),
  // and charted ones that are not yet sound (a resurvey).
  function targets(s) {
    var th = s.th, out = [];
    if (th.fleet) {
      // In the fleet campaign you can only go forward along the route.
      var at = s.fleet.at === "home0" ? "canaries" : s.fleet.at;
      var nextOf = function (id) { return th.landmarks.filter(function (l) { return l.prev === id; })[0]; };
      var cur = nextOf(at), n = 0;
      while (cur && n < RULES.maxAhead) {
        out.push({ id: cur.id, kind: "new", steps: n + 1 });
        if (cur.final) break;
        cur = nextOf(cur.id); n++;
      }
      return out;
    }
    th.landmarks.forEach(function (l) {
      if (l.known) return;
      var e = s.lm[l.id];
      if (e) {
        if (grade(s, l.id) !== "sound" && charted(s, l.prev)) out.push({ id: l.id, kind: "resurvey", steps: 1 });
        return;
      }
      // how many uncharted landmarks lie between here and the charted world?
      var steps = 1, p = l.prev;
      while (p && !charted(s, p)) { steps++; p = L(s, p).prev; }
      if (steps <= RULES.maxAhead) out.push({ id: l.id, kind: "new", steps: steps });
    });
    // nearest first
    var self = s;
    // in history's order, then nearest first
    out.sort(function (a, b) { return ((a.kind === "new" ? 0 : 1) - (b.kind === "new" ? 0 : 1)) || (L(self, a.id).year - L(self, b.id).year) || (chainDays(self, a.id) - chainDays(self, b.id)); });
    return out;
  }
  function chainDays(s, id) { return route(s, id, "coast").reduce(function (a, g) { return a + g.days; }, 0); }

  // The list of landmarks from the start to id.
  function chain(s, id) {
    var th = s.th, out = [], cur = L(s, id), stop = startId(s);
    while (cur) {
      out.unshift(cur);
      if (!cur.prev || cur.prev === stop) break;
      if (th.fleet && cur.id === stop) break;
      cur = L(s, cur.prev);
    }
    if (th.fleet) out = out.filter(function (l) { return l.id !== stop; });
    return out;
  }

  function fleetTypes(s, plan) {
    if (s.th.fleet) return s.fleet.ships.map(function (x) { return x.type; });
    var t = [];
    for (var i = 0; i < plan.caravel; i++) t.push("caravel");
    for (var j = 0; j < plan.nao; j++) t.push("nao");
    return t;
  }
  function speed(types, ocean) {
    if (!types.length) types = ["caravel"];
    var tab = ocean ? RULES.oceanSpeed : RULES.coastSpeed;
    return Math.min.apply(null, types.map(function (t) { return tab[t]; }));
  }

  // The route as segments, each { from, to (landmark), ocean, days, pts }.
  function route(s, id, doctrine, types) {
    types = types || fleetTypes(s, s.plan || { caravel: 1, nao: 0 });
    var th = s.th, segs = [], prev = L(s, startId(s)) || th.home;
    if (th.fleet && s.fleet.at === "home0") prev = th.home;
    chain(s, id).forEach(function (l) {
      var ocean = !!l.oceanOnly || (doctrine === "ocean" && !!l.ocean);
      var pts = [{ lon: prev.lon, lat: prev.lat }];
      (l.via || []).forEach(function (v) { pts.push({ lon: v[0], lat: v[1] }); });
      pts.push({ lon: l.lon, lat: l.lat });
      var d = 0;
      for (var i = 1; i < pts.length; i++) d += nm(pts[i - 1], pts[i]);
      var days = ocean ? d / speed(types, true) : d * RULES.coastWiggle / speed(types, false);
      if (l.final) days = d / 50; // the long way home, with calms and storms
      if (l.days) days = l.days;
      segs.push({ from: prev.id, to: l.id, ocean: ocean, days: Math.max(3, Math.round(days)), pts: pts, warm: Math.abs(l.lat) < 25 || Math.abs(prev.lat) < 25 });
      prev = l;
    });
    return segs;
  }

  // How the fleet comes home (not in the fleet campaign).
  function homeRoute(s, fromPt, outDays, types) {
    var th = s.th, home = th.home, pts = [fromPt], days;
    if (th.id === "portugal") {
      if (s.volta && fromPt.lat < 24) {
        if (fromPt.lat < 2) pts.push({ lon: -22, lat: 2 });
        pts.push({ lon: -33, lat: 31 }, { lon: -22, lat: 37.6 });
        pts.push(home);
        var d = 0;
        for (var i = 1; i < pts.length; i++) d += nm(pts[i - 1], pts[i]);
        days = d / speed(types, true);
      } else {
        days = outDays * RULES.headwind;
        pts.push(home);
      }
    } else {
      // Castile: north to the westerlies near the Azores, then east to Spain.
      pts.push({ lon: -45, lat: 34 }, { lon: -28, lat: 38.5 }, home);
      var d2 = 0;
      for (var j = 1; j < pts.length; j++) d2 += nm(pts[j - 1], pts[j]);
      days = d2 / speed(types, true);
    }
    return { pts: pts, days: Math.max(4, Math.round(days)) };
  }

  function defaultPlan(s) {
    var t = targets(s)[0];
    var plan = { target: t ? t.id : null, doctrine: "coast", caravel: 0, nao: 0, stores: 8, timber: 1, goods: false };
    if (!s.th.fleet) {
      plan.caravel = Math.min(2, s.hulls.caravel);
      if (!plan.caravel && s.hulls.nao) plan.nao = 1;
    } else {
      plan.timber = 0;
      plan.stores = 0;
    }
    s.plan = plan;
    if (plan.target) plan.stores = Math.min(capacity(s, plan), storesNeeded(s, plan));
    return plan;
  }

  function capacity(s, plan) {
    var types = fleetTypes(s, plan);
    if (!types.length) return 0;
    // weeks of stores the fleet can hold: the average hold, minus room for timber
    var avg = types.reduce(function (a, t) { return a + RULES.cap[t]; }, 0) / types.length;
    return Math.max(2, Math.floor(avg - (s.th.fleet ? 0 : plan.timber)));
  }

  function estimate(s, plan) {
    plan = plan || s.plan;
    if (!plan.target) return null;
    var types = fleetTypes(s, plan);
    var segs = route(s, plan.target, plan.doctrine, types);
    var out = segs.reduce(function (a, g) { return a + g.days; }, 0);
    var last = segs.length ? L(s, segs[segs.length - 1].to) : s.th.home;
    var back = s.th.fleet ? 0 : homeRoute(s, { lon: last.lon, lat: last.lat }, out, types).days;
    var open = 0, maxOpen = 0, run = 0;
    segs.forEach(function (g) { if (g.ocean) { run += g.days; open += g.days; maxOpen = Math.max(maxOpen, run); } else run = 0; });
    if (!s.th.fleet && (s.th.id === "castile" || s.volta)) maxOpen = Math.max(maxOpen, back);
    return { segs: segs, out: out, back: back, total: out + back, open: open, maxOpen: maxOpen,
      weeks: Math.ceil((out + back) / 7) };
  }
  function storesNeeded(s, plan) {
    var e = estimate(s, plan);
    if (!e) return 0;
    // friendly harbors on the way fill the holds again, so only the longest stretch counts
    var run = 0, worst = 0;
    e.segs.forEach(function (g) {
      var l = L(s, g.from);
      if (!s.th.fleet && l && l.post && charted(s, l.id)) { worst = Math.max(worst, run); run = 0; }
      run += g.days;
    });
    worst = Math.max(worst, run + e.back);
    return Math.ceil(worst / 7) + 2; // two weeks spare for storms and calms
  }

  function planCost(s, plan) {
    plan = plan || s.plan;
    if (s.th.fleet) return 0;
    var c = 0;
    ["caravel", "nao"].forEach(function (t) {
      c += plan[t] * (RULES.outfit[t] + RULES.storeCost[t] * plan.stores);
    });
    c += plan.timber * RULES.timberCost + (plan.goods ? RULES.goodsCost : 0);
    return Math.round(c);
  }

  function whyNotLaunch(s) {
    var p = s.plan;
    if (s.over) return "The campaign is over.";
    if (!p.target) return "Pick a target on the master chart first.";
    if (!s.th.fleet) {
      if (p.caravel + p.nao < 1) return "Choose at least one ship in the Shipyard.";
      if (planCost(s) > s.treasury) return "This fleet costs " + planCost(s) + " " + s.th.coin + ", but the treasury has only " + s.treasury + ". Take fewer stores or ships.";
    }
    return null;
  }

  // Plan editing (each returns a reason string if not allowed).
  function setShips(s, type, d) {
    var p = s.plan, n = p[type] + d;
    if (n < 0) return null;
    if (n > s.hulls[type]) return s.hulls[type] ? "You only have " + plural(s.hulls[type], HULL[type].short.toLowerCase()) + ". Buy another hull below." : "You have no " + HULL[type].short.toLowerCase() + "s. Buy one below.";
    if (d > 0 && p.caravel + p.nao >= 3) return "Three ships is the most one cosmographer can manage on a voyage.";
    p[type] = n;
    p.stores = Math.min(p.stores, capacity(s, p));
    return null;
  }
  function setStores(s, d) {
    var p = s.plan, cap = capacity(s, p), n = p.stores + d;
    if (n < 1) return null;
    if (n > cap) return "The holds are full: these ships carry at most " + cap + " weeks of stores" + (p.timber ? " with " + plural(p.timber, "load") + " of timber" : "") + "." + (p.nao ? "" : " A nao holds much more.");
    p.stores = n;
    return null;
  }
  function setTimber(s, d) {
    var p = s.plan, n = p.timber + d;
    if (n < 0) return null;
    if (n > 2) return "Two loads of spare oak and pitch is all there is room for.";
    p.timber = n;
    p.stores = Math.min(p.stores, capacity(s, p));
    return null;
  }
  function instAvailable(s, i) { return year(s) >= i.from || s.th.fleet; }
  function whyNotInst(s, i) {
    if (s.inst[i.id]) return "Already aboard.";
    if (s.th.fleet) return "There is no instrument maker out here. The fleet sails with what it carries.";
    if (year(s) < i.from) return "Not yet in use at sea: it arrives around " + i.from + ".";
    if (s.favor < i.favor) return "The court releases this only to a cosmographer with at least " + i.favor + "% favor.";
    if (s.treasury < i.cost) return "It costs " + i.cost + " " + s.th.coin + ".";
    return null;
  }
  function buyInst(s, id) {
    var i = INST[id], why = whyNotInst(s, i);
    if (why) return why;
    s.treasury -= i.cost; s.inst[id] = true;
    addLedger(s, "instrument", i.name, i.fact);
    return null;
  }
  function whyNotHull(s, type) {
    if (s.th.fleet) return "There is no shipyard out here.";
    if (s.hulls.caravel + s.hulls.nao >= RULES.maxHulls) return "Your harbor has room for " + RULES.maxHulls + " ships.";
    if (s.treasury < RULES.buy[type]) return "A new " + HULL[type].short.toLowerCase() + " costs " + RULES.buy[type] + " " + s.th.coin + ".";
    return null;
  }
  function buyHull(s, type) {
    var why = whyNotHull(s, type);
    if (why) return why;
    s.treasury -= RULES.buy[type]; s.hulls[type]++;
    return null;
  }

  // Fleet campaign: buy stores with trade goods at a friendly anchorage, and careen.
  function fleetMarket(s) { var l = L(s, s.fleet.at); return !!(l && (l.market || l.post)); }
  function whyNotBuyStores(s) {
    var f = s.fleet, cap = capacity(s, s.plan);
    if (!fleetMarket(s)) return "Nobody here has food to trade. Make for an anchorage with a market.";
    if (f.stores >= cap) return "The holds are full (" + cap + " weeks).";
    if (s.treasury < 4) return "Out of trade goods.";
    return null;
  }
  function buyStores(s) {
    var why = whyNotBuyStores(s);
    if (why) return why;
    s.treasury -= 4; s.fleet.stores++;
    return null;
  }

  function whyNotCareen(s) {
    var l = L(s, s.fleet.at);
    if (s.fleet.at === "home0") return "The ships are fresh from the shipyard.";
    if (s.careened) return "The ships have already been careened here.";
    if (l && l.nofood) return "There is no safe beach here to haul the ships over.";
    if (s.fleet.hull >= 95) return "The hulls are sound.";
    return null;
  }
  function careen(s) {
    var why = whyNotCareen(s);
    if (why) return why;
    s.careened = true;
    s.fleet.hull = Math.min(100, s.fleet.hull + 30);
    s.days += 7;
    return null;
  }

  // ---------------------------------------------------------------------
  // Facts and the ledger (every fact is shown once)
  // ---------------------------------------------------------------------
  function addLedger(s, kind, title, text) {
    if (!text || s.usedFacts[text]) return false;
    s.usedFacts[text] = true;
    s.ledger.push({ kind: kind, title: title, text: text, when: dateLabel(s) });
    return true;
  }
  function nextFact(s) {
    var f = s.th.facts.filter(function (t) { return !s.usedFacts[t]; })[0];
    if (f) addLedger(s, "fact", "From the cosmographer's notes", f);
    return f || null;
  }

  // ---------------------------------------------------------------------
  // The voyage
  // ---------------------------------------------------------------------
  function latSd(s, lat, rough) {
    var I = s.inst, sd = RULES.latBase;
    if (I.quadrant && I.astrolabe) sd = RULES.latBoth;
    else if (I.astrolabe) sd = RULES.latAstrolabe;
    else if (I.quadrant) sd = RULES.latQuadrant;
    if (lat < 3 && !I.regimento) sd = Math.max(sd, RULES.latBase) * (lat < -2 ? RULES.latNoPoleStar : 1.15);
    if (I.crossstaff) sd *= RULES.staff;
    if (rough) sd *= I.crossstaff ? RULES.latRoughStaff : RULES.latRough;
    return sd;
  }
  function lonSd(s, ocean) { return (ocean ? RULES.lonOcean : RULES.lonCoast) * (s.inst.marteloio ? RULES.marteloio : 1); }

  function launch(s) {
    var why = whyNotLaunch(s);
    if (why) return why;
    var th = s.th, p = s.plan, types = fleetTypes(s, p);
    var ships;
    if (th.fleet) ships = s.fleet.ships.slice();
    else {
      var names = { caravel: th.id === "portugal" ? ["São Cristóvão", "São Pantaleão", "Santa Maria da Luz", "São Jorge", "Bérrio"] : ["Niña", "Pinta", "Santa Clara", "Gallega", "Vizcaína"],
        nao: th.id === "portugal" ? ["São Miguel", "São Gabriel", "Santo António"] : ["Santa María", "Capitana", "Santiago"] };
      ships = types.map(function (t, k) { return { type: t, name: names[t][(s.stats.voyages + k) % names[t].length] }; });
      dedupeNames(ships, names);
      s.treasury -= planCost(s);
    }
    var segs = route(s, p.target, p.doctrine, types);
    var v = {
      target: p.target, doctrine: p.doctrine, segs: segs, i: 0, phase: "out", day: 0,
      ships: ships, startShips: ships.length,
      stores: th.fleet ? s.fleet.stores : p.stores, health: th.fleet ? s.fleet.health : 100, hull: th.fleet ? s.fleet.hull : 100,
      timber: th.fleet ? s.fleet.timber : p.timber, goods: !th.fleet && p.goods, fresh: th.fleet ? s.fleet.fresh : 0,
      err: 0, fix: startId(s), rough: false, cards: 0, shore: 0, scoutOffered: false, scout: null,
      found: [], better: [], pending: null, lost: [], trade: 0, notes: [], turned: false, reached: null,
      pos: { lon: L(s, startId(s)).lon, lat: L(s, startId(s)).lat }, outDays: 0, done: false, story: {}
    };
    if (th.fleet && s.fleet.at === "home0") v.pos = { lon: th.home.lon, lat: th.home.lat };
    s.voyage = v;
    s.stats.voyages++;
    s.lastTarget = p.target;
    return null;
  }
  function dedupeNames(ships, names) {
    var used = {};
    ships.forEach(function (sh) {
      var list = names[sh.type], k = list.indexOf(sh.name);
      while (used[sh.name]) { k = (k + 1) % list.length; sh.name = list[k]; }
      used[sh.name] = true;
    });
  }

  function card(kind, title, text, choices, extra) {
    var c = { kind: kind, title: title, text: text, choices: choices || [{ id: "ok", label: "Continue" }] };
    if (extra) for (var k in extra) c[k] = extra[k];
    return c;
  }

  // Sail the next segment. Returns { seg, from, to, efrom, eto } for the animation; any card
  // that happens on the way is left in v.pending.
  function sail(s) {
    var v = s.voyage, th = s.th;
    if (!v || v.done || v.pending) return null;
    var g = v.segs[v.i];
    if (!g) return null;
    var types = v.ships.map(function (x) { return x.type; });
    // The purser counts the casks before each outward leg.
    if (v.phase === "out" && !th.fleet && !v.purserWarned) {
      var home = homeRoute(s, v.pos, v.outDays, types).days;
      if ((v.stores * 7) < home + g.days * 0.7 && v.found.length + v.better.length > 0 || (v.stores * 7) < home + 3) {
        v.purserWarned = true;
        v.seg = null;
        v.pending = card("purser", "The purser counts the casks", "Only " + plural(Math.max(0, Math.round(v.stores)), "week") + " of food and water " + (Math.max(0, Math.round(v.stores)) === 1 ? "is" : "are") + " left. The voyage home from here takes about " + plural(Math.round(home / 7), "week") + ", and " + ref(L(s, g.to)) + " is " + plural(Math.round(g.days), "day") + " farther on.",
          [{ id: "turn", label: "Turn for home now", sub: "keep everything charted so far" }, { id: "press", label: "Press on", sub: "the crew may starve on the way home" }],
          { fact: pick(s, ["A ship's biscuit was baked twice so it would keep for months. Sailors knocked it on the table first, to shake out the weevils.", "Water was stored in wooden casks. After a few weeks it turned green and slimy, so crews also drank wine, which kept better."]) });
        return { hold: true, from: { lon: v.pos.lon, lat: v.pos.lat }, to: { lon: v.pos.lon, lat: v.pos.lat }, efrom: { lon: v.pos.lon + v.err, lat: v.pos.lat }, eto: { lon: v.pos.lon + v.err, lat: v.pos.lat }, days: 0 };
      }
    }
    var from = { lon: v.pos.lon, lat: v.pos.lat };
    var efrom = { lon: from.lon + v.err, lat: from.lat };
    var days = g.days;
    v.rough = false;
    v.seg = g;

    // Events on the way (at most one card per segment).
    var c = segmentEvent(s, v, g);
    if (c) { v.pending = c; if (!c.story) v.cards++; }

    addDays(s, v, days, g.warm);
    v.err += gauss(s.rng) * lonSd(s, g.ocean) * Math.sqrt(days);
    var to = g.pts[g.pts.length - 1];
    v.pos = { lon: to.lon, lat: to.lat };
    return { seg: g, from: from, to: { lon: to.lon, lat: to.lat }, efrom: efrom, eto: { lon: to.lon + v.err, lat: to.lat }, days: days };
  }

  // Time passing at sea: stores, scurvy, hunger and shipworm.
  function addDays(s, v, days, warm) {
    v.day += days; s.days += days;
    if (v.phase === "out") v.outDays += days;
    var before = v.fresh;
    v.fresh += days;
    v.stores -= days / 7;
    var sick = v.fresh - Math.max(before, RULES.scurvyDays);
    if (sick > 0) v.health -= RULES.scurvyPerWeek * sick / 7;
    if (v.stores < 0) { v.health -= RULES.starvePerWeek * (-v.stores); v.stores = 0; v.hungry = true; }
    if (warm) v.hull -= RULES.wormPerWeek * days / 7;
    v.health = clamp(v.health, 0, 100); v.hull = clamp(v.hull, 0, 100);
  }
  function hold(v) {
    if (!v.ships.length) return 0;
    return Math.floor(v.ships.reduce(function (a, x) { return a + RULES.cap[x.type]; }, 0) / v.ships.length);
  }

  function segmentEvent(s, v, g) {
    var th = s.th, rng = s.rng, l = L(s, g.to);
    var story = v.phase === "out" && l && !s.lm[l.id] ? storyBefore(s, v, l) : null;
    if (story) return story;
    if (v.cards >= RULES.cards) return null;
    // scurvy will start on this leg
    if (v.phase === "out" && v.fresh + g.days > RULES.scurvyDays + 4 && !v.scurvyWarned) {
      v.scurvyWarned = true;
      return scurvyCard(s, v);
    }
    // a false cape on the chart ahead
    if (v.phase === "out" && l && s.lm[l.id] && s.lm[l.id].status !== "known") {
      var gr = grade(s, l.id);
      if ((gr === "false" && rng() < 0.6) || (gr === "doubtful" && rng() < 0.15)) return hazardCard(s, v, l);
    }
    // the shore: water, food, careening
    if (!g.ocean && v.phase === "out" && v.shore < 2 && rng() < (v.shore ? 0.3 : 0.65) && (v.fresh > 20 || v.hull < 75 || v.stores < 4)) {
      v.shore++;
      return shoreCard(s, v, l || L(s, g.from));
    }
    // storms and calms
    var pStorm = clamp((g.ocean ? 0.34 : 0.18) * g.days / 25, 0.06, 0.6);
    if (rng() < pStorm) return stormCard(s, v);
    var midLat = (g.pts[0].lat + g.pts[g.pts.length - 1].lat) / 2;
    if (g.ocean && midLat > -6 && midLat < 11 && !v.calmed && rng() < 0.45) { v.calmed = true; return calmCard(s, v); }
    if (v.hull < 55 && !v.wormWarned) { v.wormWarned = true; return wormCard(s, v); }
    // send a scout home?
    if (v.phase === "out" && !v.scoutOffered && v.found.length && v.ships.length >= 2 && !th.fleet && v.i < v.segs.length - 1) {
      v.scoutOffered = true;
      return scoutCard(s, v);
    }
    return null;
  }

  // ---------- event cards ----------
  var STORM_FACTS = [
    "Pilots feared a lee shore most of all: a storm blowing a ship toward land. A square-rigged ship could not sail close enough to the wind to escape.",
    "To 'heave to,' a crew set the sails to fight each other so the ship sat almost still, bow to the waves, riding out the storm.",
    "In a storm the pilot could not take a sun or star sight, and the ship was pushed sideways by the wind (leeway). Dead reckoning became guesswork.",
    "Sailors prayed to Saint Elmo in storms. The blue glow that sometimes crackles on masts in stormy weather is still called Saint Elmo's fire.",
    "Ships in a fleet tried to stay together in storms with lanterns on their sterns. Often they lost each other anyway, and met again at a chosen harbor.",
    "Caulkers on board hammered oakum (old rope fibers) and hot pitch into leaking seams between planks, sometimes in the middle of a storm."
  ];
  function stormCard(s, v) {
    v.rough = true;
    return card("storm", "Storm!", "Black clouds and a rising sea. The pilot cannot see the sun or stars. Do you heave to and ride it out, or run before the wind?",
      [{ id: "heave", label: "Heave to", sub: "lose about 5 days, ships stay safer" },
       { id: "run", label: "Run before the wind", sub: "no time lost, but blown off course" }],
      { fact: pick(s, STORM_FACTS) });
  }
  var CALM_FACTS = [
    "Near the equator the trade winds of the north and south meet and die away. Sailors called these windless waters the doldrums.",
    "In a calm the tar in the deck seams melted, and water in the casks went green and foul.",
    "Becalmed crews sometimes lowered boats and rowed, towing the ship to try to find a breath of wind."
  ];
  function calmCard(s, v) {
    addDays(s, v, 7, true);
    return card("calm", "Becalmed", "The wind dies. For a week the sails hang limp and the sun beats down on the deck. (+7 days at sea)", null, { fact: pick(s, CALM_FACTS) });
  }
  var SCURVY_FACTS = [
    "Scurvy made gums swell and bleed, teeth loosen and old wounds open again. It came from a diet with no fresh food, though nobody then knew why.",
    "Salted meat, hard ship's biscuit, cheese, beans and wine kept for months at sea. None of them prevent scurvy.",
    "In 1498 Vasco da Gama's crews were dying of scurvy until they reached Mombasa and Malindi in East Africa, where they got oranges. The sick recovered, but nobody understood why."
  ];
  function scurvyCard(s, v) {
    var target = L(s, v.target), left = v.segs.length - v.i;
    var choices = [{ id: "press", label: "Press on", sub: "the crew will sicken every week from now" }];
    if (!s.th.fleet && v.found.length) choices.push({ id: "turn", label: "Turn for home now", sub: "keep what you have charted" });
    return card("scurvy", "Weeks without fresh food", "It has been " + Math.round(v.fresh) + " days since the crew ate anything fresh. Gums are starting to bleed: the first signs of scurvy. " +
      (left > 1 ? "There are " + left + " legs still to sail to " + ref(target) + "." : capFirst(ref(target)) + " is the next landfall."), choices, { fact: pick(s, SCURVY_FACTS) });
  }
  function hazardCard(s, v, l) {
    var e = lonErr(s, l.id), la = s.lm[l.id].lat, days = Math.max(1, Math.round(Math.abs(e) * 60 / 60));
    var early = e > 0 ? "days early" : "out of the dark, far from where the chart said";
    var hit = s.rng() < 0.6;
    var dmg = hit ? 18 + Math.round(s.rng() * 14) : 0;
    v.hull -= dmg;
    return card("hazard", "Breakers ahead! A false cape", "The master chart shows " + ref(l) + " " + offsetText(e, la) + ". The lookout sees surf on rocks " + early + ". " +
      (hit ? "The ship strikes before she can turn: hull −" + dmg + "." : "The helmsman swings her away just in time."),
      null, { fact: "A mistake on a chart did not stay on paper. Every fleet that trusted it sailed into the same danger, until someone measured the coast again." });
  }
  function shoreCard(s, v, l) {
    var place = l && l.id !== s.th.home.id ? "near " + ref(l) : "on an unknown shore";
    return card("shore", "A river mouth " + place, "The lookout spots a river mouth and a beach. Send the boats ashore for fresh water and food" + (v.timber ? ", and careen the hull (haul the ship over on the sand to scrape off worms and patch her)" : "") + "?",
      [{ id: "land", label: "Go ashore", sub: "fresh food, water" + (v.timber ? ", repair the hull" : "") + "; some risk" },
       { id: "sail", label: "Keep sailing", sub: "no risk, no time lost" }],
      { fact: pick(s, ["A ship was careened by running her onto a beach at high tide. When the tide went out she lay on her side, and the crew scraped her hull clean.",
        "Water casks went foul after a few weeks in warm weather. Refilling them from a river was one of the first jobs at any landfall.",
        "Shore parties met people who had lived on these coasts for thousands of years. Some welcomed trade; others had good reason to fear ships that carried off captives."]), at: l ? l.id : null });
  }
  function wormCard(s, v) {
    return card("worm", "Shipworm in the planks", "In warm seas, shipworms (teredo) bore tunnels through wooden hulls. The pumps are going day and night. Hull: " + Math.round(v.hull) + "%.",
      v.timber ? [{ id: "patch", label: "Patch with spare timber", sub: "hull +" + RULES.careen + ", uses 1 load" }, { id: "pump", label: "Keep pumping", sub: "save the timber" }] : null,
      { fact: "A shipworm is really a kind of clam. It can grow longer than your arm inside the wood it eats." });
  }
  function scoutCard(s, v) {
    return card("scout", "Send a ship home?", "Your rutter (the pilot's logbook) already holds " + plural(v.found.length, "new landmark") + ". If the fleet is lost, the crown learns nothing. Send the smallest ship home now with a copy of the rutter?",
      [{ id: "send", label: "Send a ship home", sub: "the charts so far are safe; one ship fewer" },
       { id: "keep", label: "Keep the fleet together", sub: "more hands for the push ahead" }],
      { fact: "Knowledge was worth more than ships. A lost nao could be replaced; a lost rutter and its coastal sketches could not." });
  }
  function pick(s, list) {
    for (var i = 0; i < list.length; i++) if (!s.usedFacts[list[i]]) return list[i];
    return null;
  }

  // Story cards that happen before the first arrival at a famous landmark.
  function storyBefore(s, v, l) {
    if (v.story[l.id]) return null;
    v.story[l.id] = true;
    var th = s.th;
    if (l.id === "bojador") return card("story", "The Green Sea of Darkness", "The crew whisper that past Cape Bojador the sea boils, the sun burns men black and no ship can ever sail back against the current. Fifteen captains before you turned around here.",
      [{ id: "wide", label: "Swing wide out to sea", sub: "like Gil Eanes: round the shoals offshore" }, { id: "hug", label: "Creep along the shore", sub: "stay in sight of land" }],
      { story: true });
    if (l.id === "lopez") return card("story", "The Pole Star sinks", "Each night the Pole Star sits lower over the stern, until it touches the sea and disappears. Without it, a pilot can only find latitude from the noon sun, and only with tables of where the sun should be each day." +
      (s.inst.regimento ? " Luckily, your pilot carries the Regimento." : " Your pilot has no sun tables: latitudes south of here will be rough guesses."), null, { story: true });
    if (l.id === "goodhope") return card("story", "The Cape of Storms", "A great gale drives the fleet south for days, out of sight of land, into cold gray seas. When it eases, the pilot turns north... and finds the coast running east. The crew beg to go home.",
      [{ id: "push", label: "Sail on a little farther", sub: "chart the cape properly; crew grumble" }, { id: "home", label: "Agree, and turn home", sub: "like Dias, sight the cape on the way back" }],
      { story: true });
    if (l.id === "guanahani") return card("story", "Five weeks of open sea", "Day after day the trade wind blows steadily from behind. The crew mutter that it will never let them sail home. Birds fly overhead, then a carved stick and a green branch float by.",
      [{ id: "on", label: "Promise land within three days", sub: "like Columbus did" }, { id: "reward", label: "Offer a reward for the first sighting", sub: "costs 10 " + th.coin }],
      { story: true });
    if (l.id === "hispaniola" && v.ships.some(function (x) { return x.type === "nao"; })) return card("story", "Christmas Eve on the reef", "It is Christmas Eve, the sea is calm, and the tired helmsman has handed the tiller to a ship's boy. In the night the current carries your nao gently onto a coral reef.",
      [{ id: "ok", label: "Save what you can" }], { story: true, wreck: true });
    if (l.id === "paria") return card("story", "Fresh water in the sea", "The water alongside is fresh enough to drink, and a roaring current pours out between Trinidad and the land. Is this another island, or a whole new world?", null, { story: true });
    if (l.id === "plata") return card("story", "Is this the strait?", "The coast opens into a huge brown sea that runs west out of sight. Could this be the passage to the other ocean?",
      [{ id: "search", label: "Search it carefully", sub: "+12 days, but you will know for sure" }, { id: "skip", label: "Taste the water first", sub: "fresh water means a river: move on" }], { story: true });
    if (l.id === "sanjulian") return card("story", "Mutiny at San Julián", "Winter is coming and food is short. On the night of Palm Sunday three Spanish captains seize their ships. They want to turn back to Spain.",
      [{ id: "crush", label: "Retake the ships by surprise", sub: "loyalty falls, but the fleet stays together" }, { id: "talk", label: "Promise half rations and a spring return", sub: "loyalty rises; lose 2 weeks of stores" }], { story: true });
    if (l.id === "deseado" && v.ships.length > 2) return card("story", "The San Antonio is missing", "In the twisting channels of the strait, your biggest supply ship, the San Antonio, vanishes. Her crew have turned for home, carrying a large share of the fleet's food.", null, { story: true, desert: true });
    if (l.id === "guam") return card("story", "The longest sea", "Week after week of empty ocean. The Pacific is far, far wider than any map showed. The biscuit is dust and worms; the water is yellow.", null, { story: true });
    if (l.id === "brunei" && v.ships.length > 2) return card("story", "Too few hands", "So many men have died that there are not enough sailors for every ship. The captains vote to burn the most worm-eaten one, the Concepción, and share out her crew.", null, { story: true, burn: true });
    if (l.id === "home") return card("story", "Around the Cape of Good Hope", "To avoid Portuguese patrols, the fleet sails far south of Africa in freezing weather. Food runs out. Ahead lie the Portuguese Cape Verde Islands.",
      [{ id: "stop", label: "Risk a stop for food", sub: "fresh food, but the Portuguese may seize men" }, { id: "on", label: "Sail straight for Spain", sub: "hunger all the way" }], { story: true });
    return null;
  }

  // The player picks a choice on the pending card. Returns the result text (or "").
  function choose(s, id) {
    var v = s.voyage, c = v && v.pending;
    if (!c) return "";
    var th = s.th, rng = s.rng, out = "";
    c.chosen = id;
    if (c.fact) addLedger(s, c.kind, c.title, c.fact);
    switch (c.kind) {
      case "storm":
        if (id === "heave") {
          addDays(s, v, 5, v.seg && v.seg.warm);
          var d1 = rng() < (v.health < 50 ? 0.45 : 0.2) ? 8 : 0;
          v.hull -= d1;
          out = "The storm blows itself out after five days." + (d1 ? " A seam opens: hull −" + d1 + "." : " The ships come through it well.");
        } else {
          var push = (1.2 + rng() * 2.2) * (rng() < 0.5 ? -1 : 1);
          v.err += push;
          var d2 = 8 + Math.round(rng() * (v.health < 50 ? 24 : 14));
          v.hull -= d2;
          out = "You fly before the gale. No time lost, but the pilot's reckoning is now about " + fmtDeg(push) + " off, and the hull took a beating (−" + d2 + ").";
          if (v.ships.length > 1 && rng() < (v.health < 40 ? 0.18 : 0.06)) out += " " + loseShip(s, v, "was swamped by a huge wave and went down");
        }
        break;
      case "purser":
        if (id === "turn") { v.segs = v.segs.slice(0, v.i); v.turned = true; startReturn(s, v); out = "The pilot sets a course for home."; }
        else out = "The crew go on half rations.";
        break;
      case "scurvy":
        if (id === "turn") { turnBack(s, v); out = "The pilot sets a course for home. Everything charted so far is safe in the rutter."; }
        else out = "The crew grumble, but they trust you. Keep watch on their health.";
        break;
      case "shore":
        var l = L(s, c.at) || {};
        var risk = (l.hostile || 0.1) * (v.goods ? 0.6 : 1);
        if (id === "land") {
          v.shore++;
          v.fresh = 0; v.health = Math.min(100, v.health + 10);
          v.stores = Math.min(hold(v), v.stores + RULES.shoreStores);
          out = "Fresh water, fruit and fish: the crew's health improves (+10) and the scurvy clock resets.";
          if (v.timber) { v.timber--; v.hull = Math.min(100, v.hull + RULES.careen); out += " The ships are careened: hull +" + RULES.careen + "."; }
          addDays(s, v, 4, false); v.fresh = 0;
          if (rng() < risk) {
            v.health -= 12; out += " But the shore party is met with arrows and stones and flees back to the boats (health −12).";
          } else if (v.goods) {
            var t = Math.round(RULES.goodsCost * (l.trade || 1.3)); v.trade += t; v.goods = false;
            out += " Local traders swap food and goods for your cloth (+" + t + " " + th.coin + " when you get home).";
          }
        } else out = "You keep the ships well offshore.";
        break;
      case "worm":
        if (id === "patch") { v.timber--; v.hull = Math.min(100, v.hull + RULES.careen); out = "The carpenters patch the worst planks: hull +" + RULES.careen + "."; }
        else out = "The pumps keep going.";
        break;
      case "scout":
        if (id === "send") {
          var small = v.ships.filter(function (x) { return x.type === "caravel"; })[0] || v.ships[v.ships.length - 1];
          v.ships.splice(v.ships.indexOf(small), 1);
          v.scout = { ship: small, found: v.found.slice() };
          out = "The " + small.name + " turns for home with a copy of the rutter.";
        } else out = "The fleet sails on together.";
        break;
      case "story":
        out = storyResult(s, v, c, id);
        break;
    }
    v.hull = clamp(v.hull, 0, 100); v.health = clamp(v.health, 0, 100);
    c.result = out;
    return out;
  }

  function storyResult(s, v, c, id) {
    var th = s.th, out = "";
    if (c.wreck) {
      var nao = v.ships.filter(function (x) { return x.type === "nao"; })[0];
      out = loseShip(s, v, "is wrecked on the reef. With help from the Taíno, her crew save the cargo and build a small fort ashore", true);
      v.health = Math.min(100, v.health + 5);
      return out;
    }
    if (c.desert) {
      var sa = v.ships.filter(function (x) { return x.name === "San Antonio"; })[0] || v.ships.filter(function (x) { return x.type === "nao"; })[0];
      if (sa) { v.ships.splice(v.ships.indexOf(sa), 1); s.stats.shipsLost++; v.stores = Math.max(1, v.stores * 0.65); }
      s.favor = Math.max(0, s.favor - 5);
      return "The " + (sa ? sa.name : "ship") + " is gone, and a third of your food with her. Her captain will tell the king in Spain that you are mad.";
    }
    if (c.burn) {
      var co = v.ships.filter(function (x) { return x.name === "Concepción"; })[0] || v.ships[v.ships.length - 1];
      v.ships.splice(v.ships.indexOf(co), 1);
      v.health = Math.min(100, v.health + 8);
      return "The " + co.name + " burns on the water. Her crew spread out across the other ships, and every deck has enough hands again.";
    }
    switch (id) {
      case "wide": v.err += 0.4; return "Out at sea the shoals are easy to pass. Beyond the cape the water is calm and blue. The legend was wrong!";
      case "hug": v.hull -= 18; addDays(s, v, 6, false); return "The ships pick their way through shoals and breaking surf. They scrape past at last (hull −18, +6 days).";
      case "push": v.health -= 8; s.favor = Math.min(100, s.favor + 3); return "You win three more days along the coast, and then the crew will go no farther. You raise a padrão and turn for home.";
      case "home": turnBackAfter(s, v); return "On the way home the great cape rises out of the sea. The pilot sketches it carefully.";
      case "on": return "Before dawn on the third day a lookout cries out: a white cliff in the moonlight!";
      case "reward": s.treasury -= 10; v.health = Math.min(100, v.health + 4); return "Every sailor scans the horizon. The cry of 'Tierra!' comes at 2 in the morning.";
      case "search": addDays(s, v, 12, false); v.err *= 0.6; return "Weeks of careful soundings. The water turns sweet: it is a river. But your chart of the estuary is good.";
      case "skip": return "The water is fresh: a river, not a strait. You sail on south.";
      case "crush": s.favor = Math.max(0, s.favor - 12); return "At dawn loyal sailors retake the ships. The rebel captains are punished harshly. The crews obey, but they fear you.";
      case "talk": s.favor = Math.min(100, s.favor + 6); v.stores = Math.max(0, v.stores - 2); return "The crews agree to wait out the winter. Hunting and fishing help stretch the food.";
      case "stop":
        if (s.rng() < 0.5) { v.health = Math.min(100, v.health + 15); v.fresh = 0; v.stores += 3; return "You buy rice and fruit, but the Portuguese discover where the ship has been and arrest 13 men ashore. You escape with the rest."; }
        v.health = Math.min(100, v.health + 18); v.fresh = 0; v.stores += 4; return "Fresh food at last. The crew learn something strange ashore: their logbook is a whole day behind the calendar!";
    }
    return out;
  }

  function loseShip(s, v, how, quiet) {
    if (!v.ships.length) return "";
    var sh = v.ships[v.ships.length - 1];
    if (v.ships.length > 1) {
      var nao = v.ships.filter(function (x) { return x.type === "nao"; });
      if (quiet && nao.length) sh = nao[0];
    }
    v.ships.splice(v.ships.indexOf(sh), 1);
    v.lost.push(sh);
    s.stats.shipsLost++;
    if (v.ships.length) { v.hull = Math.max(v.hull, 55); }
    return "The " + sh.name + " " + how + "." + (v.ships.length && !quiet ? " Her crew crowd aboard the other ships." : "");
  }

  function turnBack(s, v) {
    // drop the remaining outward legs, and sail home from here
    v.segs = v.segs.slice(0, v.i + 1);
    v.turned = true;
  }
  function turnBackAfter(s, v) { v.turnAfter = true; }

  // After a pending card is done, or straight after sail() if there was none: the ship arrives at the end of the leg.
  // Returns { charted, fixed, notes } for the scene to show briefly.
  function arrive(s) {
    var v = s.voyage, th = s.th;
    if (!v || v.done) return null;
    v.pending = null;
    var g = v.seg, res = { notes: [], charted: null, fixed: null };
    if (!g) return res; // the fleet held its position while you decided
    // ship losses from a wrecked hull
    if (v.hull < 25 && v.ships.length) {
      res.notes.push(loseShip(s, v, "is leaking too badly to save, and is abandoned"));
      if (!v.ships.length) return endVoyage(s, v, res, true);
    }
    if (v.health <= 5) { v.ships = v.ships.slice(0, 0); res.notes.push("Too few sailors are left alive to work the sails. The fleet is lost."); return endVoyage(s, v, res, true); }
    if (v.phase === "out") {
      var l = L(s, g.to);
      var isTarget = l.id === v.target;
      var e = s.lm[l.id];
      var rough = v.rough;
      var seenNow = !g.ocean || isTarget || !!l.isle;
      if (!e) {
        if (!g.ocean || isTarget || l.isle) {
          // chart it: own error since the last fix
          var latE = gauss(s.rng) * latSd(s, l.lat, rough);
          var rec = { status: "new", from: v.fix === th.home.id || v.fix === "home0" ? null : v.fix, rel: v.err, lat: latE };
          s.lm[l.id] = rec;
          v.found.push(l.id);
          v.fix = l.id; v.err = 0;
          res.charted = l.id;
        } else res.notes.push("Far offshore, the fleet passes " + ref(l) + " without sighting it.");
      } else {
        // a charted landmark: a fix, and maybe a better survey
        var seen = !g.ocean || isTarget || l.isle;
        if (seen && e.status !== "known" && grade(s, l.id) !== "sound") {
          var before = errMag(lonErr(s, l.id), e.lat);
          var old = { from: e.from, rel: e.rel };
          var lat2 = gauss(s.rng) * latSd(s, l.lat, rough);
          if (Math.abs(lat2) < Math.abs(e.lat)) e.lat = lat2; // latitude: keep the better sight
          e.from = v.fix === th.home.id || v.fix === "home0" ? null : v.fix; e.rel = v.err;
          if (errMag(lonErr(s, l.id), e.lat) >= errMag(old.rel + (old.from ? lonErr(s, old.from) : 0), e.lat)) { e.from = old.from; e.rel = old.rel; }
          var after = errMag(lonErr(s, l.id), e.lat);
          if (after < before - 0.05) {
            v.better.push({ id: l.id, before: before, after: after });
            res.fixed = l.id;
          }
        }
        if (seen) { v.fix = l.id; v.err = 0; }
      }
      // friendly harbor: top up
      if (l.post && charted(s, l.id) && !th.fleet && !(res.charted === l.id)) { v.stores = Math.max(v.stores, hold(v)); v.fresh = 0; res.notes.push("At " + ref(l) + " the fleet takes on fresh food and water."); }
      // Elmina's gold, Arguin's trade
      if (res.charted && l.trade && v.goods) { var t = Math.round(RULES.goodsCost * l.trade); v.trade += t; v.goods = false; res.notes.push("Trading at " + ref(l) + ": +" + t + " " + th.coin + "."); }
      if (res.charted && l.id === "elmina") { v.trade += 60; res.notes.push("Gold dust from Mina! (+60 " + th.coin + ")"); }
      if (th.fleet) {
        s.fleet.at = l.id;
        if (!l.nofood && (seenNow || isTarget)) { v.fresh = 0; v.health = Math.min(100, v.health + (l.market ? 14 : 8)); }
        if (l.forage && (seenNow || isTarget)) { v.stores = Math.min(hold(v), v.stores + l.forage); res.notes.push("Fishing and hunting ashore: +" + plural(l.forage, "week") + " of food."); }
        if (l.stay) s.days += l.stay;
        s.careened = false;
      }
      v.i++;
      if (l.final) { return endVoyage(s, v, res, false); }
      if (isTarget || v.turned || v.turnAfter || v.i >= v.segs.length) {
        if (th.fleet) return endVoyage(s, v, res, false);
        startReturn(s, v);
      }
    } else {
      v.i++;
      if (v.i >= v.segs.length) return endVoyage(s, v, res, false);
    }
    return res;
  }

  function startReturn(s, v) {
    var types = v.ships.map(function (x) { return x.type; });
    var hr = homeRoute(s, { lon: v.pos.lon, lat: v.pos.lat }, v.outDays, types);
    v.phase = "back";
    var firstVolta = s.th.id === "portugal" && !s.volta && v.pos.lat < 21.5;
    // the trip home is shown in one or two hops
    var pts = hr.pts, n = pts.length > 2 ? 2 : 1;
    var segs = [];
    if (n === 1) segs.push({ from: null, to: null, ocean: true, days: hr.days, pts: pts, warm: Math.abs(v.pos.lat) < 25, home: true });
    else {
      var mid = Math.ceil(pts.length / 2);
      var a = pts.slice(0, mid + 0), b = pts.slice(mid - 1);
      segs.push({ from: null, to: null, ocean: true, days: Math.round(hr.days * 0.55), pts: a, warm: Math.abs(v.pos.lat) < 25, home: true });
      segs.push({ from: null, to: null, ocean: true, days: Math.round(hr.days * 0.45), pts: b, warm: false, home: true });
    }
    v.segs = v.segs.slice(0, v.i).concat(segs);
    v.backStart = v.i;
    v.voltaLesson = firstVolta;
  }

  function endVoyage(s, v, res, lost) {
    v.done = true;
    v.lostAll = lost || !v.ships.length;
    res.done = true;
    return res;
  }

  // Return events: the trip home has at most one storm card (the scene calls sail() for these legs too).

  // ---------------------------------------------------------------------
  // The court (or the captains' council) after a voyage
  // ---------------------------------------------------------------------
  function reckon(s) {
    var v = s.voyage, th = s.th, rep = { found: [], better: [], lost: v.lost.slice(), money: [], favor: [], lines: [], fact: null, newShip: false };
    var safe = !v.lostAll;
    var keep = safe ? v.found : (v.scout ? v.scout.found : []);
    // charts that did not make it home are erased
    v.found.forEach(function (id) {
      if (keep.indexOf(id) < 0) { s.lm[id] = null; }
    });
    if (v.lostAll && !th.fleet) {
      v.lost.forEach(function () {});
      rep.lines.push(v.scout ? "The fleet never came home. But the " + v.scout.ship.name + " brought a copy of the rutter safely back." : "The fleet never came home, and its rutter is lost. The crown learns nothing.");
    }
    if (v.scout && !v.lostAll) rep.lines.push("The " + v.scout.ship.name + " made it home early with a copy of the rutter.");
    var gain = 0, fav = 0;
    keep.forEach(function (id) {
      var l = L(s, id), g = grade(s, id);
      s.lm[id].status = "charted";
      var m = errMag(lonErr(s, id), s.lm[id].lat);
      if (m > s.stats.worst && !l.final) { s.stats.worst = m; s.stats.worstName = l.name; }
      s.stats.charted++;
      var r = Math.round((RULES.reward[g] || 0) * l.w);
      gain += r; fav += (RULES.favorFor[g] || 0) * l.w;
      rep.found.push({ id: id, grade: g, lon: lonErr(s, id), lat: s.lm[id].lat, reward: r });
      addLedger(s, "landmark", l.name + " · " + l.year + ", " + l.who, l.fact);
    });
    if (safe) v.better.forEach(function (b) {
      var l = L(s, b.id), g = grade(s, b.id);
      var r = Math.round(10 * l.w);
      gain += r; fav += 1;
      if (b.before - b.after > s.stats.corrected) { s.stats.corrected = b.before - b.after; s.stats.correctedName = l.name; }
      rep.better.push({ id: b.id, grade: g, before: b.before, after: b.after });
    });
    if (keep.length || v.better.length) s.stats.rutters++;
    // ships
    if (!th.fleet) {
      var gone = v.startShips - v.ships.length - (v.scout ? 1 : 0);
      v.lost.forEach(function (sh) { s.hulls[sh.type] = Math.max(0, s.hulls[sh.type] - 1); });
      if (gone > 0) fav += RULES.favorShipLost * gone;
      if (v.lostAll) fav += RULES.favorAllLost;
      if (!keep.length && !v.better.length) fav += RULES.favorNothing;
      // money
      var grant = th.fleet ? 0 : Math.round(RULES.grant + RULES.grantPerFavor * s.favor);
      if (gain) rep.money.push(["Reward for new charts", gain]);
      if (v.trade && safe) rep.money.push(["Trade brought home", v.trade]);
      rep.money.push(["The crown's grant for next year", grant]);
      s.treasury += gain + (safe ? v.trade : 0) + grant;
      fav += RULES.favorDrift;
    } else {
      // the fleet campaign: crew loyalty
      var f = s.fleet;
      f.ships = v.ships.slice(); f.stores = Math.max(0, v.stores); f.health = v.health; f.hull = v.hull; f.timber = v.timber; f.fresh = v.fresh;
      fav = Math.round(keep.length * 3 - v.day / 25 - (v.health < 50 ? 6 : 0) + (L(s, f.at) && L(s, f.at).market ? 5 : 0));
      if (gain) rep.money.push(["New landmarks in the rutter", keep.length]);
    }
    s.favor = clamp(Math.round(s.favor + fav), 0, 100);
    rep.favorChange = Math.round(fav);
    // the rival
    var months = v.day / 30;
    var rv = th.rivalBase + months * th.rivalPerMonth;
    var hist = rivalHistory(s);
    if (hist) { rv += hist.d; rep.lines.push(hist.text); addLedger(s, "history", hist.title, hist.text); }
    s.rival = clamp(Math.round((s.rival + rv) * 10) / 10, 0, 100);
    rep.rivalChange = Math.round(rv);
    // a new ship from a pleased court
    if (!th.fleet && s.favor >= 72 && s.hulls.caravel + s.hulls.nao < RULES.maxHulls && s.cycle % 2 === 1) { s.hulls.caravel++; rep.newShip = true; }
    if (v.voltaLesson && !v.lostAll) {
      s.volta = true;
      rep.volta = true;
      addLedger(s, "discovery", "The Volta do Mar", "Coming home against the wind and current up the African coast was slow, hard work. Pilots learned to swing far out to sea, northwest toward the Azores, to catch westerly winds back to Portugal. They called it the volta do mar, 'turn of the sea.'");
    }
    if (th.id === "castile" && !s.westerlies && !v.lostAll) {
      s.westerlies = true;
      addLedger(s, "discovery", "Home on the westerlies", "Columbus found that the trade winds that carried him west would not take him home. On the way back in 1493 he sailed north until he found the westerly winds near the latitude of the Azores, and rode them east to Spain. Sailors used that route for centuries.");
    }
    rep.fact = nextFact(s);
    rep.reliability = reliability(s);
    // next cycle
    s.cycle++;
    s.voyage = null;
    checkOver(s, rep, v);
    if (!s.over) s.plan = keepPlan(s);
    s.log.push({ when: dateLabel(s), target: L(s, v.target).name, found: keep.length, better: v.better.length, lost: v.lost.length, all: v.lostAll, days: Math.round(v.day) });
    s.report = rep;
    return rep;
  }

  function keepPlan(s) {
    var old = s.plan, p = defaultPlan(s);
    if (!s.th.fleet && old) {
      p.doctrine = old.doctrine;
      p.caravel = Math.min(old.caravel, s.hulls.caravel);
      p.nao = Math.min(old.nao, s.hulls.nao);
      if (!p.caravel && !p.nao) { if (s.hulls.caravel) p.caravel = 1; else if (s.hulls.nao) p.nao = 1; }
      p.timber = old.timber;
      p.goods = false;
      p.stores = Math.min(capacity(s, p), storesNeeded(s, p));
    }
    s.plan = p;
    return p;
  }

  function rivalHistory(s) {
    var th = s.th, y0 = year(s), y1 = th.fleet ? y0 : th.years[Math.min(s.cycle + 1, th.years.length - 1)];
    var ev = (th.id === "portugal") ? [
      { y: 1455, d: -6, title: "The Pope's bull of 1455", text: "In 1455 Pope Nicholas V's bull Romanus Pontifex gave Portugal the sole right to sail and trade along the African coast. Castile's captains must slow down. (Rival −6%)" },
      { y: 1475, d: 9, title: "War with Castile", text: "From 1475 to 1479 Portugal and Castile are at war. Castilian ships raid the Guinea coast for gold. (Rival +9%)" },
      { y: 1482, d: -14, title: "The Treaty of Alcáçovas", text: "The Treaty of Alcáçovas (1479) ends the war: Castile keeps the Canary Islands, and Portugal keeps the coast of Africa to the south. (Rival −14%)" }
    ] : (th.id === "castile") ? [
      { y: 1494, d: -5, title: "The Treaty of Tordesillas", text: "In June 1494 Spain and Portugal agree to split the ocean along a line 370 leagues west of the Cape Verde Islands. The line now appears on your chart. (Rival −5%)", line: true },
      { y: 1498, d: 12, title: "Vasco da Gama reaches India", text: "In May 1498 the Portuguese captain Vasco da Gama sails around Africa and reaches Calicut, in India. Portugal has found a real sea road to the spices. (Rival +12%)" },
      { y: 1500, d: 6, title: "Cabral lands in Brazil", text: "In April 1500 a Portuguese fleet bound for India swings far west and lands in Brazil, on Portugal's side of the Tordesillas line. (Rival +6%)" }
    ] : [];
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (!s.rivalSeen) s.rivalSeen = {};
      if (s.rivalSeen[e.y]) continue;
      if (y1 >= e.y) { s.rivalSeen[e.y] = true; if (e.line) s.tordesillas = true; return e; }
    }
    return null;
  }

  function checkOver(s, rep, v) {
    var th = s.th, rel = reliability(s);
    if (th.fleet) {
      if (v && v.target === "home" && !v.lostAll) {
        s.over = { won: rel >= th.goal, home: true, why: rel >= th.goal ? "home" : "homePoor" };
        return;
      }
      if (v && v.lostAll || !s.fleet.ships.length) { s.over = { won: false, why: "lost" }; return; }
      if (s.favor <= 0) { s.over = { won: false, why: "mutiny" }; return; }
      if (s.rival >= 100) { s.over = { won: false, why: "rival" }; return; }
      if (s.cycle >= maxCycles(s)) { s.over = { won: false, why: "time" }; return; }
      return;
    }
    if (rel >= th.goal) { s.over = { won: true, why: "chart" }; return; }
    if (s.rival >= 100) { s.over = { won: false, why: "rival" }; return; }
    if (s.favor <= 0) { s.over = { won: false, why: "favor" }; return; }
    if (s.cycle >= maxCycles(s)) { s.over = { won: false, why: "time" }; return; }
    if (s.hulls.caravel + s.hulls.nao === 0 && s.treasury < RULES.buy.caravel + RULES.outfit.caravel + 10) { s.over = { won: false, why: "broke" }; return; }
  }

  var Rules = {
    RULES: RULES, THEATERS: THEATERS, THEATER_LIST: THEATER_LIST, INSTRUMENTS: INSTRUMENTS, INST: INST, HULL: HULL,
    makeRng: makeRng, newGame: newGame, year: year, dateLabel: dateLabel, maxCycles: maxCycles,
    L: L, charted: charted, lonErr: lonErr, errMag: errMag, grade: grade, reliability: reliability, chartPos: chartPos,
    targets: targets, route: route, chain: chain, estimate: estimate, storesNeeded: storesNeeded, capacity: capacity,
    planCost: planCost, whyNotLaunch: whyNotLaunch, setShips: setShips, setStores: setStores, setTimber: setTimber,
    whyNotInst: whyNotInst, buyInst: buyInst, instAvailable: instAvailable, whyNotHull: whyNotHull, buyHull: buyHull,
    fleetMarket: fleetMarket, whyNotBuyStores: whyNotBuyStores, buyStores: buyStores, whyNotCareen: whyNotCareen, careen: careen, defaultPlan: defaultPlan,
    launch: launch, sail: sail, choose: choose, arrive: arrive, reckon: reckon, latSd: latSd,
    plural: plural, aPct: aPct, ref: ref, capFirst: capFirst, offsetText: offsetText, fmtDeg: fmtDeg, ew: ew, ns: ns, nm: nm, startId: startId, addLedger: addLedger, homeRoute: homeRoute
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  if (typeof Phaser === "undefined" || typeof GHG === "undefined") return;

  // =====================================================================
  // 2. THE SCENE
  // =====================================================================
  var R = Rules;
  // The spec's palette, plus a few shades.
  var C = {
    vellum: 0xf1e5c8, vellumDark: 0xe4d3ab, land: 0xe6d4a6, indigo: 0x1b3b5a, indigoDark: 0x132b43, sepia: 0x2b2118,
    crimson: 0x962d26, brass: 0xc4962c, ochre: 0xb39b74, sea: 0xe9dfc0, green: 0x3d6b4a, white: 0xffffff, gold: 0xf2c14e, grey: 0x6f6a5e
  };
  var CSS = {
    vellum: "#f1e5c8", indigo: "#1b3b5a", sepia: "#2b2118", crimson: "#962d26", brass: "#8a6516", brassLight: "#f2c14e",
    ochre: "#7a6440", muted: "#5d5446", light: "#f6efdc", hudMuted: "#b9c6d3", green: "#2f5a3b", bad: "#ffa597"
  };
  var DISPLAY = GHG.FONT_DISPLAY, BODY = GHG.FONT_BODY, MONO = GHG.FONT_MONO;
  var GRADE = {
    sound: { word: "Sound", color: CSS.green, hex: C.green, what: "close to the truth" },
    doubtful: { word: "Doubtful", color: CSS.brass, hex: C.brass, what: "noticeably off" },
    "false": { word: "False", color: CSS.crimson, hex: C.crimson, what: "badly misplaced: a danger to the next fleet" },
    unknown: { word: "Not charted", color: CSS.muted, hex: C.grey, what: "" },
    known: { word: "Known", color: CSS.green, hex: C.green, what: "" }
  };

  // Tiny Web Audio sounds (all optional): a ship's bell at landfall, a quill on the chart.
  var audio = null, soundOn = true;
  function ac() {
    try { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; audio = audio || new A(); return audio; } catch (e) { return null; }
  }
  function bell() {
    if (!soundOn) return;
    try {
      var a = ac(); if (!a) return;
      var t0 = a.currentTime;
      [0, 0.45].forEach(function (d) {
        [660, 1320, 1980].forEach(function (f, i) {
          var o = a.createOscillator(), g = a.createGain();
          o.type = "sine"; o.frequency.value = f;
          g.gain.setValueAtTime(0.0001, t0 + d);
          g.gain.exponentialRampToValueAtTime(0.12 / (i + 1), t0 + d + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 1.2);
          o.connect(g); g.connect(a.destination); o.start(t0 + d); o.stop(t0 + d + 1.3);
        });
      });
    } catch (e) { /* sound is optional */ }
  }
  function quill() {
    if (!soundOn) return;
    try {
      var a = ac(); if (!a) return;
      var len = Math.floor(a.sampleRate * 0.35), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (0.5 + 0.5 * Math.sin(i / 260)) * (1 - i / len);
      var src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      src.buffer = buf; f.type = "bandpass"; f.frequency.value = 3200; f.Q.value = 0.8; g.gain.value = 0.18;
      src.connect(f); f.connect(g); g.connect(a.destination); src.start();
    } catch (e) { /* sound is optional */ }
  }
  function creak() {
    if (!soundOn) return;
    try {
      var a = ac(); if (!a) return;
      var t0 = a.currentTime, o = a.createOscillator(), g = a.createGain();
      o.type = "sawtooth"; o.frequency.setValueAtTime(90, t0); o.frequency.linearRampToValueAtTime(140, t0 + 0.5);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.03, t0 + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
      o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + 0.65);
    } catch (e) { /* sound is optional */ }
  }

  class PadraoPortolan extends Phaser.Scene {
    preload() {
      if (!window.GHG_PORTOLAN_MAPS) this.load.script("portolan-map-data", BASE + "map-data.js");
    }

    create(data) {
      this.gameEntry = data && data.game;
      this.M = window.GHG_PORTOLAN_MAPS || {};
      this.R = R; // handy for testing from the browser console
      window.__ghgScene = this;
      this.s = null;
      this.view = "chart";
      this.flash = "";
      this.seen = {};
      this.modal = { kind: "title" };
      this.objs = [];
      this.dirty = true;
      this.portrait = null;
      this.animating = false;
      this.viewOverride = null;
      this.ledgerPage = 0;
      this.trail = [];
      this.input.topOnly = true;
      var self = this;
      this.onResize = function () { self.fitLayout(); };
      window.addEventListener("resize", this.onResize);
      this.events.once("shutdown", function () { window.removeEventListener("resize", self.onResize); });
      this.fitLayout();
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
      if (v === "yard") this.yardSeen = this.s.cycle;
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
      var th = this.s.th;
      if (v === "yard" && !th.fleet) {
        this.modal = { kind: "note", title: "The Royal Shipyard", text:
          "Here you outfit the fleet for this voyage.\n\n" +
          "• Ships: caravels are quick and good for coasts but carry little. A nao carries far more food.\n" +
          "• Stores: weeks of food and water. Running out at sea is deadly.\n" +
          "• Spare timber lets the crew patch worm-eaten hulls.\n" +
          "• Instruments make your pilots' measurements sharper, so the chart comes out truer." };
      } else if (v === "yard") {
        this.modal = { kind: "note", title: "The fleet's stores", text:
          "Out here there is no shipyard and no treasury. The fleet has only what it carries.\n\n" +
          "At an anchorage with a market you can trade goods (bells, mirrors, cloth) for food. On a beach you can careen the ships to scrape off worms.\n\n" +
          "Before a long crossing, fill the holds." };
      } else if (v === "ledger") {
        this.modal = { kind: "note", title: "The Cosmographer's Ledger", text:
          "Everything your pilots have measured, and everything you have learned, is written here, so you never need to write it down.\n\n" +
          "The left page shows every landmark on the master chart and how far off it is from the truth (only you can see that: the crown cannot!).\n\n" +
          "The right page keeps every fact you have read." };
      }
    }

    // ---------- drawing helpers ----------
    add_(o) { this.objs.push(o); return o; }
    textStyle(size, color, opts) {
      opts = opts || {};
      var st = {
        fontFamily: opts.display ? DISPLAY : opts.mono ? MONO : BODY, fontSize: size + "px", color: color || CSS.sepia,
        fontStyle: opts.bold ? (opts.italic ? "bold italic" : "bold") : (opts.italic ? "italic" : "normal"),
        align: opts.align || "left", lineSpacing: opts.lineSpacing == null ? 4 : opts.lineSpacing
      };
      if (opts.wrap) st.wordWrap = { width: opts.wrap, useAdvancedWrap: true };
      if (opts.stroke) { st.stroke = opts.stroke; st.strokeThickness = opts.strokeW || 4; }
      return st;
    }
    T(x, y, str, size, color, opts) {
      opts = opts || {};
      var t = this.add_(this.add.text(x, y, str, this.textStyle(size, color, opts)));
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
      var fill = opts.on ? C.gold : opts.fill != null ? opts.fill : C.indigo;
      var stroke = opts.on ? C.sepia : opts.stroke, strokeW = opts.on ? 4 : opts.strokeW;
      var r = this.box(x, y, w, h, fill, enabled ? 1 : 0.45, stroke, strokeW);
      var color = opts.on ? CSS.sepia : opts.color || CSS.light;
      var t = this.T(x + w / 2, y + h / 2, label, opts.size || this.F.btn, color,
        { bold: true, align: "center", origin: [0.5, 0.5], wrap: w - 12, lineSpacing: 1 });
      if (opts.sub) {
        var sub = this.T(x + w / 2, 0, opts.sub, opts.subSize || this.F.tiny, color, { align: "center", origin: [0.5, 0], wrap: w - 14, lineSpacing: 1 });
        var total = t.height + 1 + sub.height;
        t.y = y + (h - total) / 2 + t.height / 2;
        sub.y = t.y + t.height / 2 + 1;
        if (!enabled) sub.setAlpha(0.85);
      }
      if (!enabled) t.setAlpha(0.85);
      if (opts.on) {
        this.add_(this.add.circle(x + w - 4, y + 4, 10, C.sepia).setStrokeStyle(2, C.gold));
        this.T(x + w - 4, y + 4, "✓", 14, CSS.brassLight, { bold: true, origin: [0.5, 0.5] });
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
    // A small [-] value [+] stepper.
    stepper(x, y, w, h, label, value, onMinus, onPlus, opts) {
      opts = opts || {};
      var F = this.F, bw = h + 6;
      this.T(x, y + h / 2, label, F.small, CSS.sepia, { bold: true, origin: [0, 0.5] });
      var vx = x + w - bw * 2 - (opts.valueW || 96);
      this.btn(vx, y, bw, h, "−", onMinus, { size: F.big, fill: C.indigo });
      this.T(vx + bw + (opts.valueW || 96) / 2, y + h / 2, value, F.body, CSS.sepia, { bold: true, origin: [0.5, 0.5], align: "center" });
      this.btn(vx + bw + (opts.valueW || 96), y, bw, h, "+", onPlus, { size: F.big, fill: C.indigo });
    }
    bar(x, y, w, h, frac, color, mark, dark) {
      this.box(x, y, w, h, dark ? 0x0d1f31 : C.vellumDark, 1, dark ? 0x3f5a78 : C.ochre, 1);
      if (frac > 0) this.box(x + 1, y + 1, Math.max(2, (w - 2) * Math.min(1, frac)), h - 2, color);
      if (mark != null) this.box(x + (w - 2) * Math.min(1, mark) - 1, y - 3, 3, h + 6, C.crimson);
    }
    heading(x, y, text, color) { return this.T(x, y, text, this.F.tiny, color || CSS.crimson, { bold: true, mono: true }); }

    // ---------- main render ----------
    render() {
      this.tweens.killAll();
      this.objs.forEach(function (o) { if (o && o.destroy) o.destroy(); });
      this.objs = [];
      var W = this.W, H = this.H, P = this.portrait;
      this.F = P ? { title: 36, big: 29, body: 25, small: 23, tiny: 21, btn: 23, label: 19 } : { title: 30, big: 23, body: 20, small: 18, tiny: 16, btn: 18, label: 15 };
      this.box(0, 0, W, H, C.vellum);
      if (this.s) {
        this.drawHud();
        var v = this.s.voyage;
        if (!v && !this.s.over) this.drawStep();
        else this.drawVoyageBar();
        var L = this.layout();
        if (v || this.s.over || this.view === "chart") { this.drawChart(L.chart); if (v) this.drawLog(L.desk); else if (this.s.over) this.drawOverDesk(L.desk); else this.drawDesk(L.desk); }
        else if (this.view === "yard") this.drawYard(L.main);
        else this.drawLedger(L.main);
        this.drawFooter();
      } else this.drawTitleBackdrop();
      if (this.modal) {
        var first = this.objs.length;
        this.drawModal();
        for (var i = first; i < this.objs.length; i++) this.objs[i].setDepth(10 + (this.objs[i].depth || 0));
      }
    }

    layout() {
      var W = this.W, H = this.H;
      if (this.portrait) return {
        hud: 150, step: { y: 156, h: 64 },
        chart: { x: 12, y: 228, w: W - 24, h: 360 },
        desk: { x: 12, y: 596, w: W - 24, h: H - 596 - 132 },
        main: { x: 12, y: 228, w: W - 24, h: H - 228 - 132 },
        foot: { y: H - 126, h: 126 }
      };
      return {
        hud: 80, step: { y: 86, h: 40 },
        chart: { x: 12, y: 132, w: 556, h: 398 },
        desk: { x: 580, y: 132, w: W - 592, h: 398 },
        main: { x: 12, y: 132, w: W - 24, h: 398 },
        foot: { y: H - 64, h: 64 }
      };
    }

    drawTitleBackdrop() {
      var W = this.W, H = this.H, g = this.add_(this.add.graphics());
      this.box(0, 0, W, H, C.indigo);
      this.rose(g, W * 0.82, H * 0.78, Math.min(W, H) * 0.2, 0.25, C.brass);
      this.rose(g, W * 0.14, H * 0.2, Math.min(W, H) * 0.14, 0.18, C.vellum);
    }
    // A compass rose with rhumb lines.
    rose(g, x, y, r, alpha, color, long) {
      for (var i = 0; i < 32; i++) {
        var a = (i / 32) * Math.PI * 2, len = long || r;
        var col = i % 8 === 0 ? C.sepia : i % 4 === 0 ? C.green : i % 2 === 0 ? C.crimson : C.ochre;
        g.lineStyle(1, long ? col : color, long ? 0.22 : alpha * 0.7);
        g.lineBetween(x, y, x + Math.cos(a) * len, y + Math.sin(a) * len);
      }
      g.lineStyle(2, color, alpha + 0.2);
      g.strokeCircle(x, y, r * 0.42);
      g.fillStyle(color, alpha + 0.25);
      for (var k = 0; k < 8; k++) {
        var b = (k / 8) * Math.PI * 2, rr = k % 2 ? r * 0.38 : r * 0.62;
        g.fillTriangle(x + Math.cos(b) * rr, y + Math.sin(b) * rr, x + Math.cos(b + 0.25) * r * 0.12, y + Math.sin(b + 0.25) * r * 0.12,
          x + Math.cos(b - 0.25) * r * 0.12, y + Math.sin(b - 0.25) * r * 0.12);
      }
    }

    // What the player should do next, and where.
    nextStep() {
      var s = this.s, p = s.plan, th = s.th;
      if (!p.target) return { view: "chart", text: "Pick a target for this voyage on the Cosmographer's Desk" };
      var est = R.estimate(s), need = R.storesNeeded(s), cap = R.capacity(s, p);
      if (th.fleet) {
        var f = s.fleet, capF = R.capacity(s, p);
        if (!R.whyNotBuyStores(s) && f.stores < Math.min(capF, need + 1)) return { view: "yard", text: "Trade for food before you sail: " + R.plural(Math.floor(f.stores), "week") + " aboard, about " + need + " needed" };
        if (f.hull < 70 && !R.whyNotCareen(s)) return { view: "yard", text: "The hulls are leaking (" + Math.round(f.hull) + "%): careen the ships first" };
        if (f.stores < need) return { view: null, warn: true, text: "Warning: " + R.plural(Math.floor(f.stores), "week") + " of food for about " + need + " weeks at sea. Pick a closer target?" };
        return { view: null, text: "Ready: Weigh anchor & log course" };
      }
      if (p.caravel + p.nao < 1) return { view: "yard", text: "Choose the ships for this voyage in the Shipyard" };
      var cheapInst = R.INSTRUMENTS.filter(function (i) { return !R.whyNotInst(s, i); })[0];
      if (cheapInst && this.yardSeen !== s.cycle) return { view: "yard", text: "The court offers you a new instrument (" + cheapInst.name + "): visit the Shipyard" };
      if (need > cap) return { view: "yard", text: "These ships cannot hold enough food (" + cap + " of " + need + " weeks). Take a nao, or pick a closer target." };
      if (p.stores < need) return { view: "yard", text: "Stores are short: " + R.plural(p.stores, "week") + " loaded, about " + need + " needed. Load more in the Shipyard." };
      if (R.planCost(s) > s.treasury) return { view: "yard", text: "This fleet costs " + R.planCost(s) + " " + th.coin + ": too much. Cut ships or stores." };
      return { view: null, text: "Ready: Weigh anchor & log course" };
    }

    // ---------- HUD: the key numbers, always on screen ----------
    drawHud() {
      var s = this.s, th = s.th, W = this.W, F = this.F, P = this.portrait, self = this, hh = this.layout().hud;
      this.box(0, 0, W, hh, C.indigo);
      this.box(0, hh - 3, W, 3, C.brass);
      this.T(14, 6, "PADRÃO & PORTOLAN" + (P ? "" : " · " + th.crown.toUpperCase()), F.tiny - 1, CSS.brassLight, { bold: true, mono: true });
      var cyc = Math.min(s.cycle + 1, R.maxCycles(s));
      this.T(W - 60, 6, R.dateLabel(s) + " · voyage " + cyc + " of " + R.maxCycles(s), F.tiny, CSS.light, { bold: true, origin: [1, 0] });
      this.btn(W - 50, 4, 40, P ? 30 : 22, soundOn ? "♪" : "–", function () { soundOn = !soundOn; }, { size: F.tiny, fill: C.indigoDark, stroke: C.brass, strokeW: 1 });
      var rel = R.reliability(s);
      var ships = th.fleet ? R.plural(s.fleet.ships.length, "ship") : (s.hulls.caravel + " caravel" + (s.hulls.caravel === 1 ? "" : "s") + (s.hulls.nao ? " · " + R.plural(s.hulls.nao, "nao") : ""));
      var chips = [
        { k: "Chart reliability", v: rel + "%", frac: rel / 100, mark: th.goal / 100, color: C.green, sub: "goal " + th.goal + "%" },
        { k: th.rival + " progress", v: Math.round(s.rival) + "%", frac: s.rival / 100, color: C.crimson, bad: s.rival >= 75 },
        { k: th.treasuryWord, v: s.treasury + " " + th.coinShort, bad: !th.fleet && s.treasury < 60 },
        { k: th.favorWord, v: s.favor + "%", frac: s.favor / 100, color: C.brass, bad: s.favor < 25 },
        { k: th.fleet ? "Ships left" : "Hulls in harbor", v: ships, bad: th.fleet ? s.fleet.ships.length < 2 : s.hulls.caravel + s.hulls.nao === 0 }
      ];
      if (th.fleet) chips.push({ k: "Food aboard", v: Math.floor(s.voyage ? s.voyage.stores : s.fleet.stores) + " wks", bad: (s.voyage ? s.voyage.stores : s.fleet.stores) < 5 });
      var cols = P ? 3 : chips.length, cw = (W - 28 - (cols - 1) * 8) / cols, ch = P ? 58 : 50, y0 = P ? 34 : 26;
      chips.forEach(function (c, i) {
        var x = 14 + (i % cols) * (cw + 8), y = y0 + Math.floor(i / cols) * ch;
        self.T(x, y, c.k.toUpperCase(), F.tiny - 3, CSS.hudMuted, { bold: true, mono: true });
        var v = self.T(x, y + 14, c.v, F.big - 3, c.bad ? CSS.bad : CSS.light, { bold: true });
        if (c.sub) self.T(x + v.width + 6, y + 20, c.sub, F.tiny - 3, CSS.hudMuted);
        if (c.frac != null) self.bar(x, y + ch - 12, cw - 8, 7, c.frac, c.color, c.mark, true);
      });
    }

    drawStep() {
      var st = this.nextStep(), L = this.layout(), W = this.W, self = this;
      var ready = !st.view && !st.warn;
      var b = this.btn(12, L.step.y, W - 24, L.step.h, (ready ? "✓ " : st.warn ? "⚠ " : "Next: ") + st.text + (st.view ? "  ▶" : ""), function () {
        if (!st.view) self.weighAnchor(); else self.setView(st.view);
      }, { fill: ready ? C.green : st.warn ? C.crimson : C.gold, color: ready || st.warn ? CSS.light : CSS.sepia, stroke: C.sepia, strokeW: 2, size: this.F.small });
      if (!ready) this.tweens.add({ targets: b, alpha: 0.8, duration: 800, yoyo: true, repeat: -1 });
    }
    drawVoyageBar() {
      var L = this.layout(), W = this.W, s = this.s, v = s.voyage;
      var text = s.over ? (s.over.won ? "The campaign is over: your chart is laid before the court." : "The campaign is over.")
        : "At sea: " + (v.phase === "out" ? "bound for " + R.ref(R.L(s, v.target)) : "homeward bound") + " · day " + Math.round(v.day);
      this.box(12, L.step.y, W - 24, L.step.h, C.sepia, 1);
      this.T(W / 2, L.step.y + L.step.h / 2, text, this.F.small, CSS.light, { bold: true, origin: [0.5, 0.5] });
    }

    drawFooter() {
      var s = this.s, th = s.th, W = this.W, F = this.F, P = this.portrait, self = this, L = this.layout(), y = L.foot.y, fh = L.foot.h;
      this.box(0, y, W, fh, C.vellumDark);
      this.box(0, y, W, 2, C.ochre);
      if (s.voyage) {
        this.T(W / 2, y + fh / 2, "The fleet is at sea. Watch the chart: the gold dashes show where the pilot thinks the ship is.", F.small, CSS.sepia, { bold: true, origin: [0.5, 0.5], align: "center", wrap: W - 40 });
        return;
      }
      if (s.over) {
        this.btn(12, y + 9, (W - 32) / 2, fh - 18 > 60 ? 52 : fh - 18, "Play another campaign", function () { self.s = null; self.modal = { kind: "title" }; }, { fill: C.indigo, size: F.btn });
        this.btn(20 + (W - 32) / 2, y + 9, (W - 32) / 2, fh - 18 > 60 ? 52 : fh - 18, "Back to the journeys", function () { GHG.finish(self, { won: !!s.over.won, summary: self.summary() }); }, { fill: C.crimson, size: F.btn });
        return;
      }
      var st = this.nextStep();
      var tabs = [["chart", "Master chart"], ["yard", th.fleet ? "Fleet stores" : "Shipyard"], ["ledger", "Ledger"]];
      var tw = P ? (W - 40) / 3 : 150, th2 = P ? 52 : fh - 18;
      tabs.forEach(function (t, i) {
        var on = self.view === t[0], nudge = !on && st.view === t[0];
        var r = self.btn(12 + i * (tw + 8), y + 8, tw, th2, t[1] + (nudge ? " ▶" : ""), function () { self.setView(t[0]); },
          { on: on, fill: nudge ? C.crimson : C.grey, stroke: nudge ? C.gold : null, strokeW: 3, size: F.small });
        if (nudge) self.tweens.add({ targets: r, alpha: 0.7, duration: 700, yoyo: true, repeat: -1 });
      });
      var bx = P ? 12 : 12 + 3 * (tw + 8) + 4, bw = W - bx - 12;
      var why = R.whyNotLaunch(s);
      this.btn(bx, P ? y + 66 : y + 9, bw, P ? 52 : th2, "Weigh anchor & log course  ▶", function () { self.weighAnchor(); },
        { fill: C.crimson, stroke: C.gold, strokeW: 3, size: F.btn, enabled: !why, why: why });
      if (this.flash) this.drawFlash(y);
    }
    drawFlash(y) {
      var W = this.W, F = this.F, self = this;
      var msg = this.T(26, 0, this.flash, F.small, CSS.light, { bold: true, wrap: W - 80 });
      var mh = msg.height + 18, my = y - mh - 6;
      var strip = this.box(12, my, W - 24, mh, C.sepia, 0.96, C.gold, 2);
      msg.y = my + 9;
      var x = this.T(W - 24, my + 7, "✕", F.small, CSS.light, { origin: [1, 0] });
      strip.setDepth(5); msg.setDepth(6); x.setDepth(6);
      strip.setInteractive({ useHandCursor: true });
      strip.on("pointerup", function () { self.flash = ""; self.refresh(); });
    }

    // ---------- the master chart ----------
    shiftLon(lon) { return this.s.th.shift && lon > 0 ? lon - 360 : lon; }
    viewBounds(b, vw) {
      var k = b.h / vw.latSpan, lonSpan = b.w / k;
      return { k: k, x0: vw.cx - lonSpan / 2, x1: vw.cx + lonSpan / 2, y0: vw.cy - vw.latSpan / 2, y1: vw.cy + vw.latSpan / 2 };
    }
    // Points the chart should show right now.
    focusPts() {
      var s = this.s, self = this, pts = [];
      var v = s.voyage;
      if (this.legPts) return this.legPts.map(function (p) { return { lon: self.shiftLon(p.lon), lat: p.lat }; });
      if (v) { pts.push(v.pos); }
      else if (s.plan && s.plan.target) {
        R.chain(s, s.plan.target).forEach(function (l) { pts.push(R.chartPos(s, l.id).lon != null ? R.chartPos(s, l.id) : l); });
        var st = R.L(s, R.startId(s));
        if (st && s.th.fleet) pts.push(st);
        if (!s.th.fleet && pts.length === 1) { var p0 = R.L(s, R.chain(s, s.plan.target)[0].prev || "home"); if (p0) pts.push(p0); }
      }
      return pts.map(function (p) { return { lon: self.shiftLon(p.lon), lat: p.lat }; });
    }
    chooseView(b) {
      var th = this.s.th, views = th.views;
      if (this.viewOverride && !this.s.voyage) { var o = views.filter(function (x) { return x.id === this.viewOverride; }, this)[0]; if (o) return o; }
      var pts = this.focusPts(), self = this;
      var sorted = views.slice().sort(function (a, c) { return a.latSpan - c.latSpan; });
      for (var i = 0; i < sorted.length; i++) {
        var bd = self.viewBounds(b, sorted[i]), m = 1.5;
        if (pts.every(function (p) { return p.lon > bd.x0 + m && p.lon < bd.x1 - m && p.lat > bd.y0 + m && p.lat < bd.y1 - m; })) return sorted[i];
      }
      return sorted[sorted.length - 1];
    }

    drawChart(b) {
      var s = this.s, th = s.th, F = this.F, self = this, maps = this.M[th.id] || { known: [], runs: {}, isles: {} };
      var vw = this.chooseView(b), bd = this.viewBounds(b, vw);
      this.curView = vw;
      var P = function (lon, lat) { return { x: b.x + (self.shiftLon(lon) - bd.x0) * bd.k, y: b.y + (bd.y1 - lat) * bd.k }; };
      var Praw = function (x, lat) { return { x: b.x + (x - bd.x0) * bd.k, y: b.y + (bd.y1 - lat) * bd.k }; };
      this.P = P; this.chartBox = b;
      this.box(b.x, b.y, b.w, b.h, C.vellum, 1, C.sepia, 3);
      var cont = this.add_(this.add.container(0, 0));
      var mg = this.make.graphics({ x: 0, y: 0, add: false });
      mg.fillStyle(0xffffff); mg.fillRect(b.x + 2, b.y + 2, b.w - 4, b.h - 4);
      cont.setMask(mg.createGeometryMask());
      this.objs.push(mg);
      this.chartCont = cont;
      var g = this.add.graphics(); cont.add(g);
      var CT = function (x, y, str, size, color, opts) { var t = self.add.text(x, y, str, self.textStyle(size, color, opts)); if (opts && opts.origin) t.setOrigin(opts.origin[0], opts.origin[1]); cont.add(t); return t; };
      this.CT = CT;

      // rhumb lines from two compass roses
      this.rose(g, b.x + b.w * 0.3, b.y + b.h * 0.42, 34, 0.25, C.sepia, b.w * 1.2);
      this.rose(g, b.x + b.w * 0.78, b.y + b.h * 0.75, 26, 0.25, C.sepia, b.w * 0.9);
      // parallels every 10 degrees
      for (var la = -60; la <= 60; la += 10) {
        if (la < bd.y0 || la > bd.y1) continue;
        var py = b.y + (bd.y1 - la) * bd.k;
        g.lineStyle(la === 0 ? 2 : 1, C.indigo, la === 0 ? 0.45 : 0.18);
        g.lineBetween(b.x, py, b.x + b.w, py);
        CT(b.x + 6, py - (F.label + 4), la === 0 ? "Equator" : Math.abs(la) + "°" + (la > 0 ? "N" : "S"), F.label - 2, CSS.indigo, { italic: true });
      }
      // Tordesillas line, 370 leagues west of the Cape Verde Islands (about 46.5°W)
      if (s.tordesillas) {
        var tx = P(-46.5, 0).x;
        g.lineStyle(2, C.crimson, 0.6);
        for (var ty = b.y; ty < b.y + b.h; ty += 14) g.lineBetween(tx, ty, tx, ty + 8);
        CT(tx + 4, b.y + b.h * 0.12, "Tordesillas line (1494)\n◀ Spain | Portugal ▶", F.label - 1, CSS.crimson, { bold: true });
      }
      // Ptolemy and other old guesses
      var ghostLabels = [];
      (th.ghosts || []).forEach(function (gh) {
        g.lineStyle(2, C.ochre, 0.55);
        for (var i = 1; i < gh.pts.length; i++) {
          var a = P(gh.pts[i - 1][0], gh.pts[i - 1][1]), c = P(gh.pts[i][0], gh.pts[i][1]);
          self.dash(g, a.x, a.y, c.x, c.y, 7, 6);
        }
        var m = gh.pts[Math.floor(gh.pts.length / 2)], mp = P(m[0], m[1]);
        ghostLabels.push({ x: mp.x, y: mp.y, text: gh.label, pri: -1, color: CSS.ochre, italic: true, plain: true });
      });
      // land the crown already knew
      (maps.known || []).forEach(function (ring) {
        g.fillStyle(C.land, 0.85);
        var pts = [];
        for (var i = 0; i < ring.length; i += 2) pts.push(Praw(self.shiftLon(ring[i]), ring[i + 1]));
        g.fillPoints(pts, true);
      });
      g.lineStyle(1.5, C.sepia, 0.85);
      (maps.knownCoast || []).forEach(function (ln) {
        var pts = [];
        for (var i = 0; i < ln.length; i += 2) pts.push(Praw(self.shiftLon(ln[i]), ln[i + 1]));
        g.strokePoints(pts, false);
      });
      // the real coast, shown faintly once the campaign is over
      if (s.over) this.drawTruth(g, maps, Praw);
      // charted coast and islands
      this.drawCharted(g, maps, Praw, CT);
      this.labels = this.labels.concat(ghostLabels);
      // planned route
      if (!s.voyage && !s.over && s.plan.target) this.drawPlan(g);
      // trails of this voyage
      this.trail.forEach(function (tr) { self.drawTrail(g, tr); });
      // home port
      var hp = s.th.fleet ? null : s.th.home;
      if (hp) { var h = P(hp.lon, hp.lat); this.castle(g, h.x, h.y, C.crimson); this.labels.push({ x: h.x, y: h.y, text: hp.name + " (home)", pri: 9, color: CSS.crimson }); }
      if (th.fleet && !s.voyage && s.fleet.at !== "home0") { var fp = R.chartPos(s, s.fleet.at), fq = P(fp.lon, fp.lat); this.shipIcon(g, fq.x + 10, fq.y - 6, C.crimson); }
      // cartouche
      var title = th.fleet ? "Rutter of the Armada de Molucca" : th.id === "portugal" ? "Padrão Real" : "Carta Real de Castilla";
      var ct = CT(b.x + b.w - 10, b.y + 8, title, F.small, CSS.crimson, { display: true, bold: true, origin: [1, 0] });
      var cv = CT(b.x + b.w - 10, b.y + 10 + ct.height, vw.name, F.label - 1, CSS.indigo, { italic: true, origin: [1, 0] });
      var bw0 = Math.max(ct.width, cv.width);
      this.placeLabels(CT, b, [{ x: b.x + b.w - 14 - bw0, y: b.y + 4, w: bw0 + 10, h: ct.height + cv.height + 8 }, { x: b.x + 4, y: b.y + 4, w: this.portrait ? 306 : 256, h: this.portrait ? 44 : 34 }]);
      // view switcher
      if (th.views.length > 1 && !s.voyage) {
        var nextV = th.views[(th.views.indexOf(vw) + 1) % th.views.length];
        this.btn(b.x + 8, b.y + 8, this.portrait ? 300 : 250, this.portrait ? 38 : 28, "🔍 Show: " + nextV.name, function () { self.viewOverride = nextV.id; }, { size: F.tiny, fill: C.indigo });
      }
      this.legend(b);
    }
    legend(b) {
      var F = this.F, x = b.x + b.w - 8, y = b.y + b.h - 8, items = [["sound", "Sound"], ["doubtful", "Doubtful ?"], ["false", "False !"]];
      var size = F.label - 2, rowH = size + 6, w = this.portrait ? 170 : 128, h = items.length * rowH + 10;
      this.box(x - w, y - h, w, h, C.vellum, 0.9, C.ochre, 1);
      var self = this;
      items.forEach(function (it, i) {
        var yy = y - h + 6 + i * rowH + rowH / 2;
        self.box(x - w + 8, yy - 2, 22, 4, GRADE[it[0]].hex);
        self.T(x - w + 36, yy, it[1], size, GRADE[it[0]].color, { bold: true, origin: [0, 0.5] });
      });
    }
    dash(g, x1, y1, x2, y2, on, off) {
      var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy), n = Math.max(1, Math.floor(len / (on + off)));
      for (var i = 0; i < n; i++) {
        var a = (i * (on + off)) / len, c = Math.min(1, (i * (on + off) + on) / len);
        g.lineBetween(x1 + dx * a, y1 + dy * a, x1 + dx * c, y1 + dy * c);
      }
    }
    castle(g, x, y, color) {
      g.fillStyle(color, 1); g.fillRect(x - 5, y - 5, 10, 8);
      g.fillRect(x - 6, y - 8, 3, 3); g.fillRect(x - 1, y - 8, 3, 3); g.fillRect(x + 4, y - 8, 3, 3);
    }
    shipIcon(g, x, y, color, scale) {
      var k = scale || 1;
      g.fillStyle(C.sepia, 1);
      g.fillTriangle(x - 9 * k, y, x + 9 * k, y, x + 5 * k, y + 5 * k);
      g.fillTriangle(x - 9 * k, y, x - 5 * k, y + 5 * k, x + 5 * k, y + 5 * k);
      g.fillStyle(color || C.vellum, 1);
      g.fillTriangle(x - 1 * k, y - 1 * k, x - 1 * k, y - 15 * k, x + 8 * k, y - 3 * k);
      g.lineStyle(1.5, C.sepia, 1); g.lineBetween(x - 1 * k, y, x - 1 * k, y - 16 * k);
    }
    marker(g, kind, x, y, color) {
      g.fillStyle(color, 1); g.lineStyle(1.5, color, 1);
      if (kind === "port") this.castle(g, x, y + 2, color);
      else if (kind === "river") { g.fillCircle(x, y, 4); g.lineBetween(x - 6, y + 6, x + 6, y + 6); }
      else if (kind === "isle") { g.strokeCircle(x, y, 6); g.fillCircle(x, y, 2.5); }
      else if (kind === "strait") { g.fillTriangle(x - 6, y - 5, x - 6, y + 5, x + 6, y); }
      else { // a cape: a little padrão pillar with a cross
        g.fillRect(x - 2, y - 8, 4, 10); g.fillRect(x - 5, y - 6, 10, 2);
      }
    }

    // ink the charted coastline: between charted landmarks, shifted by their chart errors
    drawCharted(g, maps, Praw, CT) {
      var s = this.s, th = s.th, self = this;
      this.labels = [];
      var off = function (id) { var e = s.lm[id]; if (!e || e.status === "known") return { x: 0, y: 0 }; return { x: R.lonErr(s, id), y: e.lat }; };
      Object.keys(maps.runs || {}).forEach(function (rid) {
        var run = maps.runs[rid], pts = run.p, n = pts.length / 2;
        var lms = th.landmarks.filter(function (l) { return l.run === rid; });
        lms.forEach(function (l, k) {
          if (!s.lm[l.id]) return;
          var prevOnRun = k ? lms[k - 1] : null;
          var i1 = run.at[l.id], i0, o0, o1 = off(l.id);
          if (!prevOnRun) { i0 = 0; o0 = o1; }
          else if (s.lm[prevOnRun.id]) { i0 = run.at[prevOnRun.id]; o0 = off(prevOnRun.id); }
          else { i0 = Math.max(0, i1 - 3); o0 = o1; }
          var i2 = (k === lms.length - 1) ? n - 1 : i1;
          var gr = R.grade(s, l.id);
          var col = GRADE[gr] ? GRADE[gr].hex : C.sepia;
          var line = [];
          for (var i = i0; i <= i2; i++) {
            var t = i1 === i0 ? 1 : Math.min(1, (i - i0) / (i1 - i0));
            line.push(Praw(self.shiftLon(pts[2 * i]) + o0.x + (o1.x - o0.x) * t, pts[2 * i + 1] + o0.y + (o1.y - o0.y) * t));
          }
          // hatching on the land side, portolan style
          g.lineStyle(1, C.sepia, 0.35);
          for (var h = 1; h < line.length; h += 1) {
            var a = line[h - 1], c = line[h], dx = c.x - a.x, dy = c.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
            g.lineBetween(c.x, c.y, c.x - dy / len * 5, c.y + dx / len * 5);
          }
          g.lineStyle(gr === "sound" ? 2.5 : 2, gr === "sound" ? C.sepia : col, 1);
          if (gr === "false") for (var d = 1; d < line.length; d++) self.dash(g, line[d - 1].x, line[d - 1].y, line[d].x, line[d].y, 5, 4);
          else g.strokePoints(line, false);
        });
      });
      // islands
      th.landmarks.forEach(function (l) {
        if (!s.lm[l.id] || l.known) return;
        var rings = (maps.isles || {})[l.id], o = off(l.id), gr = R.grade(s, l.id), col = GRADE[gr] ? GRADE[gr].hex : C.sepia;
        if (rings) rings.forEach(function (ring) {
          var pts = [];
          for (var i = 0; i < ring.length; i += 2) pts.push(Praw(self.shiftLon(ring[i]) + o.x, ring[i + 1] + o.y));
          g.fillStyle(C.land, 1); g.fillPoints(pts, true);
          g.lineStyle(gr === "sound" ? 2 : 1.6, gr === "sound" ? C.sepia : col, 1); g.strokePoints(pts, true);
        });
        else if (l.isle) {
          var cp = self.P(l.lon + o.x, l.lat + o.y);
          g.fillStyle(C.land, 1); g.fillCircle(cp.x, cp.y, 4); g.lineStyle(1.5, col, 1); g.strokeCircle(cp.x, cp.y, 4);
        }
      });
      // markers and labels
      var targets = s.voyage || s.over ? [] : R.targets(s);
      var tIds = targets.map(function (t) { return t.id; });
      th.landmarks.forEach(function (l) {
        if (l.final) return;
        var e = s.lm[l.id], sel = s.plan && s.plan.target === l.id && !s.voyage;
        if (e) {
          var cp = R.chartPos(s, l.id), p = self.P(cp.lon, cp.lat), gr = R.grade(s, l.id);
          var col = GRADE[gr] ? GRADE[gr].hex : C.sepia;
          self.marker(g, l.kind, p.x, p.y, gr === "sound" || gr === "known" ? C.sepia : col);
          if (gr === "doubtful" || gr === "false") CT(p.x + 5, p.y - 20, gr === "false" ? "!" : "?", self.F.label + 2, GRADE[gr].color, { bold: true });
          if (sel) { g.lineStyle(3, C.gold, 1); g.strokeCircle(p.x, p.y, 12); }
          self.labels.push({ x: p.x, y: p.y, text: l.name, pri: (sel ? 10 : 0) + (l.w || 0) + (l.known ? -1 : 2), color: gr === "false" ? CSS.crimson : CSS.sepia, id: l.id });
        } else if (tIds.indexOf(l.id) >= 0) {
          // a rumored landmark you could sail to
          var q = self.P(l.lon, l.lat);
          g.lineStyle(sel ? 3 : 1.5, sel ? C.crimson : C.ochre, sel ? 1 : 0.9);
          g.strokeCircle(q.x, q.y, sel ? 11 : 8);
          CT(q.x, q.y, "?", self.F.label, sel ? CSS.crimson : CSS.ochre, { bold: true, origin: [0.5, 0.5] });
          self.labels.push({ x: q.x, y: q.y, text: l.name + "?", pri: sel ? 11 : 1, color: sel ? CSS.crimson : CSS.ochre, italic: true, id: l.id });
        }
      });
    }
    drawTruth(g, maps, Praw) {
      var self = this;
      g.lineStyle(1.5, C.indigo, 0.5);
      Object.keys(maps.runs || {}).forEach(function (rid) {
        var p = maps.runs[rid].p, pts = [];
        for (var i = 0; i < p.length; i += 2) pts.push(Praw(self.shiftLon(p[i]), p[i + 1]));
        for (var k = 1; k < pts.length; k += 2) g.lineBetween(pts[k - 1].x, pts[k - 1].y, pts[k].x, pts[k].y);
      });
      Object.keys(maps.isles || {}).forEach(function (id) {
        maps.isles[id].forEach(function (ring) {
          var pts = [];
          for (var i = 0; i < ring.length; i += 2) pts.push(Praw(self.shiftLon(ring[i]), ring[i + 1]));
          g.strokePoints(pts, true);
        });
      });
    }
    // labels that don't overlap: most important first
    placeLabels(CT, b, blocked) {
      var F = this.F, placed = (blocked || []).slice(), size = F.label;
      var list = this.labels.slice().sort(function (a, c) { return c.pri - a.pri; });
      list.forEach(function (lb) {
        var probe = CT(0, 0, lb.text, lb.plain ? size - 1 : size, lb.color, { bold: !lb.plain, italic: lb.italic, stroke: "#f1e5c8", strokeW: 4, wrap: lb.plain ? 190 : null });
        var w = probe.width, h = probe.height;
        var opts = [[10, -h / 2], [-10 - w, -h / 2], [-w / 2, 8], [-w / 2, -h - 10], [10, -h - 4], [-10 - w, 4]];
        var ok = null;
        for (var i = 0; i < opts.length && !ok; i++) {
          var r = { x: lb.x + opts[i][0], y: lb.y + opts[i][1], w: w, h: h };
          if (r.x < b.x + 2 || r.x + w > b.x + b.w - 2 || r.y < b.y + 2 || r.y + h > b.y + b.h - 2) continue;
          if (placed.every(function (p) { return r.x > p.x + p.w + 2 || r.x + r.w < p.x - 2 || r.y > p.y + p.h || r.y + r.h < p.y; })) ok = r;
        }
        if (!ok) { probe.destroy(); return; }
        probe.setPosition(ok.x, ok.y);
        placed.push(ok);
      });
    }
    drawPlan(g) {
      var s = this.s, self = this, segs = R.estimate(s).segs, P = this.P;
      g.lineStyle(2.5, C.crimson, 0.85);
      segs.forEach(function (sg) {
        // the pilot plans with the chart: charted landmarks are where the chart shows them
        var pts = sg.pts.map(function (p, i) {
          var id = i === 0 ? sg.from : i === sg.pts.length - 1 ? sg.to : null;
          var cp = id && s.lm[id] ? R.chartPos(s, id) : p;
          return P(cp.lon, cp.lat);
        });
        for (var i = 1; i < pts.length; i++) self.dash(g, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y, sg.ocean ? 4 : 9, sg.ocean ? 5 : 4);
      });
    }
    drawTrail(g, tr) {
      var P = this.P, i;
      g.lineStyle(2, C.indigo, 0.8);
      for (i = 1; i < tr.pts.length; i++) { var a = P(tr.pts[i - 1].lon, tr.pts[i - 1].lat), b = P(tr.pts[i].lon, tr.pts[i].lat); g.lineBetween(a.x, a.y, b.x, b.y); }
      g.lineStyle(2, C.brass, 0.95);
      var e0 = P(tr.e0.lon, tr.e0.lat), e1 = P(tr.e1.lon, tr.e1.lat);
      this.dash(g, e0.x, e0.y, e1.x, e1.y, 5, 4);
    }

    // ---------- the Cosmographer's Desk: plan the voyage ----------
    drawDesk(b) {
      var s = this.s, th = s.th, p = s.plan, F = this.F, self = this, P = this.portrait;
      this.box(b.x, b.y, b.w, b.h, C.vellumDark, 1, C.ochre, 1);
      var x = b.x + 12, w = b.w - 24, y = b.y + 8;
      this.heading(x, y, "1 · CHOOSE A TARGET");
      y += F.tiny + 8;
      var ts = R.targets(s);
      if (!this.tpage) this.tpage = 0;
      var per = 3, pages = Math.ceil(ts.length / per);
      if (this.tpage >= pages) this.tpage = 0;
      var bh = P ? 58 : 44;
      ts.slice(this.tpage * per, this.tpage * per + per).forEach(function (t) {
        var l = R.L(s, t.id), gr = R.grade(s, t.id);
        var sub = t.kind === "resurvey" ? "Resurvey: chart says " + GRADE[gr].word.toLowerCase() : (t.steps > 1 ? "charts " + t.steps + " new landmarks" : "charts 1 new landmark") + (l.oceanOnly ? " · open sea" : "");
        self.btn(x, y, w, bh, l.name, function () { s.plan.target = t.id; self.viewOverride = null; self.autoStores(); },
          { on: p.target === t.id, fill: t.kind === "resurvey" ? C.ochre : C.indigo, sub: sub, size: F.small, subSize: F.tiny - 1 });
        y += bh + 6;
      });
      if (pages > 1) {
        this.btn(x, y, w, P ? 40 : 30, "More targets (" + (this.tpage + 1) + " of " + pages + ") ▶", function () { self.tpage = (self.tpage + 1) % pages; }, { size: F.tiny, fill: C.grey });
        y += (P ? 40 : 30) + 6;
      }
      if (!ts.length) { this.T(x, y, "Nothing left to chart: every landmark is sound.", F.small, CSS.green, { wrap: w }); y += 40; }
      y += 4;
      this.heading(x, y, "2 · HOW TO SAIL");
      y += F.tiny + 8;
      var est = R.estimate(s);
      var canOcean = est && est.segs.some(function (g) { return R.L(s, g.to).ocean && !R.L(s, g.to).oceanOnly; });
      var dw = (w - 8) / 2, dh = P ? 66 : 54;
      this.btn(x, y, dw, dh, "Hug the coast", function () { p.doctrine = "coast"; self.autoStores(); }, { on: p.doctrine === "coast", sub: "slow; resurveys", size: F.small, subSize: F.tiny - 1 });
      this.btn(x + dw + 8, y, dw, dh, "Open sea", function () { p.doctrine = "ocean"; self.autoStores(); },
        { on: p.doctrine === "ocean", sub: "fast; drifts more", size: F.small, subSize: F.tiny - 1, enabled: !!canOcean,
          why: "On this route every leg must follow the coast (or is already open sea)." });
      y += dh + 10;
      if (est) {
        this.heading(x, y, "3 · THE PILOT'S ESTIMATE");
        y += F.tiny + 6;
        var lines = th.fleet
          ? ["About " + est.out + " days at sea" + (est.open ? " (" + est.open + " on the open sea)" : "") + ".", "Food needed: about " + R.storesNeeded(s) + " weeks. Aboard: " + Math.floor(s.fleet.stores) + "."]
          : (P ? ["Out " + est.out + " days, home " + est.back + " · food " + R.storesNeeded(s) + " wks (loaded " + p.stores + ")"]
            : ["Out about " + est.out + " days, home about " + est.back + ".", "Food needed: about " + R.storesNeeded(s) + " weeks. Loaded: " + p.stores + "."]);
        if (est.maxOpen > 42) lines.push("⚠ " + est.maxOpen + " days with no landfall: scurvy is likely.");
        this.T(x, y, lines.join("\n"), F.small - 1, CSS.sepia, { wrap: w, lineSpacing: 3 });
      }
    }
    autoStores() {
      var s = this.s;
      if (s.th.fleet) return;
      var p = s.plan, need = R.storesNeeded(s, p), cap = R.capacity(s, p);
      if (p.stores < need) p.stores = Math.min(cap, need);
    }

    // ---------- the shipyard ----------
    drawYard(b) {
      var s = this.s, th = s.th;
      if (th.fleet) return this.drawFleetStores(b);
      var p = s.plan, F = this.F, self = this, P = this.portrait;
      this.box(b.x, b.y, b.w, b.h, C.vellumDark, 1, C.ochre, 1);
      var colW = P ? b.w - 24 : (b.w - 36) / 2, x = b.x + 12, y = b.y + 10, sh = P ? 42 : 36, gap = P ? 8 : 7;
      this.heading(x, y, "THIS VOYAGE'S FLEET");
      y += F.tiny + 10;
      var why = function (m) { self.explain(m); };
      this.stepper(x, y, colW, sh, "Caravels (have " + s.hulls.caravel + ")", String(p.caravel), function () { why(R.setShips(s, "caravel", -1)); }, function () { why(R.setShips(s, "caravel", 1)); self.autoStores(); });
      y += sh + gap;
      this.stepper(x, y, colW, sh, "Naos (have " + s.hulls.nao + ")", String(p.nao), function () { why(R.setShips(s, "nao", -1)); }, function () { why(R.setShips(s, "nao", 1)); self.autoStores(); });
      y += sh + gap;
      var need = R.storesNeeded(s), cap = R.capacity(s, p);
      this.stepper(x, y, colW, sh, "Stores (weeks)", String(p.stores), function () { why(R.setStores(s, -1)); }, function () { why(R.setStores(s, 1)); });
      y += sh + 2;
      this.T(x, y, "Need about " + need + " · holds take " + cap + (p.stores < need ? "  ⚠ too few!" : ""), F.tiny, p.stores < need ? CSS.crimson : CSS.muted, { bold: p.stores < need });
      y += F.tiny + gap + 2;
      this.stepper(x, y, colW, sh, "Spare oak & pitch", String(p.timber), function () { why(R.setTimber(s, -1)); }, function () { why(R.setTimber(s, 1)); });
      y += sh + gap;
      this.btn(x, y, colW, sh, p.goods ? "Trade goods aboard (" + RULES.goodsCost + " " + th.coinShort + ")" : "Take trade goods? (" + RULES.goodsCost + " " + th.coinShort + ")", function () { p.goods = !p.goods; },
        { on: p.goods, fill: C.grey, size: F.small });
      y += sh + gap;
      var cost = R.planCost(s);
      if (P) {
        this.T(x, y, "Cost: " + cost + " of your " + s.treasury + " " + th.coinShort, F.body, cost > s.treasury ? CSS.crimson : CSS.sepia, { bold: true });
        y += F.body + 14;
      } else {
        this.T(x, y, "Cost of this voyage: " + cost + " " + th.coin + "\nTreasury: " + s.treasury + " " + th.coin, F.body, cost > s.treasury ? CSS.crimson : CSS.sepia, { bold: true, lineSpacing: 3 });
        y += F.body * 2 + 18;
        this.T(x, y, "Caravel: quick, good on coasts, 10 weeks of food.\nNao: slower, but holds 24 weeks of food.", F.tiny, CSS.muted, { wrap: colW, lineSpacing: 2 });
      }
      // right column (or below on a phone)
      var x2 = P ? x : b.x + 24 + colW, y2 = P ? y + 6 : b.y + 10;
      this.heading(x2, y2, "INSTRUMENTS · RELEASED BY THE COURT");
      y2 += F.tiny + 8;
      var ih = P ? 62 : 52, bwI = P ? 140 : 108;
      R.INSTRUMENTS.forEach(function (ins) {
        var w2 = colW, why2 = R.whyNotInst(s, ins), have = s.inst[ins.id];
        var avail = R.instAvailable(s, ins);
        self.box(x2, y2, w2, ih - 4, have ? 0xdde3cf : C.vellum, 1, have ? C.green : C.ochre, 1);
        var rowBox = self.objs[self.objs.length - 1];
        rowBox.setInteractive({ useHandCursor: true });
        rowBox.on("pointerup", function () { self.explain(ins.name + ": " + ins.what); });
        self.T(x2 + 8, y2 + 4, ins.name + (have ? "  ✓ aboard" : ""), F.small, have ? CSS.green : CSS.sepia, { bold: true });
        self.T(x2 + 8, y2 + 6 + F.small, ins.short + " ⓘ", F.tiny - (P ? 2 : 0), CSS.muted, { wrap: w2 - (have ? 16 : bwI + 22), lineSpacing: 1 });
        if (!have) self.btn(x2 + w2 - bwI - 8, y2 + 6, bwI, ih - 16, avail ? "Buy " + ins.cost : "From " + ins.from, function () { self.explain(R.buyInst(s, ins.id)); quill(); },
          { enabled: !why2, why: why2, size: F.tiny, fill: C.indigo, sub: avail && ins.favor ? "needs " + ins.favor + "% favor" : null, subSize: F.tiny - 4 });
        y2 += ih;
      });
      y2 += 4;
      this.heading(x2, y2, "NEW HULLS");
      y2 += F.tiny + 6;
      var hw = (colW - 8) / 2;
      ["caravel", "nao"].forEach(function (t, i) {
        var wh = R.whyNotHull(s, t);
        self.btn(x2 + i * (hw + 8), y2, hw, P ? 56 : 40, "Buy a " + R.HULL[t].short.toLowerCase() + ": " + RULES.buy[t] + " " + th.coinShort, function () { self.explain(R.buyHull(s, t)); }, { enabled: !wh, why: wh, size: F.tiny });
      });
    }
    drawFleetStores(b) {
      var s = this.s, f = s.fleet, F = this.F, self = this, P = this.portrait, th = s.th;
      this.box(b.x, b.y, b.w, b.h, C.vellumDark, 1, C.ochre, 1);
      var colW = P ? b.w - 24 : (b.w - 36) / 2, x = b.x + 12, y = b.y + 10;
      var here = R.L(s, f.at);
      this.heading(x, y, "AT ANCHOR: " + (f.at === "home0" ? "SANLÚCAR, SPAIN" : here.name.toUpperCase()));
      y += F.tiny + 10;
      f.ships.forEach(function (sh) {
        self.T(x, y, "⛵ " + sh.name + " (" + R.HULL[sh.type].short.toLowerCase() + ")", F.body, CSS.sepia, { bold: true });
        y += F.body + 8;
      });
      y += 6;
      var cap = R.capacity(s, s.plan);
      this.T(x, y, "Food aboard: " + Math.floor(f.stores) + " of " + cap + " weeks", F.body, CSS.sepia, { bold: true });
      this.bar(x, y + F.body + 6, colW, 12, f.stores / cap, C.brass);
      y += F.body + 28;
      this.T(x, y, "Crew health: " + Math.round(f.health) + "%", F.body, f.health < 50 ? CSS.crimson : CSS.sepia, { bold: true });
      this.bar(x, y + F.body + 6, colW, 12, f.health / 100, C.green);
      y += F.body + 28;
      this.T(x, y, "Hulls: " + Math.round(f.hull) + "%", F.body, f.hull < 50 ? CSS.crimson : CSS.sepia, { bold: true });
      this.bar(x, y + F.body + 6, colW, 12, f.hull / 100, C.indigo);
      var x2 = P ? x : b.x + 24 + colW, y2 = P ? y + F.body + 40 : b.y + 10;
      this.heading(x2, y2, "WHAT YOU CAN DO HERE");
      y2 += F.tiny + 10;
      var bh = P ? 64 : 50;
      var w1 = R.whyNotBuyStores(s);
      this.btn(x2, y2, colW, bh, "Trade for 1 week of food", function () { self.explain(R.buyStores(s)); }, { enabled: !w1, why: w1, sub: "costs 4 trade goods (you have " + s.treasury + ")", size: F.small });
      y2 += bh + 8;
      this.btn(x2, y2, colW, bh, "Fill the holds", function () { var m; while (!R.whyNotBuyStores(s)) m = R.buyStores(s); }, { enabled: !w1, why: w1, sub: "buy as much as fits", size: F.small });
      y2 += bh + 8;
      var w2 = R.whyNotCareen(s);
      this.btn(x2, y2, colW, bh, "Careen the ships", function () { self.explain(R.careen(s)); creak(); }, { enabled: !w2, why: w2, sub: "hulls +30, takes a week", size: F.small });
      y2 += bh + 14;
      this.T(x2, y2, "Instruments aboard: " + R.INSTRUMENTS.filter(function (i) { return s.inst[i.id]; }).map(function (i) { return i.name; }).join(", ") + ".", F.small - 1, CSS.muted, { wrap: colW });
    }

    // ---------- the ledger ----------
    drawLedger(b) {
      var s = this.s, th = s.th, F = this.F, self = this, P = this.portrait;
      this.box(b.x, b.y, b.w, b.h, C.vellumDark, 1, C.ochre, 1);
      var colW = P ? b.w - 24 : (b.w - 36) * 0.47, x = b.x + 12, y = b.y + 10;
      this.heading(x, y, "THE MASTER CHART · OFF FROM THE TRUTH BY");
      y += F.tiny + 8;
      var rowH = P ? F.small + 12 : F.small + 7;
      th.landmarks.forEach(function (l) {
        if (l.known || l.final) return;
        var gr = R.grade(s, l.id), e = s.lm[l.id];
        self.T(x, y, l.name, F.small - 1, gr === "unknown" ? CSS.muted : CSS.sepia, { bold: gr !== "unknown" });
        var right = gr === "unknown" ? "not charted" : GRADE[gr].word + " · " + R.fmtDeg(R.lonErr(s, l.id)) + R.ew(R.lonErr(s, l.id)).slice(0, 2).toUpperCase().trim() + ", " + R.fmtDeg(e.lat) + R.ns(e.lat).slice(0, 2).toUpperCase().trim();
        self.T(x + colW, y, right, F.small - 2, GRADE[gr].color, { bold: true, origin: [1, 0] });
        y += rowH;
      });
      y += 6;
      this.T(x, y, "Longitude errors are inherited: a landmark measured from a misplaced one is misplaced too. Fix the first and the rest move with it.", F.tiny - 1, CSS.muted, { wrap: colW, lineSpacing: 2 });
      // right page: facts
      var x2 = P ? x : b.x + 24 + colW, w2 = P ? colW : b.w - 36 - colW, y2 = P ? y + 70 : b.y + 10, h2 = (b.y + b.h) - y2 - (P ? 60 : 46);
      var entries = s.ledger.slice().reverse();
      this.heading(x2, y2, "WHAT YOU HAVE LEARNED (" + entries.length + ")");
      y2 += F.tiny + 8;
      if (!entries.length) { this.T(x2, y2, "Nothing yet. Every fact you read on a card is kept here.", F.small, CSS.muted, { wrap: w2 }); return; }
      // fill pages greedily
      var pages = [], cur = [], used = 0;
      entries.forEach(function (en) {
        var t = self.add.text(0, 0, en.text, self.textStyle(F.small - 1, CSS.sepia, { wrap: w2 - 16 })), hgt = t.height + F.tiny + 22;
        t.destroy();
        if (cur.length && used + hgt > h2) { pages.push(cur); cur = []; used = 0; }
        cur.push({ en: en, h: hgt }); used += hgt;
      });
      if (cur.length) pages.push(cur);
      if (this.ledgerPage >= pages.length) this.ledgerPage = 0;
      pages[this.ledgerPage].forEach(function (it) {
        self.box(x2, y2, w2, it.h - 6, C.vellum, 1, C.ochre, 1);
        self.T(x2 + 8, y2 + 4, it.en.title + " · " + it.en.when, F.tiny - 1, CSS.crimson, { bold: true, wrap: w2 - 16 });
        self.T(x2 + 8, y2 + 8 + F.tiny, it.en.text, F.small - 1, CSS.sepia, { wrap: w2 - 16 });
        y2 += it.h;
      });
      if (pages.length > 1) {
        var by = b.y + b.h - (P ? 54 : 40), bw = (w2 - 8) / 2;
        this.btn(x2, by, bw, P ? 44 : 32, "◀ Newer", function () { self.ledgerPage = Math.max(0, self.ledgerPage - 1); }, { enabled: this.ledgerPage > 0, size: F.tiny });
        this.btn(x2 + bw + 8, by, bw, P ? 44 : 32, "Older ▶ (" + (this.ledgerPage + 1) + "/" + pages.length + ")", function () { self.ledgerPage = Math.min(pages.length - 1, self.ledgerPage + 1); }, { enabled: this.ledgerPage < pages.length - 1, size: F.tiny });
      }
    }

    // ---------- at sea: the ship's log panel ----------
    drawLog(b) {
      var s = this.s, v = s.voyage, F = this.F, self = this;
      this.box(b.x, b.y, b.w, b.h, C.vellumDark, 1, C.ochre, 1);
      var x = b.x + 12, w = b.w - 24, y = b.y + 10;
      this.heading(x, y, "THE SHIP'S LOG · DAY " + Math.round(v.day));
      y += F.tiny + 10;
      this.T(x, y, v.ships.map(function (sh) { return "⛵ " + sh.name; }).join("\n") || "No ships left", F.small, CSS.sepia, { bold: true, lineSpacing: 3 });
      y += v.ships.length * (F.small + 4) + 12;
      var holdW = Math.max(1, v.ships.length ? v.ships.reduce(function (a, x2) { return a + RULES.cap[x2.type]; }, 0) / v.ships.length : 1);
      [["Food & water", R.plural(Math.max(0, Math.floor(v.stores)), "week"), v.stores / holdW, C.brass, v.stores < 3],
       ["Crew health", Math.round(v.health) + "%", v.health / 100, C.green, v.health < 50],
       ["Hull", Math.round(v.hull) + "%", v.hull / 100, C.indigo, v.hull < 45],
       ["Days since fresh food", String(Math.round(v.fresh)), v.fresh / 90, C.crimson, v.fresh > RULES.scurvyDays]
      ].forEach(function (r) {
        self.T(x, y, r[0], F.small, CSS.sepia);
        self.T(x + w, y, r[1], F.small, r[4] ? CSS.crimson : CSS.sepia, { bold: true, origin: [1, 0] });
        self.bar(x, y + F.small + 5, w, 9, r[2], r[3]);
        y += F.small + 24;
      });
      y += 4;
      if (v.found.length) {
        this.T(x, y, "In the rutter: " + v.found.map(function (id) { return R.L(s, id).name; }).join(", "), F.small - 1, CSS.green, { bold: true, wrap: w });
      } else this.T(x, y, "Nothing new in the rutter yet.", F.small - 1, CSS.muted, { wrap: w });
    }
    drawOverDesk(b) {
      var s = this.s, F = this.F;
      this.box(b.x, b.y, b.w, b.h, C.vellumDark, 1, C.ochre, 1);
      this.heading(b.x + 12, b.y + 10, "THE CHART AND THE TRUTH");
      this.T(b.x + 12, b.y + 20 + F.tiny, "The thin blue line on the chart is the real coast, as satellites map it today. Compare it with the ink your pilots drew.\n\nFinal chart reliability: " + R.reliability(s) + "%.", F.small, CSS.sepia, { wrap: b.w - 24 });
    }

    // ---------- the voyage ----------
    weighAnchor() {
      var s = this.s, why = R.whyNotLaunch(s);
      if (why) { this.explain(why); return; }
      var w = R.launch(s);
      if (w) { this.explain(w); return; }
      this.view = "chart"; this.flash = ""; this.trail = []; this.viewOverride = null;
      creak();
      this.refresh();
      var self = this;
      this.time.delayedCall(250, function () { self.stepVoyage(); });
    }
    stepVoyage() {
      var s = this.s, v = s.voyage, self = this;
      if (!v) return;
      if (v.done) { this.finishVoyage(); return; }
      var leg = R.sail(s);
      if (!leg) { v.done = true; this.finishVoyage(); return; }
      this.animateLeg(leg, function () {
        if (v.pending) { self.modal = { kind: "event", card: v.pending }; self.refresh(); }
        else self.afterCard();
      });
    }
    afterCard() {
      var s = this.s, self = this;
      this.modal = null;
      var res = R.arrive(s);
      if (!res) { this.finishVoyage(); return; }
      if (res.notes.length) this.flash = res.notes.join(" ");
      if (res.charted) {
        bell(); quill();
        this.modal = { kind: "landfall", id: res.charted };
        R.addLedger(s, "landmark", R.L(s, res.charted).name + " · " + R.L(s, res.charted).year + ", " + R.L(s, res.charted).who, R.L(s, res.charted).fact);
        this.refresh();
        return;
      }
      if (res.fixed) this.flash = (this.flash ? this.flash + " " : "") + "The pilot re-measured " + R.L(s, res.fixed).name + ": the chart there is now better.";
      this.refresh();
      this.time.delayedCall(res.notes.length || res.fixed ? 900 : 250, function () { self.stepVoyage(); });
    }
    animateLeg(leg, done) {
      var self = this, s = this.s;
      if (leg.hold) { done(); return; }
      var pts = leg.seg.pts.slice();
      // the long way home in the strait campaign runs off the chart: show only its start
      var final = R.L(s, leg.seg.to) && R.L(s, leg.seg.to).final;
      if (final) pts = pts.slice(0, 3);
      this.legPts = pts;
      this.dirty = false;
      this.render(); // draw the chart with the right view for this leg
      var P = this.P, cont = this.chartCont;
      var xy = pts.map(function (p) { return P(p.lon, p.lat); });
      var path = new Phaser.Curves.Path(xy[0].x, xy[0].y);
      for (var i = 1; i < xy.length; i++) path.lineTo(xy[i].x, xy[i].y);
      var trail = this.add.graphics(); cont.add(trail);
      var ship = this.add.graphics(); cont.add(ship);
      this.shipIcon(ship, 0, 0, C.vellum, this.portrait ? 1.3 : 1.1);
      var ghost = this.add.graphics(); cont.add(ghost);
      ghost.lineStyle(3, C.brass, 1); ghost.strokeCircle(0, 0, 7);
      var e0 = P(leg.efrom.lon, leg.efrom.lat), e1 = P(leg.eto.lon, leg.eto.lat), x0 = xy[0];
      var dx0 = e0.x - P(leg.from.lon, leg.from.lat).x, dx1 = e1.x - P(leg.to.lon, leg.to.lat).x;
      var dur = Math.min(2600, 900 + leg.days * 16);
      var o = { t: 0 }, last = { x: x0.x, y: x0.y };
      this.animating = true;
      this.tweens.add({
        targets: o, t: 1, duration: dur, ease: "Sine.easeInOut",
        onUpdate: function () {
          var p = path.getPoint(o.t);
          if (!p) return;
          trail.lineStyle(2, C.indigo, 0.8); trail.lineBetween(last.x, last.y, p.x, p.y);
          last = { x: p.x, y: p.y };
          ship.setPosition(p.x, p.y - 2);
          var ex = dx0 + (dx1 - dx0) * o.t;
          ghost.setPosition(p.x + ex, p.y);
          if (Math.abs(ex) > 3) { trail.lineStyle(1, C.brass, 0.5); trail.fillStyle(C.brass, 0.6); trail.fillCircle(p.x + ex, p.y, 1.2); }
        },
        onComplete: function () {
          self.animating = false;
          self.legPts = null;
          if (!final) self.trail.push({ pts: pts, e0: leg.efrom, e1: leg.eto });
          self.time.delayedCall(250, done);
        }
      });
    }
    finishVoyage() {
      var s = this.s;
      if (!s.voyage) return;
      var rep = R.reckon(s);
      this.trail = [];
      this.flash = "";
      this.modal = { kind: "court", rep: rep, page: 0 };
      if (rep.found.length) quill();
      this.refresh();
    }

    // ---------- cards ----------
    drawModal() {
      var W = this.W, H = this.H, m = this.modal, P = this.portrait;
      this.box(0, 0, W, H, 0x000000, 0.5).setInteractive();
      var cw = P ? W - 36 : (m.kind === "title" ? 860 : 700);
      var card = { x: (W - cw) / 2 + 26, w: cw - 52, y: 0, top: 0, h: 0, cx: (W - cw) / 2, cw: cw };
      // draw contents first to measure height, then put the card behind them
      var first = this.objs.length;
      var bg = this.box(card.cx, 0, cw, 10, C.vellum, 1, C.brass, 4);
      card.y = 28;
      var fn = { title: this.drawTitleCard, intro: this.drawIntro, note: this.drawNote, event: this.drawEvent, landfall: this.drawLandfall, court: this.drawCourt, end: this.drawEnd }[m.kind];
      fn.call(this, card);
      var h = card.y + 18;
      var top = Math.max(8, (H - h) / 2);
      bg.y = top; bg.height = h; bg.setSize(cw, h);
      var g = this.add_(this.add.graphics());
      g.lineStyle(1, C.brass, 0.6); g.strokeRect(card.cx + 8, top + 8, cw - 16, h - 16);
      for (var i = first + 1; i < this.objs.length; i++) { var o = this.objs[i]; if (o !== g) o.y += top; }
      g.y = 0;
      if (m.msg) {
        var t = this.T(card.cx + 20, top + h + 10, m.msg, this.F.small, CSS.light, { bold: true, wrap: cw - 40 });
        this.box(card.cx, top + h + 2, cw, t.height + 18, C.crimson, 1).setDepth(-1);
        t.setDepth(1);
      }
    }
    cardHeading(card, text, sub) {
      var t = this.T(card.x, card.y, text, this.F.title, CSS.crimson, { display: true, bold: true, wrap: card.w });
      card.y += t.height + 4;
      if (sub) { var st = this.T(card.x, card.y, sub, this.F.tiny, CSS.indigo, { bold: true, mono: true, wrap: card.w }); card.y += st.height + 10; }
      else card.y += 6;
    }
    para(card, text, size, color, opts) {
      opts = opts || {}; opts.wrap = card.w;
      var t = this.T(card.x, card.y, text, size || this.F.body, color || CSS.sepia, opts);
      card.y += t.height + (opts.after == null ? 12 : opts.after);
      return t;
    }
    factBox(card, text) {
      if (!text) return;
      var F = this.F;
      var t = this.T(card.x + 14, card.y + 10 + F.tiny + 4, text, F.small, CSS.sepia, { wrap: card.w - 28 });
      var bx = this.box(card.x, card.y, card.w, t.height + F.tiny + 26, C.vellumDark, 1, C.ochre, 1);
      bx.setDepth(-1);
      this.T(card.x + 14, card.y + 8, "📜 FOR THE LEDGER", F.tiny - 2, CSS.crimson, { bold: true, mono: true });
      card.y += t.height + F.tiny + 38;
    }
    cardButtons(card, choices) {
      var F = this.F, self = this, P = this.portrait, n = choices.length;
      var bw = P ? card.w : (card.w - (n - 1) * 12) / n, bh = P ? 76 : (choices.some(function (c) { return c.sub; }) ? 64 : 48);
      choices.forEach(function (c, i) {
        var x = P ? card.x : card.x + i * (bw + 12), y = P ? card.y + i * (bh + 10) : card.y;
        self.btn(x, y, bw, bh, c.label, c.on, { fill: c.fill != null ? c.fill : C.indigo, sub: c.sub, size: F.btn, subSize: F.tiny - 1, enabled: c.enabled, why: c.why });
      });
      card.y += P ? n * (bh + 10) : bh + 6;
    }

    drawTitleCard(card) {
      var F = this.F, self = this, P = this.portrait;
      this.cardHeading(card, "Padrão & Portolan", "AGE OF EXPLORATION CARTOGRAPHY · 1434–1522");
      this.para(card, "You are a royal cosmographer: the keeper of the master chart. Send ships to unknown coasts, and copy what their pilots measure onto the chart. Latitude can be measured from the sun and stars. Longitude can only be guessed, and every mistake you ink in will mislead the next fleet.", F.body);
      this.para(card, "Choose a campaign:", F.body, CSS.crimson, { bold: true, after: 8 });
      var bw = P ? card.w : (card.w - 24) / 3, bh = P ? 170 : 216;
      R.THEATER_LIST.forEach(function (th, i) {
        var x = P ? card.x : card.x + i * (bw + 12), y = P ? card.y + i * (bh + 10) : card.y;
        self.btn(x, y, bw, bh, th.title, function () { self.startGame(th.id); },
          { fill: [C.indigo, C.crimson, C.green][i], sub: th.dates + " · " + th.crown + "\n" + th.pitch, size: F.big - 1, subSize: F.small - 2 });
      });
      card.y += P ? 3 * (bh + 10) : bh + 10;
      this.para(card, "Calm and slow, like a real voyage: time only moves when you send a fleet out. There is no saving: every campaign starts fresh.", F.tiny, CSS.muted, { after: 2 });
    }
    startGame(id) {
      this.s = R.newGame(id);
      this.view = "chart"; this.seen = {}; this.trail = []; this.ledgerPage = 0; this.tpage = 0; this.viewOverride = null; this.yardSeen = -1;
      this.modal = { kind: "intro" };
    }
    drawIntro(card) {
      var s = this.s, th = s.th, F = this.F, self = this;
      this.cardHeading(card, th.title, th.crown.toUpperCase() + " · " + th.dates);
      this.para(card, "You are " + th.who.charAt(0).toLowerCase() + th.who.slice(1) + ". " + th.pitch, F.body);
      var goal = th.fleet
        ? "Your goal: bring the fleet home around the world with a rutter (logbook) at least " + th.goal + "% reliable, before Portugal catches you, and before the crew lose faith in you."
        : "Your goal: make the master chart at least " + th.goal + "% reliable before " + th.rival + " gets there first (" + th.rival + " progress reaches 100%) and by the end of " + th.years[th.years.length - 1] + ".";
      this.para(card, goal, F.body, CSS.crimson, { bold: true });
      this.para(card, "Each voyage:\n1. Pick a target on the Cosmographer's Desk.\n2. " + (th.fleet ? "Check food and hulls in Fleet stores." : "Outfit ships, stores and instruments in the Shipyard.") + "\n3. Press the Weigh anchor & log course button.\nThe gold bar at the top always tells you the next step.", F.small);
      this.cardButtons(card, [{ label: "To the chart table  ▶", on: function () { self.modal = null; }, fill: C.crimson }]);
    }
    drawNote(card) {
      var self = this;
      this.cardHeading(card, this.modal.title);
      this.para(card, this.modal.text, this.F.body);
      this.cardButtons(card, [{ label: "Got it", on: function () { self.modal = null; } }]);
    }
    drawEvent(card) {
      var s = this.s, m = this.modal, c = m.card, self = this, F = this.F;
      this.cardHeading(card, c.title, "DAY " + Math.round(s.voyage.day) + " AT SEA");
      this.para(card, c.text, F.body);
      if (!c.result && c.result !== "") {
        this.factBox(card, c.fact);
        this.cardButtons(card, c.choices.map(function (ch) {
          return { label: ch.label, sub: ch.sub, on: function () {
            R.choose(s, ch.id);
            if (!c.result) self.afterCard(); // nothing more to say
          } };
        }));
      } else {
        if (c.fact) this.factBox(card, c.fact);
        this.para(card, c.result, F.body, CSS.indigo, { bold: true });
        this.cardButtons(card, [{ label: "Continue  ▶", on: function () { self.afterCard(); }, fill: C.crimson }]);
      }
    }
    drawLandfall(card) {
      var s = this.s, id = this.modal.id, l = R.L(s, id), e = s.lm[id], gr = R.grade(s, id), F = this.F, self = this;
      var lo = R.lonErr(s, id);
      this.cardHeading(card, "Landfall: " + l.name, "REACHED IN HISTORY BY " + l.who.toUpperCase() + ", " + l.year);
      this.factBox(card, l.fact);
      this.para(card, "The truth, which nobody aboard can know: your chart puts it " + R.offsetText(lo, e.lat) + ".", F.small, CSS.sepia);
      this.para(card, "On the chart: " + GRADE[gr].word.toUpperCase() + " (" + GRADE[gr].what + ").", F.body, GRADE[gr].color, { bold: true });
      this.cardButtons(card, [{ label: "Sail on  ▶", on: function () { self.modal = null; self.refresh(); self.time.delayedCall(300, function () { self.stepVoyage(); }); }, fill: C.crimson }]);
    }
    drawCourt(card) {
      var s = this.s, th = s.th, rep = this.modal.rep, F = this.F, self = this, P = this.portrait;
      var where = th.fleet ? (s.fleet.at === "home" ? "home in Spain" : "at " + R.ref(R.L(s, s.fleet.at))) : "in Lisbon";
      this.cardHeading(card, th.fleet ? "The captains' council, " + where : "The " + th.courtWord + ", " + R.dateLabel(s), "THE VOYAGE IS OVER" + (th.fleet ? "" : " · THE RUTTER IS COPIED ONTO THE MASTER CHART"));
      if (this.modal.page === 0) {
        rep.lines.forEach(function (ln) { if (/never came home|made it home early/.test(ln)) self.para(card, ln, F.body, CSS.crimson, { bold: true }); });
        if (rep.found.length) {
          rep.found.forEach(function (f) {
            self.para(card, "✒ " + R.L(s, f.id).name + ": " + GRADE[f.grade].word + (f.reward ? " (+" + f.reward + " " + th.coinShort + ")" : ""), F.body, GRADE[f.grade].color, { bold: true, after: 4 });
          });
          card.y += 6;
        } else this.para(card, "No new landmarks reached the master chart.", F.body, CSS.muted);
        rep.better.forEach(function (b) { self.para(card, "Improved: " + R.L(s, b.id).name + " (now " + GRADE[b.grade].word.toLowerCase() + ")", F.small, CSS.green, { after: 4 }); });
        if (rep.lost.length) this.para(card, "Ships lost: " + rep.lost.map(function (x) { return x.name; }).join(", "), F.small, CSS.crimson, { bold: true, after: 4 });
        var money = rep.money.map(function (mm) { return mm[0] + ": +" + mm[1] + " " + th.coinShort; });
        if (!th.fleet) this.para(card, money.join("\n"), F.small, CSS.sepia, { after: 6 });
        this.para(card, th.favorWord + " " + (rep.favorChange >= 0 ? "+" : "") + rep.favorChange + " → " + s.favor + "%   ·   " + th.rival + " " + (rep.rivalChange >= 0 ? "+" : "") + rep.rivalChange + " → " + Math.round(s.rival) + "%   ·   Chart " + rep.reliability + "%", F.small, CSS.indigo, { bold: true });
        if (rep.newShip) this.para(card, "Pleased with your work, the crown gives you a new caravel.", F.small, CSS.green, { bold: true });
        this.cardButtons(card, [{ label: "News & notes  ▶", on: function () { self.modal.page = 1; }, fill: C.crimson }]);
      } else {
        rep.lines.forEach(function (ln) { if (!/never came home|made it home early/.test(ln)) self.para(card, ln, F.body, CSS.sepia); });
        if (rep.volta) this.para(card, "Coming home, your pilot swung far out to sea toward the Azores to catch westerly winds: the Volta do Mar. From now on, voyages home are much faster.", F.body, CSS.green, { bold: true });
        this.factBox(card, rep.fact);
        if (!rep.fact && !rep.lines.length) this.para(card, "A quiet season at court.", F.body, CSS.muted);
        this.cardButtons(card, [{ label: s.over ? "The judgment  ▶" : "Plan the next voyage  ▶", on: function () {
          if (s.over) self.modal = { kind: "end" };
          else { self.modal = null; self.view = "chart"; }
        }, fill: C.crimson }]);
      }
    }
    summary() {
      var s = this.s, o = s.over || {};
      return s.th.title + ": " + (o.won ? "won" : "ended") + " with " + R.aPct(R.reliability(s)) + " reliable chart after " + R.plural(s.stats.voyages, "voyage") + ".";
    }
    drawEnd(card) {
      var s = this.s, th = s.th, o = s.over, F = this.F, self = this, st = s.stats;
      var heads = {
        chart: [th.id === "portugal" ? "The Padrão Real is judged" : "The Carta Real is judged", "Laid before the " + th.courtWord + " and foreign envoys, your master chart turns rumor and Ptolemaic guesswork into a sea road. Though ships were battered and leagues misjudged along the way, your corrected latitudes and coastal soundings secure your crown's claim on the Ocean Sea."],
        home: ["Around the world", "The battered Victoria limps up the river to Seville. Your rutter proves the strait, the true size of the Pacific and the road to the Spice Islands. The world is round, and far bigger than anyone thought."],
        homePoor: ["Home, but doubted", "You sailed all the way around the world! But the Casa de Contratación does not trust your rutter: too many of its landmarks are misplaced. The next fleets will have to chart the route again."],
        rival: ["The rival gets there first", th.rival + "'s pilots have charted the route before you. Your chart is still full of blank vellum and guesses."],
        favor: ["The charter is canceled", "After too many lost ships and empty voyages, the crown loses patience and gives your charter to another navigator."],
        mutiny: ["Mutiny", "The crews have lost all faith in you. They seize the ships and sail for home without you."],
        lost: ["Lost at sea", "The last ship is gone, and the rutter with it. Nobody in Spain will ever learn what you found."],
        time: ["Time runs out", "The years have run out and the chart is still not reliable enough to settle the crown's claims."],
        broke: ["An empty treasury", "With no ships left and no money to build more, your expeditions are over."]
      }[o.why] || ["The end", ""];
      this.cardHeading(card, heads[0], (o.won ? "VICTORY" : "THE CAMPAIGN IS OVER") + " · " + th.title.toUpperCase());
      this.para(card, heads[1], F.body);
      this.para(card, "THE COSMOGRAPHER'S LEDGER", F.tiny, CSS.crimson, { bold: true, mono: true, after: 6 });
      var lines = [
        "Expeditions launched: " + st.voyages,
        "Ships lost: " + st.shipsLost + "   ·   Logbooks brought home: " + st.rutters,
        "Worst chart error: " + (st.worstName ? R.fmtDeg(st.worst) + " at " + st.worstName : "none"),
        "Biggest correction: " + (st.correctedName ? R.fmtDeg(st.corrected) + " at " + st.correctedName : "none"),
        "Final chart reliability: " + R.reliability(s) + "% (goal " + th.goal + "%)"
      ];
      this.para(card, lines.join("\n"), F.small, CSS.sepia, { lineSpacing: 5 });
      this.cardButtons(card, [
        { label: "Look at the chart", on: function () { self.modal = null; self.view = "chart"; }, fill: C.indigo },
        { label: "Play again", on: function () { self.s = null; self.modal = { kind: "title" }; }, fill: C.green },
        { label: "Back to the journeys", on: function () { GHG.finish(self, { won: !!o.won, summary: self.summary() }); }, fill: C.crimson }
      ]);
    }
  }

  GHG.registerScene(SLUG, PadraoPortolan);
})();
