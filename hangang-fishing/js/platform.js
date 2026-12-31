// 기기 연결 지점: safe-area, 햅틱
// iOS 앱(Capacitor)에서는 Capacitor Haptics 플러그인을, 웹에서는 navigator.vibrate를 사용합니다.

HG.platform = {
  safe: { top: 0, right: 0, bottom: 0, left: 0 }, // CSS px

  isNative() {
    const C = window.Capacitor;
    return !!(C && typeof C.isNativePlatform === 'function' && C.isNativePlatform());
  },

  // index.html의 #safe-probe 에 걸린 env(safe-area-inset-*) 패딩을 읽어옴
  readSafeArea() {
    const el = document.getElementById('safe-probe');
    if (!el) return;
    const cs = getComputedStyle(el);
    this.safe.top = parseFloat(cs.paddingTop) || 0;
    this.safe.right = parseFloat(cs.paddingRight) || 0;
    this.safe.bottom = parseFloat(cs.paddingBottom) || 0;
    this.safe.left = parseFloat(cs.paddingLeft) || 0;
  },
};

HG.haptics = {
  // ── Capacitor Haptics 연결 지점 ──
  // 6단계에서 `npm i @capacitor/haptics` 후 iOS 빌드하면 Capacitor.Plugins.Haptics 가 생깁니다.
  _native() {
    if (!HG.platform.isNative()) return null;
    const P = window.Capacitor.Plugins;
    return (P && P.Haptics) || null;
  },

  _vibrate(pattern) {
    if (!CONFIG.fx.vibrate) return;
    if (navigator.vibrate) {
      try { navigator.vibrate(pattern); } catch (e) { /* 무시 */ }
    }
  },

  // style: 'LIGHT' | 'MEDIUM' | 'HEAVY'
  impact(style = 'MEDIUM') {
    const H = this._native();
    if (H) { H.impact({ style }).catch(() => {}); return; }
    this._vibrate({ LIGHT: 12, MEDIUM: 30, HEAVY: 70 }[style] || 30);
  },

  // type: 'SUCCESS' | 'WARNING' | 'ERROR'
  notify(type = 'SUCCESS') {
    const H = this._native();
    if (H) { H.notification({ type }).catch(() => {}); return; }
    this._vibrate({ SUCCESS: [30, 60, 30], WARNING: [50, 50, 50], ERROR: [120, 60, 120] }[type] || 40);
  },

  // 입질: 툭툭 두 번
  bite() {
    const H = this._native();
    if (H) {
      H.impact({ style: 'HEAVY' }).catch(() => {});
      setTimeout(() => H.impact({ style: 'HEAVY' }).catch(() => {}), 120);
      return;
    }
    this._vibrate([60, 50, 60]);
  },
};
