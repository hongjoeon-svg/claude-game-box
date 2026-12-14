/* =========================================================================
 * 인앱 결제 — 지금은 '자리만' 있음 (확인창을 누르면 구매된 것으로 처리)
 *
 * 상품 (CONFIG.iap 에서 가격/ID 수정)
 *   removeAds  : 광고 제거 + 모든 코인 영구 ×2 (비소모성)
 *   feederPlus : 자동 투입기 한 줄 추가, 투입 속도 +100% (최대 3개)
 *
 * 실제 결제로 바꾸는 법 (예: RevenueCat 또는 cordova-plugin-purchase):
 *   1) App Store Connect 에 CONFIG.iap 의 productId 로 상품 등록
 *   2) npm i @revenuecat/purchases-capacitor && npx cap sync ios
 *   3) 아래 purchase() 의 "가짜 결제" 부분을 실제 구매 호출로 교체하고,
 *      결제가 끝나면 grant(id) 를 부르면 됩니다.
 *   4) restore() 도 실제 '구매 복원' 호출로 교체 (애플 심사 필수 항목)
 * ========================================================================= */
var IAP = (function () {
  var PRODUCTS = {
    removeAds: { name: '광고 제거 패키지', desc: '광고 없이 바로 보상 + 모든 코인 영구 ×' + CONFIG.iap.removeAds.coinMult },
    feederPlus: { name: '자동 투입기 +1', desc: '투입기 한 줄 추가 · 투입 속도 +100% (영구)' },
  };

  function owned(id) {
    var iap = State.data.iap || {};
    if (id === 'removeAds') return !!iap.removeAds;
    return iap.feederPlus || 0;
  }

  function canBuy(id) {
    if (id === 'removeAds') return !owned('removeAds');
    return owned('feederPlus') < CONFIG.iap.feederPlus.max;
  }

  function grant(id) {
    var iap = State.data.iap || (State.data.iap = { removeAds: false, feederPlus: 0 });
    if (id === 'removeAds') iap.removeAds = true;
    else iap.feederPlus = Math.min(CONFIG.iap.feederPlus.max, (iap.feederPlus || 0) + 1);
    State.save();
  }

  // callback(ok)
  function purchase(id, callback) {
    if (!canBuy(id)) { callback(false); return; }
    // ---------------- 가짜 결제 (실제 결제 SDK로 교체할 부분) ----------------
    UI.modal({
      title: '결제 (테스트)',
      body: '<b>' + PRODUCTS[id].name + '</b> · ' + CONFIG.iap[id].price +
        '<div class="small">지금은 테스트 모드라 실제로 결제되지 않아요.<br>출시 버전에서는 App Store 결제창이 떠요.</div>',
      buttons: [
        { text: '취소', onClick: function () { callback(false); } },
        { text: '구매', cls: 'primary', onClick: function () { grant(id); callback(true); } },
      ],
    });
    // ----------------------------------------------------------------------
  }

  // 구매 복원 — 가짜 결제에선 저장된 값을 그대로 둠
  function restore(callback) {
    setTimeout(function () { callback(true); }, 300);
  }

  return { PRODUCTS: PRODUCTS, owned: owned, canBuy: canBuy, purchase: purchase, restore: restore, grant: grant };
})();
