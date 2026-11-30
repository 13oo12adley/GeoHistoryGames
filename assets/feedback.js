/*
  Thumbs up / thumbs down for every game. Shared by every page that runs a game, so no game
  writes its own feedback code.

  - The era hub (assets/hub.js) shows it under the stage for whichever game is playing.
  - A standalone games/<slug>/play.html loads this file and calls GHG.feedback.show(entry).
  - Games hosted in their own repo (Castle Siege) get it from the hub like any other game.

  Privacy: a vote sends only the game's slug and "up" or "down". No names, no cookies, nothing
  stored in the browser. A player can vote once per game each time the page loads.

  Where votes go: a Google Form that Brad owns, so votes land in his Google Sheet. The form has
  two short-answer questions, "Game" and "Vote". Paste the form's pre-filled link below, made with
  Game = GAME and Vote = VOTE (in the form: three-dot menu > Get pre-filled link, type GAME and
  VOTE, Get link, Copy link). The form must not require sign-in or collect email addresses.
  While the link is empty the buttons still work for the player, but nothing is sent.
*/
(function () {
  var GHG = window.GHG = window.GHG || {};
  var GOOGLE_FORM_PREFILLED_LINK = "";

  var voted = {};      // slug -> "up" | "down", for this page load only
  var bar = null, current = null;

  // Turn the pre-filled link into the form's submit address and the two field names.
  function formTarget() {
    var m = /^(https:\/\/docs\.google\.com\/forms\/d\/e\/[\w-]+)\/viewform\?(.*)$/.exec(GOOGLE_FORM_PREFILLED_LINK.trim());
    if (!m) return null;
    var t = { action: m[1] + "/formResponse" };
    m[2].split("&").forEach(function (kv) {
      var i = kv.indexOf("="), k = kv.slice(0, i), v = decodeURIComponent(kv.slice(i + 1));
      if (/^entry\.\d+$/.test(k) && v === "GAME") t.game = k;
      if (/^entry\.\d+$/.test(k) && v === "VOTE") t.vote = k;
    });
    return t.game && t.vote ? t : null;
  }

  function send(game, vote) {
    var t = formTarget();
    if (!t) {
      if (window.console) console.info("[feedback] " + game.slug + " " + vote + " (not sent: no Google Form link set)");
      return;
    }
    var body = new URLSearchParams();
    body.append(t.game, game.slug);
    body.append(t.vote, vote);
    // Google Forms doesn't allow reading the reply from another site, so this is fire and forget.
    try {
      fetch(t.action, { method: "POST", mode: "no-cors", body: body, keepalive: true }).catch(function () {});
    } catch (e) {}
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
