/*
  Geo History Games: the sources behind each game.
  Brad's citation list (2026-11-30), checked for author, title, year and fit with each game's time and place.
  Shown on the era hub under Dig deeper > "Sources behind this game".

  Each entry: { kind: "primary" | "history", cite: "...", url: "..." (optional), note: "..." (optional) }
    primary  = written at the time (or a translation of something written at the time)
    history  = a later history book or article about it
  Links are free texts and library search links, not affiliate links (books to buy go in `books` in games.js).
  Don't repeat a book that is already in the game's `books` or `references` in games.js.

  Games not built yet (homestead-farming, d-day-planning) have their sources here too:
  build those games from these.
*/
window.GHG = window.GHG || {};
window.GHG.sources = {

  // ---------- Ancient World ----------

  // Tablets of Mari: Brad's two titles (Heimpel 2003, Sasson 2015) are already in `books`, so nothing is repeated here.

  "mediterranean-trading": [
    { kind: "primary", cite: "Linear B tablets from the palace at Pylos, Greece, written just before it burned around 1180 BC. Translated in Michael Ventris and John Chadwick, Documents in Mycenaean Greek (2nd edition, Cambridge University Press, 1973)",
      url: "https://search.worldcat.org/search?q=Documents+in+Mycenaean+Greek+Ventris+Chadwick" },
    { kind: "primary", cite: "Letters from Ugarit and the Hittite court in their last years, about tin, grain ships and enemy raiders. Translated in Harry A. Hoffner Jr., Letters from the Hittite Kingdom (Society of Biblical Literature, 2009)",
      url: "https://search.worldcat.org/search?q=Letters+from+the+Hittite+Kingdom+Hoffner" },
    { kind: "primary", cite: "Ramesses III's inscription at Medinet Habu on the Sea Peoples (about 1177 BC). Translated in James Henry Breasted, Ancient Records of Egypt, volume 4 (1906)",
      url: "https://search.worldcat.org/search?q=Ancient+Records+of+Egypt+Breasted+volume+4" },
    { kind: "primary", cite: "The Amarna letters, for the trading world 150 years earlier (about 1360–1330 BC). Translated in William L. Moran, The Amarna Letters (Johns Hopkins University Press, 1992)",
      url: "https://search.worldcat.org/search?q=The+Amarna+Letters+Moran" },
    { kind: "history", cite: "Eric H. Cline, 1177 B.C.: The Year Civilization Collapsed (Princeton University Press, 2014; revised 2021)", note: "Easiest place to start",
      url: "https://search.worldcat.org/search?q=1177+B.C.+The+Year+Civilization+Collapsed+Cline" },
    { kind: "history", cite: "Robert Drews, The End of the Bronze Age: Changes in Warfare and the Catastrophe ca. 1200 B.C. (Princeton University Press, 1993)",
      url: "https://search.worldcat.org/search?q=The+End+of+the+Bronze+Age+Drews" }
  ],

  "nabataean-trade": [
    { kind: "primary", cite: "Strabo, Geography 16.4.21–26 (written about AD 20): Petra and the Nabataeans",
      url: "https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Strabo/16D*.html" },
    { kind: "primary", cite: "Diodorus Siculus, Library of History 19.94–97 (written about 30 BC): hidden cisterns and Antigonus's attack on the Nabataeans in 312 BC",
      url: "https://www.livius.org/sources/content/diodorus/diodorus-on-the-nabataeans/" },
    { kind: "primary", cite: "Nabataean inscriptions from the tombs at Hegra (Mada'in Salih). Translated in John F. Healey, The Nabataean Tomb Inscriptions of Mada'in Salih (Oxford University Press, 1993)",
      url: "https://search.worldcat.org/search?q=Nabataean+Tomb+Inscriptions+of+Mada%27in+Salih+Healey" },
    { kind: "history", cite: "Jane Taylor, Petra and the Lost Kingdom of the Nabataeans (I.B. Tauris, 2001; Harvard University Press, 2002)", note: "Easiest place to start",
      url: "https://search.worldcat.org/search?q=Petra+and+the+Lost+Kingdom+of+the+Nabataeans+Taylor" },
    { kind: "history", cite: "Konstantinos D. Politis, editor, The World of the Nabataeans (Franz Steiner, 2007)", note: "Scholarly conference papers",
      url: "https://search.worldcat.org/search?q=The+World+of+the+Nabataeans+Politis" }
  ],

  "library-of-alexandria": [
    { kind: "primary", cite: "Strabo, Geography 17.1.8 (written about AD 20): the Mouseion as he saw it" },
    { kind: "primary", cite: "Plutarch, Life of Caesar 49 (written about AD 100): the fire of 48 BC",
      url: "https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Plutarch/Lives/Caesar*.html" },
    { kind: "primary", cite: "Seneca, On Tranquility of Mind 9.5 (written about AD 60): the 40,000 scrolls that burned" },
    { kind: "primary", cite: "Galen, Commentary on Hippocrates' Epidemics III, book 2 (written about AD 180): Ptolemy III copying books taken off ships and keeping Athens' official copies of the great plays" },
    { kind: "history", cite: "Roy MacLeod, editor, The Library of Alexandria: Centre of Learning in the Ancient World (I.B. Tauris, 2000)",
      url: "https://search.worldcat.org/search?q=The+Library+of+Alexandria+Centre+of+Learning+MacLeod" },
    { kind: "history", cite: "Luciano Canfora, The Vanished Library: A Wonder of the Ancient World (University of California Press, 1989)", note: "Short and readable",
      url: "https://search.worldcat.org/search?q=The+Vanished+Library+Canfora" }
  ],

  // ---------- Middle Ages ----------

  "castle-defense": [
    { kind: "primary", cite: "Roger of Wendover, Flowers of History: the siege of Rochester Castle in 1215, held until the defenders ran out of food. Translated by J. A. Giles (1849)",
      url: "https://search.worldcat.org/search?q=Roger+of+Wendover+Flowers+of+History+Giles" },
    { kind: "primary", cite: "Jean Froissart, Chronicles (written 1370s–1400): sieges of the Hundred Years' War. Selected and translated by Geoffrey Brereton (Penguin Classics, 1968)",
      url: "https://search.worldcat.org/search?q=Froissart+Chronicles+Brereton" },
    { kind: "history", cite: "Jim Bradbury, The Medieval Siege (Boydell Press, 1992)",
      url: "https://search.worldcat.org/search?q=The+Medieval+Siege+Bradbury" },
    { kind: "history", cite: "Plantagenet Somerset Fry, Castles: England, Scotland, Wales, Ireland (David and Charles, 2005)", note: "Guide to British castles",
      url: "https://search.worldcat.org/search?q=Plantagenet+Somerset+Fry+Castles" }
  ],

  "cathedral-builder": [
    { kind: "primary", cite: "Teresa G. Frisch, Gothic Art 1140–c. 1450: Sources and Documents (Prentice-Hall, 1971)",
      note: "No building accounts survive for Chartres. This book has the closest firsthand ones: Gervase of Canterbury on rebuilding Canterbury after its 1174 fire, Abbot Suger on Saint-Denis and Villard de Honnecourt's sketchbook",
      url: "https://search.worldcat.org/search?q=Gothic+Art+1140+Sources+and+Documents+Frisch" },
    { kind: "primary", cite: "Gervase of Canterbury on the rebuilding of Canterbury Cathedral (free English translation, Columbia University)",
      url: "https://projects.mcah.columbia.edu/medieval-architecture/htm/sw/ma_sw_prim_gervase.htm" },
    { kind: "primary", cite: "The Miracles of the Virgin of Chartres (Latin, about 1210): the earliest account of the 1194 fire and the rebuilding" },
    { kind: "history", cite: "Robert A. Scott, The Gothic Enterprise: A Guide to Understanding the Medieval Cathedral (University of California Press, 2003)",
      url: "https://search.worldcat.org/search?q=The+Gothic+Enterprise+Robert+Scott" },
    { kind: "history", cite: "Malcolm Miller, Chartres Cathedral (Pitkin guide, many editions since 1980)", note: "Short, with photos",
      url: "https://search.worldcat.org/search?q=Chartres+Cathedral+Malcolm+Miller" }
  ],

  "medieval-guild": [
    { kind: "primary", cite: "Henry Thomas Riley, editor and translator, Memorials of London and London Life in the 13th, 14th and 15th Centuries (1868): London guild rules and court cases",
      url: "https://www.british-history.ac.uk/no-series/memorials-london-life" },
    { kind: "primary", cite: "Étienne Boileau, Le Livre des métiers (Paris, about 1268): the rules of about 100 Paris crafts (in French)" },
    { kind: "history", cite: "Georges Renard, Guilds in the Middle Ages (English translation by Dorothy Terry, 1918)", note: "Free online",
      url: "https://www.gutenberg.org/ebooks/45425" },
    { kind: "history", cite: "Steven A. Epstein, Wage Labor and Guilds in Medieval Europe (University of North Carolina Press, 1991)", note: "Apprentices, journeymen and masters",
      url: "https://search.worldcat.org/search?q=Wage+Labor+and+Guilds+in+Medieval+Europe+Epstein" }
  ],

  // ---------- Age of Exploration ----------

  "exploration-cartography": [
    { kind: "primary", cite: "Duarte Pacheco Pereira, Esmeraldo de Situ Orbis (written about 1505–1508): a Portuguese pilot's guide to the African coast. Translated by George H. T. Kimble (Hakluyt Society, 1937)",
      url: "https://search.worldcat.org/search?q=Esmeraldo+de+Situ+Orbis+Kimble" },
    { kind: "primary", cite: "The Cantino planisphere (1502), a Portuguese world chart with the new African and Brazilian coasts (Biblioteca Estense, Modena)" },
    { kind: "primary", cite: "Antonio Pigafetta's account of Magellan's voyage (1519–1522). Translated by R. A. Skelton, Magellan's Voyage (Yale University Press, 1969)",
      url: "https://search.worldcat.org/search?q=Magellan%27s+Voyage+Pigafetta+Skelton" },
    { kind: "primary", cite: "Francisco Albo's logbook, kept on the Victoria from 1519 to 1522. Translated in Lord Stanley of Alderley, The First Voyage Round the World by Magellan (Hakluyt Society, 1874)",
      url: "https://search.worldcat.org/search?q=First+Voyage+Round+the+World+by+Magellan+Stanley" },
    { kind: "history", cite: "J. B. Harley and David Woodward, editors, The History of Cartography, volume 1 (1987, for portolan charts) and David Woodward, editor, volume 3, Cartography in the European Renaissance (2007) (University of Chicago Press)", note: "Free online",
      url: "https://press.uchicago.edu/books/HOC/" },
    { kind: "history", cite: "Sanjay Subrahmanyam, The Portuguese Empire in Asia, 1500–1700 (Longman, 1993; 2nd edition, Wiley-Blackwell, 2012)", note: "What came after the voyages",
      url: "https://search.worldcat.org/search?q=Portuguese+Empire+in+Asia+Subrahmanyam" }
  ],

  // ---------- Industry and Frontier ----------

  "pony-express": [
    { kind: "primary", cite: "California newspapers from 1860 and 1861, such as the Sacramento Daily Union (California Digital Newspaper Collection)",
      url: "https://cdnc.ucr.edu/" },
    { kind: "primary", cite: "Alexander Majors, Seventy Years on the Frontier (1893): memoir by one of the three owners, Russell, Majors and Waddell",
      url: "https://search.worldcat.org/search?q=Seventy+Years+on+the+Frontier+Alexander+Majors" },
    { kind: "primary", cite: "Elijah Nicholas Wilson, The White Indian Boy (1910): memoir of a teenage Pony Express rider", note: "Free online",
      url: "https://www.gutenberg.org/ebooks/72101" },
    { kind: "history", cite: "Glenn D. Bradley, The Story of the Pony Express (A. C. McClurg, 1913)", note: "Old; repeats some legends",
      url: "https://search.worldcat.org/search?q=The+Story+of+the+Pony+Express+Bradley" },
    { kind: "history", cite: "Frank A. Root and William E. Connelley, The Overland Stage to California (1901)",
      url: "https://search.worldcat.org/search?q=The+Overland+Stage+to+California+Root+Connelley" }
  ],

  // Not built yet. Sources for the future game.
  "homestead-farming": [
    { kind: "primary", cite: "The Homestead Act of 1862 (National Archives)",
      url: "https://www.archives.gov/milestone-documents/homestead-act" },
    { kind: "primary", cite: "The Oblinger family letters (1870s–1880s): a Nebraska family's sod house, crops and grasshopper years (History Nebraska)",
      url: "https://history.nebraska.gov/publications_section/oblinger-letters/" },
    { kind: "primary", cite: "John Ise, Sod and Stubble: The Story of a Kansas Homestead (1936): a son's account of his parents' homestead from 1873",
      url: "https://search.worldcat.org/search?q=Sod+and+Stubble+John+Ise" },
    { kind: "history", cite: "Everett Dick, The Sod-House Frontier, 1854–1890 (1937)",
      url: "https://search.worldcat.org/search?q=The+Sod-House+Frontier+Everett+Dick" },
    { kind: "history", cite: "Richard Edwards, Jacob K. Friefeld and Rebecca S. Wingo, Homesteading the Plains: Toward a New History (University of Nebraska Press, 2017)",
      url: "https://search.worldcat.org/search?q=Homesteading+the+Plains+Toward+a+New+History" }
  ],

  // Ambrose's Nothing Like It in the World is already in `books`.
  "railroad-building": [
    { kind: "primary", cite: "The Pacific Railway Act of 1862 (National Archives)",
      url: "https://www.archives.gov/milestone-documents/pacific-railway-act" },
    { kind: "primary", cite: "Grenville M. Dodge, How We Built the Union Pacific Railway (1910): memoir by the Union Pacific's chief engineer",
      url: "https://search.worldcat.org/search?q=How+We+Built+the+Union+Pacific+Railway+Dodge" },
    { kind: "history", cite: "David Haward Bain, Empire Express: Building the First Transcontinental Railroad (Viking, 1999)",
      url: "https://search.worldcat.org/search?q=Empire+Express+Bain" }
  ],

  // ---------- Modern Era ----------

  "wwi-geography-sprint": [
    { kind: "primary", cite: "The Treaty of Versailles (1919), Part III: the new borders in Europe (Avalon Project, Yale Law School)",
      url: "https://avalon.law.yale.edu/imt/partiii.asp" },
    { kind: "history", cite: "John Keegan, The First World War (Hutchinson, 1998; Knopf, 1999)",
      url: "https://search.worldcat.org/search?q=The+First+World+War+John+Keegan" },
    { kind: "history", cite: "Margaret MacMillan, Paris 1919: Six Months That Changed the World (Random House, 2002)",
      url: "https://search.worldcat.org/search?q=Paris+1919+MacMillan" }
  ],

  "convoy-escort": [
    { kind: "primary", cite: "Admiral John Jellicoe, The Crisis of the Naval War (Cassell, 1920): memoir by the head of the Royal Navy in 1917",
      url: "https://search.worldcat.org/search?q=The+Crisis+of+the+Naval+War+Jellicoe" },
    { kind: "primary", cite: "Admiral William S. Sims with Burton J. Hendrick, The Victory at Sea (Doubleday, Page, 1920): the American admiral who pushed for convoys",
      url: "https://search.worldcat.org/search?q=The+Victory+at+Sea+Sims+Hendrick" },
    { kind: "history", cite: "Paul G. Halpern, A Naval History of World War I (Naval Institute Press, 1994)",
      url: "https://search.worldcat.org/search?q=A+Naval+History+of+World+War+I+Halpern" }
  ],

  "home-front-rationing": [
    { kind: "primary", cite: "Office of Price Administration, War Ration Book Two (1943), the book the game is built around" },
    { kind: "history", cite: "Richard R. Lingeman, Don't You Know There's a War On? The American Home Front, 1941–1945 (Putnam, 1970)",
      url: "https://search.worldcat.org/search?q=Don%27t+You+Know+There%27s+a+War+On+Lingeman" }
  ],

  // Not built yet. Sources for the future game.
  "d-day-planning": [
    { kind: "primary", cite: "D-Day planning papers and Eisenhower's messages (Eisenhower Presidential Library)",
      url: "https://www.eisenhowerlibrary.gov/research/online-documents/world-war-ii-d-day-invasion-normandy" },
    { kind: "primary", cite: "Alfred D. Chandler Jr., editor, The Papers of Dwight David Eisenhower: The War Years (Johns Hopkins Press, 1970)",
      url: "https://search.worldcat.org/search?q=Papers+of+Dwight+David+Eisenhower+The+War+Years" },
    { kind: "primary", cite: "James Martin Stagg, Forecast for Overlord (1971): memoir by Eisenhower's chief weather forecaster",
      url: "https://search.worldcat.org/search?q=Forecast+for+Overlord+Stagg" },
    { kind: "history", cite: "Stephen E. Ambrose, D-Day, June 6, 1944: The Climactic Battle of World War II (Simon and Schuster, 1994)",
      url: "https://search.worldcat.org/search?q=D-Day+June+6+1944+Ambrose" },
    { kind: "history", cite: "Cornelius Ryan, The Longest Day (Simon and Schuster, 1959)",
      url: "https://search.worldcat.org/search?q=The+Longest+Day+Cornelius+Ryan" }
  ]
};
