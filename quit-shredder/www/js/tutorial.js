/* =========================================================================
 * 튜토리얼 — 손가락 + 말풍선으로 처음 5분을 안내
 *   0) 물건을 탭하거나 파쇄기로 끌어넣기 (3개 갈 때까지)
 *   1) 코인이 모이면 → 업그레이드 버튼
 *   2) 칼날 강화 사기
 *   3) 자동 투입기 사기 (코인이 모이면)
 *   4) 방치 수익 안내 후 끝
 * 진행 단계는 State.data.tutorial.step 에 저장 (퇴사해도 유지)
 * ========================================================================= */
var Tutorial = (function () {
  var app, hand, bubble, cur = null, t = 0, lastText = '';
  var DONE = 5;

  var HAND = '<svg viewBox="0 0 48 48"><path d="M17 6a3.5 3.5 0 0 1 7 0v15l2-.6V17a3.3 3.3 0 0 1 6.5 0v4l1.6-.3a3.2 3.2 0 0 1 6.2 1.2V35c0 6-4.5 10-11 10h-3.5c-4 0-6.6-1.7-8.8-4.6L9.2 31.6a3.2 3.2 0 0 1 4.8-4.2L17 30z" fill="#fff" stroke="#212529" stroke-width="2.2" stroke-linejoin="round"/><path d="M24 21v7M30 20.5V28M36 21.5V29" stroke="#adb5bd" stroke-width="1.8" stroke-linecap="round"/></svg>';

  function init() {
    app = document.getElementById('app');
    hand = document.createElement('div'); hand.id = 'tutHand'; hand.innerHTML = HAND;
    bubble = document.createElement('div'); bubble.id = 'tutBubble';
    app.appendChild(hand); app.appendChild(bubble);
    hide();
  }

  function st() { return State.data; }
  function step() { return (st().tutorial && st().tutorial.step) || 0; }
  function setStep(n) { st().tutorial.step = n; State.save(); t = 0; }

  function hide() { hand.style.opacity = 0; bubble.style.opacity = 0; clearGlow(); cur = null; }

  function clearGlow() { document.querySelectorAll('.tut-glow').forEach(function (e) { e.classList.remove('tut-glow'); }); }

  // 설계 좌표(390폭) → 화면 px
  function scale() { return app.clientWidth / 390; }
  function domCenter(e) {
    var a = app.getBoundingClientRect(), b = e.getBoundingClientRect();
    return { x: b.left + b.width / 2 - a.left, y: b.top + b.height / 2 - a.top, h: b.height };
  }

  function showText(html, x, y, below) {
    if (html !== lastText) { bubble.innerHTML = html; lastText = html; Sfx.pop(); }
    var w = bubble.offsetWidth || 220, W = app.clientWidth;
    var bx = Math.max(10, Math.min(W - w - 10, x - w / 2));
    bubble.style.left = bx + 'px';
    bubble.style.top = (below ? y : y - bubble.offsetHeight) + 'px';
    bubble.style.opacity = 1;
  }

  function point(x, y, press) {
    hand.style.opacity = 1;
    hand.style.transform = 'translate(' + (x - 14) + 'px,' + (y - 4) + 'px) scale(' + (press ? 0.88 : 1) + ')';
  }

  // 단계 자동 진행 (예전 저장본이나 이미 해본 행동은 건너뜀)
  function advance() {
    var s = st(), n = step();
    if (n === 0 && s.shredded >= 3) setStep(n = 1);
    if (n <= 2 && s.up.blade > 0) setStep(n = 3);
    if (n === 1 && UI.sheet === 'shop') setStep(n = 2);
    if (n === 3 && Econ.lv(s, 'feeder') > 0) {
      setStep(n = 4);
      setTimeout(function () {
        Game.toast('앱을 꺼둬도 자동 투입기는 일해요 · 돌아오면 정산!');
        setStep(DONE);
      }, 1800);
    }
    if (s.meta.quits > 0 && n < DONE) setStep(n = DONE); // 퇴사까지 해본 사람
    return n;
  }

  function update(dt) {
    if (!hand) return;
    t += dt;
    var n = advance();
    var modalOpen = document.getElementById('modal').classList.contains('open') || document.getElementById('fakead');
    if (n >= 4 || modalOpen) { hide(); return; }
    var s = scale(), shopOpen = UI.sheet === 'shop', quitOpen = UI.sheet === 'quit';
    if (quitOpen) { hide(); return; }

    if (n === 0) {
      clearGlow();
      var L = Game.layout, items = Game.debug.shelf.filter(function (i) { return !i.def.boss && i.landed; });
      var it = items[0];
      var mouth = { x: L.cx * s, y: L.mouthY * s };
      showText('물건을 <b>탭</b>하거나<br>파쇄기로 <b>끌어다</b> 넣으세요', mouth.x, mouth.y - 18 * s);
      if (!it) { hand.style.opacity = 0; return; }
      // 물건 → 입구로 끌어가는 동작 반복
      var ph = (t % 1.8) / 1.8, a = { x: it.x * s, y: it.y * s };
      if (ph < 0.2) point(a.x, a.y, ph > 0.1);
      else if (ph < 0.75) { var e = (ph - 0.2) / 0.55; e = e * e * (3 - 2 * e); point(a.x + (mouth.x - a.x) * e, a.y + (mouth.y - a.y) * e, true); }
      else point(mouth.x, mouth.y, false);
      return;
    }

    if (n === 1 || n === 2 || n === 3) {
      var target = n === 3 ? 'feeder' : 'blade';
      var cost = Econ.cost(target, Econ.lv(st(), target));
      if (st().coins < cost && !(shopOpen && n === 2)) { hide(); return; }
      var bob = Math.sin(t * 6) * 5;
      if (!shopOpen) {
        clearGlow();
        var b = document.getElementById('btnShop'), c = domCenter(b);
        showText(n === 3 ? '<b>자동 투입기</b>를 살 수 있어요!<br>알아서 넣어주니 방치해도 돈이 돼요' : '코인이 모였어요!<br><b>업그레이드</b>에서 칼날을 강화하세요', c.x, c.y - c.h / 2 - 34);
        point(c.x + 10, c.y - 6 + bob, false);
        return;
      }
      var card = document.querySelector('.card[data-id="' + target + '"] .buy');
      if (!card) { hide(); return; }
      if (!card.classList.contains('tut-glow')) { clearGlow(); card.classList.add('tut-glow'); }
      var cc = domCenter(card);
      var title = document.querySelector('.card[data-id="' + target + '"]');
      var tc = domCenter(title);
      showText(target === 'feeder' ? '자동 투입기를 사세요' : '<b>칼날 강도</b>를 올리면<br>더 빨리 갈려요', cc.x, tc.y - tc.h / 2 - 8);
      point(cc.x + 6, cc.y + 2 + bob, false);
    }
  }

  return { init: init, update: update, get step() { return step(); }, skip: function () { setStep(DONE); hide(); } };
})();
