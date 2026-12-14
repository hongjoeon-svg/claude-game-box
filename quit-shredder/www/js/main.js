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
    saveT += dt;
    if (saveT >= CONFIG.save.autoSaveSec) { saveT = 0; State.save(); }
    requestAnimationFrame(frame);
  }

  function onHide() { State.save(); }
  function onShow() { last = 0; }

  function hookLifecycle() {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') onHide(); else onShow();
    });
    window.addEventListener('pagehide', onHide);
    // iOS 앱(Capacitor): npm i @capacitor/app 하면 사용됨
    var C = window.Capacitor;
    if (C && C.Plugins && C.Plugins.App && C.Plugins.App.addListener) {
      C.Plugins.App.addListener('appStateChange', function (s) { if (s.isActive) onShow(); else onHide(); });
    }
  }

  function boot() {
    State.load();
    Game.init();
    UI.init();
    UI.applySettings();
    hookLifecycle();
    // 첫 터치에서 오디오 잠금 해제 (iOS)
    var unlock = function () { Sfx.unlock(); };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
