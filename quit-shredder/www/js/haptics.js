/* =========================================================================
 * 진동(햅틱)
 *  - iOS 앱(Capacitor)에서는 @capacitor/haptics 플러그인을 사용
 *    (npm i @capacitor/haptics && npx cap sync 하면 window.Capacitor.Plugins.Haptics 가 생김)
 *  - 웹에서는 navigator.vibrate 로 대체 (안드로이드 크롬 등. 아이폰 사파리는 미지원이라 조용히 무시)
 * ========================================================================= */
var Haptics = (function () {
  var enabled = true;
  var grindTimer = 0;

  function plugin() {
    var C = window.Capacitor;
    return C && C.isNativePlatform && C.isNativePlatform() && C.Plugins && C.Plugins.Haptics ? C.Plugins.Haptics : null;
  }

  // style: 'light' | 'medium' | 'heavy'
  function impact(style) {
    if (!enabled) return;
    var p = plugin();
    if (p) {
      p.impact({ style: style === 'heavy' ? 'HEAVY' : style === 'medium' ? 'MEDIUM' : 'LIGHT' });
      return;
    }
    if (navigator.vibrate) {
      try { navigator.vibrate(style === 'heavy' ? 45 : style === 'medium' ? 22 : 9); } catch (e) { /* 무시 */ }
    }
  }

  function success() {
    if (!enabled) return;
    var p = plugin();
    if (p && p.notification) { p.notification({ type: 'SUCCESS' }); return; }
    if (navigator.vibrate) { try { navigator.vibrate([20, 40, 30]); } catch (e) { /* 무시 */ } }
  }

  // 파쇄 중 매 프레임 호출: 단단할수록 자주, 세게 드르륵
  function grind(dt, hardness) {
    if (!enabled) return;
    grindTimer -= dt;
    if (grindTimer > 0) return;
    grindTimer = 0.16 - hardness * 0.08;
    impact(hardness > 0.7 ? 'medium' : 'light');
  }

  return {
    impact: impact, success: success, grind: grind,
    setEnabled: function (on) { enabled = on; },
  };
})();
