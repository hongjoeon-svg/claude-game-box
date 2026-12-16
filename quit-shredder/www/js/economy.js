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

  // ---- 퇴사(환생) 영구 업그레이드
  function P(id) { return C.prestige.perks[id]; }
  function perk(st, id) { return (st.meta && st.meta.perks && st.meta.perks[id]) || 0; }
  function perkMax(id) { var m = P(id).maxLevel; return m == null ? Infinity : m; }
  function perkCost(id, level) { return level >= perkMax(id) ? Infinity : Math.ceil(P(id).baseCost * Math.pow(P(id).growth, level)); }
  function prestigePoints(st) {
    if (!(st.bossKills > 0)) return 0;
    return Math.max(1, Math.floor(Math.pow(st.totalEarned / C.prestige.divisor, C.prestige.exponent)));
  }
  function startCoins(meta) {
    var L = (meta && meta.perks && meta.perks.severance) || 0;
    return L > 0 ? P('severance').base * Math.pow(P('severance').mult, L - 1) : 0;
  }
  function startMouth(meta) { return (meta && meta.perks && meta.perks.headhunt) || 0; }

  // 칼날: 초당 파쇄량
  function dps(st) {
    var b = U('blade'), L = lv(st, 'blade');
    var m = Math.pow(b.milestoneMult, Math.floor(L / b.milestoneEvery));
    return b.baseDps * Math.pow(b.dpsGrowth, L) * m * (1 + P('sharpen').per * perk(st, 'sharpen')) * (boostActive(st) ? C.ads.boostMult : 1);
  }

  // 코인 배수: 퇴사 보너스(연봉 협상) × 결제(광고 제거 패키지 2배)
  function coinMult(st) {
    return (1 + P('salary').per * perk(st, 'salary')) * (st.iap && st.iap.removeAds ? C.iap.removeAds.coinMult : 1);
  }

  function boostActive(st) { return !!(st.boost && st.boost.speedUntil > Date.now()); }

  function offlineEff(st) { return Math.min(1, C.offline.efficiency + P('nightowl').per * perk(st, 'nightowl')); }

  // 자동 투입기: 초당 투입 개수
  function feederRate(st) {
    var f = U('feeder'), L = feederLevel(st);
    var lines = 1 + ((st.iap && st.iap.feederPlus) || 0);   // 결제: 투입기 한 줄 추가
    return f.ratePerLevel * L * Math.pow(f.milestoneMult || 1, Math.floor(L / (f.milestoneEvery || 1e9))) * (1 + P('knowhow').per * perk(st, 'knowhow')) * lines;
  }
  // 투입기 레벨 (결제로 추가 라인을 샀으면 최소 1레벨로 바로 돌아가게)
  function feederLevel(st) { return Math.max(lv(st, 'feeder'), st.iap && st.iap.feederPlus ? 1 : 0); }

  // 지금 해금된 최고 티어 (입구 크기 레벨 + 1)
  function unlockedTier(st) { return 1 + lv(st, 'mouth'); }

  // 입구 폭 (그림용)
  function mouthWidth(st) { var w = U('mouth').widths; return w[Math.min(w.length - 1, lv(st, 'mouth'))]; }

  // 콤보
  function comboMax(st) { return C.combo.baseMaxStacks + U('combo').stacksPerLevel * lv(st, 'combo'); }
  function comboWindow(st) { return C.combo.window + U('combo').windowPerLevel * lv(st, 'combo'); }
  function comboMult(st, stacks) { return 1 + C.combo.perStack * Math.min(stacks, comboMax(st)); }

  // 선반/투입기에 나오는 물건 확률표 [{def, p}]
  function spawnTable(st) {
    var top = unlockedTier(st);
    var list = C.items.filter(function (d) { return d.tier <= top && !d.boss; });
    var tot = 0;
    var rows = list.map(function (d) {
      var w = d.weight * Math.pow(C.spawn.tierWeightDecay || 0.35, top - d.tier);
      tot += w;
      return { def: d, w: w };
    });
    rows.forEach(function (r) { r.p = r.w / tot; });
    return rows;
  }

  function avgItem(st) {
    var hp = 0, value = 0;
    spawnTable(st).forEach(function (r) { hp += r.p * r.def.hp; value += r.p * r.def.value; });
    return { hp: hp, value: value };
  }

  // 자동 투입기만으로 버는 초당 코인 (칼날이 못 따라가면 칼날 속도가 한계)
  function idleRate(st) {
    var f = feederRate(st);
    if (f <= 0) return 0;
    var a = avgItem(st);
    var perSec = Math.min(f, dps(st) / a.hp);
    return perSec * a.value * coinMult(st);
  }

  function offlineCapSec(st) {
    var o = U('overtime');
    return (o.baseHours + o.hoursPerLevel * lv(st, 'overtime')) * 3600;
  }

  // 오프라인 수익 계산
  function offline(st, elapsedSec) {
    var cap = offlineCapSec(st);
    var used = Math.min(Math.max(0, elapsedSec), cap);
    return { sec: used, capped: elapsedSec > cap, cap: cap, coins: idleRate(st) * offlineEff(st) * used };
  }

  return {
    cost: cost, bulkCost: bulkCost, affordable: affordable, maxLevel: maxLevel, lv: lv,
    dps: dps, coinMult: coinMult, feederRate: feederRate, unlockedTier: unlockedTier,
    spawnTable: spawnTable, avgItem: avgItem, idleRate: idleRate, offlineCapSec: offlineCapSec, offline: offline,
    mouthWidth: mouthWidth, comboMax: comboMax, comboWindow: comboWindow, comboMult: comboMult,
    perk: perk, perkMax: perkMax, perkCost: perkCost, prestigePoints: prestigePoints, startCoins: startCoins, startMouth: startMouth,
    offlineEff: offlineEff, boostActive: boostActive, feederLevel: feederLevel,
  };
})();

if (typeof module !== 'undefined') module.exports = Econ;
