/* =========================================================================
 * DOM UI: 상단 코인, 하단 버튼, 업그레이드 시트, 설정, 모달, 토스트
 * 아이콘은 전부 직접 만든 인라인 SVG
 * ========================================================================= */
var UI = (function () {
  var el = {};
  var shown = {};
  var buyMode = 1;           // 1 | 10 | 'max'
  var sheetOpen = null;      // 'shop' | null
  var refreshT = 0;

  var ICON = {
    coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffd43b" stroke="#e8a400" stroke-width="2"/><circle cx="12" cy="12" r="6.2" fill="none" stroke="#e8a400" stroke-width="1.4"/><path d="M9.2 9.5l1.4 5 1.4-4 1.4 4 1.4-5" fill="none" stroke="#b07800" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    blade: '<svg viewBox="0 0 24 24"><g fill="#dee2e6" stroke="#495057" stroke-width="1.2" stroke-linejoin="round"><path d="M12 2l2.2 3.3 3.8-1 .3 3.9 3.6 1.5-1.9 3.4 1.9 3.4-3.6 1.5-.3 3.9-3.8-1L12 22l-2.2-3.3-3.8 1-.3-3.9-3.6-1.5 1.9-3.4-1.9-3.4 3.6-1.5.3-3.9 3.8 1z"/></g><circle cx="12" cy="12" r="3.4" fill="#495057"/><circle cx="12" cy="12" r="1.3" fill="#ced4da"/></svg>',
    mouth: '<svg viewBox="0 0 24 24"><rect x="3" y="9" width="18" height="9" rx="2.5" fill="#495057"/><rect x="5" y="11.5" width="14" height="2.6" rx="1.3" fill="#111"/><path d="M7 6l-3 0 0 3M17 6l3 0 0 3" fill="none" stroke="#ff8a3d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    feeder: '<svg viewBox="0 0 24 24"><rect x="2" y="16" width="20" height="4" rx="2" fill="#495057"/><circle cx="5" cy="18" r="1.2" fill="#adb5bd"/><circle cx="12" cy="18" r="1.2" fill="#adb5bd"/><circle cx="19" cy="18" r="1.2" fill="#adb5bd"/><rect x="5" y="9" width="7" height="7" rx="1" fill="#fff" stroke="#adb5bd"/><path d="M15 4v5l3 3" fill="none" stroke="#ff8a3d" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="15" cy="4" r="1.8" fill="#ff8a3d"/></svg>',
    combo: '<svg viewBox="0 0 24 24"><path d="M13.5 2L5 13.5h6l-1.5 8.5L19 10h-6z" fill="#ffd43b" stroke="#e8a400" stroke-width="1.3" stroke-linejoin="round"/></svg>',
    overtime: '<svg viewBox="0 0 24 24"><path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.2A7 7 0 0 1 15.5 3.5z" fill="#ffe066" stroke="#e8a400" stroke-width="1.2"/><path d="M8 9v3.5l2.5 1.5" fill="none" stroke="#5c4300" stroke-width="1.6" stroke-linecap="round"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><path d="M10.3 2h3.4l.5 2.6 1.9.8 2.2-1.5 2.4 2.4-1.5 2.2.8 1.9 2.6.5v3.4l-2.6.5-.8 1.9 1.5 2.2-2.4 2.4-2.2-1.5-1.9.8-.5 2.6h-3.4l-.5-2.6-1.9-.8-2.2 1.5-2.4-2.4 1.5-2.2-.8-1.9L2 13.7v-3.4l2.6-.5.8-1.9-1.5-2.2 2.4-2.4 2.2 1.5 1.9-.8z" fill="currentColor"/><circle cx="12" cy="12" r="3.3" fill="#1f2533"/></svg>',
    wrench: '<svg viewBox="0 0 24 24"><path d="M14.7 3.3a5 5 0 0 0-5.9 6.6L3 15.7 3 21h5.3l5.8-5.8a5 5 0 0 0 6.6-5.9l-3 3-3.3-.5-.5-3.3z" fill="currentColor"/></svg>',
    door: '<svg viewBox="0 0 24 24"><path d="M4 3h10v18H4z" fill="#fff" opacity=".95"/><circle cx="11.5" cy="12" r="1.1" fill="#c92a2a"/><path d="M15 12h6m-2.5-3 3 3-3 3" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    salary: '<svg viewBox="0 0 24 24"><path d="M8 4h8l-2 3h-4z" fill="#c08a55"/><path d="M6.5 9.5C4 12 3 15 3.5 17.5 4 20 7 21 12 21s8-1 8.5-3.5C21 15 20 12 17.5 9.5z" fill="#e8a400"/><path d="M9.5 7h5l3 2.5h-11z" fill="#c08a55"/><text x="12" y="18" font-size="8" font-weight="900" text-anchor="middle" fill="#5c3d00">₩</text></svg>',
    severance: '<svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="13" rx="2" fill="#fff"/><path d="M2.5 7.5 12 14l9.5-6.5" fill="none" stroke="#adb5bd" stroke-width="1.5"/><rect x="5" y="15.5" width="14" height="2" rx="1" fill="#ffd43b"/><text x="12" y="12.5" font-size="5" font-weight="900" text-anchor="middle" fill="#c92a2a">퇴직금</text></svg>',
    ad: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="13" rx="2.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 8.8v5.4l4.6-2.7z" fill="currentColor"/><path d="M8 21h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    bolt: '<svg viewBox="0 0 24 24"><path d="M13.5 2L5 13.5h6l-1.5 8.5L19 10h-6z" fill="currentColor" stroke="rgba(0,0,0,.25)" stroke-width="1" stroke-linejoin="round"/></svg>',
    noads: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="13" rx="2.5" fill="#74c0fc"/><path d="M10 8.8v5.4l4.6-2.7z" fill="#fff"/><path d="M4 3.5l16 17" stroke="#e03131" stroke-width="2.6" stroke-linecap="round"/><text x="17.5" y="23" font-size="7" font-weight="900" text-anchor="middle" fill="#ffd43b">×2</text></svg>',
    feederplus: '<svg viewBox="0 0 24 24"><rect x="2" y="16" width="16" height="4" rx="2" fill="#495057"/><circle cx="5" cy="18" r="1.1" fill="#adb5bd"/><circle cx="10" cy="18" r="1.1" fill="#adb5bd"/><circle cx="15" cy="18" r="1.1" fill="#adb5bd"/><rect x="4.5" y="9.5" width="6" height="6" rx="1" fill="#fff" stroke="#adb5bd"/><circle cx="18" cy="7" r="5" fill="#40c057"/><path d="M18 4.5v5M15.5 7h5" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2.5" fill="#868e96"/><path d="M8 10V7.5a4 4 0 0 1 8 0V10" fill="none" stroke="#868e96" stroke-width="2.4"/></svg>',
  };

  // 상점 목록 (locked: 아직 개발 단계가 안 된 항목 미리보기)
  var SHOP = [
    { id: 'blade', icon: 'blade',
      effect: function (st, n) { return '초당 파쇄량 <b>' + Fmt.num(Econ.dps(st)) + '</b> → <b>' + Fmt.num(Econ.dps(withLv(st, 'blade', n))) + '</b>'; } },
    { id: 'mouth', icon: 'mouth',
      single: true,
      effect: function (st) {
        var t = Econ.unlockedTier(st) + 1, tier = CONFIG.tiers[t - 1];
        return '다음: <b>' + t + '티어 ' + tier.name + '</b> 해금<br>' + CONFIG.items.filter(function (d) { return d.tier === t; }).map(function (d) { return Theme.name(d); }).join(' · ');
      } },
    { id: 'feeder', icon: 'feeder',
      effect: function (st, n) {
        var a = Econ.feederRate(st), b = Econ.feederRate(withLv(st, 'feeder', n));
        return '초당 <b>' + rate(a) + '개</b> → <b>' + rate(b) + '개</b> 자동 투입';
      } },
    { id: 'combo', icon: 'combo',
      effect: function (st, n) {
        var nx = withLv(st, 'combo', n);
        return '최대 <b>' + Econ.comboMax(st) + '콤보 ×' + Econ.comboMult(st, 999).toFixed(2) + '</b> → <b>' + Econ.comboMax(nx) + '콤보 ×' + Econ.comboMult(nx, 999).toFixed(2) + '</b>';
      } },
    { id: 'overtime', icon: 'overtime',
      effect: function (st, n) {
        return '방치 수익 최대 <b>' + Fmt.time(Econ.offlineCapSec(st)) + '</b> → <b>' + Fmt.time(Econ.offlineCapSec(withLv(st, 'overtime', n))) + '</b>';
      } },
  ];

  function rate(x) { return x < 10 ? (Math.round(x * 100) / 100).toString() : Fmt.num(x); }

  function withLv(st, id, add) {
    var up = {}; Object.keys(st.up).forEach(function (k) { up[k] = st.up[k]; });
    up[id] = (up[id] || 0) + add;
    var o = {}; Object.keys(st).forEach(function (k) { o[k] = st[k]; });
    o.up = up;
    return o;
  }

  // ---------------------------------------------------------------- 초기화
  function $(id) { return document.getElementById(id); }

  function init() {
    el.coins = $('coins'); el.sub = $('subline');
    el.btnShop = $('btnShop'); el.btnSettings = $('btnSettings');
    el.sheet = $('sheet'); el.dim = $('dim'); el.list = $('shopList');
    el.modal = $('modal');

    el.btnShop.querySelector('.i').innerHTML = ICON.wrench;
    el.btnSettings.innerHTML = ICON.gear;
    document.querySelector('#hud .coin').outerHTML = ICON.coin.replace('<svg', '<svg class="ico coin"');

    el.btnShop.addEventListener('click', function () { tap(); toggleSheet('shop'); });
    el.btnQuit = $('btnQuit'); el.qsheet = $('qsheet'); el.quitBox = $('quitBox'); el.perkList = $('perkList');
    el.btnQuit.querySelector('.i').innerHTML = ICON.door;
    el.btnQuit.addEventListener('click', function () { tap(); toggleSheet('quit'); });
    $('qsheetClose').addEventListener('click', function () { tap(); closeSheet(); });
    el.btnSettings.addEventListener('click', function () { tap(); openSettings(); });
    el.dim.addEventListener('click', function () { closeSheet(); });
    $('sheetClose').addEventListener('click', function () { tap(); closeSheet(); });
    document.querySelectorAll('#buyModes button').forEach(function (b) {
      b.addEventListener('click', function () {
        tap();
        buyMode = b.dataset.m === 'max' ? 'max' : +b.dataset.m;
        document.querySelectorAll('#buyModes button').forEach(function (x) { x.classList.toggle('on', x === b); });
        renderShop();
      });
    });
    el.btnBoost = $('btnBoost');
    el.btnBoost.addEventListener('click', onBoost);
    buildShop();
    buildPerks();
  }

  function tap() { Sfx.unlock(); Sfx.click(); }

  // ---------------------------------------------------------------- 상점
  function buildShop() {
    el.list.innerHTML = '';
    SHOP.forEach(function (it) {
      var u = CONFIG.upgrades[it.id];
      var card = document.createElement('div');
      card.className = 'card' + (it.locked || !u ? ' locked' : '');
      card.dataset.id = it.id;
      card.innerHTML =
        '<div class="cico">' + ICON[it.icon] + '</div>' +
        '<div class="cmain"><div class="ctitle"><span class="nm"></span> <span class="lv"></span></div>' +
        '<div class="cdesc"></div></div>' +
        '<button class="buy"><span class="pr"></span><small class="cnt"></small></button>';
      card.querySelector('.nm').textContent = u && !it.locked ? u.name : it.name;
      if (it.locked || !u) {
        card.querySelector('.cdesc').textContent = it.desc;
        card.querySelector('.buy').innerHTML = ICON.lock + '<small>' + it.locked + '</small>';
        card.querySelector('.buy').disabled = true;
      } else {
        card.querySelector('.buy').addEventListener('click', function () { buy(it.id); });
      }
      el.list.appendChild(card);
      it.card = card;
    });
    // ---- 특별 상품 (인앱 결제 자리) ----
    var t = document.createElement('div'); t.className = 'sec-title'; t.textContent = '특별 상품 · 영구 적용';
    el.list.appendChild(t);
    ['removeAds', 'feederPlus'].forEach(function (id) {
      var p = IAP.PRODUCTS[id];
      var card = document.createElement('div');
      card.className = 'card iapcard'; card.dataset.iap = id;
      card.innerHTML = '<div class="cico">' + ICON[id === 'removeAds' ? 'noads' : 'feederplus'] + '</div>' +
        '<div class="cmain"><div class="ctitle"><span class="nm"></span> <span class="lv"></span></div><div class="cdesc"></div></div>' +
        '<button class="buy iap"><span class="pr"></span></button>';
      card.querySelector('.nm').textContent = p.name;
      card.querySelector('.cdesc').textContent = p.desc;
      card.querySelector('.buy').addEventListener('click', function () {
        tap();
        IAP.purchase(id, function (ok) {
          if (!ok) return;
          Sfx.fanfare(); Haptics.success(); renderShop();
          Game.toast(id === 'removeAds' ? '광고 제거 + 코인 ×2 적용!' : '자동 투입기 한 줄 추가!');
          if (id === 'feederPlus') Game.onBuy('feeder', 0);
        });
      });
      el.list.appendChild(card);
    });
  }

  function renderIap() {
    el.list.querySelectorAll('.iapcard').forEach(function (card) {
      var id = card.dataset.iap, btn = card.querySelector('.buy');
      var can = IAP.canBuy(id);
      btn.disabled = !can;
      btn.querySelector('.pr').textContent = can ? CONFIG.iap[id].price : '보유 중';
      card.querySelector('.lv').textContent = id === 'feederPlus' ? IAP.owned(id) + '/' + CONFIG.iap.feederPlus.max : '';
    });
  }

  function plan(id) {
    var st = State.data, L = Econ.lv(st, id), max = Econ.maxLevel(id);
    if (L >= max) return { n: 0, cost: Infinity, maxed: true };
    if (id === 'mouth') { var c1 = Econ.cost(id, L); return { n: 1, cost: c1, ok: st.coins >= c1 }; }
    if (buyMode === 'max') {
      var a = Econ.affordable(id, L, st.coins);
      if (a.n === 0) return { n: 1, cost: Econ.cost(id, L), ok: false };
      return { n: a.n, cost: a.cost, ok: true };
    }
    var n = Math.min(buyMode, max - L);
    var c = Econ.bulkCost(id, L, n);
    return { n: n, cost: c, ok: st.coins >= c };
  }

  function renderShop() {
    var st = State.data;
    SHOP.forEach(function (it) {
      if (it.locked || !CONFIG.upgrades[it.id]) return;
      var card = it.card, p = plan(it.id), L = Econ.lv(st, it.id);
      card.querySelector('.lv').textContent = 'Lv.' + L;
      var u = CONFIG.upgrades[it.id];
      card.querySelector('.cdesc').innerHTML = p.maxed ? (it.id === 'mouth' ? '본사 빌딩까지 <b>전부 해금!</b>' : u.desc + ' · <b>최대 레벨</b>') : it.effect(st, p.n);
      var btn = card.querySelector('.buy');
      if (p.maxed) { btn.disabled = true; btn.querySelector('.pr').textContent = 'MAX'; btn.querySelector('.cnt').textContent = ''; return; }
      btn.disabled = !p.ok;
      btn.querySelector('.pr').innerHTML = ICON.coin + Fmt.num(p.cost);
      btn.querySelector('.cnt').textContent = p.n > 1 ? '+' + p.n + '레벨' : '';
    });
    renderIap();
  }

  function buy(id) {
    Sfx.unlock();
    var p = plan(id);
    if (!p.ok || p.n <= 0) { Sfx.error(); Haptics.impact('light'); return; }
    var st = State.data;
    st.coins -= p.cost;
    st.up[id] = (st.up[id] || 0) + p.n;
    Sfx.buy(); Haptics.impact('medium');
    State.save();
    renderShop();
    Game.onBuy(id, p.n);
  }

  function anyAffordable() {
    var st = State.data;
    for (var i = 0; i < SHOP.length; i++) {
      var it = SHOP[i];
      if (it.locked || !CONFIG.upgrades[it.id]) continue;
      var L = Econ.lv(st, it.id);
      if (L < Econ.maxLevel(it.id) && st.coins >= Econ.cost(it.id, L)) return true;
    }
    return false;
  }

  function toggleSheet(which) { if (sheetOpen === which) closeSheet(); else openSheet(which); }
  function openSheet(which) {
    if (sheetOpen && sheetOpen !== which) closeSheet();
    sheetOpen = which;
    if (which === 'shop') { renderShop(); el.sheet.classList.add('open'); }
    if (which === 'quit') { renderQuit(); el.qsheet.classList.add('open'); }
    el.dim.classList.add('open');
  }
  function closeSheet() {
    sheetOpen = null;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    el.sheet.classList.remove('open'); el.qsheet.classList.remove('open'); el.dim.classList.remove('open');
  }

  // ---------------------------------------------------------------- 퇴사 시트
  var PERKS = [
    { id: 'salary', icon: 'salary', fx: function (L, p) { return '모든 코인 <b>×' + (1 + p.per * L).toFixed(1) + '</b> → <b>×' + (1 + p.per * (L + 1)).toFixed(1) + '</b>'; } },
    { id: 'sharpen', icon: 'blade', fx: function (L, p) { return '파쇄 속도 <b>×' + (1 + p.per * L).toFixed(1) + '</b> → <b>×' + (1 + p.per * (L + 1)).toFixed(1) + '</b>'; } },
    { id: 'knowhow', icon: 'feeder', fx: function (L, p) { return '자동 투입 <b>×' + (1 + p.per * L).toFixed(1) + '</b> → <b>×' + (1 + p.per * (L + 1)).toFixed(1) + '</b>'; } },
    { id: 'severance', icon: 'severance', fx: function (L) { return '시작 코인 <b>' + Fmt.num(Econ.startCoins({ perks: { severance: L } })) + '</b> → <b>' + Fmt.num(Econ.startCoins({ perks: { severance: L + 1 } })) + '</b>'; } },
    { id: 'headhunt', icon: 'mouth', fx: function (L) { return '<b>' + (L + 1) + '티어</b>부터 → <b>' + (L + 2) + '티어</b>부터 시작'; } },
    { id: 'nightowl', icon: 'overtime', fx: function (L, p) { var b = CONFIG.offline.efficiency; return '오프라인 효율 <b>' + Math.round((b + p.per * L) * 100) + '%</b> → <b>' + Math.round(Math.min(1, b + p.per * (L + 1)) * 100) + '%</b>'; } },
  ];

  function buildPerks() {
    el.perkList.innerHTML = '';
    PERKS.forEach(function (it) {
      var p = CONFIG.prestige.perks[it.id];
      var card = document.createElement('div');
      card.className = 'card';
      card.innerHTML = '<div class="cico">' + ICON[it.icon] + '</div><div class="cmain"><div class="ctitle"><span class="nm"></span> <span class="lv"></span></div><div class="cdesc"></div></div><button class="buy pt"><span class="pr"></span></button>';
      card.querySelector('.nm').textContent = p.name;
      card.querySelector('.buy').addEventListener('click', function () { buyPerk(it.id); });
      el.perkList.appendChild(card);
      it.card = card;
    });
  }

  function renderQuit() {
    var st = State.data, m = st.meta, th = Theme.cur(), nx = Theme.next();
    var can = st.bossKills > 0, gain = Econ.prestigePoints(st);
    var hq = CONFIG.items.filter(function (d) { return d.boss; })[0];
    el.quitBox.innerHTML =
      '<div class="co">지금 다니는 곳 · ' + th.type + ' · ' + (m.quits + 1) + '번째 회사<b>' + Theme.company() + '</b></div>' +
      '<div class="pts">보유 자유 포인트<b>' + Fmt.num(m.points) + '</b></div>' +
      (can ? '<div class="gain">지금 퇴사하면 자유 포인트 +' + Fmt.num(gain) + '</div>'
           : '<div class="gain" style="color:#adb5bd">' + Theme.name(hq) + '을(를) 갈아야 퇴사할 수 있어요</div>') +
      '<button class="mbtn quitgo" id="btnQuitGo"' + (can ? '' : ' disabled') + '>사직서 내기</button>' +
      '<div class="note">다음 회사: <b>' + Theme.company(nx, m.quits + 1) + '</b> (' + nx.type + ')<br>' +
      '코인·업그레이드는 초기화, 자유 포인트와 영구 업그레이드는 유지돼요.<br>이번 회사에서 많이 벌수록 포인트가 늘어요 (번 코인 ' + Fmt.num(st.totalEarned) + ')</div>';
    var b = el.quitBox.querySelector('#btnQuitGo');
    if (b) b.addEventListener('click', function () { tap(); confirmQuit(); });
    PERKS.forEach(function (it) {
      var p = CONFIG.prestige.perks[it.id], L = Econ.perk(st, it.id), max = Econ.perkMax(it.id);
      var card = it.card;
      card.querySelector('.lv').textContent = 'Lv.' + L;
      var btn = card.querySelector('.buy');
      if (L >= max) { card.querySelector('.cdesc').innerHTML = p.desc + ' · <b>최대 레벨</b>'; btn.disabled = true; btn.querySelector('.pr').textContent = 'MAX'; return; }
      card.querySelector('.cdesc').innerHTML = it.fx(L, p);
      var c = Econ.perkCost(it.id, L);
      btn.disabled = m.points < c;
      btn.querySelector('.pr').innerHTML = '<i class="ptico">P</i>' + Fmt.num(c);
    });
  }

  function buyPerk(id) {
    var m = State.data.meta, L = Econ.perk(State.data, id), c = Econ.perkCost(id, L);
    if (m.points < c) { Sfx.error(); return; }
    m.points -= c; m.perks[id] = L + 1;
    // 지금 회사에도 바로 적용되는 것: 헤드헌팅은 입구 레벨이 모자라면 올려줌
    if (id === 'headhunt' && State.data.up.mouth < m.perks.headhunt) { State.data.up.mouth = m.perks.headhunt; Game.onBuy('mouth', 0); }
    Sfx.buy(); Haptics.impact('medium'); State.save();
    renderQuit();
  }

  function confirmQuit() {
    var st = State.data, gain = Econ.prestigePoints(st), nx = Theme.next();
    modal({
      title: '사직서를 낼까요?',
      html: '<p>코인 <b>' + Fmt.num(st.coins) + '</b>과 업그레이드가 전부 초기화돼요.</p>' +
        '<div class="big" style="color:#b197fc">자유 포인트 +' + Fmt.num(gain) + '</div>' +
        '<p class="small">다음 회사: ' + Theme.company(nx, st.meta.quits + 1) + ' (' + nx.type + ')</p>',
      buttons: [
        { text: '조금 더 다닐래요' },
        { text: '퇴사합니다', cls: 'quitgo', onClick: doQuit },
      ],
    });
  }

  function doQuit() {
    closeSheet();
    var gained = State.prestige();
    Game.resetRun();
    Sfx.fanfare(); Haptics.success();
    shown = {};
    var th = Theme.cur(), st = State.data;
    setTimeout(function () {
      modal({
        title: '입사를 축하합니다!',
        html: '<div class="company-card"><div class="ty">' + th.type + ' · ' + (st.meta.quits + 1) + '번째 회사</div><div class="nm">' + Theme.company() + '</div>' +
          '<div class="mo">사훈: ' + th.motto[0] + ' ' + th.motto[1] + '</div></div>' +
          '<p>자유 포인트 <b>+' + Fmt.num(gained) + '</b> (보유 ' + Fmt.num(st.meta.points) + ')<br>' +
          (st.coins > 0 ? '퇴직금 <b>' + Fmt.num(st.coins) + '</b> 코인으로 시작해요<br>' : '') +
          '새 회사의 스트레스도 갈아버리세요</p>',
        buttons: [{ text: '출근하기', cls: 'primary' }],
      });
    }, 250);
  }

  // 본사 빌딩을 처음 갈았을 때 (회사마다 한 번)
  function showEnding(firstEver) {
    var st = State.data, hq = CONFIG.items.filter(function (d) { return d.boss; })[0];
    modal({
      title: '퇴사각 100%',
      cls: 'ending',
      html: (firstEver ? '<p>A4 보고서 한 장으로 시작해서…</p>' : '') +
        '<div class="big">' + Theme.name(hq) + '<br>파쇄 완료</div>' +
        '<p>' + (firstEver ? '축하합니다. 회사를 통째로 갈아버렸어요.<br>' : '') +
        '이제 <b>사직서</b>를 낼 수 있어요. 퇴사하면 <b>자유 포인트 ' + Fmt.num(Econ.prestigePoints(st)) + '</b>를 받고<br>더 센 파쇄기로 새 회사에서 시작해요.</p>' +
        '<p class="small">더 다니면서 빌딩을 더 갈수록 포인트가 늘어나요</p>',
      buttons: [
        { text: '조금 더 다니기' },
        { text: '퇴사 화면', cls: 'quitgo', onClick: function () { openSheet('quit'); } },
      ],
    });
  }

  // ---------------------------------------------------------------- 모달
  // o: { title, html, buttons: [{ text, cls, onClick, keep }] }
  function modal(o) {
    var m = el.modal;
    m.innerHTML = '';
    var box = document.createElement('div');
    box.className = 'mbox' + (o.cls ? ' ' + o.cls : '');
    box.innerHTML = (o.title ? '<h3>' + o.title + '</h3>' : '') + '<div class="mbody">' + (o.html || '') + '</div><div class="mbtns"></div>';
    var btns = box.querySelector('.mbtns');
    (o.buttons || [{ text: '확인' }]).forEach(function (b) {
      var bt = document.createElement('button');
      bt.className = 'mbtn ' + (b.cls || '');
      bt.innerHTML = b.text;
      bt.addEventListener('click', function () {
        tap();
        if (!b.keep) closeModal();
        if (b.onClick) b.onClick(bt);
      });
      btns.appendChild(bt);
    });
    m.appendChild(box);
    m.classList.add('open');
    if (o.onOpen) o.onOpen(box);
    return box;
  }
  function closeModal() { el.modal.classList.remove('open'); el.modal.innerHTML = ''; }

  function toggleRow(label, key) {
    var on = State.data.settings[key];
    return '<label class="trow"><span>' + label + '</span><button class="tg' + (on ? ' on' : '') + '" data-k="' + key + '" aria-pressed="' + on + '"><i></i></button></label>';
  }

  function openSettings() {
    modal({
      title: '설정',
      html: toggleRow('효과음', 'sound') + toggleRow('진동', 'vibe') +
        '<div class="setlinks"><button class="link" id="btnRestore">구매 복원</button></div>' +
        '<button class="danger-link" id="btnReset">진행 초기화</button>' +
        '<p class="ver">퇴사각 파쇄기 v1.0</p>',
      buttons: [{ text: '닫기' }],
      onOpen: function (box) {
        box.querySelectorAll('.tg').forEach(function (t) {
          t.addEventListener('click', function () {
            var key = t.dataset.k, v = !State.data.settings[key];
            State.data.settings[key] = v;
            t.classList.toggle('on', v); t.setAttribute('aria-pressed', v);
            applySettings(); State.save(); tap();
          });
        });
        box.querySelector('#btnRestore').addEventListener('click', function () {
          tap();
          IAP.restore(function () { Game.toast('구매 내역을 복원했어요'); renderShop(); });
        });
        box.querySelector('#btnReset').addEventListener('click', function () {
          tap();
          modal({
            title: '정말 처음부터?',
            html: '<p>코인과 업그레이드가 전부 사라져요.<br>되돌릴 수 없어요.</p>',
            buttons: [
              { text: '취소' },
              { text: '초기화', cls: 'danger', onClick: function () { State.reset(); location.reload(); } },
            ],
          });
        });
      },
    });
  }

  // 새 티어 해금 안내
  function showTierUnlock(tier) {
    var t = CONFIG.tiers[tier - 1];
    var items = CONFIG.items.filter(function (d) { return d.tier === tier; });
    var html = '<p class="tier-name">' + tier + '티어 · ' + t.name + '</p><ul class="newitems">' +
      items.map(function (d) { return '<li><b>' + Theme.name(d) + '</b><span>"' + Theme.flavor(d) + '"</span></li>'; }).join('') + '</ul>' +
      (items.some(function (d) { return d.boss; }) ? '<p class="small">곧 결재 대기함에 도착합니다…<br>도착하면 직접 넣고 <b>파쇄기를 연타</b>하세요!</p>' : '<p class="small">더 단단한 만큼 보상도 커요</p>');
    modal({ title: tier >= 5 ? '최종 보스 등장' : '새 업무 해금!', html: html, buttons: [{ text: '갈아버리자', cls: 'primary' }] });
  }

  // 자리 비운 동안 번 코인 팝업
  function showOffline(res, onClaim) {
    var msg = '<p>자리 비운 <b>' + Fmt.time(res.sec) + '</b> 동안<br>자동 투입기가 열심히 갈았어요</p>' +
      '<div class="big">' + ICON.coin + Fmt.num(res.coins) + '</div>' +
      (res.capped ? '<p class="small">최대 ' + Fmt.time(res.cap) + '까지만 쌓여요 · <b>퇴근 보너스</b>로 늘릴 수 있어요</p>' : '');
    modal({
      title: '다녀오셨어요?',
      html: msg,
      buttons: [
        { text: '받기', onClick: function () { onClaim(1); } },
        { text: ICON.ad + (State.data.iap.removeAds ? ' ×' : ' 광고 보고 ×') + CONFIG.ads.offlineMult, cls: 'ad', onClick: function () {
          Ads.showRewardedAd('offline', function (ok) { if (ok) Sfx.reward(); onClaim(ok ? CONFIG.ads.offlineMult : 1); });
        } },
      ],
    });
  }

  // ---------------------------------------------------------------- 광고 부스트 (3분간 파쇄 속도 ×2)
  function boostState() {
    var b = State.data.boost, now = Date.now();
    if (b.speedUntil > now) return { mode: 'on', left: (b.speedUntil - now) / 1000 };
    if (b.readyAt > now) return { mode: 'cool', left: (b.readyAt - now) / 1000 };
    return { mode: 'ready' };
  }

  function onBoost() {
    tap();
    if (boostState().mode !== 'ready' || Ads.busy) return;
    var c = CONFIG.ads, free = State.data.iap.removeAds;
    modal({
      title: '파쇄 속도 ×' + c.boostMult,
      html: '<div class="big" style="color:#ffd43b">' + ICON.bolt + ' ' + Fmt.time(c.boostSeconds) + '</div>' +
        '<p>' + (free ? '광고 제거 패키지 덕분에 바로 켤 수 있어요' : '짧은 광고를 보면 ' + Fmt.time(c.boostSeconds) + ' 동안<br>칼날이 두 배로 빨라져요') + '</p>',
      buttons: [
        { text: '다음에' },
        { text: ICON.ad + (free ? ' 켜기' : ' 광고 보기'), cls: 'ad', onClick: function () {
          Ads.showRewardedAd('boost', function (ok) {
            if (!ok) return;
            var b = State.data.boost, now = Date.now();
            b.speedUntil = now + c.boostSeconds * 1000;
            b.readyAt = b.speedUntil + c.boostCooldownSec * 1000;
            State.save();
            Sfx.boost(); Haptics.success();
            Game.toast('⚡ ' + Fmt.time(c.boostSeconds) + ' 동안 파쇄 속도 ×' + c.boostMult);
          });
        } },
      ],
    });
  }

  function renderBoost() {
    var st = State.data, b = el.btnBoost;
    var show = (st.tutorial.step >= 4) || st.meta.quits > 0 || Econ.boostActive(st);
    b.hidden = !show;
    if (!show) return;
    var bs = boostState(), txt;
    var mx = '×' + CONFIG.ads.boostMult;
    if (bs.mode === 'on') txt = '<i>' + ICON.bolt + '</i>' + mx + '<small>' + Fmt.clock(bs.left) + '</small>';
    else if (bs.mode === 'cool') txt = '<i>' + ICON.bolt + '</i>' + Fmt.clock(bs.left) + '<small>충전 중</small>';
    else txt = '<i>' + ICON.bolt + '</i>속도' + mx + '<small>' + (st.iap.removeAds ? '무료' : ICON.ad + '광고') + '</small>';
    if (txt !== shown.boost) { shown.boost = txt; b.innerHTML = txt; b.className = 'boost ' + bs.mode; }
  }

  function applySettings() {
    Sfx.setEnabled(State.data.settings.sound);
    Haptics.setEnabled(State.data.settings.vibe);
  }

  // ---------------------------------------------------------------- 매 프레임
  function update(dt) {
    var st = State.data;
    var c = Fmt.num(st.coins);
    if (c !== shown.coins) {
      shown.coins = c;
      el.coins.textContent = c;
      el.coins.classList.remove('bump'); void el.coins.offsetWidth; el.coins.classList.add('bump');
    }
    var inc = Game.incomeRate();
    var sub = inc > 0.05 ? '초당 ' + (inc < 10 ? rate(inc) : Fmt.num(inc)) + ' 코인 · 갈아버린 물건 ' + Fmt.num(st.shredded) + '개'
      : '갈아버린 물건 ' + Fmt.num(st.shredded) + '개';
    if (sub !== shown.sub) { shown.sub = sub; el.sub.textContent = sub; }

    refreshT -= dt;
    if (refreshT <= 0) {
      refreshT = 0.2;
      el.btnShop.classList.toggle('has', anyAffordable());
      if (sheetOpen === 'shop') renderShop();
      if (sheetOpen === 'quit') renderQuit();
      var m = st.meta, canQuit = st.bossKills > 0;
      el.btnQuit.hidden = !(canQuit || m.quits > 0 || m.points > 0);
      el.btnQuit.classList.toggle('has', canQuit);
      var anyPerk = PERKS.some(function (it) { return m.points >= Econ.perkCost(it.id, Econ.perk(st, it.id)); });
      el.btnQuit.querySelector('.dot').style.display = anyPerk ? 'block' : '';
    }
    if ((refreshT > 0.18)) renderBoost();
  }

  return {
    init: init, update: update, modal: modal, closeModal: closeModal, closeSheet: closeSheet, showOffline: showOffline, showTierUnlock: showTierUnlock, showEnding: showEnding, openSheet: openSheet,
    applySettings: applySettings, ICON: ICON,
    get sheet() { return sheetOpen; },
  };
})();
