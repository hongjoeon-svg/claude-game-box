// 부팅: 캔버스 크기/DPR, safe-area, 입력, 게임 루프
(function () {
  const LOGICAL_W = 390; // 논리 해상도 가로 (세로는 화면비에 따라)
  const MAX_ASPECT = 0.62; // 데스크톱처럼 넓은 화면에선 세로 비율 기둥으로 표시

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let scale = 1, dpr = 1;

  function resize() {
    HG.platform.readSafeArea();
    const vw = window.innerWidth, vh = window.innerHeight;
    const cssW = Math.min(vw, Math.floor(vh * MAX_ASPECT));
    const cssH = vh;
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    scale = cssW / LOGICAL_W;
    const H = cssH / scale;
    const sa = HG.platform.safe;
    HG.scene.layout(LOGICAL_W, H, sa.top / scale, sa.bottom / scale);
  }

  function toLogical(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }

  let activePointer = null;
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    HG.sfx.unlock(); // iOS: 첫 터치에서 오디오 켜기
    if (activePointer !== null) {
      // 두 번째 손가락: 감는 중에도 무기 발사 가능
      const p = toLogical(e);
      HG.game.onExtraPress(p.x, p.y);
      return;
    }
    activePointer = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
    const p = toLogical(e);
    HG.game.onPress(p.x, p.y);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== activePointer) return;
    const p = toLogical(e);
    HG.game.onMove(p.x, p.y);
  });
  const up = (e) => {
    if (e.pointerId !== activePointer) return;
    activePointer = null;
    HG.game.onRelease();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  // 길게 누를 때 iOS 메뉴/확대 방지
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));

  resize();
  HG.game.init();

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    HG.game.update(dt);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    const sh = HG.fx.shakeOffset();
    ctx.translate(sh.x, sh.y);
    HG.game.draw(ctx);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    HG.tut.draw(ctx, HG.game);
    HG.iap.draw(ctx);
    HG.ads.draw(ctx);
    HG.fx.drawOverlay(ctx, LOGICAL_W, canvas.height / (dpr * scale));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // 탭이 백그라운드로 가면 dt 튐 방지
  document.addEventListener('visibilitychange', () => { last = performance.now(); });
})();
