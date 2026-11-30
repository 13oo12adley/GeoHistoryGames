// Balance test for Red & Blue Stamps (games/home-front-rationing): plays many months with simple shoppers.
// Run: node tools/red-blue-stamps/sim.js
var R = require("../../games/home-front-rationing/scene.js");
var N = 5000;

// Random shopper: grabs random things it can afford until it has 8.
function randomShopper(s, rng) {
  for (var tries = 0; tries < 60 && R.basketTotals(s).items < 8; tries++) {
    R.add(s, R.ITEMS[Math.floor(rng() * R.ITEMS.length)].id);
  }
}

// Planner: a careful kid. Ticks off Mom's note with the cheapest swaps (margarine, eggs, beans),
// then adds dinners: pot roast, hamburger, the two-food suppers, then chicken.
function planner(s) {
  var needs = { breakfast: ["eggs", "bacon"], spread: ["marg", "butter"], biscuits: ["marg", "butter"],
    veg: ["fresh", "beans", "tomatoes"], baby: ["baby"], sunday: ["roast", "chicken"], dessert: ["peaches"],
    meatless: [["cheese", "potatoes"], ["soup", "bread"]] };
  R.weekStatus(s).needs.forEach(function (n) {
    if (R.weekStatus(s).needs.filter(function (m) { return m.id === n.id; })[0].met) return;
    needs[n.id].some(function (opt) {
      var list = [].concat(opt), ok = list.every(function (id) { return R.add(s, id); });
      if (!ok) list.forEach(function (id) { R.remove(s, id); });
      return ok;
    });
  });
  var dinnerPlan = [["roast"], ["burger"], ["cheese", "potatoes"], ["soup", "bread"], ["burger"], ["cheese", "potatoes"], ["chicken"], ["soup", "bread"], ["chicken"]];
  dinnerPlan.forEach(function (opt) {
    if (R.dinners(s.basket).total >= R.RULES.dinners) return;
    var ok = opt.every(function (id) { return R.add(s, id); });
    if (!ok) opt.forEach(function (id) { R.remove(s, id); });
  });
}

function run(name, shopper) {
  var sum = 0, ranks = [0, 0, 0, 0], max = 0, weekSum = [0, 0, 0, 0], war = 0, blueLeft = 0;
  var n = N;
  for (var i = 0; i < n; i++) {
    var s = R.newGame(Math.random);
    do {
      shopper(s, Math.random);
      var res = R.checkout(s);
      weekSum[res.week] += res.status.score;
    } while (R.nextWeek(s));
    var f = R.finalScore(s);
    sum += f.total; ranks[f.rank.level]++; max = Math.max(max, f.total); war += f.warStamps; blueLeft += R.poolTotal(s.blue);
  }
  console.log(name + ": avg " + (sum / n).toFixed(1) + " / 36, best " + max +
    ", weeks " + weekSum.map(function (w) { return (w / n).toFixed(1); }).join(" ") +
    ", ranks junior/pro/master " + ranks.slice(1).map(function (r) { return Math.round(100 * r / n) + "%"; }).join(" ") +
    ", war stamps " + (war / n).toFixed(1) + ", blue left " + (blueLeft / n).toFixed(0));
}
run("random shopper", randomShopper);
run("planner", planner);
