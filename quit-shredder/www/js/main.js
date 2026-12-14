/* 시작 + 메인 루프 */
(function () {
  var last = 0;

  function frame(t) {
    var dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
    last = t;
    Game.update(dt);
    Game.render();
    UI.update();
    requestAnimationFrame(frame);
  }

  function boot() {
    Game.init();
    UI.init();
    // 첫 터치에서 오디오 잠금 해제 (iOS)
    var unlock = function () { Sfx.unlock(); };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchend', unlock, { passive: true });
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
