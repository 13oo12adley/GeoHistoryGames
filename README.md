# Geo History Games

Live at https://geohistorygames.com/

Player votes (thumbs up / down on every game): https://geohistorygames.goatcounter.com

Static landing page for the Geo History Games collection. Plain HTML, CSS and JavaScript, no build step, ready for GitHub Pages.

## How it fits together

One shared stack. The landing page filters games by era and region. Each era has a hub page that launches its games as self-contained Phaser scenes in one shared canvas: start, play, finish, then back to the hub. No accounts, no saves, no streaks.

```
index.html                      Landing page: era timeline + region filters + game cards
eras/<era>/index.html           Era hub: list of journeys + the Phaser stage + Dig deeper
games/<slug>/scene.js           One self-contained Phaser scene per game
games/<slug>/index.html         Old link, redirects to the game in its era hub
assets/games.js                 The catalog. Every game, era and region lives here.
assets/sources.js               Primary sources and histories behind each game (shown under Dig deeper)
assets/scene-kit.js             Shared helpers and the scene contract (read this before writing a game)
assets/hub.js                   Hub page logic: loads a game's scene.js and runs it
assets/feedback.js              Thumbs up / down shown under every game (see Player feedback)
assets/home.js                  Landing page filters and cards
assets/site.css                 All styles (light and dark)
assets/vendor/phaser-3.80.1.min.js  Phaser, served with the site
assets/*-template.*             Templates the hub, redirect and scene files were generated from
tools/wwi-maps/build_maps.py    Rebuilds the WWI game's maps (games/wwi-geography-sprint/map-data.js) from Natural Earth
tools/portolan-maps/build_maps.py  Rebuilds Padrão & Portolan's coastlines (games/exploration-cartography/map-data.js) from Natural Earth
tools/portolan-maps/sim.js      Balance test for Padrão & Portolan: plays many games with simple bots (node tools/portolan-maps/sim.js)
tools/red-blue-stamps/sim.js    Balance test for Red & Blue Stamps: plays many months with a random shopper and a careful planner
tools/golden-spike/sim.js       Balance test for Golden Spike (railroad-building): win rate of each three-turn plan
.nojekyll                       Tells GitHub Pages to serve files as-is
404.html                        Page shown for a bad link
robots.txt, sitemap.xml         For search engines (add each new era page and game play.html to sitemap.xml)
assets/og-image.png             Preview image when a link is shared (Facebook, iMessage, etc.)
```

## Writing a game

In `games/<slug>/scene.js`:

```js
GHG.registerScene("<slug>", class extends Phaser.Scene {
  create(data) {                 // data.game is this game's entry in games.js
    // ... play ...
    GHG.finish(this, { won: true, summary: "You held out 40 days" });
  }
});
```

The canvas is 960 x 600 and scales to fit. A scene that needs a different shape (for example a tall layout on phones held upright) calls `GHG.setStageSize(this, w, h)`; the hub goes back to 960 x 600 when the scene ends. Mediterranean Trading, Medieval Guild, Stones & Charters, Convoy Escort and Fast Mail West do this, and each also has a standalone page (`games/<slug>/play.html`) that runs the scene without the hub. `GHG.color("era-medieval")`, `GHG.button(...)` and the font constants in `scene-kit.js` keep games looking like the site. A game hosted in its own repo sets `sceneUrl` in `games.js` to its published `scene.js`, and the hub loads that instead (Castle Defense does this). A game can load its own images or sounds from `games/<slug>/` (paths relative to the hub page are `../../games/<slug>/...`).

### Keep it fast on phones

Most players are on phones, so a game should reach its first screen without waiting for every picture. Load only the picture(s) the first screen shows in `preload()`, and load the rest at the end of `create()` with `GHG.loadInBackground(scene, [[textureKey, url], ...], onLoad)`. When a screen is drawn before its picture has arrived, draw it without the picture and redraw it in `onLoad` (Atlantic Convoy, Tablets of Mari, Cisterns & Incense, Golden Spike and Red & Blue Stamps do this). Photos shown inside the game rarely need to be more than 800 pixels on the long side; save them as JPEG at about quality 75.

## Player feedback (every game gets it)

Every game has a thumbs up / thumbs down bar under the stage: "Did you like <title>?". It is part of the shared stack, so **a game never writes its own feedback code**, and a new game gets it automatically:

- In an era hub, `hub.js` shows the bar for whichever game is launched, and highlights it when the run finishes. Games hosted in their own repo (Castle Siege) get it the same way.
- A standalone `games/<slug>/play.html` must load `../../assets/feedback.js` after `scene-kit.js` and call `GHG.feedback.show(entry)` after adding the scene. Copy an existing `play.html` and this is already there.

A vote sends only the game's slug and "up" or "down" to GoatCounter, a privacy-first counter (no names, no cookies, nothing stored in the browser). Set `GOATCOUNTER_CODE` at the top of `assets/feedback.js` to the site code (the `xyz` in `xyz.goatcounter.com`). Votes show in the GoatCounter dashboard (https://geohistorygames.goatcounter.com) as events named `feedback/<slug>/up` and `feedback/<slug>/down`. With the code empty, the buttons work but nothing is sent.

## Publish on GitHub Pages

1. Create a repository and push these files to the `main` branch.
2. In the repository, go to Settings > Pages, choose "Deploy from a branch", pick `main` and `/ (root)`.
3. The site appears at `https://<your-username>.github.io/<repo-name>/` after a minute or two.

All links are relative, so it works under any repository name.

## Add a game

1. Add an entry to `games` in `assets/games.js` (slug, title, era, start/end years, place, regions, ages, hook, manage). `ages: { min, max }` drives the landing-page age filter; leave out `max` when older kids and adults will enjoy it too.
2. Copy any folder in `games/` to `games/<new-slug>/` and change the slug in both files.
3. Don't add feedback buttons inside the game: the thumbs up / down bar comes with the hub (and with `play.html`, see Player feedback).

When a game is playable, set `ready: true` on it. Games without it are hidden everywhere on the site (landing page, era hubs, counts and filters) but stay in `GHG.allGames`, so their plans, books and sources are kept until the game is written.


## Add books (Dig deeper)

Each game has a `books` list. Add entries like:

```js
books: [
  { title: "Book title", author: "Author name", url: "https://your-affiliate-link", note: "Ages 8-12" }
]
```

Until a game has books, its page shows three "coming soon" slots.

Free sources a game draws on (podcasts, videos, sites) go in `references` and show under "Listen & watch":

```js
references: [{ kind: "Podcast", title: "Episode title", by: "Host", url: "https://..." }]
```

## Sources behind each game

`assets/sources.js` lists the primary sources and histories each game draws on, keyed by slug. The hub shows them under Dig deeper as "Sources behind this game". Each entry is `{ kind: "primary" | "history", cite, url, note }`; `url` and `note` are optional. These are free texts and library links, not affiliate links, and a title already in the game's `books` is not repeated there.

Games that aren't built yet (Homestead Farming, D-Day Planning) already have their sources in this file. Start a new game's research there.

## Sharing a filtered view

Filters are kept in the address, so `?era=frontier` or `?region=europe` (or both) opens the landing page already filtered. `eras/<era>/?game=<slug>` opens a hub straight into a game.
