/* =========================================================================
 * 보상형 광고 — 지금은 '가짜 광고' (화면에 3초짜리 안내창을 띄우고 보상 지급)
 *
 * 실제 광고로 바꾸는 법 (예: AdMob):
 *   1) npm i @capacitor-community/admob && npx cap sync ios
 *   2) 아래 showRewardedAd 안의 "가짜 광고" 부분을 지우고 AdMob 호출로 교체
 *        const { AdMob, RewardAdPluginEvents } = Capacitor.Plugins;
 *        await AdMob.initialize();
 *        AdMob.addListener(RewardAdPluginEvents.Rewarded, () => done(true));
 *        AdMob.addListener(RewardAdPluginEvents.Dismissed, () => done(false));
 *        await AdMob.prepareRewardVideoAd({ adId: '광고단위ID' });
 *        await AdMob.showRewardVideoAd();
 *   3) callback(true) 일 때만 보상을 주는 구조는 그대로 두면 됩니다.
 *
 * '광고 제거'를 산 사람은 광고 없이 바로 보상을 받아요 (iap.js).
 * ========================================================================= */
var Ads = (function () {
  var busy = false;

  // placement: 'offline' | 'boost' (어디서 본 광고인지 — 나중에 분석용)
  // callback(rewarded: boolean)
  function showRewardedAd(placement, callback) {
    if (busy) return;
    var st = State.data;
    if (st.iap && st.iap.removeAds) { // 광고 제거 구매자: 바로 보상
      setTimeout(function () { callback(true); }, 0);
      return;
    }
    busy = true;
    var done = function (ok) { busy = false; callback(ok); };

    // ---------------- 가짜 광고 (실제 광고 SDK로 교체할 부분) ----------------
    var sec = CONFIG.ads.fakeSeconds;
    var el = document.createElement('div');
    el.id = 'fakead';
    el.innerHTML =
      '<div class="fa-box">' +
        '<div class="fa-tag">광고 · 테스트</div>' +
        '<div class="fa-title">여기에 광고가 나와요</div>' +
        '<div class="fa-sub">출시 버전에서는 실제 보상형 광고로 바뀝니다</div>' +
        '<div class="fa-bar"><i></i></div>' +
        '<button class="fa-close" disabled>' + sec + '초 후 보상</button>' +
      '</div>';
    document.getElementById('app').appendChild(el);
    var bar = el.querySelector('.fa-bar i'), btn = el.querySelector('.fa-close');
    var t0 = performance.now();
    var timer = setInterval(function () {
      var t = (performance.now() - t0) / 1000;
      bar.style.width = Math.min(100, t / sec * 100) + '%';
      var left = Math.ceil(sec - t);
      if (left > 0) { btn.textContent = left + '초 후 보상'; return; }
      clearInterval(timer);
      btn.disabled = false; btn.textContent = '보상 받기';
    }, 100);
    btn.addEventListener('click', function () {
      el.remove();
      done(true);
    });
    // ----------------------------------------------------------------------
  }

  return { showRewardedAd: showRewardedAd, get busy() { return busy; } };
})();
