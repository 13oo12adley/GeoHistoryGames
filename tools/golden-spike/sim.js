// Balance test for Golden Spike (games/railroad-building): plays many games with simple plans.
// Run: node tools/golden-spike/sim.js
var R = require("../../games/railroad-building/scene.js");
var plans = {
  "steady x3": ["steady", "steady", "steady"],
  "push x3": ["push", "push", "push"],
  "solve, push, push": ["solve", "push", "push"],
  "steady, solve, push": ["steady", "solve", "push"],
  "push, solve, push": ["push", "solve", "push"],
  "solve x3": ["solve", "solve", "solve"],
  "push, steady, push": ["push", "steady", "push"],
  "random": null
};
var N = 20000;
["cp", "up"].forEach(function (road) {
  console.log("== " + R.ROADS[road].name);
  Object.keys(plans).forEach(function (name) {
    var win = 0, tie = 0, sum = 0, arrive = 0;
    for (var i = 0; i < N; i++) {
      var s = R.newGame(road);
      for (var t = 0; t < 3; t++) {
        var c = plans[name] ? plans[name][t] : ["push", "steady", "solve"][Math.floor(Math.random() * 3)];
        R.playTurn(s, c, Math.random);
      }
      var o = R.outcome(s);
      if (o.won) win++; if (o.tie) tie++;
      sum += o.you; if (o.you >= 1) arrive++;
    }
    console.log("  " + (name + "                    ").slice(0, 22) + " win " + (100 * win / N).toFixed(0) + "%  tie " +
      (100 * tie / N).toFixed(0) + "%  avg share " + (100 * sum / N).toFixed(0) + "%  reached 100% " + (100 * arrive / N).toFixed(0) + "%");
  });
});
