/*
  Geo History Games: the game catalog.
  Add a game by adding an entry here and copying any folder in /games/ to /games/<slug>/.

  Years: negative numbers are BC, positive are AD.
  `guess: true` marks fields Claude filled in that Brad has not confirmed yet.
*/
window.GHG = {
  eras: [
    { id: "ancient",     name: "Ancient World",      short: "Ancient",     from: -3500, to: 500 },
    { id: "medieval",    name: "Middle Ages",        short: "Medieval",    from: 500,   to: 1450 },
    { id: "exploration", name: "Age of Exploration", short: "Explorers",   from: 1450,  to: 1750 },
    { id: "frontier",    name: "Industry & Frontier", short: "Frontier",  from: 1750,  to: 1900 },
    { id: "modern",      name: "Modern Era",         short: "1900s",       from: 1900,  to: 2000 }
  ],

  regions: [
    { id: "north-america", name: "North America" },
    { id: "europe",        name: "Europe" },
    { id: "atlantic",      name: "Atlantic Ocean" },
    { id: "mediterranean", name: "Mediterranean & North Africa" },
    { id: "middle-east",   name: "Middle East & Central Asia" },
    { id: "world",         name: "Around the World" }
  ],

  // Age bands for the landing-page filter. A game shows under every band its ages overlap.
  ageBands: [
    { id: "8-10",  name: "Ages 8–10",      min: 8,  max: 10 },
    { id: "11-13", name: "Ages 11–13",     min: 11, max: 13 },
    { id: "14-up", name: "Ages 14 and up", min: 14 }
  ],

  // Each game's `ages` is { min, max }. Leave out max when older kids and adults will enjoy it too.
  games: [
    {
      slug: "mesopotamian-diplomacy",
      title: "Tablets of Mari: Zimri-Lim and the Age of Hammurabi",
      era: "ancient", start: -1775, end: -1761,
      place: "Mari on the middle Euphrates (modern Syria), between Aleppo and Babylon",
      regions: ["middle-east"],
      ages: { min: 12 },
      hook: "Rule Mari as King Zimri-Lim. Answer clay-tablet letters from rival kings, send gifts counted to the last jar of oil, keep the tribes loyal and get ready for Hammurabi of Babylon.",
      manage: ["Barley, oil, silver & tin", "Couriers & exact gifts", "Tribes & alliances"],
      ready: true,
      // Brad's recommended reading (2026-11-29). Plain library links for now: swap in affiliate links when ready.
      books: [
        { title: "From the Mari Archives: An Anthology of Old Babylonian Letters (2015)", author: "Jack M. Sasson",
          url: "https://search.worldcat.org/search?q=From+the+Mari+Archives+Sasson" },
        { title: "Letters to the King of Mari (2003)", author: "Wolfgang Heimpel",
          url: "https://search.worldcat.org/search?q=Letters+to+the+King+of+Mari+Heimpel" },
        { title: "Archives royales de Mari (ARM), especially volumes 26/1, 26/2 and 27", author: "various editors",
          url: "https://search.worldcat.org/search?q=Archives+royales+de+Mari" }
      ],
      references: [
        { kind: "Website", title: "ARCHIBAB: searchable Mari and Old Babylonian texts, with translations",
          url: "https://www.archibab.fr/" }
      ]
    },
    {
      slug: "mediterranean-trading",
      title: "The Edge of the Bronze Age",
      era: "ancient", start: -1200, end: -1177,
      place: "The eastern Mediterranean: Greece, Crete, Cyprus, Syria and Egypt",
      regions: ["middle-east", "mediterranean"],
      ages: { min: 11 },
      hook: "Run a merchant house in 1200 BC. Turn copper and tin into bronze, and build a safe Redoubt before the Bronze Age world collapses.",
      manage: ["Copper, tin & bronze", "Galleys & cargo", "Your Redoubt"],
      ready: true,
      // Bookshop.org affiliate links from Brad (2026-12-02).
      books: [
        { title: "1177 B.C.: A Graphic History of the Year Civilization Collapsed", author: "Eric H. Cline and Glynnis Fawkes", isbn: "9780691213026" },
        { title: "1177 B.C.: The Year Civilization Collapsed (revised edition)", author: "Eric H. Cline", isbn: "9780691208015" }
      ],
      // Free sources behind the game (not affiliate links). Shown under "Listen & watch".
      references: [
        { kind: "Podcast", title: "Fall of Civilizations: The Bronze Age Collapse (Spotify)", by: "Paul Cooper",
          url: "https://open.spotify.com/episode/4oNSIytHDNpMmp06Wchyqz" }
      ]
    },
    {
      slug: "library-of-alexandria",
      title: "Scrolls & Ashes: Library of Alexandria",
      era: "ancient", start: -245, end: 391,
      place: "Alexandria, Egypt",
      regions: ["mediterranean"],
      ages: { min: 10 },
      hook: "Keep the great Library's books alive for 600 years. Papyrus rots, patrons change and wars come: choose which scrolls to recopy and which to ship to safety.",
      manage: ["Scribes & papyrus", "Ships to other cities", "Patron's favor"],
      ready: true,
      // Bookshop.org affiliate links from Brad (2026-12-02).
      books: [
        { title: "The Library of Alexandria", author: "Kelly Trumble", isbn: "9780547532899" }
      ]
    },
    {
      slug: "nabataean-trade",
      title: "Cisterns & Incense: The Nabataean Trade Empire",
      era: "ancient", start: -312, end: 106,
      place: "Petra and the Incense Road, from southern Arabia to Gaza and Damascus",
      regions: ["middle-east"],
      ages: { min: 10 },
      hook: "Lead a desert clan that knows where the water is. Hide cisterns, tame flash floods, tax the frankincense caravans and keep Petra free from kings and Rome.",
      manage: ["Water & cisterns", "Incense tolls", "Kings & Rome"],
      ready: true,
      // Bookshop.org affiliate links from Brad (2026-12-02).
      books: [
        { title: "Petra", author: "Grace Hansen", isbn: "9781532104435" }
      ],
      // Free sources behind the game (not affiliate links). Shown under "Listen & watch".
      references: [
        { kind: "Podcast", title: "The episode that inspired this game (listen on Spotify)",
          url: "https://open.spotify.com/episode/59Oszc01hkOSbbToBPwmrG" },
        { kind: "Podcast", title: "The same episode (watch on YouTube)",
          url: "https://www.youtube.com/watch?v=qSfFq02pK4s" }
      ]
    },
    {
      slug: "castle-defense",
      title: "Castle Siege",
      era: "medieval", start: 1150, end: 1350, guess: true,
      place: "A castle in medieval Europe",
      regions: ["europe"],
      ages: { min: 9 },
      hook: "Hold your castle through a siege. Every soldier must be fed, so balance soldiers, supplies and how long you can last.",
      manage: ["Soldiers", "Food stores", "Time under siege"],
      // Phaser scene is published from the CastleSiege repo (live since 2026-11-28).
      // If it ever fails to load, the hub falls back to the placeholder, which links to playUrl.
      sceneUrl: "https://13oo12adley.github.io/CastleSiege/scene.js",
      playUrl: "https://13oo12adley.github.io/CastleSiege/",
      ready: true,
      // Bookshop.org affiliate links from Brad (2026-12-02).
      books: [
        { title: "Castle: Revised and in Full Color", author: "David Macaulay", isbn: "9780544102262" }
      ]
    },
    {
      slug: "medieval-guild",
      title: "The Guild's Seal: Craft & Charter",
      era: "medieval", start: 1350, end: 1400,
      place: "A walled craft town in 14th-century Europe",
      regions: ["europe"],
      ages: { min: 11 },
      hook: "Rise from apprentice to master armorer and glazier in a guild that fixes every price, rations every bar of iron and inspects every piece.",
      manage: ["Iron, glass & lead", "Fixed prices & quotas", "Guild standing"],
      ready: true,
      books: []
    },
    {
      slug: "cathedral-builder",
      title: "Stones & Charters: Building a Gothic Cathedral",
      era: "medieval", start: 1194, end: 1260,
      place: "A cathedral town in northern France, after the fire of 1194",
      regions: ["europe"],
      ages: { min: 10 },
      hook: "Be the master builder of a Gothic cathedral. Hire masons, carpenters and glaziers, haul stone through the mud and raise vaults and flying buttresses that won't fall down.",
      manage: ["Stone, timber & glass", "Masons, carpenters & glaziers", "Structure & money"],
      ready: true,
      // Bookshop.org affiliate links from Brad (2026-12-02).
      books: [
        { title: "Cathedral: The Story of Its Construction, Revised and in Full Color", author: "David Macaulay", isbn: "9780544100008" }
      ],
      // Field trips: free 360-degree tours, shown under "Listen & watch" (opened in a new tab).
      references: [
        { kind: "360° tour", title: "Chartres Cathedral: panoramic views (by Andrew Tallon)",
          url: "https://www.cathedrale-chartres.org/en/cathedrale/monument/panoramic-views/" },
        { kind: "360° tour", title: "Inside York Minster (York 360)",
          url: "https://www.york360.co.uk/movies/york-minster-interior.htm" },
        { kind: "Overview & 360° photo", title: "Notre-Dame de Paris (Cultural Heritage Online)",
          url: "https://culturalheritageonline.com/places/cathedrale-notre-dame-de-paris/" }
      ]
    },
    {
      slug: "exploration-cartography",
      title: "Padrão & Portolan: Age of Exploration Cartography",
      era: "exploration", start: 1434, end: 1522,
      place: "The Atlantic coast of Africa, the Caribbean and around the world with Magellan",
      regions: ["atlantic", "world"],
      ages: { min: 10 },
      hook: "Be a royal cosmographer. Send ships to unknown coasts and ink what their pilots measure onto the master chart, mistakes and all. Latitude can be measured; longitude is only a guess.",
      manage: ["Ships & stores", "Instruments", "Chart accuracy"],
      ready: true,
      // Plain library links for now: swap in affiliate links when ready.
      books: [
        { title: "Who Was Ferdinand Magellan? (2004)", author: "Sydelle Kramer", note: "Ages 8–12",
          url: "https://search.worldcat.org/search?q=Who+Was+Ferdinand+Magellan+Kramer" },
        { title: "Pedro's Journal: A Voyage with Christopher Columbus (1991)", author: "Pam Conrad", note: "Novel, ages 8–12",
          url: "https://search.worldcat.org/search?q=Pedro%27s+Journal+Pam+Conrad" },
        { title: "Explorers Who Got Lost (1992)", author: "Diane Sansevere Dreher", note: "Ages 9–13",
          url: "https://search.worldcat.org/search?q=Explorers+Who+Got+Lost+Dreher" },
        { title: "Conquerors: How Portugal Forged the First Global Empire (2015)", author: "Roger Crowley", note: "For parents",
          url: "https://search.worldcat.org/search?q=Conquerors+How+Portugal+Forged+the+First+Global+Empire+Crowley" },
        { title: "Over the Edge of the World: Magellan's Terrifying Circumnavigation of the Globe (2003)", author: "Laurence Bergreen", note: "For parents",
          url: "https://search.worldcat.org/search?q=Over+the+Edge+of+the+World+Bergreen" },
        { title: "Longitude (1995)", author: "Dava Sobel", note: "How the longitude problem was finally solved, about 250 years after these voyages",
          isbn: "9780802715296", url: "https://search.worldcat.org/search?q=Longitude+Dava+Sobel" }
      ]
    },
    {
      slug: "pony-express",
      title: "Fast Mail West: The Pony Express",
      ready: true,
      era: "frontier", start: 1860, end: 1861,
      place: "St. Joseph, Missouri, to Sacramento, California",
      regions: ["north-america"],
      ages: { min: 8, max: 12 },
      hook: "Carry the mochila nearly 2,000 miles from Missouri to California. Pace your horse, beat the trail and switch horses fast to deliver the mail in 10 days.",
      manage: ["Horse energy", "The mochila", "Days to deliver"],
      books: [
        { title: "Riding the Pony Express", author: "Clyde Robert Bulla", isbn: "9798888181249" },
        { title: "They're Off! The Story of the Pony Express", author: "Cheryl Harness", isbn: "9780689851216",
          url: "https://search.worldcat.org/search?q=They%27re+Off+Story+of+the+Pony+Express+Harness" },
        { title: "Orphans Preferred: The Twisted Truth and Lasting Legend of the Pony Express", author: "Christopher Corbett", note: "For parents",
          url: "https://search.worldcat.org/search?q=Orphans+Preferred+Corbett" }
      ],
      references: [
        { kind: "Website", title: "Moving the Mail: The Pony Express", by: "Smithsonian National Postal Museum",
          url: "https://postalmuseum.si.edu/moving-the-mail-the-pony-express" },
        { kind: "Website", title: "Today in History: October 24 (the telegraph ends the Pony Express)", by: "Library of Congress",
          url: "https://www.loc.gov/item/today-in-history/october-24/" },
        { kind: "Article", title: "Pony Express", by: "Encyclopedia of the Great Plains",
          url: "https://plainshumanities.unl.edu/encyclopedia/doc/egp.tra.024.html" },
        { kind: "Article", title: "The Pony Express: Across Nebraska from St. Joseph to Fort Laramie (PDF)", by: "Merrill J. Mattes and Paul Henderson, Nebraska History (1960)",
          url: "https://history.nebraska.gov/wp-content/uploads/2017/12/doc_publications_NH1960PonyExpress.pdf" },
        { kind: "Article", title: "The Pony Express: History and Myth", by: "New York Public Library",
          url: "https://www.nypl.org/blog/2010/02/01/pony-express-history-and-myth" },
        { kind: "Website", title: "The Pony Express Route", by: "Pony Express National Museum",
          url: "https://www.ponyexpress.org/pony-express-route" }
      ]
    },
    {
      slug: "homestead-farming",
      title: "Homestead Farming",
      era: "frontier", start: 1862, end: 1890, guess: true,
      place: "The Great Plains",
      regions: ["north-america"],
      ages: { min: 9 },
      hook: "Prove up a 160-acre claim. Build a sod house, secure your water rights and survive the grasshopper plagues.",
      manage: ["Acres", "Water", "Harvest"],
      books: []
    },
    {
      slug: "railroad-building",
      title: "Golden Spike: The 5-Minute Railroad Race",
      era: "frontier", start: 1863, end: 1869,
      place: "Sacramento, California, and Omaha, Nebraska, to Promontory Summit, Utah Territory",
      regions: ["north-america"],
      ages: { min: 8, max: 10 },
      hook: "Pick the Central Pacific or the Union Pacific and race to Promontory Summit in three big turns. Then drive the Golden Spike and send the one-word telegraph that told America: DONE.",
      manage: ["Crew strength", "Rails & ties", "Miles of track"],
      ready: true,
      // Plain library links for now: swap in affiliate links when ready.
      books: [
        { title: "Ten Mile Day: And the Building of the Transcontinental Railroad (1993)", author: "Mary Ann Fraser", note: "Ages 7–10",
          url: "https://search.worldcat.org/search?q=Ten+Mile+Day+Mary+Ann+Fraser" },
        { title: "Coolies (2001)", author: "Yin, illustrated by Chris Soentpiet", note: "Picture book about two Chinese brothers on the Central Pacific",
          url: "https://search.worldcat.org/search?q=Coolies+Yin+Soentpiet" },
        { title: "Iron Horses (1999)", author: "Verla Kay", note: "Rhyming picture book, ages 4–8",
          url: "https://search.worldcat.org/search?q=Iron+Horses+Verla+Kay" },
        { title: "Nothing Like It in the World: The Men Who Built the Transcontinental Railroad, 1863–1869 (2000)", author: "Stephen E. Ambrose", note: "For parents",
          url: "https://search.worldcat.org/search?q=Nothing+Like+It+in+the+World+Ambrose" },
        { title: "Ghosts of Gold Mountain: The Epic Story of the Chinese Who Built the Transcontinental Railroad (2019)", author: "Gordon H. Chang", note: "For parents",
          url: "https://search.worldcat.org/search?q=Ghosts+of+Gold+Mountain+Gordon+Chang" },
        { title: "We Were There at the Driving of the Golden Spike", author: "David Shepherd", note: "Historical fiction",
          isbn: "9780486492599" },
        { title: "The Story of the Golden Spike", author: "R. Conrad Stein", note: "Short nonfiction",
          isbn: "9780516446219" }
      ],
      references: [
        { kind: "Website", title: "Golden Spike National Historical Park (National Park Service)",
          url: "https://www.nps.gov/gosp/" }
      ]
    },
    {
      slug: "wwi-geography-sprint",
      title: "Lines on the Map: WWI Geography Sprint",
      era: "modern", start: 1914, end: 1923,
      place: "Europe, from the Western Front to the new borders of 1923",
      regions: ["europe"],
      ages: { min: 10 },
      hook: "Race the clock to drag empires, new nations and armies onto the map of Europe before, during and after World War I.",
      manage: ["Empires & nations", "Armies & fronts", "Seconds on the clock"],
      ready: true,
      books: []
    },
    {
      slug: "convoy-escort",
      title: "Atlantic Convoy, 1917",
      era: "modern", start: 1917, end: 1917,
      place: "The North Atlantic, from North America to Britain",
      regions: ["atlantic", "north-america", "europe"],
      ages: { min: 11 },
      hook: "It is 1917 and U-boats are starving Britain. Gather merchant ships into convoys, guard them with scarce destroyers and prove convoys work before the food runs out.",
      manage: ["Convoys & escorts", "Cargo tonnage", "Food reserve"],
      ready: true,
      books: []
    },
    {
      slug: "home-front-rationing",
      title: "Red & Blue Stamps: The 1943 Home Front Shopping Game",
      era: "modern", start: 1943, end: 1943,
      place: "A corner market in an American town, April 1943",
      regions: ["north-america"],
      ages: { min: 8, max: 11 },
      hook: "Shop for your family with War Ration Book Two. Every food has two prices, money and red or blue points. Feed everyone for four weeks of April 1943.",
      manage: ["Red & blue points", "Grocery money", "Family dinners"],
      ready: true,
      books: [
        { title: "A Child's War: Growing Up on the Home Front", author: "Mike Brown", note: "Rationing and wartime childhood on the British home front",
          isbn: "9780752458588" }
      ],
      // Sources for the game's facts and numbers. The game's "About this game" screen lists them too.
      references: [
        { kind: "Website", title: "Food Rationing on the World War II Home Front (National Park Service)",
          url: "https://www.nps.gov/articles/000/food-rationing-on-the-world-war-ii-home-front.htm" },
        { kind: "Website", title: "Meat Rationing on the World War II Home Front (National Park Service)",
          url: "https://www.nps.gov/articles/000/meat-rationing-on-the-world-war-ii-home-front.htm" },
        { kind: "Website", title: "Sugar: The First and Last Food Rationed on the World War II Home Front (National Park Service)",
          url: "https://www.nps.gov/articles/000/sugar-the-first-and-last-food-rationed-on-the-world-war-ii-home-front.htm" },
        { kind: "Primary source", title: "Victory Bulletin, March 17, 1943: meat, fats and cheese rationing begins March 29 (Office of War Information)",
          url: "https://www.govinfo.gov/content/pkg/GOVPUB-PR32_5000-190bce9ba6453f23ac7e1f57f16c031a/html/GOVPUB-PR32_5000-190bce9ba6453f23ac7e1f57f16c031a.htm" },
        { kind: "Article", title: "Make It Do: Rationing of Canned Goods in World War II", by: "Sarah Sundin",
          url: "https://www.sarahsundin.com/make-it-do-rationing-of-canned-goods-in-world-war-ii-2/" },
        { kind: "Article", title: "Make It Do: Meat and Cheese Rationing in World War II", by: "Sarah Sundin",
          url: "https://www.sarahsundin.com/make-it-do-meat-and-cheese-rationing-in-world-war-ii-2/" },
        { kind: "Primary source", title: "\"Budget your ration points\": A&P ad with 1943 point values and prices, Mount Clemens, Michigan, newspaper, April 1, 1943, page 12 (Library of Congress)",
          url: "https://tile.loc.gov/storage-services/service/ndnp/mimtptc/batch_mimtptc_alma_ver01/data/sn96077289/00414187584/1943040101/0012.pdf" }
      ]
    },
    {
      slug: "d-day-planning",
      title: "D-Day Planning",
      era: "modern", start: 1944, end: 1944,
      place: "Normandy, France",
      regions: ["europe"],
      ages: { min: 12 },
      hook: "Plan the Normandy landings. Line up landing craft, tides and weather, and keep the enemy guessing about where you will land.",
      manage: ["Landing craft", "Tides", "Weather", "Deception"],
      // Bookshop.org affiliate links from Brad (2026-12-02).
      books: [
        { title: "What Was D-Day?", author: "Patricia Brennan Demuth", isbn: "9780448484075" },
        { title: "I Survived the Battle of D-Day, 1944", author: "Lauren Tarshis", isbn: "9781338317398" },
        { title: "D-Day: The World War II Invasion That Changed History", author: "Deborah Hopkinson", isbn: "9780545682480" },
        { title: "Remember D-Day", author: "Ronald J. Drez", isbn: "9781426322457" },
        { title: "D-Day: The Invasion of Normandy, 1944 (young readers edition)", author: "Rick Atkinson", isbn: "9781250062918" }
      ]
    }
  ]
};

window.GHG.formatYear = function (y) {
  return y < 0 ? Math.abs(y) + " BC" : (y < 1000 ? "AD " + y : String(y));
};

window.GHG.formatAges = function (a) {
  if (!a) return "";
  return a.max ? "Ages " + a.min + "–" + a.max : "Ages " + a.min + "+";
};

window.GHG.agesOverlap = function (a, band) {
  if (!a) return true;
  var hi = a.max || 99, bandHi = band.max || 99;
  return a.min <= bandHi && hi >= band.min;
};

window.GHG.formatRange = function (g) {
  var f = window.GHG.formatYear;
  var circa = g.guess ? "c. " : "";
  if (g.start === g.end) return circa + f(g.start);
  if (g.start < 0 && g.end < 0) return circa + Math.abs(g.start) + "–" + Math.abs(g.end) + " BC";
  return circa + f(g.start) + "–" + f(g.end);
};

// Only finished games (ready: true) are shown anywhere on the site. Unbuilt entries stay in
// allGames so their plans, books and sources are kept for when they are written.
window.GHG.allGames = window.GHG.games;
window.GHG.games = window.GHG.allGames.filter(function (g) { return g.ready; });

// Bookshop.org affiliate links. A book with an `isbn` (ISBN-13, digits only) links to
// https://bookshop.org/a/<affiliate id>/<isbn>; a book without one keeps its plain `url`.
window.GHG.BOOKSHOP_AFFILIATE = "132424";
window.GHG.bookUrl = function (bk) {
  var isbn = String(bk.isbn || "").replace(/[^0-9Xx]/g, "");
  if (isbn) return "https://bookshop.org/a/" + window.GHG.BOOKSHOP_AFFILIATE + "/" + isbn;
  return bk.url;
};
