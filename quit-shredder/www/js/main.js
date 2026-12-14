/* =========================================================================
 * 시작 + 메인 루프 + 저장 타이밍
 *  - 자동저장: CONFIG.save.autoSaveSec 초마다
 *  - 앱이 백그라운드로 갈 때: visibilitychange / pagehide (웹)
 *                            + Capacitor App 플러그인 appStateChange (iOS 앱)
 * ========================================================================= */
(function () {
  var last = 0, saveT = 0;

  function frame(t) {
    var dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
    last = t;
    Game.update(dt);
    Game.render();
    UI.update(dt);
    Tutorial.update(dt);
    saveT += dt;
    if (saveT >= CONFIG.save.autoSaveSec) { saveT = 0; State.save(); }
    requestAnimationFrame(frame);
  }

  var hiddenAt = 0;
  function onHide() { hiddenAt = Date.now(); State.save(); }
  function onShow() {
    last = 0;
    if (hiddenAt) { checkOffline((Date.now() - hiddenAt) / 1000); hiddenAt = 0; }
  }

  // 오프라인(방치) 수익: 꺼둔 시간만큼 자동 투입기 수익을 한 번에 지급
  function checkOffline(elapsed) {
    if (!(elapsed >= CONFIG.offline.minSeconds)) return;
    var st = State.data;
    var res = Econ.offline(st, elapsed);
    if (res.coins < 1) return;
    // 팝업을 닫기 전에 앱을 꺼도 날아가지 않게 먼저 지급해 둠 (광고 2배는 추가분만 더 줌)
    st.coins += res.coins; st.totalEarned += res.coins;
    State.save();
    UI.showOffline(res, function (mult) {
      var extra = res.coins * (mult - 1);
      st.coins += extra; st.totalEarned += extra;
      Sfx.buy(); Haptics.success();
      Game.toast('+' + Fmt.num(res.coins * mult) + ' 코인 받았어요');
      State.save();
    });
  }

  function hookLifecycle() {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') onHide(); else onShow();
    });
    window.addEventListener('pagehide', function () { State.save(); });
    // iOS 앱(Capacitor): npm i @capacitor/app 하면 사용됨
    var C = window.Capacitor;
    if (C && C.Plugins && C.Plugins.App && C.Plugins.App.addListener) {
      C.Plugins.App.addListener('appStateChange', function (s) {
        if (s.isActive) { if (hiddenAt) onShow(); } else if (!hiddenAt) onHide();
      });
    }
    // 상태바: 어두운 배경 위 흰 글자 (npm i @capacitor/status-bar 하면 사용됨)
    if (C && C.Plugins && C.Plugins.StatusBar && C.Plugins.StatusBar.setStyle) {
      C.Plugins.StatusBar.setStyle({ style: 'DARK' }).catch(function () {});
    }
  }

  function boot() {
    State.load();
    Game.init();
    UI.init();
    Tutorial.init();
    UI.applySettings();
    // 날아간 코인이 위 숫자에 닿으면 '틱'
    FX.onCoinArrive = function () { Sfx.tick(); };
    Game.on('finish', function (it) {
      var st = State.data;
      if (it.def.boss && st.bossKills === 1) {
        UI.closeSheet();
        setTimeout(function () { UI.showEnding(st.meta.quits === 0); }, 1400);
      }
    });
    Game.on('tierUnlock', function (tier) {
      State.data.seenTiers = Math.max(State.data.seenTiers || 1, tier);
      UI.closeSheet();
      setTimeout(function () { UI.showTierUnlock(tier); }, 350);
    });
    hookLifecycle();
    if (State.loadedFromSave) checkOffline((Date.now() - State.data.lastSeen) / 1000);
    // 첫 터치에서 오디오 잠금 해제 (iOS)
    var unlock = function () { Sfx.unlock(); };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
