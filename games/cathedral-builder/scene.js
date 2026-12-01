/*
  Stones & Charters: Building a Gothic Cathedral
  (games/cathedral-builder/scene.js)

  Northern France. Fire destroyed the old cathedral in June 1194, and you are the master
  builder of the new one. Hire masons, carpenters and glaziers, buy stone, oak, glass and
  lead, and raise the cathedral through four phases: foundations, piers & vaults, flying
  buttresses & upper walls, and the stained-glass windows. Each turn is one season. Time
  only moves when you press "Close the Season".

  The lesson is engineering and project management: the right crew for each phase, the
  ratios between crews (vault masons need carpenters' centering, glaziers need masons'
  stone tracery), seasons (mud, harvest, frost), and the trade-off between speed and a
  building that stands.

  This file has two halves:
    1. The rules (plain JavaScript, no Phaser). They also run in Node for balance tests:
       require("./scene.js") returns them.
    2. The Phaser scene, registered with the hub as "cathedral-builder".

  No saving: every game starts fresh (project rule).
*/
(function () {
  "use strict";
  var SLUG = "cathedral-builder";

  // =====================================================================
  // 1. RULES
  // =====================================================================

  // Every number a designer might want to tune lives here.
  var RULES = {
    startYear: 1195,           // works begin the spring after the fire of June 1194
    startFlorins: 120,
    startFavor: 60,
    startIntegrity: 100,
    startStore: { stone: 12, timber: 10, glass: 2, lead: 2 },
    startCrew: { mason: 0, carpenter: 0, glazier: 0 },
    crewCap: { mason: 6, carpenter: 4, glazier: 4 },
    wage: { mason: 4, carpenter: 4, glazier: 5 },        // florins per worker per season
    price: { stone: 2, timber: 2, glass: 5, lead: 3 },   // florins per cartload
    supply: { stone: 14, timber: 8, glass: 6, lead: 6 }, // cartloads you can buy per season
    springMud: 5,             // fewer stone loads in spring, until the road is improved
    roadBonus: 4,             // extra stone loads every season once the road is improved
    harvestHaul: 3,           // fewer stone loads in autumn: the carters are bringing in the harvest
    winterTimber: 2,          // oaks were felled in winter, so more timber then
    summerBoost: 1.15,
    winterMason: 0.5,         // no mortar in frost: masons carve in the lodge at half pace
    rushBoost: 1.3, rushCost: 4, rushFrostCost: 10,
    repairPace: 0.5, repairGain: 6,
    grantBase: 30, grantPerFavor: 0.3,   // the Bishop & Chapter's grant each season
    pilgrimPerPct: 0.25,                  // pilgrims' offerings grow as the cathedral rises
    phaseFavor: 8,
    stallFavor: 6,            // canons complain when a season (not winter) builds nothing
    debtFavor: 5,
    minIntegrity: 50,         // the Bishop will not consecrate a cracking building
    lastQuarter: 60,          // 15 years
    eventChance: 0.4,
    extraMasons: 2            // from promoting a senior journeyman
  };

  var SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
  var MATERIALS = [
    { id: "stone", name: "Dressed stone", short: "Stone", note: "Limestone blocks, cut at the quarry and hauled by ox cart." },
    { id: "timber", name: "Oak timber", short: "Timber", note: "Long oak beams for scaffolds, centering frames and the roof." },
    { id: "glass", name: "Colored glass", short: "Glass", note: "Sheets from forest glasshouses. Cobalt makes blue, copper makes ruby red." },
    { id: "lead", name: "Lead cames", short: "Lead", note: "H-shaped lead strips that hold the pieces of a window together." }
  ];
  var MAT = {};
  MATERIALS.forEach(function (m) { MAT[m.id] = m; });

  var CREWS = [
    { id: "mason", name: "Masons", one: "mason" },
    { id: "carpenter", name: "Carpenters", one: "carpenter" },
    { id: "glazier", name: "Glaziers", one: "glazier" }
  ];
  var CREW = {};
  CREWS.forEach(function (c) { CREW[c.id] = c; });

  // Each phase: what each crew does, its output (phase progress points per worker per
  // season) and the materials each worker uses. `limit` ties one crew to another:
  // { by: "carpenter", per: 2 } means 2 masons can work for every carpenter working.
  var PHASES = [
    { n: 1, name: "Foundations & Crypt", short: "Foundations",
      what: "Dig deep trenches and lay solid stone foundations and the crypt under the choir.",
      jobs: {
        mason: { pts: 2.5, use: { stone: 2 }, task: "lay foundation stone" },
        carpenter: { pts: 1, use: { timber: 1 }, task: "shore trenches, build cranes" },
        glazier: null
      } },
    { n: 2, name: "Nave Piers & Ribbed Vaults", short: "Piers & Vaults",
      what: "Raise the stone piers and arches, then the ribbed vaults of the side aisles. Every arch needs a wooden centering frame to hold it up until the keystone is set.",
      jobs: {
        carpenter: { pts: 0.5, use: { timber: 2 }, task: "build centering frames" },
        mason: { pts: 2.5, use: { stone: 2 }, task: "raise piers & arches", limit: { by: "carpenter", per: 2,
          why: "each carpenter's centering frames hold arches for 2 masons", need: "to build centering frames" } },
        glazier: null
      } },
    { n: 3, name: "Flying Buttresses & Upper Walls", short: "Buttresses",
      what: "Raise the tall upper walls and the high vault, braced from outside by flying buttresses. Carpenters build the scaffolds and the great oak roof.",
      jobs: {
        carpenter: { pts: 1, use: { timber: 2 }, task: "scaffolds & roof frame" },
        mason: { pts: 2.5, use: { stone: 2 }, task: "upper walls & buttresses", limit: { by: "carpenter", per: 3,
          why: "each carpenter's scaffolds hold 3 masons up high", need: "to build scaffolds" } },
        glazier: null
      } },
    { n: 4, name: "Clerestory & Rose Windows", short: "Windows",
      what: "Fill the tall openings with stained glass. Masons carve the stone tracery that holds the glass, and glaziers make and fit the panels.",
      jobs: {
        mason: { pts: 0.5, use: { stone: 1 }, task: "carve stone tracery" },
        glazier: { pts: 3, use: { glass: 1, lead: 1 }, task: "make & fit glass panels", limit: { by: "mason", per: 2,
          why: "each mason's stone tracery frames windows for 2 glaziers", need: "to carve tracery" } },
        carpenter: null
      } }
  ];

  var PACES = [
    { id: "rush", name: "Rush", desc: "Masons work 30% faster, but mortar has no time to set. Structure -" + RULES.rushCost + " each season (-" + RULES.rushFrostCost + " in winter frost)." },
    { id: "steady", name: "Steady", desc: "Let each course of mortar set before the next. Safe and sound." },
    { id: "repair", name: "Repair", desc: "Masons spend half their time checking and strengthening the work. Structure +" + RULES.repairGain + " this season." }
  ];

  var COMMISSIONS = [
    { id: "bridge", name: "Repair the town bridge", crew: "mason", count: 2, use: {}, pay: 24,
      text: "The town council needs 2 masons for a season to mend the stone bridge." },
    { id: "chapel", name: "Glaze a parish chapel window", crew: "glazier", count: 1, use: { glass: 1, lead: 1 }, pay: 18,
      text: "A parish church across town needs 1 glazier and 1 glass + 1 lead for a small window." },
    { id: "hall", name: "Roof the market hall", crew: "carpenter", count: 1, use: { timber: 2 }, pay: 16,
      text: "The merchants need 1 carpenter and 2 timber to roof their new market hall." }
  ];
  var COMM = {};
  COMMISSIONS.forEach(function (c) { COMM[c.id] = c; });

  var FACTS = [
    "Chartres Cathedral burned on 10 June 1194. Its holiest relic, a tunic said to have been worn by the Virgin Mary, survived in the crypt, and the people took that as a sign to rebuild. Most of the new cathedral stood by about 1220.",
    "A pointed arch pushes down more steeply than a round one, so Gothic builders could make walls taller and thinner, with room for huge windows.",
    "A vault pushes outward on the walls under it. Flying buttresses are stone arms on the outside that catch that push and carry it down to the ground.",
    "Medieval lime mortar sets slowly, over weeks and months. Builders often stopped laying stone in winter and covered the tops of walls with straw to keep the frost out.",
    "Stone was lifted with treadwheel cranes: one or two workers walked inside a big wooden wheel, like hamsters, to wind up the rope.",
    "Masons cut a small personal sign, a mason's mark, into the stones they shaped. It showed whose work it was, so they could be paid for it.",
    "Medieval glassmakers colored glass by adding metals: cobalt for deep blue and copper for ruby red. The blue glass of Chartres is world famous.",
    "The choir vault of Beauvais Cathedral was built higher than any other, about 48 meters. In 1284, twelve years after it was finished, part of it fell down.",
    "Few master builders' names survive. One sketchbook from around 1230, by Villard de Honnecourt, shows drawings of churches, machines and the rose window of Chartres.",
    "Some Gothic cathedrals took centuries. Cologne Cathedral was begun in 1248 and not finished until 1880.",
    "The roof frame of Notre-Dame de Paris was called \"the forest\" because it used so much oak. It burned in 2019 and was rebuilt with oak beams. The cathedral reopened in December 2024.",
    "In the 1140s, crowds at Chartres harnessed themselves to carts and hauled stone for their church, singing hymns as they pulled.",
    "The Gothic style began at the Abbey of Saint-Denis near Paris. Abbot Suger rebuilt its choir with tall windows full of colored light, and it was dedicated in 1144.",
    "The word \"Gothic\" started as an insult. Italian writers of the 1500s thought the style was rough and barbaric, like the Goths who had attacked Rome.",
    "\"Cathedral\" comes from the Latin word cathedra, which means chair. A cathedral is the church that holds the bishop's chair.",
    "The long main hall of a church is called the nave, from the Latin word for ship. The arms that cross it are called transepts, which give the church the shape of a cross.",
    "Most medieval churches were built so the altar faces east, toward the sunrise and toward Jerusalem.",
    "A rib vault is built in two steps. First masons set stone ribs on wooden frames. Then they fill the spaces between the ribs with thin, light stone panels.",
    "Heavy stone pinnacles on top of buttresses are not just decoration. Their weight presses down and helps the buttress soak up the sideways push of the vault.",
    "Gargoyles are rain spouts. They carry water off the roof and away from the walls. The name comes from an old French word for throat, the same root as \"gargle.\"",
    "Many of the famous stone monsters on Notre-Dame de Paris are not medieval. The architect Eugène Viollet-le-Duc added them during a restoration in the 1800s.",
    "The pieces of a stained-glass window are held together by strips of lead shaped like the letter H. Then the whole panel is set into an iron frame in the window.",
    "Faces, hands and folds of cloth in stained glass were painted onto the glass with a dark paint made of ground glass and metal, then baked in a kiln so it would never wash off.",
    "Medieval glass was made by melting sand with the ashes of burned wood, often beech. Glassmakers worked in the forests, where the wood for their furnaces grew.",
    "Many windows at Chartres were paid for by town trades. Look at the bottom of a window and you can find bakers, butchers, shoemakers and wine sellers at work.",
    "Stained-glass windows told Bible stories in pictures. In an age when most people could not read, the windows were like a giant picture book.",
    "Chartres still has most of its original stained glass from the 1200s, more than almost any other cathedral in the world.",
    "The \"Blue Virgin\" window at Chartres is older than the rest of the cathedral. Its glass of Mary was made around 1180 and survived the fire of 1194.",
    "The west front of Chartres, with its carved Royal Portal, was built in the 1140s and 1150s. It survived the fire of 1194 and was joined to the new cathedral.",
    "Chartres has two very different spires. The south spire is plain and dates from the 1100s. The fancy north spire was added in the early 1500s.",
    "A labyrinth about 13 meters across is set into the floor of Chartres Cathedral. People walked its winding path as a kind of prayer.",
    "The labyrinth in the floor of Amiens Cathedral names the three master builders who worked there: Robert de Luzarches, Thomas de Cormont and his son Renaud.",
    "Amiens Cathedral, begun in 1220, is the largest cathedral in France. You could fit two Notre-Dames de Paris inside it.",
    "Notre-Dame de Paris was begun in 1163 under Bishop Maurice de Sully. It was one of the first big churches to use flying buttresses.",
    "The north rose window of Notre-Dame de Paris, made around 1250, is nearly 13 meters across.",
    "Medieval cathedrals were brightly painted. Scientists have found traces of red, blue and gold on the stone statues at the doors of Amiens Cathedral.",
    "Reims Cathedral is where the kings of France were crowned. It is famous for a stone angel with a big smile above one of its doors.",
    "German shells set Reims Cathedral on fire in 1914, during World War I. It took about twenty years to repair.",
    "King Louis IX of France built the Sainte-Chapelle in Paris to hold a relic he believed was Jesus' crown of thorns. It was dedicated in 1248, and its walls are almost all glass.",
    "Most stone for Chartres came from a quarry at the nearby village of Berchères-les-Pierres. You can still walk through the old quarry today.",
    "Moving stone by boat was much cheaper than by cart. Canterbury Cathedral in England used creamy white stone shipped across the sea from Caen in Normandy.",
    "Masons often cut blocks to rough size right at the quarry. Why haul heavy waste stone for miles when you could chip it off first?",
    "To lift a block, masons cut a wedge-shaped hole in its top and fitted an iron tool called a lewis inside. The tighter the rope pulled, the tighter the lewis gripped.",
    "Builders hid iron bars and clamps inside the stonework to tie the walls together. The Sainte-Chapelle has iron chains running around its walls.",
    "Master masons drew full-size plans of windows and arches on special plaster floors. A medieval tracing floor still survives above a hallway at York Minster.",
    "Masons used thin wooden patterns called templates to trace the exact shape of a molding onto each stone, so hundreds of stones would match.",
    "The masons' workshop on a building site was called the lodge. They cut stone, rested and ate there, and in winter they kept carving stone inside it.",
    "The best stone carvers were called freemasons because they worked \"freestone,\" a fine stone that can be carved in any direction without splitting.",
    "Scaffolding poles were often pushed into small holes left in the walls. On many old churches you can still see these \"putlog holes\" today.",
    "Lime mortar is made by burning limestone in a kiln to make quicklime, then mixing it with sand and water.",
    "Masons were paid by the day, and the days were longer in summer. Building records from England show that workers often got lower wages in winter.",
    "Medieval builders measured in feet, but a foot was not the same everywhere. Each town could have its own measure.",
    "Church bells were so heavy that they were often cast in a pit dug right next to the church, so they did not have to be carried far.",
    "Many cathedral roofs were covered with sheets of lead. When Notre-Dame burned in 2019, hundreds of tons of lead in its roof and spire melted.",
    "When Laon's cathedral burned in 1112, its priests carried the church's relics on a tour of France and England to raise money to rebuild.",
    "Stone oxen stand high on the towers of Laon Cathedral. Legend says they honor the oxen that hauled stone up the steep hill to the building site.",
    "In 1174 the choir of Canterbury Cathedral burned. A monk named Gervase watched the rebuilding and wrote down what the builders did, year by year.",
    "William of Sens, the master builder rebuilding Canterbury, fell from the scaffolding around 1178 and was badly hurt. Another William, called William the Englishman, took over.",
    "Durham Cathedral in England, begun in 1093, has some of the oldest stone rib vaults in Europe, built even before the Gothic style began.",
    "Salisbury Cathedral was built in only about 38 years, from 1220 to 1258. That is why it all looks like one matching style.",
    "The spire of Salisbury Cathedral, added in the 1300s, is about 123 meters tall, the tallest church spire in Britain.",
    "With its spire, Lincoln Cathedral in England was the tallest building in the world for more than 200 years, until the spire blew down in a storm in the 1500s.",
    "Strasbourg Cathedral was the tallest building in the world from 1647 to 1874. Its spire is about 142 meters high.",
    "York Minster took about 250 years to build, from 1220 to 1472.",
    "The Great East Window of York Minster, made by John Thornton from 1405 to 1408, is about the size of a tennis court.",
    "King Henry III began rebuilding Westminster Abbey in London in the Gothic style in 1245.",
    "Work on Cologne Cathedral stopped in the 1400s. A wooden crane sat on top of its unfinished tower for about 400 years and became a symbol of the city.",
    "Cologne Cathedral was finished using a medieval drawing of its towers that was rediscovered in the early 1800s.",
    "Milan Cathedral was begun in 1386. The last of its bronze doors was not put in until 1965, almost six hundred years later.",
    "In the 1300s Siena planned to make its cathedral much bigger. The Black Death of 1348 killed so many people that the work stopped. The unfinished walls still stand.",
    "Seville Cathedral in Spain was built where a great mosque had stood. Its bell tower, the Giralda, was once the mosque's minaret.",
    "Beauvais Cathedral never got its nave: only the choir and transepts were ever built. In 1573 its tall crossing tower collapsed too."
  ];

  // The Clerk of the Works' four big problems, one per phase (they fire once each).
  // Each option: label, cost line, ok(s) / why (when it can't be chosen), run(s) -> report text.
  var BOTTLENECKS = [
    { id: "mud", phase: 1, title: "The Muddy Quarry Road",
      when: function (s) { return s.pp >= 12 && (season(s) === "Spring" || s.store.stone < 6 || s.pp >= 55); },
      text: "Rain has turned the quarry track into axle-deep mud. Heavy stone blocks are stuck outside town, and the carters charge double for the extra oxen it takes to drag them through.",
      options: [
        { label: "Pay the carters double", cost: "-25 florins · +12 stone, +6% phase progress",
          ok: function (s) { return s.florins >= 25; }, why: "You need 25 florins.",
          run: function (s) { s.florins -= 25; s.store.stone += 12; addPP(s, 6); return "The oxen hauled 12 loads of stone through the mud."; } },
        { label: "Lay a timber road", cost: "-8 timber · no more spring mud, +" + RULES.roadBonus + " stone loads every season",
          ok: function (s) { return s.store.timber >= 8; }, why: "You need 8 timber in your stores.",
          run: function (s) { s.store.timber -= 8; s.road = true; return "Your carpenters laid logs side by side across the mud: a \"corduroy road.\" The carts roll easily now."; } },
        { label: "Dig drains while you wait", cost: "Free · +4% phase progress, structure +5",
          run: function (s) { addPP(s, 4); s.integrity = clamp(s.integrity + 5); return "Your masons dug drains around the foundations. Dry ground means the building won't settle and crack later."; } }
      ] },
    { id: "oak", phase: 2, title: "The Missing Oak Beams",
      when: function (s) { return s.pp >= 15 && (s.store.timber < 10 || s.pp >= 50); },
      text: "Your piers are ready for their arches, but you are short of long, seasoned oak beams to build the centering: the wooden frames that hold arch stones up until the keystone locks them in place. The Count is using his best oaks to repair his castle.",
      options: [
        { label: "Ask the Bishop to beg the Count", cost: "-30 florins, Bishop's favor -10 · +14 timber, +8% phase progress",
          ok: function (s) { return s.florins >= 30; }, why: "You need 30 florins.",
          run: function (s) { s.florins -= 30; s.favor = clamp(s.favor - 10); s.store.timber += 14; addPP(s, 8); return "The Count sent 14 great oaks. The Bishop is annoyed that he had to beg."; } },
        { label: "Join short timbers together", cost: "-6 timber · +7% phase progress, structure -8",
          ok: function (s) { return s.store.timber >= 6; }, why: "You need 6 timber in your stores.",
          run: function (s) { s.store.timber -= 6; addPP(s, 7); s.integrity = clamp(s.integrity - 8); return "Spliced frames held the arches, but one sagged a little before the keystone went in."; } },
        { label: "Carve capitals while you wait", cost: "Free · +3% phase progress, Bishop's favor +5",
          run: function (s) { addPP(s, 3); s.favor = clamp(s.favor + 5); return "Your masons carved leaves and faces on the tops of the columns (the capitals). The canons love them."; } }
      ] },
    { id: "thrust", phase: 3, title: "Walls Without Braces",
      when: function (s) { return s.pp >= 15 && (s.florins < 40 || s.pp >= 45); },
      text: "Your tall upper walls are pushing outward and need their flying buttresses now. But the Bishop wants your best masons to finish his private chapel first, and only experienced masons may lay the stones of a buttress arch.",
      options: [
        { label: "Build the buttresses first", cost: "-10 stone, -6 timber, Bishop's favor -10 · +9% phase progress, structure +10",
          ok: function (s) { return s.store.stone >= 10 && s.store.timber >= 6; }, why: "You need 10 stone and 6 timber in your stores.",
          run: function (s) { s.store.stone -= 10; s.store.timber -= 6; addPP(s, 9); s.integrity = clamp(s.integrity + 10); s.favor = clamp(s.favor - 10); return "The flying buttresses went up and the walls stopped leaning. The Bishop's chapel waits."; } },
        { label: "Build the Bishop's chapel", cost: "+45 florins, Bishop's favor +10 · +1% phase progress, structure -6",
          run: function (s) { s.florins += 45; s.stats.earned += 45; s.favor = clamp(s.favor + 10); addPP(s, 1); s.integrity = clamp(s.integrity - 6); return "The Bishop paid well for his chapel, but the high walls stood unbraced for another season."; } },
        { label: "Train another master mason", cost: "-20 florins · +" + RULES.extraMasons + " masons allowed for good, +5% phase progress",
          ok: function (s) { return s.florins >= 20; }, why: "You need 20 florins for the mason's training and test.",
          run: function (s) { s.florins -= 20; s.bonusMasons = RULES.extraMasons; addPP(s, 5); return "You paid for a journeyman to be tested and made a master mason. Your lodge can now take " + RULES.extraMasons + " more masons."; } }
      ],
      fallback: null },
    { id: "glass", phase: 4, title: "Not Enough Glass",
      when: function (s) { return s.pp >= 15 && (s.store.glass < 8 || s.store.lead < 6 || s.pp >= 50); },
      text: "The high window openings stand empty in the wind, and the glasshouses have no more deep blue glass this season. Rain is blowing into the choir.",
      options: [
        { label: "Hang oiled-linen shutters", cost: "-8 florins, -2 timber · +2% phase progress, the inside stays dry",
          ok: function (s) { return s.florins >= 8 && s.store.timber >= 2; }, why: "You need 8 florins and 2 timber.",
          run: function (s) { s.florins -= 8; s.store.timber -= 2; addPP(s, 2); return "Linen soaked in oil let in a soft light and kept the rain out until the glass arrived."; } },
        { label: "Use a simpler window pattern", cost: "-4 glass, -3 lead, Bishop's favor -5 · +7% phase progress",
          ok: function (s) { return s.store.glass >= 4 && s.store.lead >= 3; }, why: "You need 4 glass and 3 lead in your stores.",
          run: function (s) { s.store.glass -= 4; s.store.lead -= 3; s.favor = clamp(s.favor - 5); addPP(s, 7); return "Plain geometric windows went in. They use less glass, but the canons wanted pictures of the saints."; } },
        { label: "Buy glass from a traveling peddler", cost: "-20 florins · +8 glass, +8% phase progress, but it might be poor glass",
          ok: function (s) { return s.florins >= 20; }, why: "You need 20 florins.",
          run: function (s) {
            s.florins -= 20; s.store.glass += 8; addPP(s, 8);
            if (s.rng() < 0.4) { s.integrity = clamp(s.integrity - 6); s.favor = clamp(s.favor - 8);
              return "The peddler's glass was thin and cracked in the first frost. Panels had to be patched (structure -6, Bishop's favor -8)."; }
            return "The peddler's glass was good. The windows filled with color.";
          } }
      ],
      fallback: { label: "Leave the openings bare", cost: "Free · structure -8",
        run: function (s) { s.integrity = clamp(s.integrity - 8); return "Rain blew in all season and stained the new stonework."; } } }
  ];
  var BOTTLENECK = {};
  BOTTLENECKS.forEach(function (b) { BOTTLENECK[b.id] = b; });

  // Smaller news, at most once each, on some seasons with no big problem.
  var EVENTS = [
    { id: "carts", title: "The townspeople bring stone", when: function (s) { return s.phase <= 2; },
      text: "Crowds of townspeople, rich and poor, have harnessed themselves to carts to haul stone from the quarry for their cathedral, singing as they pull.",
      options: [
        { label: "Thank them with a feast", cost: "-8 florins · +10 stone, Bishop's favor +5",
          ok: function (s) { return s.florins >= 8; }, why: "You need 8 florins.",
          run: function (s) { s.florins -= 8; s.store.stone += 10; s.favor = clamp(s.favor + 5); return "10 loads of stone arrived, and the whole town feasted in the square."; } },
        { label: "Thank them with a blessing", cost: "Free · +10 stone",
          run: function (s) { s.store.stone += 10; return "10 loads of stone arrived. The Bishop blessed the carts."; } }
      ] },
    { id: "storm", title: "Summer thunderstorms", when: function (s) { return season(s) === "Summer" && s.phase >= 2; },
      text: "Thunderstorms are rolling in. Lightning could set your timber scaffolds on fire.",
      options: [
        { label: "Pay night watchmen", cost: "-10 florins · they keep water barrels ready",
          ok: function (s) { return s.florins >= 10; }, why: "You need 10 florins.",
          run: function (s) { s.florins -= 10; return "Lightning struck once. The watchmen put out the fire in minutes."; } },
        { label: "Trust to luck", cost: "Free · an even chance of fire",
          run: function (s) {
            if (s.rng() < 0.5) { s.store.timber = Math.max(0, s.store.timber - 6); s.integrity = clamp(s.integrity - 6);
              return "Lightning set a scaffold on fire. You lost 6 timber, and the heat cracked some stone (structure -6)."; }
            return "The storms passed by. You were lucky.";
          } }
      ] },
    { id: "crack", title: "A crack in a pier", when: function (s) { return s.phase >= 2; },
      text: "A mason has found a crack running up one of the new piers.",
      options: [
        { label: "Take it down and rebuild it", cost: "-4 stone, -5% phase progress · structure +8",
          ok: function (s) { return s.store.stone >= 4; }, why: "You need 4 stone in your stores.",
          run: function (s) { s.store.stone -= 4; addPP(s, -5); s.integrity = clamp(s.integrity + 8); return "The pier was rebuilt, stronger than before."; } },
        { label: "Fill it with mortar and carry on", cost: "Free · structure -10",
          run: function (s) { s.integrity = clamp(s.integrity - 10); return "The crack is hidden, but it is still there."; } }
      ] },
    { id: "tax", title: "The King's tax", when: function () { return true; },
      text: "The King needs money for his war and asks every church in the land for a share.",
      options: [
        { label: "Pay the King", cost: "-15 florins",
          ok: function (s) { return s.florins >= 15; }, why: "You need 15 florins.",
          run: function (s) { s.florins -= 15; return "You paid 15 florins to the King's officers."; } },
        { label: "Ask the Bishop to plead", cost: "Bishop's favor -8",
          run: function (s) { s.favor = clamp(s.favor - 8); return "The Bishop got the tax canceled, and he won't let you forget it."; } }
      ] },
    { id: "feast", title: "Pilgrims for the great feast", when: function (s) { return season(s) === "Summer" && s.phase >= 2; },
      text: "Thousands of pilgrims are coming for the Feast of the Assumption on 15 August. The canons want to hold the service inside your half-built church.",
      options: [
        { label: "Clear the site for the service", cost: "+20 florins in offerings · -4% phase progress",
          run: function (s) { s.florins += 20; s.stats.earned += 20; addPP(s, -4); return "Pilgrims filled the unfinished nave and gave generously, but your crews lost days of work."; } },
        { label: "Keep building", cost: "Bishop's favor -4",
          run: function (s) { s.favor = clamp(s.favor - 4); return "The service was held outside in the rain. The canons grumbled."; } }
      ] },
    { id: "villard", title: "A traveling master builder", when: function (s) { return s.phase >= 3; },
      text: "A master builder passing through town carries a sketchbook full of drawings: vaults, cranes and the rose windows of other cathedrals.",
      options: [
        { label: "Pay to copy his drawings", cost: "-10 florins · +6% phase progress",
          ok: function (s) { return s.florins >= 10; }, why: "You need 10 florins.",
          run: function (s) { s.florins -= 10; addPP(s, 6); return "His drawings showed a quicker way to set out the window tracery."; } },
        { label: "Share a meal and stories", cost: "Free · Bishop's favor +2",
          run: function (s) { s.favor = clamp(s.favor + 2); return "He told you about cathedrals rising all across France."; } }
      ] }
  ];
  var EVENT = {};
  EVENTS.forEach(function (e) { EVENT[e.id] = e; });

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
  function season(s) { return SEASONS[s.q % 4]; }
  function year(s) { return RULES.startYear + Math.floor(s.q / 4); }
  function phaseDef(s) { return PHASES[s.phase - 1]; }
  function addPP(s, n) {
    if (s.done) return;
    s.pp = Math.max(0, s.pp + n);
    checkPhase(s);
  }
  function overall(s) { return s.done ? 100 : Math.min(100, (s.phase - 1) * 25 + s.pp / 4); }
  function matList(m) {
    var out = [];
    MATERIALS.forEach(function (x) { if (m[x.id]) out.push(m[x.id] + " " + x.short.toLowerCase()); });
    return out.length > 1 ? out.slice(0, -1).join(", ") + " and " + out[out.length - 1] : out.join("");
  }

  // Each game deals the history facts like a deck of cards: the Chartres fire story first
  // (it sets the scene), then the rest in a fresh random order, so no fact repeats in a game.
  // Uses Math.random (not the game's rng) so seeded balance runs are unchanged.
  function factDeck() {
    var rest = [];
    for (var i = 1; i < FACTS.length; i++) rest.push(i);
    for (var j = rest.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1)), t = rest[j]; rest[j] = rest[k]; rest[k] = t;
    }
    return [0].concat(rest);
  }
  function nextFact(s) {
    if (!s.facts) s.facts = factDeck();
    var i = s.facts.shift();
    return i === undefined ? null : FACTS[i];
  }

  function newGame(name, rng) {
    var store = {}, crew = {};
    MATERIALS.forEach(function (m) { store[m.id] = RULES.startStore[m.id]; });
    CREWS.forEach(function (c) { crew[c.id] = RULES.startCrew[c.id]; });
    return {
      name: name || "Saint-Étienne", q: 0, phase: 1, pp: 0, done: false,
      integrity: RULES.startIntegrity, florins: RULES.startFlorins, favor: RULES.startFavor,
      store: store, crew: crew, bought: {}, pace: "steady", commission: null,
      road: false, bonusMasons: 0, fired: {}, seen: {}, debt: 0,
      report: null, over: null, rng: rng || Math.random, milestones: [], facts: factDeck(),
      stats: { earned: 0, wages: 0, spent: 0, rushed: 0, problems: [] }
    };
  }

  function cap(s, id) { return RULES.crewCap[id] + (id === "mason" ? s.bonusMasons : 0); }
  function lent(s, id) { var c = s.commission && COMM[s.commission]; return c && c.crew === id ? c.count : 0; }
  function supply(s, id) {
    var n = RULES.supply[id], se = season(s);
    if (id === "stone") {
      if (s.road) n += RULES.roadBonus; else if (se === "Spring") n -= RULES.springMud;
      if (se === "Autumn") n -= RULES.harvestHaul;
    }
    if (id === "timber" && se === "Winter") n += RULES.winterTimber;
    return n;
  }
  function left(s, id) { return Math.max(0, supply(s, id) - (s.bought[id] || 0)); }
  function wages(s) {
    var w = 0;
    CREWS.forEach(function (c) { w += s.crew[c.id] * RULES.wage[c.id]; });
    return w;
  }
  function grant(s) { return Math.round(RULES.grantBase + s.favor * RULES.grantPerFavor); }
  function pilgrims(s) { return Math.round(overall(s) * RULES.pilgrimPerPct); }
  function commissionPay(s) { return s.commission ? COMM[s.commission].pay : 0; }
  function netForecast(s) { return grant(s) + pilgrims(s) + commissionPay(s) - wages(s); }

  // What the crews will do this season with what is in the stores.
  // With unlimited: true, it ignores materials (what the crews *could* do).
  function plan(s, unlimited) {
    var ph = phaseDef(s), se = season(s);
    var out = { pts: 0, use: { stone: 0, timber: 0, glass: 0, lead: 0 }, work: {}, idle: {}, short: {}, held: {}, integrity: 0, notes: [] };
    var store = {};
    MATERIALS.forEach(function (m) { store[m.id] = unlimited ? 1e9 : s.store[m.id]; });
    var order = Object.keys(ph.jobs);
    CREWS.forEach(function (c) { out.work[c.id] = 0; out.idle[c.id] = 0; });
    if (s.done) {
      // Only repairs are left to do.
      CREWS.forEach(function (c) { out.idle[c.id] = s.crew[c.id] - lent(s, c.id); });
      if (s.pace === "repair" && s.crew.mason - lent(s, "mason") > 0) {
        out.work.mason = s.crew.mason - lent(s, "mason"); out.idle.mason = 0; out.integrity = RULES.repairGain;
      }
      return out;
    }
    order.forEach(function (id) {
      var job = ph.jobs[id];
      var have = s.crew[id] - lent(s, id);
      if (!job) { out.idle[id] = have; return; }
      var n = have;
      if (job.limit) {
        var maxN = out.work[job.limit.by] * job.limit.per;
        if (n > maxN) { out.held[id] = { n: n - maxN, why: job.limit.why, need: job.limit.need, by: job.limit.by }; n = maxN; }
      }
      Object.keys(job.use).forEach(function (m) {
        var can = Math.floor(store[m] / job.use[m]);
        if (n > can) { out.short[m] = (out.short[m] || 0) + (n - can) * job.use[m]; n = can; }
      });
      Object.keys(job.use).forEach(function (m) { store[m] -= n * job.use[m]; out.use[m] += n * job.use[m]; });
      out.work[id] = n;
      out.idle[id] = have - n;
      var k = 1;
      if (se === "Summer") k *= RULES.summerBoost;
      if (id === "mason") {
        if (se === "Winter") k *= RULES.winterMason;
        if (s.pace === "rush") k *= RULES.rushBoost;
        if (s.pace === "repair") k *= RULES.repairPace;
      }
      out.pts += n * job.pts * k;
    });
    // Short materials can also leave a supported crew without its helpers; that's fine,
    // the numbers above already count it.
    if (out.work.mason > 0) {
      if (s.pace === "rush") out.integrity = -(se === "Winter" ? RULES.rushFrostCost : RULES.rushCost);
      if (s.pace === "repair") out.integrity = RULES.repairGain;
    }
    out.pts = Math.round(out.pts * 10) / 10;
    return out;
  }

  // Can one more of this crew be hired? null if yes, or the reason why not.
  function whyNotHire(s, id) {
    if (s.crew[id] >= cap(s, id)) {
      return id === "mason" && !s.bonusMasons ? "Your lodge has room for " + cap(s, id) + " masons. A master mason can only watch over so many."
        : "You already have " + cap(s, id) + " " + CREW[id].name.toLowerCase() + ", as many as the site can use.";
    }
    return null;
  }
  function hire(s, id) {
    var why = whyNotHire(s, id);
    if (why) return why;
    s.crew[id]++;
    return "Hired 1 " + CREW[id].one + ". Wages: " + RULES.wage[id] + " florins a season.";
  }
  function whyNotDismiss(s, id) {
    if (s.crew[id] <= 0) return "You have no " + CREW[id].name.toLowerCase() + " to send home.";
    if (s.crew[id] - 1 < lent(s, id)) return (lent(s, id) === 1 ? "That " + CREW[id].one + " is" : "Those " + CREW[id].name.toLowerCase() + " are") + " lent out on a commission this season. Cancel it first.";
    return null;
  }
  function dismiss(s, id) {
    var why = whyNotDismiss(s, id);
    if (why) return why;
    s.crew[id]--;
    return "Sent 1 " + CREW[id].one + " home.";
  }

  function whyNotBuy(s, id, n) {
    n = n || 1;
    if (left(s, id) <= 0) {
      if (id === "stone" && season(s) === "Spring" && !s.road) return "The mud has stopped the stone carts. No more stone this season.";
      return "No more " + MAT[id].short.toLowerCase() + " can be delivered this season. More comes next season.";
    }
    var p = RULES.price[id];
    if (s.florins < p) return "You need " + p + " florins for a load of " + MAT[id].short.toLowerCase() + ". You have " + s.florins + ".";
    return null;
  }
  function buy(s, id, n) {
    n = n || 1;
    var why = whyNotBuy(s, id);
    if (why) return why;
    var p = RULES.price[id];
    var k = Math.min(n, left(s, id), Math.floor(s.florins / p));
    s.florins -= k * p; s.stats.spent += k * p;
    s.store[id] += k;
    s.bought[id] = (s.bought[id] || 0) + k;
    return "Bought " + k + " " + MAT[id].short.toLowerCase() + " for " + (k * p) + " florins.";
  }
  // Buy what the crews need this season that the stores don't have.
  function buyForPlan(s) {
    var need = plan(s, true).use, got = [];
    var short = false;
    MATERIALS.forEach(function (m) {
      var want = need[m.id] - s.store[m.id];
      if (want <= 0) return;
      var p = RULES.price[m.id];
      var k = Math.min(want, left(s, m.id), Math.floor(s.florins / p));
      if (k < want) short = true;
      if (k > 0) {
        s.florins -= k * p; s.stats.spent += k * p; s.store[m.id] += k;
        s.bought[m.id] = (s.bought[m.id] || 0) + k;
        got.push(k + " " + m.short.toLowerCase());
      }
    });
    if (!got.length) return short ? "You can't buy what the crews need right now: the carts have run out or you are short of florins." : "Your stores already hold everything the crews need this season.";
    return "Bought " + got.join(", ") + "." + (short ? " That's all the carts could bring or you could afford." : " Your crews have all they need.");
  }
  // What the crews need this season that the stores don't have: { stone: 4, ... }
  function needToBuy(s) {
    var need = plan(s, true).use, out = {}, any = false;
    MATERIALS.forEach(function (m) { var w = need[m.id] - s.store[m.id]; if (w > 0) { out[m.id] = w; any = true; } });
    return any ? out : null;
  }
  function canBuyNeeded(s) {
    var n = needToBuy(s);
    if (!n) return false;
    return Object.keys(n).some(function (m) { return left(s, m) > 0 && s.florins >= RULES.price[m]; });
  }

  function whyNotCommission(s, id) {
    var c = COMM[id];
    if (s.commission && s.commission !== id) return "You already took a commission this season. One at a time.";
    if (s.crew[c.crew] < c.count) return "You need " + plural(c.count, CREW[c.crew].one) + " on your crew to lend.";
    var m = Object.keys(c.use).filter(function (k) { return s.store[k] < c.use[k]; });
    if (m.length) return "You need " + matList(c.use) + " in your stores.";
    return null;
  }
  function takeCommission(s, id) {
    var c = COMM[id];
    if (s.commission === id) {
      Object.keys(c.use).forEach(function (k) { s.store[k] += c.use[k]; });
      s.commission = null;
      return "Commission canceled. Your crew and materials are back on the cathedral.";
    }
    var why = whyNotCommission(s, id);
    if (why) return why;
    Object.keys(c.use).forEach(function (k) { s.store[k] -= c.use[k]; });
    s.commission = id;
    return "You took the commission: " + c.name + ". You'll be paid " + c.pay + " florins when the season closes.";
  }
  function setPace(s, id) { s.pace = id; }

  function checkPhase(s) {
    while (!s.done && s.pp >= 100) {
      s.milestones.push(s.phase);
      s.favor = clamp(s.favor + RULES.phaseFavor);
      if (s.phase === 4) { s.done = true; s.pp = 100; }
      else { s.pp -= 100; s.phase++; }
    }
  }

  // Close the season. Fills s.report; may set s.report.problem (a choice to make).
  function advance(s) {
    var rep = { q: s.q, season: season(s), year: year(s), lines: [], warn: [], news: [], problem: null, decided: false, milestones: [] };
    rep.fact = nextFact(s);
    var p = plan(s);
    var phaseBefore = s.phase, msBefore = s.milestones.length;
    MATERIALS.forEach(function (m) { s.store[m.id] -= p.use[m.id]; });
    if (!s.done) { s.pp += p.pts; }
    if (p.integrity) {
      s.integrity = clamp(s.integrity + p.integrity);
      if (p.integrity < 0) { s.stats.rushed++; rep.warn.push((season(s) === "Winter" ? "Your masons laid stone in the frost. Fresh mortar froze and cracked" : "Rushed mortar had no time to set") + " (structure " + p.integrity + ")."); }
      else rep.lines.push("Your masons checked and strengthened the work (structure +" + p.integrity + ").");
    }
    if (!s.done) {
      var built = p.pts > 0 ? "Your crews added " + p.pts + "% to " + PHASES[phaseBefore - 1].name + "." : "Nothing was built this season.";
      if (season(s) === "Winter" && p.work.mason) built += " (Winter: masons carved in the lodge at half pace.)";
      if (season(s) === "Summer" && p.pts) built += " (Summer: long days, 15% more work.)";
      rep.lines.push(built);
      if (p.pts <= 0 && season(s) !== "Winter") {
        s.favor = clamp(s.favor - RULES.stallFavor);
        rep.warn.push("The canons complain that the works stand still (Bishop's favor -" + RULES.stallFavor + ").");
      }
    }
    checkPhase(s);
    // money
    var g = grant(s), pil = pilgrims(s), w = wages(s), cp = commissionPay(s);
    s.florins += g + pil + cp - w;
    s.stats.earned += g + pil + cp; s.stats.wages += w;
    rep.lines.push("Money: Bishop's grant +" + g + ", pilgrims' offerings +" + pil + (cp ? ", commission +" + cp : "") + ", wages -" + w + ". Treasury: " + s.florins + " florins.");
    if (s.florins < 0) {
      s.debt++;
      s.favor = clamp(s.favor - RULES.debtFavor);
      rep.warn.push("You couldn't pay all the wages. The works are " + (-s.florins) + " florins in debt (Bishop's favor -" + RULES.debtFavor + "). " +
        (s.debt >= 2 ? "" : "If you are still in debt next season, the Chapter will stop the works."));
    } else s.debt = 0;
    // milestones
    for (var i = msBefore; i < s.milestones.length; i++) {
      var done = PHASES[s.milestones[i] - 1];
      rep.milestones.push(s.milestones[i]);
      rep.news.push("PHASE COMPLETE: " + done.name + "! The bells ring and the Bishop is pleased (favor +" + RULES.phaseFavor + ").");
    }
    // next season
    s.q++;
    s.bought = {};
    s.commission = null;
    if (s.pace === "repair" && s.integrity >= 100) s.pace = "steady";
    var se = season(s);
    var seasonNote = {
      Spring: "Spring: rain on the quarry road. " + (s.road ? "Your timber road keeps the stone carts moving." : "Fewer stone carts get through the mud."),
      Summer: "Summer: the best building weather. Crews do 15% more work.",
      Autumn: "Autumn: the carters are busy with the harvest, so fewer stone loads come in.",
      Winter: "Winter: frost. Masons can't lay mortar outside, so they carve in the lodge at half pace. Many builders sent workers home for the winter."
    }[se];
    rep.news.push(seasonNote);
    // the Clerk's dispatch: a big problem, or some smaller news
    s.over = ending(s);
    if (!s.over) {
      var b = BOTTLENECKS.filter(function (x) { return x.phase === s.phase && !s.fired[x.id] && !s.done && x.when(s); })[0];
      if (b) { s.fired[b.id] = true; rep.problem = { kind: "bottleneck", id: b.id }; s.stats.problems.push(b.title); }
      else if (s.rng() < RULES.eventChance) {
        var pool = EVENTS.filter(function (e) { return !s.seen[e.id] && e.when(s); });
        if (pool.length) {
          var e = pool[Math.floor(s.rng() * pool.length)];
          s.seen[e.id] = true; rep.problem = { kind: "event", id: e.id };
        }
      }
    }
    s.report = rep;
    return rep;
  }

  function problemDef(s) {
    var pr = s.report && s.report.problem;
    if (!pr) return null;
    return pr.kind === "bottleneck" ? BOTTLENECK[pr.id] : EVENT[pr.id];
  }
  function problemOptions(s) {
    var d = problemDef(s);
    if (!d) return [];
    var opts = d.options.slice();
    var anyOk = opts.some(function (o) { return !o.ok || o.ok(s); });
    if (!anyOk && d.fallback) opts.push(d.fallback);
    return opts;
  }
  function decide(s, i) {
    var o = problemOptions(s)[i];
    if (!o || (o.ok && !o.ok(s))) return null;
    var ms = s.milestones.length;
    var res = o.run(s);
    s.report.decided = true;
    s.report.result = res;
    for (var k = ms; k < s.milestones.length; k++) s.report.milestones.push(s.milestones[k]);
    s.over = ending(s);
    return res;
  }

  // null while the game goes on; otherwise { won, reason }.
  function ending(s) {
    if (s.integrity <= 0) return { won: false, reason: "collapse" };
    if (s.favor <= 0) return { won: false, reason: "dismissed" };
    if (s.debt >= 2) return { won: false, reason: "bankrupt" };
    if (s.done && s.integrity >= RULES.minIntegrity) return { won: true, reason: "consecrated" };
    if (s.q >= RULES.lastQuarter) return { won: false, reason: "time" };
    return null;
  }

  var Rules = {
    RULES: RULES, SEASONS: SEASONS, MATERIALS: MATERIALS, MAT: MAT, CREWS: CREWS, CREW: CREW, PHASES: PHASES,
    PACES: PACES, COMMISSIONS: COMMISSIONS, COMM: COMM, FACTS: FACTS, nextFact: nextFact, BOTTLENECKS: BOTTLENECKS, BOTTLENECK: BOTTLENECK,
    EVENTS: EVENTS, EVENT: EVENT,
    makeRng: makeRng, newGame: newGame, advance: advance, decide: decide, ending: ending, plan: plan,
    season: season, year: year, phaseDef: phaseDef, overall: overall, cap: cap, lent: lent, supply: supply, left: left,
    wages: wages, grant: grant, pilgrims: pilgrims, commissionPay: commissionPay, netForecast: netForecast,
    whyNotHire: whyNotHire, hire: hire, whyNotDismiss: whyNotDismiss, dismiss: dismiss,
    whyNotBuy: whyNotBuy, buy: buy, buyForPlan: buyForPlan, needToBuy: needToBuy, canBuyNeeded: canBuyNeeded,
    whyNotCommission: whyNotCommission, takeCommission: takeCommission, setPace: setPace,
    problemDef: problemDef, problemOptions: problemOptions, matList: matList, plural: plural
  };

  if (typeof module !== "undefined" && module.exports) module.exports = Rules;
  if (typeof Phaser === "undefined" || typeof GHG === "undefined") return;

  // =====================================================================
  // 2. THE SCENE
  // =====================================================================
  var R = Rules;
  var C = { // the spec's palette, plus a few shades
    vellum: 0xf4ecd8, vellumDark: 0xe4d6b8, limestone: 0xded5c0, stoneShade: 0xc4b89c, crimson: 0x8e2424,
    cobalt: 0x1e3f66, slate: 0x3b4248, gold: 0xc59b27, ink: 0x2a2420, rule: 0xa88f63, good: 0x3f6e3a,
    white: 0xffffff, oak: 0x7a5230, lead: 0x6b7378, ruby: 0xb02a2a, blue: 0x2c62a8, green: 0x3b8a4a, amber: 0xd9a12b
  };
  var CSS = {
    vellum: "#f4ecd8", crimson: "#8e2424", cobalt: "#1e3f66", slate: "#3b4248", gold: "#c59b27",
    goldLight: "#f0cf6a", ink: "#2a2420", muted: "#5f5446", light: "#f4ecd8", good: "#3f6e3a"
  };
  var DISPLAY = '"Zilla Slab", Georgia, serif';
  var BODY = GHG.FONT_BODY;
  var DEDICATIONS = [
    { id: "Notre-Dame", who: "Our Lady (Mary)" },
    { id: "Saint-Étienne", who: "Saint Stephen" },
    { id: "Saint-Pierre", who: "Saint Peter" },
    { id: "Saint-Julien", who: "Saint Julian" }
  ];
  var TOURS = [
    { name: "York Minster, England", look: "Stone masonry, the huge Great East Window and a crypt under the choir. Building took about 250 years (1220 to 1472).", after: 1 },
    { name: "Notre-Dame de Paris, France", look: "Ribbed vaults, flying buttresses and the oak roof called \"the forest,\" rebuilt after the 2019 fire.", after: 2 },
    { name: "Chartres Cathedral, France", look: "Flying buttresses, and the most complete set of medieval stained glass in the world, with its famous blue.", after: 3 }
  ];

  // Tiny Web Audio sounds: a bell for each finished phase, a soft tap when the season closes.
  var audio = null;
  function tone(freqs, dur, vol) {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audio = audio || new AC();
      var t0 = audio.currentTime;
      freqs.forEach(function (f, i) {
        var o = audio.createOscillator(), g = audio.createGain();
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + i * 0.05);
        g.gain.exponentialRampToValueAtTime(vol, t0 + i * 0.05 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.05 + dur);
        o.connect(g); g.connect(audio.destination);
        o.start(t0 + i * 0.05); o.stop(t0 + i * 0.05 + dur + 0.05);
      });
    } catch (e) { /* sound is optional */ }
  }
  function bell() { tone([392, 784, 1176, 1568], 2.4, 0.12); }
  function tap() { tone([1400, 2100], 0.12, 0.05); }

  class CathedralWorks extends Phaser.Scene {
    create(data) {
      this.gameEntry = data && data.game;
      this.s = null;
      this.tab = "works";
      this.flash = "";
      this.seen = { works: false, market: false };
      this.modal = { kind: "intro", page: 1 };
      this.dedication = null;
      this.objs = [];
      this.dirty = true;
      this.portrait = null;
      this.input.topOnly = true;

      var self = this;
      this.onResize = function () { self.fitLayout(); };
      window.addEventListener("resize", this.onResize);
      this.events.once("shutdown", function () { window.removeEventListener("resize", self.onResize); });
      // Swipe left for the Quarry & Market, right for the Works.
      this.input.on("pointerup", function (p) {
        if (self.modal || !self.s) return;
        var dx = p.upX - p.downX, dy = p.upY - p.downY;
        if (Math.abs(dx) > 110 && Math.abs(dy) < 70) self.setTab(dx < 0 ? "market" : "works");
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

    update() { if (this.dirty) { this.dirty = false; this.render(); } }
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
      if (t === "works") {
        this.modal = { kind: "note", title: "The Cathedral Works", text:
          "This is your building site. The drawing shows a slice through the cathedral, and it grows as you build.\n\n" +
          "Every season:\n1. Hire the crew this phase needs. Each crew row says what they do.\n2. In the Quarry & Market, buy the stone, timber, glass and lead they will use.\n3. Choose a pace: Rush, Steady or Repair.\n4. Press Close the season. The Clerk of the Works reports what happened.\n\n" +
          "The gold button at the " + (P ? "top" : "top right") + " always shows your next step." };
      } else {
        this.modal = { kind: "note", title: "The Quarry & Market", text:
          "Ox carts bring stone from the quarry, oak from the forests and glass and lead from the workshops. They can only bring so many loads each season, and the weather matters: spring mud and the autumn harvest slow the stone carts.\n\n" +
          (P ? "At the top" : "On the left") + ", buy materials. The button \"Buy what my crews need\" buys exactly what your crews will use this season.\n\n" +
          (P ? "Below" : "On the right") + ", see where your money comes from and goes, and take a commission: lend some of your crew to the town for a season, for pay." };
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
    heading(x, y, text, color) { return this.T(x, y, text, this.F.small - 1, color || CSS.crimson, { bold: true }); }
    pulse(o) { this.tweens.add({ targets: o, alpha: 0.78, duration: 700, yoyo: true, repeat: -1 }); }

    // ---------- main render ----------
    render() {
      this.tweens.killAll();
      this.objs.forEach(function (o) { o.destroy(); });
      this.objs = [];
      var W = this.W, H = this.H, P = this.portrait;
      this.F = P ? { title: 34, big: 27, body: 23, small: 20, btn: 21 } : { title: 30, big: 24, body: 19, small: 17, btn: 18 };
      this.box(0, 0, W, H, C.vellum);
      if (this.s) {
        this.drawHeader();
        if (this.tab === "works") this.drawWorks(); else this.drawMarket();
        this.drawFooter();
      } else {
        this.box(0, 0, W, H, C.slate);
        this.drawCathedral(P ? 40 : 180, P ? 220 : 110, P ? W - 80 : W - 360, P ? 520 : 420, 62, 1, true);
      }
      if (this.modal) {
        var first = this.objs.length;
        this.drawModal();
        for (var i = first; i < this.objs.length; i++) this.objs[i].setDepth(10 + this.objs[i].depth);
      }
    }

    // ---------- the cathedral drawing: a slice across the nave ----------
    // p is overall progress 0..100. bare: no sky box (title screen).
    drawCathedral(x, y, w, h, p, q, bare) {
      var s = this.s, g = this.add_(this.add.graphics());
      var se = R.SEASONS[q % 4];
      var sky = { Spring: 0xb9c9cf, Summer: 0xc7dbe6, Autumn: 0xd9c7a8, Winter: 0xc9ced3 }[se];
      if (!bare) { g.fillStyle(sky, 1); g.fillRect(x, y, w, h); }
      var gy = y + h - 44;                       // ground line
      var cx = x + w / 2;
      var nw = w * 0.26, aw = w * 0.15, wall = Math.max(8, w * 0.028), bw = w * 0.055;
      var naveH = h * 0.6, aisleH = h * 0.3;
      var f1 = Phaser.Math.Clamp(p / 25, 0, 1), f2 = Phaser.Math.Clamp((p - 25) / 25, 0, 1);
      var f3 = Phaser.Math.Clamp((p - 50) / 25, 0, 1), f4 = Phaser.Math.Clamp((p - 75) / 25, 0, 1);
      // ground and crypt trench
      g.fillStyle(0x8a7a5a, 1); g.fillRect(x, gy, w, y + h - gy);
      g.fillStyle(0x6d5f45, 1); g.fillRect(cx - nw / 2 - aw - bw * 1.6, gy, (nw / 2 + aw + bw * 1.6) * 2, 36);
      // foundations: stone courses filling the trench from the bottom up
      var fw = (nw / 2 + aw + bw * 1.6) * 2, fx = cx - fw / 2;
      var courses = Math.round(f1 * 6);
      for (var i = 0; i < courses; i++) {
        g.fillStyle(i % 2 ? C.limestone : C.stoneShade, 1);
        g.fillRect(fx, gy + 36 - (i + 1) * 6, fw, 6);
      }
      if (f1 >= 1) { // crypt arches inside the foundations
        g.fillStyle(0x4a4030, 1);
        [-1, 1].forEach(function (d) { g.fillEllipse(cx + d * nw * 0.25, gy + 30, nw * 0.3, 30); });
      }
      var top = function (base, hh) { return base - hh; };
      // the back (east) wall seen through the nave, where the windows will go
      var inner = cx - nw / 2 + wall;
      if (f2 > 0) {
        g.fillStyle(0xe9e1cc, 1);
        g.fillRect(inner, top(gy, aisleH * f2), nw - wall * 2, aisleH * f2);
      }
      if (f3 > 0) {
        g.fillStyle(0xe9e1cc, 1);
        g.fillRect(inner, top(gy, aisleH + (naveH - aisleH) * f3), nw - wall * 2, (naveH - aisleH) * f3);
      }
      // nave piers (inner) and aisle walls (outer)
      g.fillStyle(C.limestone, 1);
      var pierH = aisleH * f2 + (naveH - aisleH) * f3;
      [-1, 1].forEach(function (d) {
        var px = cx + d * nw / 2 - wall / 2;
        if (pierH > 0) g.fillRect(px, gy - pierH, wall, pierH);
        var ax = cx + d * (nw / 2 + aw) - wall / 2;
        var ah = aisleH * Math.min(1, f2 * 1.3);
        if (ah > 0) g.fillRect(ax, gy - ah, wall, ah);
      });
      g.lineStyle(2, C.stoneShade, 1);
      // aisle vaults
      if (f2 >= 0.75) {
        [-1, 1].forEach(function (d) {
          var a0 = cx + d * nw / 2, a1 = cx + d * (nw / 2 + aw);
          var mid = (a0 + a1) / 2, ty = gy - aisleH;
          g.fillStyle(C.limestone, 1);
          g.fillTriangle(a0, ty, a1, ty, mid, ty - aisleH * 0.28);
          g.fillStyle(0xe9e1cc, 1);
          g.fillTriangle(a0 + d * wall * 0.5, ty + 2, a1 - d * wall * 0.5, ty + 2, mid, ty - aisleH * 0.18);
          // aisle roof
          g.fillStyle(C.lead, 1);
          g.fillTriangle(a0, ty - aisleH * 0.28, a1 + d * wall, ty - 2, a0, ty - aisleH * 0.5);
        });
      }
      // flying buttresses: outer piers and the arms that reach the upper wall
      var bph = (aisleH * 1.25) * Math.min(1, f3 * 1.6);
      [-1, 1].forEach(function (d) {
        var bx = cx + d * (nw / 2 + aw + bw * 0.9) - bw / 2;
        if (bph > 0) {
          g.fillStyle(C.limestone, 1);
          g.fillRect(bx, gy - bph, bw, bph);
          g.fillTriangle(bx, gy - bph, bx + bw, gy - bph, bx + bw / 2, gy - bph - 14);
        }
        if (f3 >= 0.5) {
          var fromX = bx + bw / 2, fromY = gy - bph + 6;
          var toX = cx + d * nw / 2, toY = gy - aisleH - (naveH - aisleH) * Math.min(1, f3) * 0.75;
          var steps = 12;
          g.lineStyle(Math.max(5, wall * 0.7), C.limestone, 1);
          g.beginPath();
          for (var k = 0; k <= steps; k++) {
            var t = k / steps;
            var lx = fromX + (toX - fromX) * t;
            var ly = fromY + (toY - fromY) * t - Math.sin(t * Math.PI) * 10;
            if (k === 0) g.moveTo(lx, ly); else g.lineTo(lx, ly);
          }
          g.strokePath();
        }
      });
      // high vault and the great oak roof under lead
      if (f3 >= 0.85) {
        var vy = gy - naveH;
        g.fillStyle(C.limestone, 1);
        g.fillTriangle(cx - nw / 2, vy, cx + nw / 2, vy, cx, vy - naveH * 0.2);
        g.fillStyle(0xe9e1cc, 1);
        g.fillTriangle(cx - nw / 2 + wall, vy + 2, cx + nw / 2 - wall, vy + 2, cx, vy - naveH * 0.13);
      }
      if (f3 >= 1) {
        var ry = gy - naveH - naveH * 0.2;
        g.fillStyle(C.oak, 1);
        g.fillTriangle(cx - nw / 2 - wall, gy - naveH + 2, cx + nw / 2 + wall, gy - naveH + 2, cx, ry - naveH * 0.18);
        g.fillStyle(C.lead, 1);
        g.fillTriangle(cx - nw / 2 - wall * 1.5, gy - naveH + 4, cx + nw / 2 + wall * 1.5, gy - naveH + 4, cx, ry - naveH * 0.24);
        g.fillStyle(C.gold, 1);
        g.fillRect(cx - 2, ry - naveH * 0.24 - 16, 4, 16);
        g.fillRect(cx - 7, ry - naveH * 0.24 - 11, 14, 3);
      }
      // windows in the east wall: three lancets and a rose, filling with glass
      if (f3 >= 0.6) {
        var colors = [C.blue, C.ruby, C.blue, C.amber, C.blue, C.green, C.ruby];
        var lw = (nw - wall * 2) * 0.18, lh = (naveH - aisleH) * 0.5;
        var lyb = gy - aisleH - 10;
        var panes = Math.round(f4 * 40);
        var lancetX = [cx - lw * 1.6, cx, cx + lw * 1.6];
        lancetX.forEach(function (lx, j) {
          g.fillStyle(0x3a3f44, 1);
          g.fillRect(lx - lw / 2, lyb - lh, lw, lh);
          g.fillTriangle(lx - lw / 2, lyb - lh, lx + lw / 2, lyb - lh, lx, lyb - lh - lw * 0.9);
          for (var r = 0; r < 8; r++) {
            if (j * 8 + r < panes) {
              g.fillStyle(colors[(j * 3 + r) % colors.length], 1);
              g.fillRect(lx - lw / 2 + 2, lyb - (r + 1) * (lh / 8) + 1, lw - 4, lh / 8 - 2);
            }
          }
        });
        var rr = Math.min(lw * 1.5, (naveH - aisleH) * 0.2);
        var rcy = lyb - lh - lw * 0.9 - rr - 8;
        g.fillStyle(0x3a3f44, 1); g.fillCircle(cx, rcy, rr);
        var petals = Math.max(0, panes - 24);
        for (var pi = 0; pi < 16; pi++) {
          if (pi < petals) {
            var ang = pi / 16 * Math.PI * 2 - Math.PI / 2;
            g.fillStyle(colors[pi % colors.length], 1);
            g.fillCircle(cx + Math.cos(ang) * rr * 0.62, rcy + Math.sin(ang) * rr * 0.62, rr * 0.28);
          }
        }
        if (panes >= 40) { g.fillStyle(C.amber, 1); g.fillCircle(cx, rcy, rr * 0.3); }
      }
      // scaffolding and a treadwheel crane where the work is going on
      if (!bare && s && !s.done) {
        g.lineStyle(2, C.oak, 1);
        var sh = Math.max(16, (s.phase === 1 ? 12 : s.phase === 2 ? aisleH * f2 : s.phase === 3 ? aisleH + (naveH - aisleH) * f3 : naveH * 0.8) + 14);
        [-1, 1].forEach(function (d) {
          var sx = cx + d * (nw / 2 + (s.phase === 3 ? aw * 0.5 : wall * 1.5));
          g.lineBetween(sx, gy, sx, gy - sh);
          g.lineBetween(sx + d * 12, gy, sx + d * 12, gy - sh);
          for (var yy = gy - 14; yy > gy - sh; yy -= 16) g.lineBetween(sx, yy, sx + d * 12, yy);
        });
        var wy = gy - sh - 14;
        g.lineStyle(3, C.oak, 1);
        g.strokeCircle(cx + nw / 2 + 22, wy, 12);
        g.lineBetween(cx + nw / 2 + 22, wy, cx + nw / 2 - 6, wy - 16);
        g.lineStyle(1, C.ink, 1);
        g.lineBetween(cx + nw / 2 - 6, wy - 16, cx + nw / 2 - 6, wy + 4);
      }
      if (bare) return;
      // the season's weather (calm, no animation)
      var rnd = R.makeRng(q * 97 + 13);
      if (se === "Spring") {
        g.lineStyle(1, 0x5c7480, 0.55);
        for (var a = 0; a < 46; a++) { var rx = x + rnd() * w, ry2 = y + rnd() * (gy - y - 10); g.lineBetween(rx, ry2, rx - 4, ry2 + 12); }
      } else if (se === "Summer") {
        g.fillStyle(0xf2d47a, 0.9); g.fillCircle(x + w - 34, y + 30, 18);
        g.lineStyle(2, 0xf2d47a, 0.6);
        for (var b2 = 0; b2 < 8; b2++) { var an = b2 / 8 * Math.PI * 2; g.lineBetween(x + w - 34 + Math.cos(an) * 24, y + 30 + Math.sin(an) * 24, x + w - 34 + Math.cos(an) * 32, y + 30 + Math.sin(an) * 32); }
      } else if (se === "Autumn") {
        for (var c2 = 0; c2 < 22; c2++) { g.fillStyle(c2 % 2 ? 0xc0602a : 0xd99a2b, 0.85); g.fillEllipse(x + rnd() * w, y + rnd() * (gy - y), 7, 4); }
      } else {
        g.fillStyle(0xffffff, 0.9);
        for (var d2 = 0; d2 < 50; d2++) g.fillCircle(x + rnd() * w, y + rnd() * (gy - y), 1.5 + rnd() * 1.5);
        g.fillRect(x, gy - 3, w, 4);
      }
      g.lineStyle(2, C.rule, 1); g.strokeRect(x, y, w, h);
    }

    // ---------- guidance ----------
    // What the player should do next. act: hire (crew id), dismiss (crew id), market, pace, ready
    nextStep() {
      var s = this.s, ph = R.phaseDef(s), p = R.plan(s);
      if (s.done) {
        if (s.pace !== "repair") return { text: "Choose the Repair pace to strengthen the walls", act: "pace" };
        if (s.crew.mason === 0) return { text: "Hire masons to do the repairs", act: "hire", crew: "mason" };
        return { text: "Ready: press Close the season", act: "ready" };
      }
      // a crew this phase needs but has none of
      var order = ["mason", "carpenter", "glazier"].filter(function (id) { return ph.jobs[id]; });
      var lead = order.filter(function (id) { return ph.jobs[id].pts >= 2; })[0];
      if (s.crew[lead] === 0) return { text: "Hire " + R.CREW[lead].name.toLowerCase() + ": tap + on their row", act: "hire", crew: lead };
      if (Object.keys(p.short).length && R.canBuyNeeded(s)) return { text: "Buy " + R.matList(R.needToBuy(s)) + " in the Quarry & Market", act: "market" };
      var heldId = Object.keys(p.held)[0];
      if (heldId) {
        var by = p.held[heldId].by;
        if (!R.whyNotHire(s, by)) return { text: "Hire 1 more " + R.CREW[by].one + " " + p.held[heldId].need, act: "hire", crew: by };
        return { text: "Send home " + R.plural(p.held[heldId].n, R.CREW[heldId].one) + " with no work", act: "dismiss", crew: heldId };
      }
      var idleId = ["glazier", "carpenter", "mason"].filter(function (id) { return !ph.jobs[id] && s.crew[id] - R.lent(s, id) > 0; })[0];
      if (idleId) return { text: R.CREW[idleId].name + " have no work in this phase: send them home", act: "dismiss", crew: idleId };
      return { text: "Ready: press Close the season", act: "ready" };
    }
    doStep(step) {
      if (step.act === "market") this.setTab("market");
      else if (step.act === "hire" || step.act === "dismiss") { this.hl = step.crew; this.setTab("works"); this.explain("Use the " + (step.act === "hire" ? "+" : "−") + " button on the glowing " + R.CREW[step.crew].name + " row."); }
      else if (step.act === "pace") { this.explain("Tap Repair under PACE."); }
      else if (step.act === "ready") { this.doClose(); }
    }

    drawHeader() {
      var s = this.s, W = this.W, F = this.F, P = this.portrait, self = this;
      var hh = P ? 116 : 104;
      this.box(0, 0, W, hh, C.slate);
      this.box(0, hh - 3, W, 3, C.gold);
      var ph = R.phaseDef(s);
      this.add_(this.add.circle(36, P ? 30 : 28, 20, C.cobalt).setStrokeStyle(3, C.gold));
      this.T(36, P ? 30 : 28, s.done ? "✓" : String(s.phase), 20, CSS.goldLight, { display: true, bold: true, origin: [0.5, 0.5] });
      this.T(66, 6, "Cathedral of " + s.name, P ? F.small + 1 : F.big - 2, CSS.light, { display: true, bold: true });
      this.T(66, P ? 34 : 34, s.done ? "Finished! Waiting to be consecrated" : "Phase " + s.phase + " of 4: " + ph.name, F.small - 3, CSS.goldLight, { bold: true });
      this.T(W - 20, 6, R.season(s) + " " + R.year(s) + " · Year " + (Math.floor(s.q / 4) + 1), F.small - 1, CSS.light, { origin: [1, 0] });
      // money is always on screen
      var money = s.florins + " florins";
      var mt = this.T(W - 28, P ? 32 : 29, money, F.body, s.florins < 0 ? CSS.light : CSS.ink, { bold: true, origin: [1, 0] });
      this.box(mt.x - mt.width - 10, mt.y - 3, mt.width + 20, mt.height + 6, s.florins < 0 ? C.crimson : C.gold, 1, C.ink, 1);
      mt.setDepth(1);

      var ty = P ? 64 : 60, th = P ? 46 : 38;
      var step = this.nextStep();
      var tabs = [["works", "Cathedral Works"], ["market", "Quarry & Market"]];
      var tw = P ? (W - 40) / 2 : 230;
      tabs.forEach(function (t, i) {
        var x = 20 + i * (tw + (P ? 0 : 10));
        var on = self.tab === t[0];
        var nudge = !on && ((t[0] === "market" && step.act === "market") || (t[0] === "works" && step.act !== "market" && step.act !== "ready"));
        var r = self.box(x, ty, tw, th, on ? C.vellum : nudge ? C.crimson : 0x4d565d, 1, on || nudge ? C.gold : 0x6c757c, on || nudge ? 3 : 2);
        if (nudge) self.pulse(r);
        self.T(x + tw / 2, ty + th / 2, t[1] + (nudge ? "  ▶" : ""), F.btn, on ? CSS.ink : CSS.light, { bold: true, origin: [0.5, 0.5] });
        r.setInteractive({ useHandCursor: true });
        r.on("pointerup", function () { self.setTab(t[0]); });
      });
      if (!P) {
        // the two gauges that can end the game
        var gx = 520, gw = 200;
        this.gauge(gx, ty + 2, gw, "Structure", s.integrity, s.integrity < 50 ? C.crimson : C.good);
        this.gauge(gx + gw + 20, ty + 2, gw, "Bishop's favor", s.favor, s.favor < 25 ? C.crimson : C.cobalt);
      }
    }
    gauge(x, y, w, label, v, color) {
      var F = this.F;
      this.T(x, y - 2, label + " " + v + "%", F.small - 3, CSS.light, { bold: true });
      this.box(x, y + 18, w, 12, 0x4d565d, 1);
      if (v > 0) this.box(x + 1, y + 19, (w - 2) * v / 100, 10, color === C.cobalt ? 0x6f9fd8 : color === C.good ? 0x7fbf6a : 0xe07a7a);
    }

    drawFooter() {
      var s = this.s, W = this.W, H = this.H, F = this.F, P = this.portrait, self = this;
      var fh = P ? 90 : 66, y = H - fh;
      this.box(0, y, W, fh, C.vellumDark);
      this.box(0, y, W, 2, C.rule);
      var bw = P ? 250 : 290;
      var p = R.plan(s);
      var after = s.florins + R.netForecast(s);
      var status = s.done ? "The building is finished" : P ? "+" + p.pts + "% this season" : "This season: +" + p.pts + "% to " + R.phaseDef(s).short;
      this.T(20, y + (P ? 10 : 8), status, F.small, CSS.ink, { bold: true, wrap: W - bw - 50 });
      this.T(20, y + (P ? 44 : 34), (P ? "After wages: " : "After wages and income: ") + after + " florins", F.small - 2, after < 0 ? CSS.crimson : CSS.muted, { bold: after < 0, wrap: W - bw - 50 });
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
      var ready = this.nextStep().act === "ready";
      var cb = this.btn(W - bw - 16, y + 9, bw, fh - 18, "Close the season  ▶", function () { self.doClose(); },
        { fill: C.cobalt, stroke: C.gold, strokeW: ready ? 4 : 2, sub: "and submit the ledger" });
      if (ready) this.pulse(cb);
    }

    // Before the season closes, gently point out anything that looks unfinished.
    doClose(force) {
      var s = this.s;
      this.flash = ""; this.hl = null;
      if (!force) {
        var reasons = [], p = R.plan(s), ph = R.phaseDef(s);
        var total = s.crew.mason + s.crew.carpenter + s.crew.glazier;
        if (!s.done && total === 0) reasons.push("You have no crew, so nothing will be built. Hire workers on the Cathedral Works tab.");
        if (!s.done && Object.keys(p.short).length && R.canBuyNeeded(s)) reasons.push("Your crews are short of " + R.matList(p.short) + ". You can buy more in the Quarry & Market.");
        Object.keys(p.held).forEach(function (id) {
          reasons.push(R.plural(p.held[id].n, R.CREW[id].one) + " will stand idle: " + p.held[id].why + ".");
        });
        ["mason", "carpenter", "glazier"].forEach(function (id) {
          var idle = s.crew[id] - R.lent(s, id);
          if (idle > 0 && (s.done ? !(id === "mason" && s.pace === "repair") : !ph.jobs[id])) reasons.push("You are paying " + R.plural(idle, R.CREW[id].one) + " who " + (idle === 1 ? "has" : "have") + " no work " +(s.done ? "left" : "in this phase") + ".");
        });
        var after = s.florins + R.netForecast(s);
        if (after < 0) reasons.push("After wages you will be " + (-after) + " florins in debt. Two seasons in debt and the works stop. Send some crew home, or take a commission.");
        if (s.pace === "rush" && R.season(s) === "Winter" && p.work.mason) reasons.push("You are rushing in winter frost: structure -" + R.RULES.rushFrostCost + ".");
        if (reasons.length) { this.modal = { kind: "ask", reasons: reasons }; return; }
      }
      tap();
      R.advance(s);
      this.tab = "works";
      this.modal = { kind: "report", step: "lines" };
      if (s.report.milestones.length) bell();
    }

    // ---------- CATHEDRAL WORKS ----------
    drawWorks() {
      var s = this.s, W = this.W, H = this.H, F = this.F, P = this.portrait, self = this;
      var top = P ? 128 : 114;
      var lx = 20, lw = P ? W - 40 : 400;
      var rx = P ? 20 : 440, rw = P ? W - 40 : W - 460;
      var y = top;
      var step = this.nextStep();

      if (P) {
        y = this.drawStepBtn(lx, y, lw, step);
        this.drawCathedral(lx, y, lw, 160, R.overall(s), s.q);
        // small buttons over the drawing's top corners
        this.btn(lx + 6, y + 6, 150, 34, "Field trips", function () { self.modal = { kind: "trips" }; },
          { fill: C.vellum, color: CSS.ink, stroke: C.rule, size: F.small - 4 });
        if (s.report) this.btn(lx + 162, y + 6, 150, 34, "Last report", function () { self.modal = { kind: "report", step: "review" }; },
          { fill: C.vellum, color: CSS.ink, stroke: C.rule, size: F.small - 4 });
        y += 166;
        y = this.drawProgress(lx, y, lw);
        y = this.drawStores(lx, y, lw, true);
        y = this.drawCrew(lx, y + 4, lw);
        y = this.drawPace(lx, y + 4, lw);
        this.drawPlan(lx, y + 4, lw, H - 90 - 8);
        return;
      }
      this.drawCathedral(lx, y, lw, 236, R.overall(s), s.q);
      var ly = this.drawProgress(lx, y + 242, lw);
      ly = this.drawStores(lx, ly, lw);
      var bh = 34, bw2 = (lw - 10) / 2;
      this.btn(lx, ly + 2, bw2, bh, "Field trips (360°)", function () { self.modal = { kind: "trips" }; },
        { fill: C.vellumDark, color: CSS.ink, stroke: C.rule, size: F.small - 2 });
      this.btn(lx + bw2 + 10, ly + 2, bw2, bh, "Last season's report", function () { self.modal = { kind: "report", step: "review" }; },
        { fill: C.vellumDark, color: CSS.ink, stroke: C.rule, size: F.small - 2, enabled: !!s.report, why: "The Clerk's first report comes when you close your first season." });

      var ry = this.drawStepBtn(rx, top, rw, step);
      ry = this.drawCrew(rx, ry, rw);
      ry = this.drawPace(rx, ry + 2, rw);
      this.drawPlan(rx, ry + 2, rw, H - 66 - 6);
    }

    drawStepBtn(x, y, w, step) {
      var self = this, P = this.portrait, F = this.F;
      var h = P ? 50 : 40;
      var r = this.btn(x, y, w, h, step.text + "  ▶", function () { self.doStep(step); },
        { fill: step.act === "ready" ? C.good : C.gold, color: step.act === "ready" ? CSS.light : CSS.ink, size: F.small, stroke: C.ink, strokeW: 2 });
      if (step.act !== "ready") this.pulse(r);
      return y + h + (P ? 8 : 8);
    }

    drawProgress(x, y, w) {
      var s = this.s, F = this.F, P = this.portrait;
      var ph = R.phaseDef(s);
      if (P) {
        this.T(x, y, s.done ? "All 4 phases built" : "Phase " + s.phase + ": " + ph.name + " " + Math.floor(s.pp) + "%", F.small - 2, CSS.ink, { bold: true });
        this.T(x + w, y, "Cathedral " + Math.floor(R.overall(s)) + "%", F.small - 2, CSS.muted, { bold: true, origin: [1, 0] });
        this.bar(x, y + 26, w, 14, s.pp / 100, C.gold);
        // the two gauges that can end the game, shown here on phones
        var gw = (w - 16) / 2;
        this.T(x, y + 46, "Structure " + s.integrity + "%", F.small - 3, s.integrity < 50 ? CSS.crimson : CSS.good, { bold: true });
        this.bar(x, y + 70, gw, 12, s.integrity / 100, s.integrity < 50 ? C.crimson : C.good);
        this.T(x + gw + 16, y + 46, "Bishop's favor " + s.favor + "%", F.small - 3, s.favor < 25 ? CSS.crimson : CSS.cobalt, { bold: true });
        this.bar(x + gw + 16, y + 70, gw, 12, s.favor / 100, s.favor < 25 ? C.crimson : C.cobalt);
        return y + 90;
      }
      this.T(x, y, s.done ? "All 4 phases built" : "Phase " + s.phase + " of 4: " + Math.floor(s.pp) + "% done", F.small - 1, CSS.ink, { bold: true });
      this.T(x + w, y, "Whole cathedral " + Math.floor(R.overall(s)) + "%", F.small - 2, CSS.muted, { bold: true, origin: [1, 0] });
      this.bar(x, y + 22, w, 14, s.pp / 100, C.gold);
      return y + 44;
    }

    drawStores(x, y, w, compact) {
      var s = this.s, F = this.F, self = this;
      if (!compact) { this.heading(x, y, "YOUR STORES (cartloads)"); y += 22; }
      var cw = (w - 18) / 4, ch = compact ? 40 : 46;
      R.MATERIALS.forEach(function (m, i) {
        var bx = x + i * (cw + 6), have = s.store[m.id];
        self.box(bx, y, cw, ch, have ? C.white : C.vellumDark, have ? 0.7 : 1, C.rule);
        if (compact) {
          self.T(bx + 10, y + ch / 2, m.short, F.small - 4, CSS.muted, { bold: true, origin: [0, 0.5] });
          self.T(bx + cw - 10, y + ch / 2, String(have), F.big - 4, have ? CSS.ink : CSS.muted, { bold: true, origin: [1, 0.5] });
        } else {
          self.T(bx + cw / 2, y + 3, m.short, F.small - 3, CSS.muted, { origin: [0.5, 0], bold: true });
          self.T(bx + cw / 2, y + ch - 3, String(have), F.big - 2, have ? CSS.ink : CSS.muted, { origin: [0.5, 1], bold: true });
        }
      });
      return y + ch + 8;
    }

    drawCrew(x, y, w) {
      var s = this.s, F = this.F, P = this.portrait, self = this, ph = R.phaseDef(s);
      this.heading(x, y, "YOUR CREW THIS SEASON");
      y += P ? 26 : 22;
      var rh = P ? 58 : 52, sb = P ? 46 : 40, cnt = P ? 64 : 56;
      var nameW = P ? 150 : 132;
      R.CREWS.forEach(function (c) {
        var job = s.done ? null : ph.jobs[c.id];
        var hl = self.hl === c.id;
        var r = self.box(x, y, w, rh - 6, job ? C.white : C.vellumDark, job ? 0.6 : 1, hl ? C.crimson : C.rule, hl ? 4 : 1);
        if (hl) self.pulse(r);
        self.T(x + 10, y + 5, c.name, F.small, job ? CSS.ink : CSS.muted, { bold: true });
        self.T(x + 10, y + rh - 10, R.RULES.wage[c.id] + " fl each", F.small - 4, CSS.muted, { origin: [0, 1] });
        var sx = x + nameW;
        var by = y + (rh - 6 - (sb - 4)) / 2;
        self.btn(sx, by, sb, sb - 4, "−", function () { self.flash = R.dismiss(s, c.id); if (self.hl === c.id) self.hl = null; },
          { fill: C.slate, size: F.big, enabled: !R.whyNotDismiss(s, c.id), why: R.whyNotDismiss(s, c.id) });
        self.T(sx + sb + cnt / 2, y + (rh - 6) / 2, s.crew[c.id] + "/" + R.cap(s, c.id), F.body, CSS.ink, { bold: true, origin: [0.5, 0.5] });
        self.btn(sx + sb + cnt, by, sb, sb - 4, "+", function () { self.flash = R.hire(s, c.id); if (self.hl === c.id) self.hl = null; },
          { fill: C.cobalt, size: F.big, enabled: !R.whyNotHire(s, c.id), why: R.whyNotHire(s, c.id) });
        var tx = sx + sb * 2 + cnt + 12, tw = x + w - tx - 8;
        var task;
        if (!job) task = s.done ? "Nothing left to build" : "No work in this phase";
        else task = job.task + " · " + R.matList(job.use) + " each";
        if (R.lent(s, c.id)) task = R.lent(s, c.id) + " lent out. " + task.charAt(0).toUpperCase() + task.slice(1);
        self.T(tx, y + (rh - 6) / 2, task, F.small - 4, job ? CSS.ink : CSS.muted, { origin: [0, 0.5], wrap: tw });
        y += rh;
      });
      return y;
    }

    drawPace(x, y, w) {
      var s = this.s, F = this.F, P = this.portrait, self = this;
      this.heading(x, y, "PACE");
      y += P ? 26 : 22;
      var bw = (w - 16) / 3, bh = P ? 48 : 38;
      R.PACES.forEach(function (pc, i) {
        var on = s.pace === pc.id;
        self.btn(x + i * (bw + 8), y, bw, bh, (on ? "✓ " : "") + pc.name, function () { R.setPace(s, pc.id); },
          { fill: on ? C.gold : C.vellumDark, color: CSS.ink, stroke: on ? C.ink : C.rule, strokeW: on ? 4 : 1, size: F.small });
      });
      y += bh + 4;
      var cur = R.PACES.filter(function (pc) { return pc.id === s.pace; })[0];
      var t = this.T(x, y, cur.desc, F.small - 4, s.pace === "rush" ? CSS.crimson : CSS.muted, { wrap: w, bold: s.pace === "rush" });
      return y + t.height + 4;
    }

    drawPlan(x, y, w, bottom) {
      var s = this.s, F = this.F, P = this.portrait;
      var p = R.plan(s);
      var h = Math.max(40, bottom - y);
      this.box(x, y, w, h, C.vellumDark, 1, C.rule);
      var ty = y + 6;
      this.T(x + 10, ty, "THIS SEASON'S PLAN", F.small - 3, CSS.crimson, { bold: true });
      ty += P ? 24 : 20;
      var lines = [];
      if (s.done) lines.push({ t: s.pace === "repair" && p.work.mason ? "Masons repair: structure +" + p.integrity + "." : "Only repairs are left. Choose the Repair pace and keep some masons." });
      else {
        var used = R.matList(p.use);
        lines.push({ t: "+" + p.pts + "% to " + R.phaseDef(s).short + (used ? ", using " + used : "") + "." , b: true });
        Object.keys(p.short).forEach(function (m) { lines.push({ t: "Short of " + p.short[m] + " " + R.MAT[m].short.toLowerCase() + ": buy it in the Quarry & Market.", c: CSS.crimson }); });
        Object.keys(p.held).forEach(function (id) { lines.push({ t: R.plural(p.held[id].n, R.CREW[id].one) + " can't work: " + p.held[id].why + ".", c: CSS.crimson }); });
        var se = R.season(s);
        if (se === "Winter" && p.work.mason) lines.push({ t: "Winter: masons carve in the lodge at half pace.", c: CSS.cobalt });
        if (se === "Summer") lines.push({ t: "Summer: 15% more work.", c: CSS.cobalt });
        if (p.integrity < 0) lines.push({ t: "Rushing: structure " + p.integrity + ".", c: CSS.crimson });
        if (p.integrity > 0) lines.push({ t: "Repairing: structure +" + p.integrity + ".", c: CSS.good });
      }
      var self = this;
      lines.forEach(function (l) {
        if (ty > y + h - 20) return;
        var t = self.T(x + 10, ty, l.t, F.small - 3, l.c || CSS.ink, { wrap: w - 20, bold: !!l.b || !!l.c });
        ty += t.height + 3;
      });
    }

    // ---------- QUARRY & MARKET ----------
    drawMarket() {
      var s = this.s, W = this.W, H = this.H, F = this.F, P = this.portrait, self = this;
      var top = P ? 128 : 114;
      var lx = 20, lw = P ? W - 40 : 450;
      var rx = P ? 20 : 490, rw = P ? W - 40 : W - 510;
      var y = top;
      this.heading(lx, y, "THE QUARRY & MARKET (price per cartload)");
      y += P ? 26 : 22;
      var rh = P ? 56 : 54, bw = P ? 92 : 80;
      R.MATERIALS.forEach(function (m) {
        var price = R.RULES.price[m.id], lf = R.left(s, m.id);
        self.box(lx, y, lw, rh - 6, C.white, 0.5, C.rule, 1);
        self.T(lx + 10, y + 4, m.name + " · " + price + " fl", F.small, CSS.ink, { bold: true });
        self.T(lx + 10, y + rh - 10, "In stores " + s.store[m.id] + " · " + R.plural(lf, "more load") + " this season", F.small - 4, lf ? CSS.muted : CSS.crimson, { origin: [0, 1], bold: !lf });
        var why = R.whyNotBuy(s, m.id);
        self.btn(lx + lw - bw * 2 - 12, y + 5, bw, rh - 16, "Buy 1", function () { self.flash = R.buy(s, m.id, 1); },
          { fill: C.cobalt, size: F.small - 1, enabled: !why, why: why });
        self.btn(lx + lw - bw - 6, y + 5, bw, rh - 16, "Buy 4", function () { self.flash = R.buy(s, m.id, 4); },
          { fill: C.cobalt, size: F.small - 1, enabled: !why, why: why });
        y += rh;
      });
      var need = R.needToBuy(s);
      var bh = P ? 64 : 54;
      var nb = this.btn(lx, y + 2, lw, bh, "Buy what my crews need", function () { self.flash = R.buyForPlan(s); }, {
        fill: need && R.canBuyNeeded(s) ? C.gold : C.vellumDark, color: CSS.ink, stroke: C.ink, strokeW: 2,
        sub: need ? "This season they still need " + R.matList(need) : "Your stores hold everything they need", subSize: F.small - 4,
        enabled: !!need && R.canBuyNeeded(s),
        why: !need ? "Your stores already hold everything your crews will use this season." : "The carts have run out of what you need, or you are short of florins. More comes next season." });
      if (need && R.canBuyNeeded(s)) this.pulse(nb);
      y += bh + 10;
      var se = R.season(s);
      var note = se === "Spring" && !s.road ? "Spring mud: " + R.RULES.springMud + " fewer stone loads." : se === "Autumn" ? "Harvest: the carters are in the fields, so there are " + R.RULES.harvestHaul + " fewer stone loads." :
        se === "Winter" ? "Winter: oaks are felled now, so there is more timber." : s.road ? "Your timber road brings " + R.RULES.roadBonus + " extra stone loads." : "";
      if (note) { var nt = this.T(lx, y, note, F.small - 3, CSS.cobalt, { bold: true, wrap: lw }); y += nt.height + 8; }

      // money ledger
      if (!P) y = top;
      else y += 4;
      this.heading(rx, y, "MONEY THIS SEASON");
      y += P ? 26 : 22;
      var after = s.florins + R.netForecast(s);
      if (P) {
        var line = s.florins + " now + grant " + R.grant(s) + " + pilgrims " + R.pilgrims(s) + (R.commissionPay(s) ? " + commission " + R.commissionPay(s) : "") +
          " − wages " + R.wages(s) + " = ";
        var lt = this.T(rx, y, line, F.small - 2, CSS.ink, { wrap: rw });
        var at = this.T(rx, y + lt.height + 2, after + " florins after the season", F.small - 1, after < 0 ? CSS.crimson : CSS.good, { bold: true });
        y += lt.height + at.height + 14;
      }
      var rows = P ? [] : [
        ["In the treasury now", s.florins, true],
        ["Bishop & Chapter's grant", "+" + R.grant(s)],
        ["Pilgrims' offerings", "+" + R.pilgrims(s)],
        ["Commission", R.commissionPay(s) ? "+" + R.commissionPay(s) : "0"],
        ["Wages (" + R.plural(s.crew.mason + s.crew.carpenter + s.crew.glazier, "worker") + ")","−" + R.wages(s)]
      ];
      var lh = P ? 28 : 23;
      rows.forEach(function (r) {
        self.T(rx, y, r[0], F.small - 2, CSS.ink, { bold: !!r[2] });
        self.T(rx + rw, y, String(r[1]), F.small - 2, CSS.ink, { bold: true, origin: [1, 0] });
        y += lh;
      });
      if (!P) {
      this.box(rx, y, rw, 2, C.rule); y += 6;
      this.T(rx, y, "After the season closes", F.small - 1, after < 0 ? CSS.crimson : CSS.ink, { bold: true });
      this.T(rx + rw, y, after + " fl", F.small - 1, after < 0 ? CSS.crimson : CSS.good, { bold: true, origin: [1, 0] });
      y += lh + 10;
      }

      this.heading(rx, y, "COMMISSIONS (lend crew to the town for a season)");
      y += P ? 26 : 22;
      var ch = P ? 74 : 66, cb = P ? 120 : 104;
      var bottom = H - (P ? 90 : 66) - 8;
      R.COMMISSIONS.forEach(function (c) {
        if (y + ch > bottom) return;
        var on = s.commission === c.id;
        self.box(rx, y, rw, ch - 6, on ? 0xf6e7b8 : C.white, on ? 1 : 0.5, on ? C.ink : C.rule, on ? 3 : 1);
        self.T(rx + 10, y + 5, c.name + ": +" + c.pay + " fl", F.small - 1, CSS.ink, { bold: true, wrap: rw - cb - 26 });
        self.T(rx + 10, y + ch - 10, c.text, F.small - 5, CSS.muted, { origin: [0, 1], wrap: rw - cb - 26 });
        var why = R.whyNotCommission(s, c.id);
        self.btn(rx + rw - cb - 8, y + 8, cb, ch - 22, on ? "✓ Taken" : "Take it", function () { self.flash = R.takeCommission(s, c.id); },
          { fill: on ? C.gold : C.cobalt, color: on ? CSS.ink : CSS.light, stroke: on ? C.ink : null, strokeW: 3, size: F.small - 1,
            enabled: on || !why, why: why, sub: on ? "tap to cancel" : null, subSize: F.small - 6 });
        y += ch;
      });
    }

    // ---------- MODALS ----------
    drawModal() {
      var W = this.W, H = this.H, P = this.portrait, m = this.modal;
      var blocker = this.box(0, 0, W, H, 0x000000, 0.5);
      blocker.setInteractive(); // swallow taps behind the card
      var mw = P ? W - 32 : 800, mh = P ? H - 64 : H - 40;
      if (m.kind === "ask") mh = P ? 700 : 460;
      var mx = (W - mw) / 2, my = (H - mh) / 2;
      this.box(mx, my, mw, mh, C.vellum, 1, C.rule, 3);
      this.box(mx + 8, my + 8, mw - 16, mh - 16, 0, 0, 0xcdb98e);
      var card = { x: mx + 30, y: my + 24, w: mw - 60, bottom: my + mh - 22 };
      if (m.kind === "intro") this.drawIntro(card);
      else if (m.kind === "note") this.drawNote(card);
      else if (m.kind === "ask") this.drawAsk(card);
      else if (m.kind === "report") this.drawReport(card);
      else if (m.kind === "trips") this.drawTrips(card);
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
    cardMsg(card, y) {
      var m = this.modal;
      if (!m.msg) return;
      var t = this.T(card.x + 12, y + 8, m.msg, this.F.small - 1, CSS.light, { bold: true, wrap: card.w - 24 });
      var b = this.box(card.x, y, card.w, t.height + 16, C.ink, 0.95);
      t.setDepth(1); b.setDepth(0.5);
    }

    drawIntro(card) {
      var F = this.F, self = this, P = this.portrait;
      var bh = P ? 64 : 50;
      if (this.modal.page === 1) {
        var y = this.cardHeading(card, "Stones & Charters: Building a Gothic Cathedral", "1194 · A cathedral town in northern France");
        this.T(card.x, y, "On a June night in 1194, fire swept through the old cathedral. Only the crypt survived, with its holy relics. The Bishop and the canons have decided to build again, bigger and brighter, in the new style that we now call Gothic: pointed arches, ribbed vaults, flying buttresses and walls of colored glass.\n\nThey have chosen you as their master builder.",
          F.body, CSS.ink, { wrap: card.w, lineSpacing: 6 });
        this.btn(card.x + card.w - 220, card.bottom - bh, 220, bh, "Next  ▶", function () { self.modal.page = 2; }, { fill: C.cobalt });
      } else {
        var y2 = this.cardHeading(card, "Who is your cathedral for?");
        var t = this.T(card.x, y2, "Every cathedral is dedicated to a saint. Choose one:", F.body, CSS.ink, { wrap: card.w });
        var yy = y2 + t.height + 14;
        var cols = P ? 1 : 2, gap = 12;
        var dw = (card.w - gap * (cols - 1)) / cols, dh = P ? 70 : 64;
        DEDICATIONS.forEach(function (d, i) {
          var on = self.dedication === d.id;
          var bx = card.x + (i % cols) * (dw + gap), by = yy + Math.floor(i / cols) * (dh + gap);
          self.btn(bx, by, dw, dh, (on ? "✓ " : "") + "Cathedral of " + d.id, function () { self.dedication = d.id; },
            { fill: on ? C.gold : C.vellumDark, color: CSS.ink, stroke: on ? C.ink : C.rule, strokeW: on ? 4 : 1, sub: "for " + d.who, subSize: F.small - 3 });
        });
        yy += Math.ceil(DEDICATIONS.length / cols) * (dh + gap) + 6;
        this.T(card.x, yy, "Your goal: build all 4 phases with the structure still sound (at least " + R.RULES.minIntegrity + "%). Keep the Bishop's favor and stay out of debt.", F.small, CSS.cobalt, { bold: true, wrap: card.w });
        var bw = P ? card.w - 150 : 340;
        this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, this.dedication ? "Break ground  ▶" : "Choose a saint first", function () { self.startGame(); },
          { fill: C.crimson, stroke: C.gold, enabled: !!this.dedication, why: "Tap one of the saints above first." });
        this.btn(card.x, card.bottom - bh, 130, bh, "◀ Back", function () { self.modal.page = 1; },
          { fill: C.vellumDark, color: CSS.ink, stroke: C.rule });
        if (this.modal.msg) this.cardMsg({ x: card.x, w: card.w }, card.bottom - bh - 60);
      }
    }

    startGame() {
      if (this.s || !this.dedication) return;
      this.s = R.newGame(this.dedication);
      this.tab = "works";
      this.showFirstLook("works");
    }

    drawNote(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, m.title);
      this.T(card.x, y, m.text, F.small + 1, CSS.ink, { wrap: card.w, lineSpacing: 5 });
      var bh = P ? 60 : 50;
      this.btn(card.x + card.w - 200, card.bottom - bh, 200, bh, "Got it", function () { self.modal = null; }, { fill: C.cobalt });
    }

    drawAsk(card) {
      var F = this.F, self = this, P = this.portrait, m = this.modal;
      var y = this.cardHeading(card, "Close the season?");
      this.T(card.x, y, "Before the Clerk takes your ledger, a few things look unfinished:", F.body, CSS.ink, { wrap: card.w });
      y += P ? 66 : 34;
      m.reasons.forEach(function (r) {
        var t = self.T(card.x + 26, y, r, F.small + 1, CSS.ink, { wrap: card.w - 26 });
        self.T(card.x, y, "•", F.body, CSS.crimson, { bold: true });
        y += t.height + 10;
      });
      var bh = P ? 64 : 52;
      var bw = P ? card.w : (card.w - 16) / 2;
      var step = this.nextStep();
      var fixLabel = step.act === "market" ? "Go to the Quarry & Market" : "Go back and fix it";
      this.btn(card.x, card.bottom - (P ? bh * 2 + 12 : bh), bw, bh, fixLabel, function () {
        self.modal = null;
        var st = self.nextStep();
        if (st.act !== "ready") self.doStep(st);
      }, { fill: C.cobalt, stroke: C.gold });
      this.btn(P ? card.x : card.x + bw + 16, card.bottom - bh, bw, bh, "Close the season anyway", function () { self.modal = null; self.doClose(true); },
        { fill: C.vellumDark, color: CSS.ink, stroke: C.rule });
    }

    drawReport(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal, rep = s.report;
      var bh = P ? 60 : 50;
      var d = R.problemDef(s);
      if (m.step === "problem" && d) {
        var y0 = this.cardHeading(card, d.title, "From the Clerk of the Works");
        var t0 = this.T(card.x, y0, d.text, P ? F.small + 1 : F.small, CSS.ink, { wrap: card.w, lineSpacing: 4 });
        var y = y0 + t0.height + 14;
        var opts = R.problemOptions(s);
        var oh = P ? 92 : 64;
        opts.forEach(function (o, i) {
          var ok = !o.ok || o.ok(s);
          self.btn(card.x, y, card.w, oh, o.label, function () {
            R.decide(s, i);
            m.step = "review";
            if (s.report.milestones.length) bell();
          }, { enabled: ok, why: o.why, fill: [C.cobalt, C.slate, 0x5a4326, C.slate][i], sub: o.cost, subSize: F.small - 3, size: F.small + 1 });
          y += oh + 10;
        });
        this.T(card.x, y + 2, "Each choice has a cost. There is no perfect answer.", F.small - 3, CSS.muted);
        this.cardMsg(card, y + 30);
        return;
      }
      var yy = this.cardHeading(card, "The Clerk of the Works", rep.season + " " + rep.year + " · Cathedral of " + s.name);
      var size = P ? F.small : F.small - 1;
      var bottom = card.bottom - bh - 10;
      var bullet = function (text, color) {
        if (yy > bottom - 20) return;
        var t = self.T(card.x + 22, yy, text, size, color || CSS.ink, { wrap: card.w - 22, bold: color === CSS.good });
        self.T(card.x, yy, "•", size, color || CSS.crimson, { bold: true });
        yy += t.height + 7;
      };
      rep.milestones.forEach(function (n) {
        var tour = TOURS.filter(function (tt) { return tt.after === n; })[0];
        bullet("PHASE " + n + " COMPLETE: " + R.PHASES[n - 1].name + "! The bells ring." + (tour ? " A new field trip: " + tour.name + " (see Field trips)." : ""), CSS.good);
      });
      rep.warn.forEach(function (l) { bullet(l, CSS.crimson); });
      rep.lines.forEach(function (l) { bullet(l); });
      rep.news.forEach(function (l) { if (l.indexOf("PHASE COMPLETE") !== 0) bullet(l, CSS.cobalt); });
      if (rep.result) bullet(rep.result, CSS.ink);
      if (rep.fact && yy < bottom - 60) {
        this.T(card.x, yy + 4, "From history: " + rep.fact, size - 2, CSS.muted, { wrap: card.w });
      }
      if (s.over) {
        this.btn(card.x + card.w - 240, card.bottom - bh, 240, bh, "Continue  ▶", function () {
          self.modal = { kind: "end", won: s.over.won, reason: s.over.reason };
          if (s.over.won) bell();
        }, { fill: C.crimson, stroke: C.gold });
      } else if (d && !rep.decided) {
        var pb = this.btn(card.x + card.w - (P ? card.w : 340), card.bottom - bh, P ? card.w : 340, bh, "The Clerk brings a problem  ▶", function () { m.step = "problem"; },
          { fill: C.crimson, stroke: C.gold, strokeW: 3 });
        this.pulse(pb);
      } else {
        this.btn(card.x + card.w - (P ? card.w : 340), card.bottom - bh, P ? card.w : 340, bh, "Start " + R.season(s) + " " + R.year(s) + "  ▶", function () { self.modal = null; },
          { fill: C.cobalt, stroke: C.gold });
      }
    }

    drawTrips(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait;
      var y = this.cardHeading(card, "Field trips: real Gothic cathedrals", "360° tours you can explore");
      var t = this.T(card.x, y, "The links are on the page below the game, under \"Listen & watch.\" They open in a new tab, so your cathedral stays right here. Each phase you finish unlocks another cathedral to visit, with tips on what to look for.", F.small, CSS.ink, { wrap: card.w, lineSpacing: 4 });
      y += t.height + 14;
      TOURS.forEach(function (tr) {
        var open = s && s.milestones.indexOf(tr.after) >= 0 || (s && s.done);
        var h = P ? 120 : 76;
        self.box(card.x, y, card.w, h, open ? C.white : C.vellumDark, open ? 0.7 : 1, open ? C.gold : C.rule, open ? 3 : 1);
        self.T(card.x + 12, y + 8, (open ? "★ " : "") + tr.name, F.small, open ? CSS.ink : CSS.muted, { bold: true });
        self.T(card.x + 12, y + (P ? 38 : 32), open ? "Look for: " + tr.look : "Finish Phase " + tr.after + " (" + R.PHASES[tr.after - 1].short + ") to learn what to look for here.", F.small - 3, open ? CSS.ink : CSS.muted, { wrap: card.w - 24 });
        y += h + 10;
      });
      var bh = P ? 60 : 50;
      this.btn(card.x + card.w - 200, card.bottom - bh, 200, bh, "Back to work", function () { self.modal = null; }, { fill: C.cobalt });
    }

    drawEnd(card) {
      var s = this.s, F = this.F, self = this, P = this.portrait, m = this.modal;
      var years = Math.floor(s.q / 4), qs = s.q % 4;
      var took = years ? R.plural(years, "year") + (qs ? ", " + R.plural(qs, "season") : "") : R.plural(qs, "season");
      var titles = {
        consecrated: "The cathedral is consecrated!",
        collapse: "The vault has fallen",
        dismissed: "The Bishop dismisses you",
        bankrupt: "The works are stopped",
        time: "The Bishop has died"
      };
      var texts = {
        consecrated: "In " + R.year(s) + ", the Bishop blesses the Cathedral of " + s.name + ". Light pours through its windows onto the people of the town. It took " + took + ".",
        collapse: "The walls were pushed too hard, too fast. With a roar, part of the vault came down. No one was hurt, but the canons will hire another master to rebuild. (In 1284, part of the high vault of Beauvais Cathedral really did fall.)",
        dismissed: "The Bishop has lost patience with you and found another master builder. The work goes on without you.",
        bankrupt: "Two seasons without money for wages. The workers have gone home, and the Chapter has stopped the works until they can raise more money. Many real cathedrals stood half-built for years for this reason.",
        time: "After 15 years, the Bishop who began the works has died. The cathedral is " + Math.floor(R.overall(s)) + "% built, and a new master will finish it. That was normal: most cathedrals outlived the people who began them."
      };
      var y = this.cardHeading(card, titles[m.reason], m.won ? "Finished in " + took : "After " + took);
      var t = this.T(card.x, y, texts[m.reason], F.small + 1, CSS.ink, { wrap: card.w, lineSpacing: 4 });
      y += t.height + 10;
      var ledger = [
        "Cathedral built: " + Math.floor(R.overall(s)) + "%   ·   Structure: " + s.integrity + "%   ·   Bishop's favor: " + s.favor + "%",
        "Wages paid: " + s.stats.wages + " fl   ·   Materials bought: " + s.stats.spent + " fl   ·   Seasons rushed: " + s.stats.rushed,
        "Problems you solved: " + (s.stats.problems.length ? s.stats.problems.join(", ") : "none")
      ];
      this.T(card.x, y, "THE MASTER BUILDER'S LEDGER", F.small - 2, CSS.crimson, { bold: true });
      y += 22;
      var lt = this.T(card.x, y, ledger.join("\n"), F.small - 3, CSS.ink, { wrap: card.w, lineSpacing: 3 });
      y += lt.height + 10;
      this.T(card.x, y, "WHY GOTHIC TOOK DECADES", F.small - 2, CSS.crimson, { bold: true });
      y += 22;
      var why = "Your game ran fast. Real Chartres was one of the quickest: most of it stood about 26 years after the fire, and it was consecrated in 1260. York Minster took about 250 years, and Cologne 632. The same problems you faced slowed them down: money ran out, stone carts stuck in mud, frost stopped the mortar, and walls had to wait for their buttresses. Visit the real ones with the Field trips links below the game.";
      this.T(card.x, y, why, F.small - 3, CSS.muted, { wrap: card.w, lineSpacing: 3 });
      var bh = P ? 60 : 50;
      var bw1 = P ? (card.w - 12) / 2 : 220;
      var summary = m.won ? "The Cathedral of " + s.name + " was consecrated after " + took : "The Cathedral of " + s.name + " reached " + Math.floor(R.overall(s)) + "%";
      this.btn(card.x, card.bottom - bh, bw1, bh, "Build another", function () { self.scene.restart({ game: self.gameEntry }); }, { fill: C.crimson });
      var bw = P ? (card.w - 12) / 2 : 260;
      this.btn(card.x + card.w - bw, card.bottom - bh, bw, bh, "Back to the journeys", function () {
        GHG.finish(self, { won: m.won, summary: summary });
      }, { fill: C.cobalt });
    }
  }

  CathedralWorks.rules = Rules; // for tests and curious players in the console
  GHG.registerScene(SLUG, CathedralWorks);
})();
