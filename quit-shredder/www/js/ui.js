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
        return '다음: <b>' + t + '티어 ' + tier.name + '</b> 해금<br>' + CONFIG.items.filter(function (d) { return d.tier === t; }).map(function (d) { return d.name; }).join(' · ');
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
    el.modal = $('modal'); el.hint = $('hint');

    el.btnShop.querySelector('.i').innerHTML = ICON.wrench;
    el.btnSettings.innerHTML = ICON.gear;
    document.querySelector('#hud .coin').outerHTML = ICON.coin.replace('<svg', '<svg class="ico coin"');

    el.btnShop.addEventListener('click', function () { tap(); toggleSheet('shop'); });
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
    buildShop();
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
    sheetOpen = which;
    renderShop();
    el.sheet.classList.add('open'); el.dim.classList.add('open');
  }
  function closeSheet() {
    sheetOpen = null;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    el.sheet.classList.remove('open'); el.dim.classList.remove('open');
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
        '<button class="danger-link" id="btnReset">진행 초기화</button>' +
        '<p class="ver">퇴사각 파쇄기 · 개발 중 2단계</p>',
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
      items.map(function (d) { return '<li><b>' + d.name + '</b><span>"' + d.flavor + '"</span></li>'; }).join('') + '</ul>' +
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
      buttons: [{ text: '받기', cls: 'primary', onClick: function () { onClaim(1); } }],
    });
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
    }
    if (el.hint && st.shredded >= 3 && !el.hint.hidden) el.hint.hidden = true;
  }

  return {
    init: init, update: update, modal: modal, closeModal: closeModal, closeSheet: closeSheet, showOffline: showOffline, showTierUnlock: showTierUnlock,
    applySettings: applySettings, ICON: ICON,
  };
})();
