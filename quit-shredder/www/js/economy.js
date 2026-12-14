/* =========================================================================
 * 경제 계산 (순수 함수) — 가격, 파쇄량, 배수
 * 게임과 tools/simulate.js 가 같은 공식을 쓰도록 여기 한곳에 모음
 * ========================================================================= */
var Econ = (function () {
  var C = typeof CONFIG !== 'undefined' ? CONFIG : require('./config.js');

  function U(id) { return C.upgrades[id]; }

  function maxLevel(id) {
    var u = U(id);
    if (u.costs) return u.costs.length;
    return u.maxLevel == null ? Infinity : u.maxLevel;
  }

  function cost(id, level) {
    var u = U(id);
    if (level >= maxLevel(id)) return Infinity;
    if (u.costs) return u.costs[level];
    return Math.ceil(u.baseCost * Math.pow(u.growth, level));
  }

  // level 에서 n 레벨 올릴 때 총 가격
  function bulkCost(id, level, n) {
    var t = 0;
    for (var i = 0; i < n; i++) t += cost(id, level + i);
    return t;
  }

  // 가진 돈(coins)으로 최대 몇 레벨 살 수 있나 (limit 개까지)
  function affordable(id, level, coins, limit) {
    var n = 0, t = 0;
    limit = limit || 1000;
    while (n < limit) {
      var c = cost(id, level + n);
      if (t + c > coins) break;
      t += c; n++;
    }
    return { n: n, cost: t };
  }

  function lv(st, id) { return (st.up && st.up[id]) || 0; }

  // 칼날: 초당 파쇄량
  function dps(st) {
    var b = U('blade'), L = lv(st, 'blade');
    var m = Math.pow(b.milestoneMult, Math.floor(L / b.milestoneEvery));
    return b.baseDps * Math.pow(b.dpsGrowth, L) * m;
  }

  // 코인 배수 (나중 단계에서 환생·결제 배수가 붙음)
  function coinMult(st) { return 1; }

  return {
    cost: cost, bulkCost: bulkCost, affordable: affordable, maxLevel: maxLevel, lv: lv,
    dps: dps, coinMult: coinMult,
  };
})();

if (typeof module !== 'undefined') module.exports = Econ;
