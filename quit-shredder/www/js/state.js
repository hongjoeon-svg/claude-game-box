/* =========================================================================
 * 게임 진행 상태 + 저장/불러오기 (localStorage)
 * 자동저장: CONFIG.save.autoSaveSec 마다 + 구매 시 + 앱이 백그라운드로 갈 때
 * ========================================================================= */
var State = (function () {
  function fresh() {
    return {
      v: 1,
      coins: 0,
      totalEarned: 0,     // 이번 회사에서 번 총 코인
      shredded: 0,        // 갈아버린 물건 수
      bossKills: 0,       // 본사 빌딩 파쇄 횟수 (이번 회사)
      seenTiers: 1,       // 해금 안내를 본 최고 티어
      up: { blade: 0, mouth: 0, feeder: 0, combo: 0, overtime: 0 },   // 업그레이드 레벨
      settings: { sound: true, vibe: true },
      iap: { removeAds: false, feederPlus: 0 },          // 결제 (퇴사해도 유지)
      tutorial: { step: 0 },                              // 튜토리얼 진행 단계
      boost: { speedUntil: 0, readyAt: 0 },               // 광고 부스트
      lastSeen: Date.now(),
      // ---- 아래는 퇴사해도 유지 ----
      meta: { quits: 0, points: 0, totalPoints: 0, best: 0, perks: { salary: 0, sharpen: 0, knowhow: 0, severance: 0, headhunt: 0, nightowl: 0 } },
    };
  }

  // 퇴사해도 남는 것: meta(자유 포인트·영구 업그레이드), 설정, 결제, 튜토리얼
  var KEEP = ['meta', 'settings', 'iap', 'tutorial', 'boost'];

  // 저장본에 없는 새 항목은 기본값으로 채움 (버전이 올라가도 안 깨지게)
  function merge(base, saved) {
    if (!saved || typeof saved !== 'object') return base;
    Object.keys(base).forEach(function (k) {
      if (!(k in saved)) return;
      var b = base[k], s = saved[k];
      if (b && typeof b === 'object' && !Array.isArray(b)) base[k] = merge(b, s);
      else if (typeof s === typeof b || b === null) base[k] = s;
    });
    Object.keys(saved).forEach(function (k) { if (!(k in base)) base[k] = saved[k]; });
    return base;
  }

  var api = {
    data: fresh(),
    fresh: fresh,
    loadedFromSave: false,

    load: function () {
      try {
        var raw = localStorage.getItem(CONFIG.save.key);
        if (raw) {
          api.data = merge(fresh(), JSON.parse(raw));
          api.loadedFromSave = true;
        }
      } catch (e) {
        console.warn('저장 불러오기 실패', e);
      }
      return api.data;
    },

    save: function () {
      try {
        api.data.lastSeen = Date.now();
        localStorage.setItem(CONFIG.save.key, JSON.stringify(api.data));
      } catch (e) {
        console.warn('저장 실패', e);
      }
    },

    // 퇴사: 포인트 받고 새 회사로
    prestige: function () {
      var old = api.data;
      var gained = Econ.prestigePoints(old);
      var n = fresh();
      KEEP.forEach(function (k) { if (old[k] !== undefined) n[k] = old[k]; });
      n.meta.points += gained;
      n.meta.totalPoints += gained;
      n.meta.quits += 1;
      n.meta.best = Math.max(n.meta.best || 0, old.totalEarned);
      n.coins = Econ.startCoins(n.meta);
      n.up.mouth = Econ.startMouth(n.meta);
      n.seenTiers = 1 + n.up.mouth;
      api.data = n;
      api.save();
      return gained;
    },

    reset: function () {
      var keep = api.data.settings, iap = api.data.iap;   // 결제 내역은 초기화해도 유지
      api.data = fresh();
      api.data.settings = keep;
      api.data.iap = iap;
      api.save();
    },
  };
  return api;
})();
