/*
  Lines on the Map: WWI Geography Sprint
  (games/wwi-geography-sprint/scene.js)

  A timed map sprint in three levels:
    1. 1914, Europe on the eve of the Great War (10 countries and empires, 60 seconds)
    2. 1919-1923, Europe after the peace treaties (11 countries, 65 seconds)
    3. 1914-1918, the Western, Eastern and Italian fronts (9 armies, 75 seconds)
  Drag a tile onto its place on the map (or tap a tile, then tap the map).

  The maps come from map-data.js, which tools/wwi-maps/build_maps.py builds from Natural Earth.
  No saving (project rule): all three levels are open from the start, and personal bests last
  only until the page is closed.
*/
(function () {
  "use strict";
  var SLUG = "wwi-geography-sprint";

  // Where this file was loaded from, so map-data.js is found from the hub and from play.html.
  var BASE = (document.currentScript && document.currentScript.src)
    ? document.currentScript.src.replace(/[^\/?#]*([?#].*)?$/, "")
    : "../../games/" + SLUG + "/";

  // Personal bests for this visit only. Never written anywhere.
  var BEST = {};

  var C = {
    parchment: 0xefe6d2, grid: 0xdfd3b8, ink: 0x24201c, land: 0xfaf5e8, other: 0xe0d4b6,
    allied: 0x234263, central: 0x9e3b2b, neutral: 0x7a6a32,
    alliedLight: 0x9fb2c6, centralLight: 0xd5a196, neutralLight: 0xcdc195,
    gold: 0xc98a12, good: 0x3f7a3a, bad: 0xb03a2e, card: 0xfbf7ec, shade: 0x24201c, front: 0x8a2a1d,
    river: 0x3f6f9a
  };
  var CSS = {
    ink: "#24201c", muted: "#6b5f4a", light: "#fbf7ec", allied: "#234263", central: "#9e3b2b",
    neutral: "#7a6a32", bad: "#b03a2e", good: "#3f7a3a", gold: "#c98a12"
  };
  var SIDE_FILL = { allied: C.allied, central: C.central, neutral: C.neutral };
  var SIDE_LIGHT = { allied: C.alliedLight, central: C.centralLight, neutral: C.neutralLight };

  var DISPLAY = GHG.FONT_DISPLAY, BODY = GHG.FONT_BODY;

  // ------------------------------------------------------------------ levels
  var LEVELS = [
    {
      n: 1, map: "europe1914", time: 60,
      name: "Before the War", date: "1914", banner: "1914: Eve of the Great War",
      goal: "Drag each country and empire onto its place on the map of Europe in the summer of 1914.",
      legend: [["allied", "Allies (the Entente)"], ["central", "Central Powers"], ["neutral", "Neutral in 1914"]],
      labelsFor: ["spain", "portugal", "switzerland", "netherlands", "denmark", "norway", "sweden", "bulgaria", "greece"],
      tokens: [
        { id: "germany", label: "German Empire", fact: "The German Empire was united in 1871. In 1914 it reached from Alsace-Lorraine in the west to East Prussia in the east." },
        { id: "austria-hungary", label: "Austria-Hungary", fact: "Austria-Hungary was an empire of many peoples ruled from Vienna and Budapest. The killing of its heir, Archduke Franz Ferdinand, in Sarajevo set off the war." },
        { id: "russia", label: "Russian Empire", fact: "The largest country in the world. In 1914 the Tsar also ruled Finland, the Baltic lands and most of Poland." },
        { id: "ottoman", label: "Ottoman Empire", fact: "Ruled from Constantinople, it held Anatolia, a corner of Europe in Thrace and much of the Middle East. It joined the Central Powers in late 1914." },
        { id: "france", label: "France", fact: "France had lost Alsace-Lorraine to Germany in 1871 and wanted it back." },
        { id: "uk", label: "United Kingdom", fact: "In 1914 all of Ireland was part of the United Kingdom. Britain went to war when Germany invaded Belgium." },
        { id: "italy", label: "Italy", fact: "Italy was allied with Germany and Austria-Hungary, but it stayed out of the war in 1914 and joined the Allies in 1915." },
        { id: "serbia", label: "Serbia", fact: "Austria-Hungary declared war on Serbia on July 28, 1914. It was the first declaration of war of the Great War." },
        { id: "belgium", label: "Belgium", fact: "Germany invaded neutral Belgium in August 1914 on its way to France." },
        { id: "romania", label: "Romania", fact: "Romania stayed neutral at first, then joined the Allies in 1916, hoping to win Transylvania from Austria-Hungary." }
      ]
    },
    {
      n: 2, map: "europe1923", time: 65,
      name: "After the War", date: "1919–1923", banner: "1919–1923: Redrawn Borders",
      goal: "The peace treaties redrew the map. Drag each country onto its new borders.",
      legend: [["allied", "Allied victors"], ["central", "Defeated Central Powers"], ["neutral", "New or changed states"]],
      labelsFor: ["spain", "portugal", "switzerland", "netherlands", "belgium", "denmark", "norway", "sweden", "bulgaria",
        "greece", "romania", "ireland", "lithuania", "latvia", "estonia", "finland"],
      tokens: [
        { id: "germany", label: "Germany", fact: "The Treaty of Versailles (1919) took land from Germany on every side. The Polish Corridor cut East Prussia off from the rest of the country." },
        { id: "poland", label: "Poland", fact: "Poland returned to the map in 1918, after 123 years divided between Russia, Prussia and Austria." },
        { id: "czechoslovakia", label: "Czechoslovakia", fact: "Czechoslovakia was founded in 1918 from Bohemia, Moravia, Slovakia and Ruthenia, lands that had belonged to Austria-Hungary." },
        { id: "austria", label: "Austria", fact: "Austria was all that was left of the old Habsburg heartland: a small republic with no coast." },
        { id: "hungary", label: "Hungary", fact: "The Treaty of Trianon (1920) gave more than two-thirds of the old Kingdom of Hungary's land to its neighbors." },
        { id: "yugoslavia", label: "Yugoslavia", fact: "Founded in 1918 as the Kingdom of Serbs, Croats and Slovenes, joining Serbia and Montenegro with South Slav lands of Austria-Hungary. It took the name Yugoslavia in 1929." },
        { id: "soviet", label: "Soviet Russia", fact: "After the revolutions of 1917, Russia left the war. Civil war followed, and the Soviet Union was formed in December 1922." },
        { id: "turkey", label: "Turkey", fact: "Mustafa Kemal led the fight that created the Republic of Turkey in 1923. The Ottoman Empire's Arab lands became British and French mandates." },
        { id: "france", label: "France", fact: "France won back Alsace-Lorraine at the end of the war." },
        { id: "uk", label: "United Kingdom", fact: "Most of Ireland left in 1922 as the Irish Free State. Northern Ireland stayed in the United Kingdom." },
        { id: "italy", label: "Italy", fact: "Italy gained South Tyrol, Trieste and Istria from the old Austria-Hungary." }
      ]
    },
    {
      n: 3, panels: ["west", "east", "italy"], time: 75,
      name: "The Battle Fronts", date: "1914–1918", banner: "1914–1918: Front Lines & Armies",
      goal: "Deploy each army to its side of the front on three battle maps: the Western, Eastern and Italian fronts.",
      legend: [["allied", "Allies"], ["central", "Central Powers"]],
      tokens: [
        { id: "bef", panel: "west", side: "allied", label: "British Army (BEF)", short: "British",
          fact: "The British Expeditionary Force held the northern end of the Allied line, around Ypres in Belgium and later along the Somme." },
        { id: "french", panel: "west", side: "allied", label: "French Army", short: "French",
          fact: "France held most of the Western Front, including Verdun, where it fought one of the longest battles of the war in 1916." },
        { id: "german-west", panel: "west", side: "central", label: "German Army (West)", short: "German",
          fact: "After the Battle of the Marne in 1914, German armies dug trenches across Belgium and northern France and held them for four years." },
        { id: "german-east", panel: "east", side: "central", label: "German Army (East)", short: "German",
          fact: "In August 1914 the German Army defeated a Russian invasion at Tannenberg in East Prussia." },
        { id: "ah-east", panel: "east", side: "central", label: "Austro-Hungarian Army (East)", short: "Austro-Hungarian",
          fact: "Austria-Hungary fought Russia across Galicia and the Carpathian Mountains." },
        { id: "russian", panel: "east", side: "allied", label: "Russian Imperial Army", short: "Russian",
          fact: "Russia faced both Germany and Austria-Hungary along a front hundreds of miles long." },
        { id: "italian", panel: "italy", side: "allied", label: "Royal Italian Army", short: "Italian",
          fact: "Italy attacked along the Isonzo River eleven times between 1915 and 1917." },
        { id: "ah-isonzo", panel: "italy", side: "central", label: "Austro-Hungarian Army (Isonzo)", short: "Austro-Hungarian",
          fact: "Austria-Hungary dug in on the mountains and on the rocky Carso plateau that guarded Trieste." },
        { id: "alpenkorps", panel: "italy", side: "central", label: "German Alpenkorps", short: "Alpenkorps",
          fact: "German mountain troops helped break the Italian line at Caporetto in October 1917. A young officer named Erwin Rommel fought there." }
      ]
    }
  ];
  // "Learn more" pages shown after a round: historical maps and photos (all public domain or
  // openly licensed, from Wikimedia Commons; see img/CREDITS.md) and a few more facts.
  // `src` is the in-game picture, `full` the larger copy that "Full size" opens.
  var LEARN = {
    1: {
      images: [
        { src: "l1-map.jpg", full: "l1-map-full.jpg", map: true,
          caption: "Bartholomew's War Map of Central Europe, printed in Britain in 1914 so readers could follow the war.",
          credit: "John Bartholomew & Son, 1914. National Library of Wales. Public domain.",
          source: "https://commons.wikimedia.org/wiki/File:Bartholomew%27s_war_map_of_Central_Europe_1914_(5008447).jpg" },
        { src: "l1-sarajevo.jpg",
          caption: "Archduke Franz Ferdinand and his wife Sophie in Sarajevo on June 28, 1914, minutes before they were shot.",
          credit: "Unknown photographer. Imperial War Museums (Q 91848). Public domain.",
          source: "https://commons.wikimedia.org/wiki/File:Archduke_Franz_Ferdinand_in_Sarajevo,_June_1914_Q91848.jpg" },
        { src: "l1-kitchener.jpg",
          caption: "\u201cYour Country Needs You\u201d: Britain's famous 1914 poster asking men to volunteer for the army.",
          credit: "Alfred Leete, 1914. Public domain.",
          source: "https://commons.wikimedia.org/wiki/File:Kitchener_poster_by_Alfred_Leete.jpg" }
      ],
      facts: [
        "In 1914 Europe was split into two armed camps: the Triple Entente (France, Russia and Britain) and the Triple Alliance (Germany, Austria-Hungary and Italy).",
        "Franz Ferdinand and Sophie were shot in Sarajevo on June 28, 1914, by Gavrilo Princip, a 19-year-old Bosnian Serb.",
        "In the first week of August 1914, Germany, Russia, France, Britain and Austria-Hungary were all at war.",
        "King George V of Britain, Kaiser Wilhelm II of Germany and Tsar Nicholas II of Russia were all cousins.",
        "Many people said the war would be over by Christmas 1914. It lasted more than four years.",
        "Britain's army in 1914 was small and made up of volunteers. Posters asked men to join."
      ]
    },
    2: {
      images: [
        { src: "l2-map.jpg", full: "l2-map-full.jpg", map: true,
          caption: "Bacon's Standard Map of Europe, 1923, showing the new borders drawn after the war.",
          credit: "G. W. Bacon & Co. Public domain.",
          source: "https://commons.wikimedia.org/wiki/File:Europe_in_1923.jpg" },
        { src: "l2-bigfour.jpg",
          caption: "The \u201cBig Four\u201d in Paris, May 27, 1919: David Lloyd George (Britain), Vittorio Orlando (Italy), Georges Clemenceau (France) and Woodrow Wilson (United States).",
          credit: "Edward N. Jackson, U.S. Army Signal Corps. Public domain.",
          source: "https://commons.wikimedia.org/wiki/File:Big_four.jpg" },
        { src: "l2-orpen.jpg",
          caption: "\u201cThe Signing of Peace in the Hall of Mirrors, Versailles,\u201d painted by William Orpen, shows the treaty signing on June 28, 1919.",
          credit: "William Orpen, 1919. Imperial War Museums, via Google Arts & Culture. Public domain.",
          source: "https://commons.wikimedia.org/wiki/File:Orpen,_William_(Sir)_(RA)_-_The_Signing_of_Peace_in_the_Hall_of_Mirrors,_Versailles,_28th_June_1919_-_Google_Art_Project.jpg" }
      ],
      facts: [
        "The fighting stopped with an armistice at 11 a.m. on November 11, 1918.",
        "The Paris Peace Conference opened in January 1919. The leaders of Britain, France, Italy and the United States made the biggest decisions.",
        "Germany signed the Treaty of Versailles on June 28, 1919, five years to the day after the shots in Sarajevo.",
        "Four empires were gone: the German, Austro-Hungarian, Russian and Ottoman empires.",
        "New countries appeared on the map, including Poland, Czechoslovakia, Yugoslavia, Finland, Estonia, Latvia and Lithuania.",
        "The League of Nations began in 1920 to help countries settle arguments without war. The United States never joined."
      ]
    },
    3: {
      images: [
        { src: "l3-westmap.jpg", map: true,
          caption: "The Western Front in 1915\u20131916. The trench line barely moved for more than three years.",
          credit: "Department of History, U.S. Military Academy, West Point. Public domain.",
          source: "https://commons.wikimedia.org/wiki/File:Western_front_1915-16.jpg" },
        { src: "l3-somme.jpg",
          caption: "British soldiers of the Cheshire Regiment in a captured German trench near Albert, during the Battle of the Somme, July 1916.",
          credit: "John Warwick Brooke. Public domain.",
          source: "https://commons.wikimedia.org/wiki/File:Cheshire_Regiment_trench_Somme_1916.jpg" },
        { src: "l3-eastmap.jpg", map: true,
          caption: "The Eastern Front in 1914: East Prussia in the north, Galicia in the south, Russian Poland in between.",
          credit: "Public domain, via Wikimedia Commons.",
          source: "https://commons.wikimedia.org/wiki/File:Eastern_Front,_1914.jpg" },
        { src: "l3-alpini.jpg",
          caption: "Italian Alpini (mountain troops) keeping watch on Monte Ortigara in the Alps.",
          credit: "Italian Army photographers, 1915\u20131918. CC BY 2.5.",
          source: "https://commons.wikimedia.org/wiki/File:WWI_-_Monte_Ortigara_-_Alpini_look_out.jpg" }
      ],
      facts: [
        "The Western Front stretched about 440 miles (700 km), from the coast of Belgium to the border of Switzerland.",
        "Soldiers lived in trenches behind barbed wire. The ground between the enemy lines was called No Man's Land.",
        "On July 1, 1916, the first day of the Battle of the Somme, the British Army had about 57,000 casualties, the worst day in its history.",
        "The Eastern Front was much longer than the Western Front, and armies there moved hundreds of miles back and forth.",
        "On the Italian Front, soldiers fought high in the Alps, cutting paths and tunnels into rock and ice.",
        "The United States joined the war in April 1917. Fresh American troops helped the Allies win in 1918."
      ]
    }
  };

  var PANEL_TITLES = { west: "Western Front", east: "Eastern Front", italy: "Italian Front" };
  var LEFT_LABELS = { "Caporetto": 1, "Trieste": 1, "Lemberg": 0 };
  var AREA_NAMES = { "Somme": 1, "Marne": 1, "Masurian Lakes": 1, "Carpathians": 1, "Piave": 1 };

  // ------------------------------------------------------------------ sound (made on the fly, no files)
  var SFX = {
    ctx: null, on: true,
    unlock: function () {
      try {
        if (!this.ctx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (AC) this.ctx = new AC();
        }
        if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
      } catch (e) { this.ctx = null; }
    },
    tone: function (f1, f2, dur, type, vol, delay) {
      if (!this.on || !this.ctx) return;
      try {
        var t = this.ctx.currentTime + (delay || 0);
        var o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f1, t);
        o.frequency.exponentialRampToValueAtTime(f2, t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(this.ctx.destination);
        o.start(t); o.stop(t + dur + 0.02);
      } catch (e) {}
    },
    pick: function () { this.tone(300, 290, 0.06, "triangle", 0.18); },
    right: function () { this.tone(520, 780, 0.16, "sine", 0.22); this.tone(780, 1040, 0.14, "sine", 0.12, 0.08); },
    wrong: function () { this.tone(140, 95, 0.24, "sawtooth", 0.1); },
    tick: function () { this.tone(1100, 1000, 0.03, "square", 0.04); },
    done: function () { this.tone(392, 392, 0.12, "triangle", 0.15); this.tone(523, 523, 0.12, "triangle", 0.15, 0.12); this.tone(659, 659, 0.22, "triangle", 0.15, 0.24); }
  };

  // ------------------------------------------------------------------ helpers
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function inRing(r, x, y) {
    var inside = false;
    for (var i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      var xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function inRegion(reg, x, y) {
    for (var i = 0; i < reg.p.length; i++) {
      var b = reg.bb[i];
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      if (inRing(reg.p[i], x, y)) return true;
    }
    return false;
  }
  function prepMap(m) {
    if (m.ready) return m;
    m.regions.forEach(function (r) {
      r.bb = r.p.map(function (ring) {
        var b = [Infinity, Infinity, -Infinity, -Infinity];
        for (var i = 0; i < ring.length; i += 2) {
          b[0] = Math.min(b[0], ring[i]); b[1] = Math.min(b[1], ring[i + 1]);
          b[2] = Math.max(b[2], ring[i]); b[3] = Math.max(b[3], ring[i + 1]);
        }
        return b;
      });
    });
    m.byId = {};
    m.regions.forEach(function (r) { m.byId[r.id] = r; });
    m.ready = true;
    return m;
  }
  function clock(s) {
    s = Math.max(0, Math.ceil(s));
    return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
  }
  function better(a, b) {
    if (!b) return true;
    if (a.placed !== b.placed) return a.placed > b.placed;
    if (a.timeLeft !== b.timeLeft) return a.timeLeft > b.timeLeft;
    return a.acc > b.acc;
  }

  // ------------------------------------------------------------------ the scene
  class WWIGeographySprint extends Phaser.Scene {
    preload() {
      if (!window.GHG_WWI_MAPS) this.load.script("wwi-map-data", BASE + "map-data.js");
    }

    create(data) {
      this.gameEntry = data && data.game;
      this.M = window.GHG_WWI_MAPS;
      this.objs = [];
      this.mode = "menu";
      this.levelIdx = 0;
      this.run = null;
      this.portrait = null;
      this.input.topOnly = true;
      this.input.dragDistanceThreshold = 8;

      var self = this;
      this.onResize = function () { self.fitLayout(); };
      window.addEventListener("resize", this.onResize);
      this.events.once("shutdown", function () { window.removeEventListener("resize", self.onResize); });
      this.input.on("pointerdown", function () { SFX.unlock(); });

      this.input.on("dragstart", function (p, obj) { self.onDragStart(obj); });
      this.input.on("drag", function (p, obj, x, y) { obj.x = x; obj.y = y; });
      this.input.on("dragend", function (p, obj) { self.onDrop(obj, p.x, p.y); });

      if (!this.M) {
        this.add.text(20, 20, "The maps did not load. Please reload the page.", { fontFamily: BODY, fontSize: "22px", color: "#fff" });
        return;
      }
      this.fitLayout(true);
    }

    // Phones held upright get a tall canvas so the map and tiles stay big enough to use.
    fitLayout(force) {
      var portrait = window.innerWidth < 720 && window.innerHeight > window.innerWidth;
      if (portrait === this.portrait && !force) return;
      this.portrait = portrait;
      var w = portrait ? 600 : 960, h = portrait ? 960 : 600;
      if (GHG.setStageSize) GHG.setStageSize(this, w, h); else this.scale.setGameSize(w, h);
      this.W = w; this.H = h;
      this.selected = null;
      this.render();
    }

    // ---------------------------------------------------------------- drawing helpers
    add_(o) { this.objs.push(o); return o; }
    T(x, y, str, size, color, opts) {
      opts = opts || {};
      var st = {
        fontFamily: opts.display ? DISPLAY : BODY, fontSize: size + "px", color: color || CSS.ink,
        fontStyle: opts.style || (opts.bold ? "bold" : "normal"), align: opts.align || "left",
        lineSpacing: opts.lineSpacing || 3
      };
      if (opts.wrap) st.wordWrap = { width: opts.wrap, useAdvancedWrap: true };
      var t = this.add_(this.add.text(x, y, str, st));
      if (opts.origin) t.setOrigin(opts.origin[0], opts.origin[1]);
      if (opts.depth) t.setDepth(opts.depth);
      return t;
    }
    box(x, y, w, h, fill, alpha, stroke, depth) {
      var r = this.add_(this.add.rectangle(x, y, w, h, fill, alpha == null ? 1 : alpha).setOrigin(0));
      if (stroke != null) r.setStrokeStyle(2, stroke);
      if (depth) r.setDepth(depth);
      return r;
    }
    btn(x, y, w, h, label, onClick, opts) {
      opts = opts || {};
      var depth = opts.depth || 0;
      var r = this.box(x, y, w, h, opts.fill != null ? opts.fill : C.ink, 1, opts.stroke, depth);
      this.T(x + w / 2, y + h / 2, label, opts.size || 18, opts.color || CSS.light,
        { bold: true, align: "center", origin: [0.5, 0.5], wrap: w - 10, depth: depth });
      r.setInteractive({ useHandCursor: true });
      r.on("pointerover", function () { r.setAlpha(0.85); });
      r.on("pointerout", function () { r.setAlpha(1); });
      r.on("pointerup", function () { onClick(); });
      return r;
    }
    fitText(t, maxW, minSize) {
      var size = parseInt(t.style.fontSize, 10);
      while (t.width > maxW && size > (minSize || 11)) { size -= 1; t.setFontSize(size); }
      return t;
    }
    level() { return LEVELS[this.levelIdx]; }

    // ---------------------------------------------------------------- render
    render() {
      this.tweens.killAll();
      this.objs.forEach(function (o) { o.destroy(); });
      this.objs = [];
      this.tokens = {};
      this.markers = {};
      this.mapG = null;
      this.box(0, 0, this.W, this.H, C.parchment);
      if (this.mode === "menu") return this.drawMenu();
      if (this.mode === "learn") return this.drawLearn();
      this.layoutPlay();
      this.drawHUD();
      this.drawBoard();
      this.drawFactStrip();
      if (this.mode !== "done") this.drawTray();
      if (this.mode === "brief") this.drawBrief();
      if (this.mode === "done") this.drawDone();
    }

    // Rectangles for the HUD, the map(s), the fact strip and the tile tray.
    layoutPlay() {
      var L = this.level(), P = this.portrait, W = this.W, H = this.H, lay = {};
      lay.hud = P ? 104 : 58;
      var n = L.tokens.length;
      if (L.panels) {
        if (P) {
          lay.panels = [{ x: 8, y: lay.hud + 6, w: 288, h: 280 }, { x: 304, y: lay.hud + 6, w: 288, h: 280 },
            { x: 120, y: lay.hud + 292, w: 360, h: 240 }];
          lay.fact = { x: 0, y: lay.hud + 538, w: W, h: 50 };
          lay.tray = { x: 8, y: lay.fact.y + lay.fact.h + 6, w: W - 16, h: H - (lay.fact.y + lay.fact.h + 6) - 6, cols: 2 };
        } else {
          lay.panels = [{ x: 8, y: lay.hud + 4, w: 309, h: 312 }, { x: 325, y: lay.hud + 4, w: 309, h: 312 },
            { x: 642, y: lay.hud + 4, w: 310, h: 312 }];
          lay.fact = { x: 0, y: lay.hud + 320, w: W, h: 46 };
          lay.tray = { x: 8, y: lay.fact.y + lay.fact.h + 6, w: W - 16, h: H - (lay.fact.y + lay.fact.h + 6) - 6, cols: 3 };
        }
      } else {
        if (P) {
          lay.map = { x: 0, y: lay.hud, w: W, h: 414 };
          lay.fact = { x: 0, y: lay.hud + 414, w: W, h: 60 };
          lay.tray = { x: 8, y: lay.fact.y + lay.fact.h + 8, w: W - 16, h: H - (lay.fact.y + lay.fact.h + 8) - 6, cols: 2 };
        } else {
          lay.map = { x: 0, y: lay.hud, w: 728, h: H - lay.hud - 46 };
          lay.fact = { x: 0, y: H - 46, w: 728, h: 46 };
          lay.tray = { x: 736, y: lay.hud + 6, w: W - 744, h: H - lay.hud - 12, cols: 1 };
        }
      }
      var rows = Math.ceil(n / lay.tray.cols), gap = 6;
      lay.tok = {
        w: (lay.tray.w - gap * (lay.tray.cols - 1)) / lay.tray.cols,
        h: Math.min(P ? 56 : 46, (lay.tray.h - gap * (rows - 1)) / rows)
      };
      lay.homes = [];
      for (var i = 0; i < n; i++) {
        var c = i % lay.tray.cols, r = Math.floor(i / lay.tray.cols);
        lay.homes.push({ x: lay.tray.x + c * (lay.tok.w + gap) + lay.tok.w / 2, y: lay.tray.y + r * (lay.tok.h + gap) + lay.tok.h / 2 });
      }
      lay.fontTok = P ? 21 : (L.panels ? 17 : 18);
      lay.fontPill = P ? 15 : 13;
      lay.snap = P ? 56 : 46;
      this.lay = lay;
    }

    // ---------------------------------------------------------------- HUD
    drawHUD() {
      var L = this.level(), P = this.portrait, W = this.W, lay = this.lay, self = this;
      this.box(0, 0, W, lay.hud, C.ink);
      var title = "Level " + L.n + "  ·  " + L.banner;
      var bw = P ? 100 : 92, bh = P ? 40 : 34, by = P ? 56 : 12;
      if (P) {
        this.fitText(this.T(14, 12, title, 24, CSS.light, { display: true, bold: true }), W - 28, 16);
      } else {
        this.fitText(this.T(14, 15, title, 24, CSS.light, { display: true, bold: true }), 400, 15);
      }
      var right = W - 10;
      this.btn(right - bw, by, bw, bh, "Menu", function () { self.toMenu(); },
        { fill: 0x4a4038, size: P ? 19 : 16 });
      right -= bw + 8;
      this.btn(right - bw, by, bw, bh, "Restart", function () { self.startLevel(self.levelIdx, true); },
        { fill: 0x4a4038, size: P ? 19 : 16 });
      right -= bw + 8;
      var sw = P ? 84 : 74;
      this.btn(right - sw, by, sw, bh, SFX.on ? "Sound on" : "Sound off", function () { SFX.on = !SFX.on; self.render(); },
        { fill: 0x4a4038, size: P ? 16 : 13 });
      right -= sw + 8;
      // timer and counter
      var run = this.run;
      var tx = P ? 14 : right - 104, ty = by;
      this.timerBox = this.box(tx, ty, 96, bh, 0xfbf7ec, 1);
      this.timerText = this.T(tx + 48, ty + bh / 2, clock(run.timeLeft), P ? 24 : 22, CSS.ink,
        { bold: true, origin: [0.5, 0.5], align: "center" });
      this.placedText = this.T(P ? tx + 110 : tx - 12, ty + bh / 2, "Placed " + run.placedCount + " / " + L.tokens.length,
        P ? 21 : 17, CSS.light, { bold: true, origin: [P ? 0 : 1, 0.5] });
      this.updateTimer(true);
    }
    updateTimer(force) {
      if (!this.timerText || !this.run) return;
      var t = this.run.timeLeft, shown = Math.max(0, Math.ceil(t));
      if (!force && shown === this.shownSecs) return;
      this.shownSecs = shown;
      this.timerText.setText(clock(t));
      var low = shown <= 10 && this.mode === "play";
      this.timerText.setColor(low ? "#ffffff" : CSS.ink);
      this.timerBox.fillColor = low ? C.bad : 0xfbf7ec;
      if (low && !force) {
        SFX.tick();
        this.timerText.setScale(1.25);
        this.tweens.add({ targets: this.timerText, scale: 1, duration: 300, ease: "Quad.easeOut" });
      }
    }

    // ---------------------------------------------------------------- map / panels
    drawBoard() {
      var L = this.level();
      if (L.panels) {
        var self = this;
        this.boards = {};
        L.panels.forEach(function (key, i) { self.drawPanel(key, self.lay.panels[i]); });
      } else {
        this.drawEurope();
      }
    }

    // Fit map m (in its own units) into rect r; returns {ox, oy, k}.
    fitMap(m, r, top) {
      var k = Math.min(r.w / m.w, (r.h - (top || 0)) / m.h);
      return { ox: r.x + (r.w - m.w * k) / 2, oy: r.y + (top || 0) + (r.h - (top || 0) - m.h * k) / 2, k: k, w: m.w * k, h: m.h * k };
    }

    grid(g, x, y, w, h, step) {
      g.lineStyle(1, C.grid, 1);
      for (var gx = x + step; gx < x + w; gx += step) g.lineBetween(gx, y, gx, y + h);
      for (var gy = y + step; gy < y + h; gy += step) g.lineBetween(x, gy, x + w, gy);
    }

    drawRegions(g, m, t, fillFor) {
      g.clear();
      m.regions.forEach(function (r) {
        g.fillStyle(fillFor(r), 1);
        g.lineStyle(1, C.ink, 0.75);
        r.p.forEach(function (ring) {
          g.beginPath();
          g.moveTo(t.ox + ring[0] * t.k, t.oy + ring[1] * t.k);
          for (var i = 2; i < ring.length; i += 2) g.lineTo(t.ox + ring[i] * t.k, t.oy + ring[i + 1] * t.k);
          g.closePath();
          g.fillPath();
          g.strokePath();
        });
      });
    }

    drawEurope() {
      var L = this.level(), lay = this.lay, run = this.run, self = this;
      var m = prepMap(this.M[L.map]);
      var r = lay.map;
      var t = this.fitMap(m, r);
      this.mapT = t; this.mapData = m;
      var bg = this.add_(this.add.graphics());
      bg.fillStyle(C.parchment, 1); bg.fillRect(r.x, r.y, r.w, r.h);
      this.grid(bg, t.ox, t.oy, t.w, t.h, 40 * t.k * 1.6);
      var targets = {};
      L.tokens.forEach(function (tk) { targets[tk.id] = tk; });
      this.mapG = this.add_(this.add.graphics());
      this.mapFill = function (reg) {
        if (!targets[reg.id]) return C.other;
        if (run.placed[reg.id] || self.mode === "done") return SIDE_LIGHT[reg.f] || C.land;
        return C.land;
      };
      this.drawRegions(this.mapG, m, t, this.mapFill);
      // names of the countries you don't have to place
      (L.labelsFor || []).forEach(function (id) {
        var reg = m.byId[id];
        if (!reg) return;
        self.T(t.ox + reg.a[0] * t.k, t.oy + reg.a[1] * t.k, reg.n, self.portrait ? 13 : 12, CSS.muted,
          { style: "italic", origin: [0.5, 0.5], align: "center" });
      });
      // small rings where a tile still belongs
      L.tokens.forEach(function (tk) {
        var reg = m.byId[tk.id];
        var x = t.ox + reg.a[0] * t.k, y = t.oy + reg.a[1] * t.k;
        tk._x = x; tk._y = y; tk._side = reg.f;
        if (!run.placed[tk.id] && self.mode !== "done") {
          self.markers[tk.id] = self.add_(self.add.circle(x, y, 5).setStrokeStyle(2, C.ink, 0.6));
        }
      });
      this.drawPlacedPills();
      // the map itself takes taps (tap a tile, then tap the map)
      var hit = this.box(r.x, r.y, r.w, r.h, 0x000000, 0.001);
      hit.setInteractive();
      hit.on("pointerup", function (p) { if (self.selected) self.tryPlace(self.selected, p.x, p.y); });
    }

    drawPanel(key, r) {
      var m = prepMap(this.M[key]), self = this, run = this.run, L = this.level(), P = this.portrait;
      var top = P ? 26 : 26;
      this.box(r.x, r.y, r.w, r.h, C.parchment, 1, C.ink);
      var t = this.fitMap(m, { x: r.x + 2, y: r.y, w: r.w - 4, h: r.h - 2 }, top);
      this.boards[key] = { m: m, t: t, r: r };
      this.T(r.x + r.w / 2, r.y + 13, PANEL_TITLES[key], P ? 18 : 17, CSS.ink, { display: true, bold: true, origin: [0.5, 0.5] });
      var g0 = this.add_(this.add.graphics());
      this.grid(g0, t.ox, t.oy, t.w, t.h, 24);
      var g = this.add_(this.add.graphics());
      this.drawRegions(g, m, t, function () { return C.land; });
      // country names, faint (skipped where a drop zone sits)
      var zonePts = L.tokens.filter(function (tk) { return tk.panel === key; }).map(function (tk) {
        var z = m.zones[tk.id]; return [t.ox + z[0] * t.k, t.oy + z[1] * t.k];
      });
      function nearZone(x, y, d) { return zonePts.some(function (z) { return Math.hypot(z[0] - x, z[1] - y) < d; }); }
      var names = { germany: "Germany", "austria-hungary": "Austria-Hungary", russia: "Russia", france: "France",
        belgium: "Belgium", italy: "Italy", netherlands: "Neth.", switzerland: "Switz.", romania: "Romania" };
      m.regions.forEach(function (reg) {
        if (!names[reg.id]) return;
        var x = t.ox + reg.a[0] * t.k, y = t.oy + reg.a[1] * t.k;
        if (y < t.oy + 8 || y > t.oy + t.h - 6 || x < t.ox + 20 || x > t.ox + t.w - 20 || nearZone(x, y, 34)) return;
        self.T(x, y, names[reg.id].toUpperCase(), P ? 12 : 11, CSS.muted, { origin: [0.5, 0.5], align: "center" }).setAlpha(0.8);
      });
      // front line / river
      var lg = this.add_(this.add.graphics());
      function line(pts, color, width, dash) {
        lg.lineStyle(width, color, 1);
        for (var i = 2; i < pts.length; i += 2) {
          var x1 = t.ox + pts[i - 2] * t.k, y1 = t.oy + pts[i - 1] * t.k, x2 = t.ox + pts[i] * t.k, y2 = t.oy + pts[i + 1] * t.k;
          if (!dash) { lg.lineBetween(x1, y1, x2, y2); continue; }
          var len = Math.hypot(x2 - x1, y2 - y1), n = Math.max(1, Math.floor(len / 7));
          for (var j = 0; j < n; j += 2) {
            lg.lineBetween(x1 + (x2 - x1) * j / n, y1 + (y2 - y1) * j / n, x1 + (x2 - x1) * Math.min(n, j + 1) / n, y1 + (y2 - y1) * Math.min(n, j + 1) / n);
          }
        }
      }
      if (m.lines && m.lines.isonzo) line(m.lines.isonzo, C.river, 3, false);
      if (m.lines && m.lines.front) line(m.lines.front, C.front, 4, true);
      // places
      Object.keys(m.places).forEach(function (name) {
        var p = m.places[name], x = t.ox + p[0] * t.k, y = t.oy + p[1] * t.k;
        if (AREA_NAMES[name]) {
          self.T(x, y, name, P ? 12 : 11, CSS.ink, { style: "italic", origin: [0.5, 0.5] }).setAlpha(0.75);
        } else {
          self.add_(self.add.circle(x, y, 2.5, C.ink));
          if (LEFT_LABELS[name]) self.T(x - 4, y - 1, name, P ? 12 : 11, CSS.ink, { origin: [1, 1] });
          else self.T(x + 4, y - 1, name, P ? 12 : 11, CSS.ink, { origin: [0, 1] });
        }
      });
      if (m.lines && m.lines.isonzo) {
        var iz = m.lines.isonzo, xi = t.ox + iz[16] * t.k, yi = t.oy + iz[17] * t.k;
        self.T(xi - 6, yi, "Isonzo R.", P ? 12 : 11, "#3f6f9a", { style: "italic", origin: [1, 0.5] });
      }
      // drop zones
      L.tokens.forEach(function (tk) {
        if (tk.panel !== key) return;
        var z = m.zones[tk.id], x = t.ox + z[0] * t.k, y = t.oy + z[1] * t.k;
        tk._x = x; tk._y = y; tk._side = tk.side;
        if (!run.placed[tk.id] && self.mode !== "done") {
          var c = self.add_(self.add.circle(x, y, P ? 20 : 17, 0xffffff, 0.35).setStrokeStyle(2, C.ink, 0.7));
          self.markers[tk.id] = c;
          self.add_(self.add.text(x, y, "?", { fontFamily: BODY, fontSize: (P ? 20 : 17) + "px", fontStyle: "bold", color: CSS.ink }).setOrigin(0.5).setAlpha(0.6));
        }
      });
      var hit = this.box(r.x, r.y, r.w, r.h, 0x000000, 0.001);
      hit.setInteractive();
      hit.on("pointerup", function (p) { if (self.selected) self.tryPlace(self.selected, p.x, p.y); });
      if (key === L.panels[L.panels.length - 1]) this.drawPlacedPills();
    }

    // Labels for tiles already on the map (and, at the end, the answers that were missed).
    drawPlacedPills() {
      var L = this.level(), run = this.run, self = this;
      L.tokens.forEach(function (tk) {
        if (tk._x == null) return;
        if (run.placed[tk.id]) self.pill(tk, false);
        else if (self.mode === "done") self.pill(tk, true);
      });
    }
    pill(tk, missed) {
      var lab = this.level().panels ? tk.short : tk.label;
      var size = this.lay.fontPill;
      var t = this.T(tk._x, tk._y, lab, size, missed ? CSS.ink : CSS.light, { bold: true, origin: [0.5, 0.5], align: "center", depth: 5 });
      var w = t.width + 10, h = t.height + 4;
      var b = this.add_(this.add.rectangle(tk._x, tk._y, w, h, missed ? 0xffffff : SIDE_FILL[tk._side], missed ? 0.85 : 0.95).setDepth(4));
      if (missed) b.setStrokeStyle(2, SIDE_FILL[tk._side], 1);
      return [b, t];
    }

    // ---------------------------------------------------------------- fact strip
    drawFactStrip() {
      var f = this.lay.fact, P = this.portrait;
      this.box(f.x, f.y, f.w, f.h, 0xe6dcc3, 1);
      this.add_(this.add.rectangle(f.x, f.y, f.w, 2, C.ink, 0.4).setOrigin(0));
      var msg = (this.run && this.run.fact) || this.level().goal;
      this.factText = this.T(f.x + 12, f.y + f.h / 2, msg, P ? 17 : 15, CSS.ink, { origin: [0, 0.5], wrap: f.w - 24 });
      this.shrinkToHeight(this.factText, f.h - 4);
    }
    shrinkToHeight(t, maxH) {
      var size = parseInt(t.style.fontSize, 10);
      while (t.height > maxH && size > 11) { size -= 1; t.setFontSize(size); }
    }
    setFact(msg, color) {
      if (this.run) this.run.fact = msg;
      if (!this.factText) return;
      var P = this.portrait;
      this.factText.setFontSize(P ? 17 : 15);
      this.factText.setText(msg);
      this.factText.setColor(color || CSS.ink);
      this.shrinkToHeight(this.factText, this.lay.fact.h - 4);
    }

    // ---------------------------------------------------------------- tiles
    drawTray() {
      var L = this.level(), lay = this.lay, run = this.run, self = this;
      run.order.forEach(function (id, i) {
        if (run.placed[id]) return;
        var tk = L.tokens.filter(function (x) { return x.id === id; })[0];
        var home = lay.homes[i];
        var w = lay.tok.w, h = lay.tok.h;
        var shadow = self.add.rectangle(3, 3, w, h, 0x000000, 0.22);
        var bg = self.add.rectangle(0, 0, w, h, SIDE_FILL[tk._side]).setStrokeStyle(2, 0xfbf7ec, 0.6);
        var txt = self.add.text(0, 0, tk.label, {
          fontFamily: BODY, fontSize: lay.fontTok + "px", fontStyle: "bold", color: CSS.light, align: "center"
        }).setOrigin(0.5);
        self.fitText(txt, w - 14, 11);
        var flash = self.add.rectangle(0, 0, w, h, C.bad, 0);
        var c = self.add_(self.add.container(home.x, home.y, [shadow, bg, txt, flash]));
        c.setSize(w, h).setDepth(10);
        c.setInteractive({ useHandCursor: true, draggable: true });
        c.tk = tk; c.home = home; c.bg = bg; c.flash = flash;
        c.on("pointerup", function (p) {
          if (p.getDistance() > 8) return; // that was a drag, handled by onDrop
          self.select(c);
        });
        self.tokens[id] = c;
      });
    }
    select(c) {
      if (this.mode !== "play") return;
      SFX.pick();
      if (this.selected === c) { this.unselect(); return; }
      this.unselect();
      this.selected = c;
      c.bg.setStrokeStyle(4, C.gold, 1);
      c.setScale(1.04);
      this.setFact("Now tap where " + this.theName(c.tk.label) + " belongs" + (this.level().panels ? " on the battle maps." : " on the map."), CSS.ink);
    }
    unselect() {
      if (!this.selected) return;
      var c = this.selected;
      this.selected = null;
      if (c.active) { c.bg.setStrokeStyle(2, 0xfbf7ec, 0.6); c.setScale(1); }
    }
    onDragStart(c) {
      if (this.mode !== "play" || !c.tk) return;
      this.unselect();
      c.setDepth(30).setScale(1.06);
      SFX.pick();
    }
    onDrop(c, x, y) {
      if (!c.tk) return;
      c.setDepth(10).setScale(1);
      if (this.mode !== "play") { this.sendHome(c); return; }
      this.tryPlace(c, x, y);
    }

    // Decide what a drop at (x, y) means: right place, wrong place, or nowhere (no penalty).
    judge(tk, x, y) {
      var L = this.level(), snap = this.lay.snap, self = this, run = this.run;
      if (L.panels) {
        var best = null, bestD = Infinity;
        L.tokens.forEach(function (o) {
          if (run.placed[o.id] || o._x == null) return;
          var d = Math.hypot(o._x - x, o._y - y);
          if (d < bestD) { bestD = d; best = o; }
        });
        if (best && bestD <= snap) return best.id === tk.id ? { ok: true } : { ok: false, msg: "That spot is for another army. Try again." };
        return null;
      }
      var m = this.mapData, t = this.mapT;
      if (x < this.lay.map.x || x > this.lay.map.x + this.lay.map.w || y < this.lay.map.y || y > this.lay.map.y + this.lay.map.h) return null;
      var mx = (x - t.ox) / t.k, my = (y - t.oy) / t.k;
      var own = m.byId[tk.id];
      if (inRegion(own, mx, my)) return { ok: true };
      if (Math.hypot(tk._x - x, tk._y - y) <= snap) return { ok: true };
      for (var i = 0; i < m.regions.length; i++) {
        var reg = m.regions[i];
        if (reg.id === tk.id || !reg.n) continue;
        if (inRegion(reg, mx, my)) {
          if (run.placed[reg.id]) return { ok: false, msg: "That's " + self.theName(reg.n) + ". Try again." };
          return { ok: false, msg: "That isn't where " + self.theName(tk.label) + " goes. Try again." };
        }
      }
      return null;
    }
    theName(n) { return /^(United|Irish|Russian|German|Ottoman|British|French|Austro-Hungarian|Royal)\b/.test(n) ? "the " + n : n; }

    tryPlace(c, x, y) {
      var tk = c.tk, res = this.judge(tk, x, y);
      this.unselect();
      if (!res) { this.sendHome(c); return; }
      if (res.ok) this.placeRight(c);
      else this.placeWrong(c, res.msg);
    }
    sendHome(c) {
      this.tweens.add({ targets: c, x: c.home.x, y: c.home.y, duration: 350, ease: "Back.easeOut" });
    }
    placeWrong(c, msg) {
      var self = this;
      this.run.mistakes++;
      SFX.wrong();
      this.setFact(msg, CSS.bad);
      c.flash.fillAlpha = 0.85;
      this.tweens.add({ targets: c.flash, fillAlpha: 0, duration: 450, ease: "Quad.easeIn" });
      var x0 = c.x;
      this.tweens.add({
        targets: c, x: x0 + 8, duration: 45, yoyo: true, repeat: 2,
        onComplete: function () { c.x = x0; self.sendHome(c); }
      });
    }
    placeRight(c) {
      var tk = c.tk, run = this.run, self = this;
      run.placed[tk.id] = true;
      run.placedCount++;
      c.disableInteractive();
      SFX.right();
      this.setFact(tk.fact, CSS.ink);
      this.placedText.setText("Placed " + run.placedCount + " / " + this.level().tokens.length);
      if (this.markers[tk.id]) { this.markers[tk.id].destroy(); }
      this.tweens.add({
        targets: c, x: tk._x, y: tk._y, scale: 0.6, alpha: 0, duration: 180, ease: "Quad.easeOut",
        onComplete: function () {
          c.destroy();
          if (self.mapG && self.mapData) self.drawRegions(self.mapG, self.mapData, self.mapT, self.mapFill);
          var pl = self.pill(tk, false);
          var ring = self.add_(self.add.circle(tk._x, tk._y, 10).setStrokeStyle(4, C.gold, 1).setDepth(6));
          self.tweens.add({ targets: ring, scale: 3.2, alpha: 0, duration: 450, ease: "Quad.easeOut" });
          pl.forEach(function (o) { o.setScale(1.35); });
          self.tweens.add({ targets: pl, scale: 1, duration: 260, ease: "Back.easeOut" });
          if (run.placedCount === self.level().tokens.length) self.endRound(true);
        }
      });
    }

    // ---------------------------------------------------------------- flow
    toMenu() {
      this.mode = "menu";
      this.run = null;
      this.selected = null;
      this.render();
    }
    startLevel(i, skipBrief) {
      this.levelIdx = i;
      var L = LEVELS[i];
      this.run = {
        timeLeft: L.time, placed: {}, placedCount: 0, mistakes: 0, fact: null,
        order: shuffle(L.tokens.map(function (t) { return t.id; }))
      };
      this.selected = null;
      this.mode = skipBrief ? "play" : "brief";
      this.shownSecs = null;
      this.render();
    }
    endRound(cleared) {
      if (this.mode !== "play") return;
      var L = this.level(), run = this.run;
      run.cleared = cleared;
      run.timeLeft = Math.max(0, run.timeLeft);
      var tries = run.placedCount + run.mistakes;
      var stats = {
        placed: run.placedCount, timeLeft: cleared ? Math.ceil(run.timeLeft) : 0,
        acc: tries ? Math.round(100 * run.placedCount / tries) : 0
      };
      run.stats = stats;
      run.newBest = run.placedCount > 0 && better(stats, BEST[L.n]);
      if (run.newBest) BEST[L.n] = stats;
      this.mode = "done";
      this.selected = null;
      if (cleared) SFX.done(); else SFX.wrong();
      this.render();
    }

    update(time, delta) {
      if (this.mode !== "play" || !this.run) return;
      this.run.timeLeft -= Math.min(delta, 250) / 1000;
      this.updateTimer(false);
      if (this.run.timeLeft <= 0) this.endRound(false);
    }

    // ---------------------------------------------------------------- overlays
    card(w, h) {
      var x = (this.W - w) / 2, y = (this.H - h) / 2;
      var shade = this.box(0, 0, this.W, this.H, C.shade, 0.45, null, 40);
      shade.setInteractive(); // blocks the map and tiles underneath
      this.box(x + 5, y + 5, w, h, 0x000000, 0.25, null, 41);
      this.box(x, y, w, h, C.card, 1, C.ink, 42);
      return { x: x, y: y, w: w, h: h };
    }
    legend(x, y, items, depth, size) {
      var self = this;
      items.forEach(function (it) {
        self.box(x, y + 2, size + 4, size + 4, SIDE_FILL[it[0]], 1, null, depth);
        var t = self.T(x + size + 12, y, it[1], size, CSS.ink, { depth: depth });
        x += size + 12 + t.width + 22;
      });
    }

    drawBrief() {
      var L = this.level(), P = this.portrait, self = this;
      var c = this.card(P ? 540 : 620, P ? 470 : 360), D = 43;
      var cx = c.x + c.w / 2, y = c.y + 26;
      this.T(cx, y, "LEVEL " + L.n + "  ·  " + L.date, P ? 18 : 16, CSS.muted, { bold: true, origin: [0.5, 0], depth: D });
      y += P ? 30 : 26;
      this.T(cx, y, L.name, P ? 38 : 34, CSS.ink, { display: true, bold: true, origin: [0.5, 0], depth: D });
      y += P ? 56 : 50;
      var g = this.T(cx, y, L.goal, P ? 21 : 19, CSS.ink, { origin: [0.5, 0], align: "center", wrap: c.w - 60, depth: D });
      y += g.height + 18;
      var t2 = this.T(cx, y, L.tokens.length + (L.panels ? " armies" : " countries") + "  ·  " + L.time + " seconds  ·  drag a tile, or tap it and then tap the map",
        P ? 17 : 15, CSS.muted, { origin: [0.5, 0], align: "center", wrap: c.w - 60, depth: D });
      y += t2.height + 18;
      this.T(c.x + 30, y, "Tile colors:", P ? 17 : 15, CSS.ink, { bold: true, depth: D });
      y += P ? 28 : 24;
      if (P) {
        L.legend.forEach(function (it) { self.legend(c.x + 30, y, [it], D, 17); y += 28; });
      } else {
        this.legend(c.x + 30, y, L.legend, D, 15);
        y += 28;
      }
      var bw = P ? 300 : 260, bh = P ? 58 : 50;
      this.btn(cx - bw / 2, c.y + c.h - bh - 22, bw, bh, "Start the clock", function () {
        self.mode = "play"; self.render();
      }, { fill: C.gold, color: CSS.ink, size: P ? 24 : 21, depth: D });
    }

    drawDone() {
      var L = this.level(), P = this.portrait, run = this.run, st = run.stats, self = this, D = 43;
      var best = BEST[L.n], rowH = P ? 36 : 32, bh = P ? 56 : 48;
      var nRows = 3 + (best && !run.newBest ? 1 : 0);
      var hgt = 24 + (P ? 58 : 52) + (run.newBest ? (P ? 44 : 40) : 6) + nRows * rowH + (run.cleared ? 0 : (P ? 50 : 44)) +
        (P ? 44 : 38) + bh + 22 + bh + 12;
      var c = this.card(P ? 540 : 520, hgt);
      var cx = c.x + c.w / 2, y = c.y + 24;
      this.T(cx, y, run.cleared ? (L.panels ? "Fronts Secured!" : "Map Complete!") : "Time Expired!", P ? 40 : 36,
        run.cleared ? CSS.good : CSS.bad, { display: true, bold: true, origin: [0.5, 0], depth: D });
      y += P ? 58 : 52;
      if (run.newBest) {
        var b = this.T(cx, y, "  New personal best!  ", P ? 19 : 17, CSS.ink, { bold: true, origin: [0.5, 0], depth: D + 1 });
        this.box(cx - b.width / 2, y - 3, b.width, b.height + 6, C.gold, 1, null, D);
        y += b.height + 16;
      } else y += 6;
      var rows = [
        ["Placed", st.placed + " / " + L.tokens.length],
        ["Time left", clock(st.timeLeft)],
        ["Accuracy", st.acc + "%"]
      ];
      if (best && !run.newBest) rows.push(["Your best this visit", best.placed + " / " + L.tokens.length + ", " + clock(best.timeLeft) + " left"]);
      rows.forEach(function (r) {
        self.T(c.x + 50, y, r[0], P ? 22 : 20, CSS.muted, { depth: D });
        self.T(c.x + c.w - 50, y, r[1], P ? 22 : 20, CSS.ink, { bold: true, origin: [1, 0], depth: D });
        y += rowH;
      });
      if (!run.cleared) {
        this.T(cx, y + 2, "Missed tiles are now shown on the map in white.", P ? 17 : 15, CSS.muted,
          { origin: [0.5, 0], align: "center", wrap: c.w - 40, depth: D });
      }
      var gap = 12, bw = (c.w - 40 - gap * 2) / 3, by = c.y + c.h - bh - 20;
      this.btn(c.x + 20, by, c.w - 40, bh, "Learn more: maps, photos & facts", function () { self.openLearn(); },
        { fill: C.allied, size: P ? 20 : 18, depth: D });
      by -= bh + 12;
      var last = this.levelIdx === LEVELS.length - 1;
      this.btn(c.x + 20, by, bw, bh, "Retry level", function () { self.startLevel(self.levelIdx, true); },
        { fill: C.ink, size: P ? 19 : 17, depth: D });
      this.btn(c.x + 20 + bw + gap, by, bw, bh, last ? "Finish" : "Next level", function () {
        if (last) self.finishCampaign(); else self.startLevel(self.levelIdx + 1);
      }, { fill: C.gold, color: CSS.ink, size: P ? 19 : 17, depth: D });
      this.btn(c.x + 20 + (bw + gap) * 2, by, bw, bh, "Menu", function () { self.toMenu(); },
        { fill: 0x4a4038, size: P ? 19 : 17, depth: D });
      // Let the player see the map behind: the card can be hidden by tapping "View map".
      var vm = this.T(cx, by - (P ? 34 : 30), "View the map", P ? 18 : 16, CSS.allied, { bold: true, origin: [0.5, 0], depth: D });
      vm.setInteractive({ useHandCursor: true });
      vm.on("pointerup", function () { self.peekMap(); });
    }
    peekMap() {
      // Hide the card until the next tap so the finished map can be studied.
      var self = this;
      var hidden = this.objs.filter(function (o) { return o.depth >= 40; });
      hidden.forEach(function (o) { o.setVisible(false); });
      var P = this.portrait;
      var tip = this.T(this.W / 2, this.H - (P ? 30 : 24), "Tap anywhere to see your score again", P ? 18 : 16, CSS.light,
        { bold: true, origin: [0.5, 0.5], depth: 60 });
      var bg = this.add_(this.add.rectangle(this.W / 2, tip.y, tip.width + 24, tip.height + 12, C.ink, 0.85).setDepth(59));
      var catcher = this.box(0, 0, this.W, this.H, 0x000000, 0.001, null, 58);
      catcher.setInteractive();
      // Listen from the next tap on, not the one that opened this view.
      this.time.delayedCall(80, function () {
        catcher.once("pointerup", function () {
          hidden.forEach(function (o) { o.setVisible(true); });
          tip.destroy(); bg.destroy(); catcher.destroy();
        });
      });
    }
    // ---------------------------------------------------------------- learn more
    openLearn() {
      var self = this, L = this.level(), info = LEARN[L.n];
      this.mode = "learn";
      this.learnIdx = this.learnIdx && this.learnLevel === L.n ? this.learnIdx : 0;
      this.learnLevel = L.n;
      var missing = info.images.filter(function (im) { return !self.textures.exists("wwi-" + im.src); });
      if (!missing.length) { this.render(); return; }
      missing.forEach(function (im) { self.load.image("wwi-" + im.src, BASE + "img/" + im.src); });
      this.load.once("complete", function () { if (self.mode === "learn") self.render(); });
      this.load.start();
      this.render(); // shows "Loading" until the pictures arrive
    }
    drawLearn() {
      var L = this.level(), info = LEARN[L.n], P = this.portrait, W = this.W, H = this.H, self = this;
      var n = info.images.length, i = Math.max(0, Math.min(n - 1, this.learnIdx || 0)), im = info.images[i];
      var hud = P ? 64 : 58;
      this.box(0, 0, W, hud, C.ink);
      this.fitText(this.T(14, hud / 2, "Learn more  ·  " + L.banner, P ? 22 : 22, CSS.light, { display: true, bold: true, origin: [0, 0.5] }),
        W - (P ? 170 : 200), 14);
      this.btn(W - (P ? 146 : 176), (hud - (P ? 44 : 38)) / 2, P ? 136 : 166, P ? 44 : 38, "Back to results", function () {
        self.mode = "done"; self.render();
      }, { fill: 0x4a4038, size: P ? 17 : 16 });

      // picture
      var box = P ? { x: 14, y: hud + 12, w: W - 28, h: 360 } : { x: 14, y: hud + 12, w: 592, h: 380 };
      this.box(box.x, box.y, box.w, box.h, 0x2e2925);
      var key = "wwi-" + im.src;
      if (this.textures.exists(key)) {
        var img = this.add_(this.add.image(box.x + box.w / 2, box.y + box.h / 2, key));
        var k = Math.min((box.w - 8) / img.width, (box.h - 8) / img.height);
        img.setScale(k);
        img.setInteractive({ useHandCursor: true });
        img.on("pointerup", function () { self.openFull(im); });
      } else {
        this.T(box.x + box.w / 2, box.y + box.h / 2, "Loading picture…", 18, CSS.light, { origin: [0.5, 0.5] });
      }
      var y = box.y + box.h + 8;
      var cap = this.T(box.x, y, im.caption, P ? 17 : 15, CSS.ink, { wrap: box.w });
      this.shrinkToHeight(cap, P ? 64 : 58);
      y += Math.max(cap.height, 20) + 4;
      var cr = this.T(box.x, y, im.credit, P ? 13 : 12, CSS.muted, { style: "italic", wrap: box.w });
      this.shrinkToHeight(cr, 32);
      // picture buttons
      var by = P ? box.y + box.h + 112 : H - 52, bh = P ? 46 : 40;
      var nb = [
        ["‹ Prev", function () { self.learnIdx = (i + n - 1) % n; self.render(); }, 0x4a4038, P ? 96 : 92],
        [(i + 1) + " of " + n, null, null, P ? 70 : 64],
        ["Next ›", function () { self.learnIdx = (i + 1) % n; self.render(); }, 0x4a4038, P ? 96 : 92],
        [im.map ? "Full-size map" : "Full size", function () { self.openFull(im); }, C.gold, P ? 150 : 140],
        ["Source", function () { self.openUrl(im.source); }, 0x4a4038, P ? 100 : 92]
      ];
      var x = box.x;
      nb.forEach(function (b) {
        if (!b[1]) {
          self.T(x + b[3] / 2, by + bh / 2, b[0], P ? 17 : 15, CSS.ink, { bold: true, origin: [0.5, 0.5] });
        } else {
          self.btn(x, by, b[3], bh, b[0], b[1], { fill: b[2], color: b[2] === C.gold ? CSS.ink : CSS.light, size: P ? 17 : 15 });
        }
        x += b[3] + 8;
      });
      // facts
      var fx = P ? 14 : 628, fy = P ? by + bh + 16 : hud + 12, fw = P ? W - 28 : W - 642, fh = H - fy - 12;
      this.box(fx, fy, fw, fh, C.card, 1, C.ink);
      this.T(fx + 14, fy + 12, "Did you know?", P ? 22 : 21, CSS.ink, { display: true, bold: true });
      var size = P ? 17 : 15, list;
      for (;;) {
        var ty = fy + (P ? 46 : 44);
        list = info.facts.map(function (f) {
          var t = self.T(fx + 28, ty, f, size, CSS.ink, { wrap: fw - 42 });
          var dot = self.add_(self.add.circle(fx + 17, ty + size * 0.62, 3, C.central));
          ty += t.height + (P ? 10 : 8);
          return [t, dot];
        });
        if (ty <= fy + fh - 6 || size <= 11) break;
        list.forEach(function (o) { o[0].destroy(); o[1].destroy(); });
        size -= 1;
      }
    }
    openUrl(url) {
      try { window.open(url, "_blank", "noopener"); } catch (e) {}
    }
    openFull(im) {
      // Pictures live next to this file: games/wwi-geography-sprint/img/
      this.openUrl(new URL("img/" + (im.full || im.src), BASE).href);
    }

    finishCampaign() {
      var total = 0, max = 0;
      LEVELS.forEach(function (L) { max += L.tokens.length; if (BEST[L.n]) total += BEST[L.n].placed; });
      GHG.finish(this, { won: total === max, summary: "You placed " + total + " of " + max + " countries and armies on the map" });
    }

    // ---------------------------------------------------------------- menu
    drawMenu() {
      var P = this.portrait, W = this.W, H = this.H, self = this;
      // faint 1914 map behind the title
      var m = prepMap(this.M.europe1914);
      var km = Math.max(W / m.w, H / m.h);
      var t = { k: km, ox: (W - m.w * km) / 2, oy: (H - m.h * km) / 2, w: m.w * km, h: m.h * km };
      var g = this.add_(this.add.graphics());
      this.drawRegions(g, m, t, function (r) { return r.f ? SIDE_LIGHT[r.f] : C.other; });
      g.setAlpha(0.35);
      this.T(W / 2, P ? 46 : 30, "WORLD WAR I  ·  1914–1923", P ? 18 : 16, CSS.muted, { bold: true, origin: [0.5, 0] });
      this.T(W / 2, P ? 76 : 54, "Lines on the Map", P ? 56 : 54, CSS.ink, { display: true, bold: true, origin: [0.5, 0] });
      this.T(W / 2, P ? 146 : 118, "WWI Geography Sprint", P ? 28 : 26, CSS.central, { display: true, bold: true, origin: [0.5, 0] });
      this.T(W / 2, P ? 196 : 160, "Drag each nation or army to its place on the map before time runs out. Pick any level to start.",
        P ? 21 : 19, CSS.ink, { origin: [0.5, 0], align: "center", wrap: P ? 520 : 760 });
      var cards = LEVELS.map(function (L, i) {
        return P ? { x: 40, y: 280 + i * 186, w: 520, h: 170 } : { x: 40 + i * 300, y: 230, w: 280, h: 260 };
      });
      LEVELS.forEach(function (L, i) {
        var r = cards[i];
        var bg = self.box(r.x, r.y, r.w, r.h, C.card, 0.97, C.ink);
        self.box(r.x, r.y, 8, r.h, [C.allied, C.central, C.neutral][i]);
        var x = r.x + 24, y = r.y + 16;
        self.T(x, y, "LEVEL " + L.n + "  ·  " + L.date, P ? 17 : 15, CSS.muted, { bold: true });
        y += P ? 26 : 24;
        self.T(x, y, L.name, P ? 30 : 28, CSS.ink, { display: true, bold: true });
        y += P ? 42 : 40;
        self.T(x, y, L.tokens.length + (L.panels ? " armies" : " countries") + "  ·  " + L.time + " seconds", P ? 18 : 17, CSS.ink);
        y += P ? 30 : 30;
        var best = BEST[L.n];
        self.T(x, y, best ? "Best this visit: " + best.placed + " / " + L.tokens.length + ", " + clock(best.timeLeft) + " left" : "No run yet",
          P ? 17 : 16, best ? CSS.good : CSS.muted, { bold: !!best, wrap: r.w - 40 });
        var bw = P ? 150 : 232, bh = P ? 50 : 44;
        self.btn(P ? r.x + r.w - bw - 20 : r.x + 24, P ? r.y + 20 : r.y + r.h - bh - 18, bw, bh, "Play", function () { self.startLevel(i); },
          { fill: C.gold, color: CSS.ink, size: P ? 22 : 20 });
        bg.setInteractive({ useHandCursor: true });
        bg.on("pointerup", function () { self.startLevel(i); });
      });
      var by = P ? H - 108 : H - 84;
      this.btn(W / 2 - 130, by, 260, P ? 50 : 44, "Back to the journeys", function () { GHG.finish(self, { cancelled: true }); },
        { fill: 0x4a4038, size: P ? 20 : 18 });
      this.T(W / 2, by + (P ? 62 : 54), "Best scores last until you leave this page. Nothing is saved.", P ? 16 : 14, CSS.muted,
        { origin: [0.5, 0], align: "center" });
    }
  }

  GHG.registerScene(SLUG, WWIGeographySprint);
})();
