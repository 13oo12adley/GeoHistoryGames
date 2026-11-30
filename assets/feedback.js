/*
  Thumbs up / thumbs down for every game. Shared by every page that runs a game, so no game
  writes its own feedback code.

  - The era hub (assets/hub.js) shows it under the stage for whichever game is playing.
  - A standalone games/<slug>/play.html loads this file and calls GHG.feedback.show(entry).
  - Games hosted in their own repo (Castle Siege) get it from the hub like any other game.

  Privacy: a vote sends only the game's slug and "up" or "down". No names, no cookies, nothing
  stored in the browser. A player can vote once per game each time the page loads.

  Where votes go: GoatCounter (https://www.goatcounter.com), a privacy-first counter with no
  cookies. Set GOATCOUNTER_CODE to the site code (the "xyz" in xyz.goatcounter.com). Votes show in
  its dashboard as events named feedback/<slug>/up and feedback/<slug>/down.
  While the code is empty the buttons still work for the player, but nothing is sent.
*/
(function () {
  var GHG = window.GHG = window.GHG || {};
  var GOATCOUNTER_CODE = "geohistorygames";

  var voted = {};      // slug -> "up" | "down", for this page load only
  var bar = null, current = null;

  function send(game, vote) {
    if (!/^[a-z0-9-]+$/i.test(GOATCOUNTER_CODE)) {
      if (window.console) console.info("[feedback] " + game.slug + " " + vote + " (not sent: no GoatCounter code set)");
      return;
    }
    // GoatCounter's own count endpoint, called the way its count.js does. e=true marks it as an event.
    var url = "https://" + GOATCOUNTER_CODE + ".goatcounter.com/count" +
      "?p=" + encodeURIComponent("feedback/" + game.slug + "/" + vote) +
      "&t=" + encodeURIComponent(game.title + ": " + (vote === "up" ? "thumbs up" : "thumbs down")) +
      "&e=true&rnd=" + Math.random().toString(36).slice(2);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(url)) return;
    } catch (e) {}
    new Image().src = url;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function build() {
    bar = el("section", "feedback");
    bar.setAttribute("aria-label", "Rate this game");
    bar.hidden = true;
    var q = el("p", "feedback-q");
    var btns = el("div", "feedback-btns");
    [["up", "👍", "I liked it"], ["down", "👎", "Not for me"]].forEach(function (b) {
      var btn = el("button", "feedback-btn");
      btn.type = "button";
      btn.dataset.vote = b[0];
      btn.setAttribute("aria-pressed", "false");
      var icon = el("span", "feedback-icon", b[1]);
      icon.setAttribute("aria-hidden", "true");
      btn.appendChild(icon);
      btn.appendChild(document.createTextNode(b[2]));
      btn.addEventListener("click", function () { vote(b[0]); });
      btns.appendChild(btn);
    });
    var thanks = el("p", "feedback-thanks");
    thanks.setAttribute("role", "status");
    bar.appendChild(q); bar.appendChild(btns); bar.appendChild(thanks);

    var stage = document.getElementById("game");
    var host = stage && stage.parentNode;
    if (host) host.appendChild(bar); else document.body.appendChild(bar);
  }

  function render() {
    if (!bar || !current) return;
    var v = voted[current.slug];
    bar.querySelector(".feedback-q").textContent = "Did you like " + current.title + "?";
    Array.prototype.forEach.call(bar.querySelectorAll(".feedback-btn"), function (b) {
      b.disabled = !!v;
      b.setAttribute("aria-pressed", String(b.dataset.vote === v));
    });
    bar.querySelector(".feedback-thanks").textContent = v
      ? "Thanks! Your vote helps us decide which journeys to build next."
      : "";
    bar.classList.toggle("is-done", !!v);
  }

  function vote(v) {
    if (!current || voted[current.slug]) return;
    voted[current.slug] = v;
    send(current, v);
    render();
  }

  GHG.feedback = {
    // Show the bar for this game (a games.js entry). Call again to switch games.
    show: function (game) {
      if (!game) return;
      if (!bar) build();
      current = game;
      bar.hidden = false;
      bar.classList.remove("is-asking");
      render();
    },
    // After a run ends, draw the player's eye to the bar.
    ask: function () {
      if (bar && current && !voted[current.slug]) bar.classList.add("is-asking");
    }
  };
})();
