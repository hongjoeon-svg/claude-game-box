#!/usr/bin/env node
/* =========================================================================
 * 밸런스 시뮬레이터 — www/js/config.js 와 economy.js 를 그대로 읽어서 계산
 *
 *   node tools/simulate.js              처음 30분, 1분 간격 표
 *   node tools/simulate.js 120 5        처음 120분, 5분 간격
 *   node tools/simulate.js 30 1 --write 결과를 tools/simulation.md 로도 저장
 *
 * 가상의 플레이어:
 *  - 선반에 물건이 떨어지면 바로바로 탭해서 넣음 (초당 최대 tapRate 개)
 *  - 콤보는 손으로 계속 넣는 동안 최대치 유지한다고 가정
 *  - 업그레이드는 "모을 때까지 걸리는 시간 + 본전 뽑는 시간"이 가장 짧은 것부터 삼
 *  - 파쇄기는 한 번에 하나씩 갈기 때문에, 칼날이 느리면 칼날 속도가 수익의 상한
 * ========================================================================= */
var path = require('path');
var fs = require('fs');
var CONFIG = require(path.join(__dirname, '../www/js/config.js'));
global.CONFIG = CONFIG;
var Econ = require(path.join(__dirname, '../www/js/economy.js'));
var Fmt = require(path.join(__dirname, '../www/js/format.js'));

var args = process.argv.slice(2).filter(function (a) { return a[0] !== '-'; });
var MINUTES = +(args[0] || 30);
var EVERY = +(args[1] || 1);
var IDLE = false;
var TAP_RATE = 2.0;          // 초당 최대 탭 수
var DT = 0.25;

function fresh() {
  var st = { coins: 0, totalEarned: 0, shredded: 0, up: {} };
  Object.keys(CONFIG.upgrades).forEach(function (id) { st.up[id] = 0; });
  if (Econ.freshExtra) Econ.freshExtra(st);
  return st;
}
function clone(st) { return JSON.parse(JSON.stringify(st)); }

// 지금 상태의 초당 수익 (정상 상태 근사)
function income(st) {
  var a = Econ.avgItem(st);
  var cap = Econ.dps(st) / a.hp;                         // 칼날이 초당 갈 수 있는 개수
  var manual = IDLE ? 0 : Math.min(1 / CONFIG.spawn.interval, TAP_RATE, cap);
  var auto = Math.max(0, Math.min(Econ.feederRate(st), cap - manual));
  var combo = (!IDLE && Econ.comboMult) ? Econ.comboMult(st, Infinity) : 1;
  return (manual * combo + auto) * a.value * Econ.coinMult(st);
}

var SKIP = { overtime: 1 }; // 온라인 수익에 영향 없는 업그레이드는 따로 처리

var BOSS = CONFIG.items.filter(function (d) { return d.boss; })[0];
function bossTierCost(st) {
  // 다음 입구 레벨이 보스 티어를 여는 거면 '목표 구매'
  if (!BOSS || !CONFIG.upgrades.mouth) return null;
  var L = Econ.lv(st, 'mouth');
  if (L >= Econ.maxLevel('mouth') || 1 + L + 1 !== BOSS.tier) return null;
  return Econ.cost('mouth', L);
}

function bestBuy(st, inc) {
  var goal = bossTierCost(st);
  if (goal != null && goal <= inc * 600) return { ids: ['mouth'], cost: goal, score: 0 }; // 10분 안에 모이면 저축
  var best = null, cands = [];
  // 단품 + '칼날+투입기 세트' (둘 중 하나만으론 안 늘 때가 많아서)
  var packs = Object.keys(CONFIG.upgrades).filter(function (id) { return !SKIP[id] && !CONFIG.upgrades[id].hidden; })
    .map(function (id) { return [id]; });
  if (CONFIG.upgrades.feeder) packs.push(['blade', 'feeder']);
  packs.forEach(function (ids) {
    var nx = clone(st), c = 0;
    for (var i = 0; i < ids.length; i++) {
      var L = Econ.lv(st, ids[i]);
      if (L >= Econ.maxLevel(ids[i])) return;
      c += Econ.cost(ids[i], L); nx.up[ids[i]] = L + 1;
    }
    var gain = income(nx) - inc;
    if (gain <= 0) return;
    var wait = Math.max(0, c - st.coins) / Math.max(inc, 1e-9);
    var score = wait + c / gain;
    var cand = { ids: ids, cost: c, score: score, wait: wait, payback: c / gain };
    cands.push(cand);
    if (!best || score < best.score) best = cand;
  });
  // 제일 좋은 게 아직 비싸면, 그걸 모으는 동안 본전 뽑을 수 있는 싼 업그레이드는 먼저 산다
  if (best && best.wait > 0) {
    var quick = cands.filter(function (x) { return x.cost <= st.coins && x.payback < best.wait * 0.5; })
      .sort(function (a, b) { return a.payback - b.payback; })[0];
    if (quick) return quick;
  }
  return best;
}

function run() {
  var st = fresh();
  var rows = [];
  var events = [];
  var lastTier = Econ.unlockedTier(st);
  var t = 0, nextRow = 0;
  var bossHp = 0, bossCd = 0, bossCount = 0;
  var steps = Math.round(MINUTES * 60 / DT);
  for (var i = 0; i <= steps; i++) {
    t = i * DT;
    var inc = income(st);
    if (t >= nextRow - 1e-9) {
      rows.push({ t: t, coins: st.coins, total: st.totalEarned, inc: inc, idle: Econ.idleRate(st), up: clone(st.up), tier: Econ.unlockedTier(st) });
      nextRow += EVERY * 60;
    }
    st.coins += inc * DT; st.totalEarned += inc * DT;
    // 본사 빌딩: 선반에 오면 손으로 넣어서 갈기 (그동안 칼날은 빌딩에 묶임 → 간단히 수익 절반 손해로 근사)
    if (BOSS && Econ.unlockedTier(st) >= BOSS.tier && !IDLE) {
      if (bossHp <= 0) { bossCd -= DT; if (bossCd <= 0) bossHp = BOSS.hp; }
      else {
        bossHp -= Econ.dps(st) * 0.5 * DT;
        st.coins -= inc * 0.5 * DT; st.totalEarned -= inc * 0.5 * DT;
        if (bossHp <= 0) {
          var rew = BOSS.value * Econ.coinMult(st) * (Econ.comboMult ? Econ.comboMult(st, Infinity) : 1);
          st.coins += rew; st.totalEarned += rew; bossCount++;
          events.push({ t: t, msg: '본사 빌딩 파쇄 #' + bossCount + ' (+' + Fmt.num(rew) + ')' + (Econ.prestigePoints ? ' → 지금 퇴사하면 자유 포인트 ' + Econ.prestigePoints(st) : '') });
          bossCd = CONFIG.boss.respawnSec;
        }
      }
    }
    // 살 수 있는 만큼 산다
    for (var guard = 0; guard < 50; guard++) {
      var b = bestBuy(st, income(st));
      if (!b || b.cost > st.coins) break;
      st.coins -= b.cost; b.ids.forEach(function (id) { st.up[id]++; });
      var tier = Econ.unlockedTier(st);
      if (tier !== lastTier) { events.push({ t: t, msg: '티어 ' + tier + ' 해금' }); lastTier = tier; }
    }
    // 퇴근 보너스는 가진 돈의 10% 이하일 때 삼
    if (CONFIG.upgrades.overtime) {
      var Lo = Econ.lv(st, 'overtime');
      if (Lo < Econ.maxLevel('overtime') && Econ.cost('overtime', Lo) < st.coins * 0.1) { st.coins -= Econ.cost('overtime', Lo); st.up.overtime++; }
    }
  }
  return { rows: rows, events: events };
}

if (require.main !== module) { module.exports = { run: run, income: income, CONFIG: CONFIG, Econ: Econ }; return; }

function mmss(sec) { var m = Math.floor(sec / 60), s = Math.round(sec % 60); return m + ':' + (s < 10 ? '0' : '') + s; }

var res = run();
var ids = Object.keys(CONFIG.upgrades).filter(function (id) { return !CONFIG.upgrades[id].hidden; });
var names = { blade: '칼날', feeder: '투입기', overtime: '퇴근', mouth: '입구', combo: '콤보' };
var head = ['시간', '보유 코인', '누적 코인', '초당 수익', '방치 시 초당'].concat(ids.map(function (id) { return names[id] || id; })).concat(['티어']);
var lines = [];
lines.push('| ' + head.join(' | ') + ' |');
lines.push('|' + head.map(function () { return ' --- '; }).join('|') + '|');
res.rows.forEach(function (r) {
  lines.push('| ' + [mmss(r.t), Fmt.num(r.coins), Fmt.num(r.total), Fmt.num(r.inc), Fmt.num(r.idle * CONFIG.offline.efficiency)]
    .concat(ids.map(function (id) { return 'Lv.' + (r.up[id] || 0); })).concat([r.tier]).join(' | ') + ' |');
});
var title = '처음 ' + MINUTES + '분 시뮬레이션' + (IDLE ? ' (방치만)' : ' (계속 탭하는 플레이어)');
var out = '### ' + title + '\n\n' + lines.join('\n') + '\n';
if (res.events.length) out += '\n' + res.events.map(function (e) { return '- ' + mmss(e.t) + ' ' + e.msg; }).join('\n') + '\n';
out += '\n※ "방치 시 초당" = 앱을 꺼뒀을 때 오프라인 수익 속도 (효율 ' + Math.round(CONFIG.offline.efficiency * 100) + '%)\n';
console.log(out);
if (process.argv.indexOf('--write') >= 0) {
  fs.writeFileSync(path.join(__dirname, 'simulation.md'), '# 밸런스 시뮬레이션 결과\n\n`node tools/simulate.js` 로 다시 뽑을 수 있어요. (config.js 수치를 그대로 읽음)\n\n' + out);
}
