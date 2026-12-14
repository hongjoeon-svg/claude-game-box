/* =========================================================================
 * 퇴사각 파쇄기 — 밸런스 설정 파일
 * 가격·성장 배율·물건 HP·보상 같은 숫자는 전부 여기 모여 있습니다.
 * 이 파일만 고치고 새로고침하면 게임에 바로 반영됩니다.
 * (tools/simulate.js 도 이 파일을 그대로 읽어서 시뮬레이션합니다)
 * ========================================================================= */
var CONFIG = {
  // ---- 물건 등장 ----------------------------------------------------------
  spawn: {
    interval: 0.9,      // 선반(결재 대기)에 물건이 새로 떨어지는 간격(초)
    shelfMax: 5,        // 선반에 쌓일 수 있는 최대 개수 (가득 차면 잠시 멈춤)
    tierWeightDecay: 0.35, // 최고 티어보다 한 단계 낮은 물건은 등장 비중 ×0.35, 두 단계 낮으면 ×0.35² …
  },

  // ---- 파쇄기 -------------------------------------------------------------
  hopper: {
    manualMax: 3,       // 손으로 넣을 때 파쇄기 입구에 대기할 수 있는 최대 개수(파쇄 중 포함)
    autoMax: 2,         // 자동 투입기는 입구에 이 개수 미만일 때만 넣음 (손으로 넣을 자리를 남겨둠)
  },
  push: {
    seconds: 0.12,      // 파쇄기를 탭하면 '꾹 밀어넣기': 칼날 n초 분량을 즉시 추가로 깎음
  },

  // ---- 업그레이드 -----------------------------------------------------------
  // 가격 = baseCost × growth^(현재 레벨)
  upgrades: {
    blade: {
      name: '칼날 강도', desc: '파쇄 속도가 빨라져요',
      baseCost: 10, growth: 1.29,
      baseDps: 4,         // Lv.0 초당 파쇄량 (물건 HP를 1초에 이만큼 깎음)
      dpsGrowth: 1.16,    // 레벨당 파쇄량 배율
      milestoneEvery: 10, // 이 레벨마다 '숫돌 갈기' 보너스
      milestoneMult: 2,   //   → 파쇄량 추가 ×2
    },
    mouth: {
      name: '입구 크기', desc: '더 큰 물건을 넣을 수 있어요 (새 티어 해금)',
      costs: [1200, 1.2e5, 2.5e7, 8e9],   // Lv.1~4 가격 (Lv = 해금된 티어 - 1)
      widths: [96, 122, 150, 182, 222],    // 레벨별 입구 폭 (화면 단위)
    },
    feeder: {
      name: '자동 투입기', desc: '가만히 있어도 알아서 넣어요',
      baseCost: 40, growth: 1.48,
      ratePerLevel: 0.35,  // 레벨당 초당 자동 투입 개수
      milestoneEvery: 10,  // 이 레벨마다 '컨베이어 증설' 보너스
      milestoneMult: 2,    //   → 투입 속도 추가 ×2
      visualPerSec: 3,     // 초당 이보다 많이 넣으면 화면에는 묶음(×N)으로 보여줌 (계산은 동일)
    },
    combo: {
      name: '콤보', desc: '손으로 연달아 넣으면 보상 배수 UP',
      baseCost: 150, growth: 3.4, maxLevel: 15,
      stacksPerLevel: 3,    // 레벨당 최대 콤보 +3
      windowPerLevel: 0.1,  // 레벨당 콤보 유지 시간 +0.1초
    },
    overtime: {
      name: '퇴근 보너스', desc: '앱을 꺼도 더 오래 벌어요',
      baseCost: 300, growth: 6, maxLevel: 6,
      baseHours: 2,        // 오프라인 수익 기본 최대 시간
      hoursPerLevel: 1,    // 레벨당 +1시간 → Lv.6 이면 최대 8시간
    },
  },

  // ---- 콤보 ---------------------------------------------------------------
  // 손으로 넣을 때마다 +1. window 초 안에 다음 걸 안 넣으면 끊김 (파쇄기 탭으로도 유지됨)
  // 배수 = 1 + perStack × 콤보수 (최대 콤보 = baseMaxStacks + 레벨 × stacksPerLevel)
  combo: {
    window: 2.4,
    perStack: 0.04,
    baseMaxStacks: 5,
  },

  // ---- 본사 빌딩 (티어 5 보스) -------------------------------------------------
  boss: {
    respawnSec: 90,       // 갈고 나서 다음 빌딩이 올 때까지(초)
  },

  // ---- 오프라인(방치) 수익 -------------------------------------------------
  // 앱을 꺼둔 동안: (자동 투입기 기준 초당 수익) × efficiency × 꺼둔 시간(최대치까지)
  offline: {
    minSeconds: 60,       // 이보다 짧게 비우면 팝업 없음
    efficiency: 0.5,      // 켜놓고 방치할 때 대비 효율 (광고 보면 2배)
  },

  // ---- 저장 ---------------------------------------------------------------
  save: {
    key: 'quitShredder.save.v1',
    autoSaveSec: 10,    // 자동저장 간격(초). 앱이 백그라운드로 갈 때도 저장
  },

  // ---- 재질: 흔들림·진동·파티클 양 --------------------------------------------
  // hardness 0~1: 클수록 모터가 버거워하고(소리 낮아짐) 화면/진동이 강해짐
  materials: {
    paper:    { name: '종이',     hardness: 0.10, particles: 46 },
    digital:  { name: '디지털',   hardness: 0.25, particles: 40 },
    plastic:  { name: '플라스틱', hardness: 0.45, particles: 38 },
    metal:    { name: '금속',     hardness: 0.80, particles: 34 },
    concrete: { name: '콘크리트', hardness: 1.00, particles: 30 },
  },

  // ---- 파쇄 대상 -----------------------------------------------------------
  // hp: 갈리는 데 필요한 양 / value: 다 갈면 받는 코인 / weight: 같은 티어 안에서 등장 비중
  // w,h: 화면에 그려지는 크기(기준 폭 390 기준 단위)
  tiers: [
    { id: 1, name: '사무용품' },
    { id: 2, name: '디지털 스트레스' },
    { id: 3, name: '사무실 가구' },
    { id: 4, name: '공간' },
    { id: 5, name: '최종 보스' },
  ],
  items: [
    { id: 'postit',  tier: 1, name: '포스트잇',   flavor: 'ASAP!!! (3주 전)',        hp: 1, value: 1, weight: 1.2, material: 'paper',   w: 54, h: 54 },
    { id: 'report',  tier: 1, name: '보고서',     flavor: '수정_최종_진짜최종.hwp',  hp: 2, value: 2, weight: 1.0, material: 'paper',   w: 52, h: 70 },
    { id: 'minutes', tier: 1, name: '회의록',     flavor: '결론 없음 x3',            hp: 3, value: 3, weight: 0.9, material: 'paper',   w: 54, h: 70 },
    { id: 'nightpad',tier: 1, name: '야근 결재판', flavor: '오늘도 반려',            hp: 6, value: 6, weight: 0.6, material: 'plastic', w: 60, h: 78 },

    { id: 'chat',    tier: 2, name: '단톡방 알림',   flavor: '부장님이 사진을 보냈습니다', hp: 28, value: 40,  weight: 1.1, material: 'digital', w: 78, h: 58 },
    { id: 'mail',    tier: 2, name: '메일함 999+',   flavor: '전체회신 금지 (전체회신)',  hp: 45, value: 65,  weight: 1.0, material: 'digital', w: 74, h: 58 },
    { id: 'excel',   tier: 2, name: '엑셀 수식 오류', flavor: '#REF! #REF! #REF!',        hp: 70, value: 100, weight: 0.8, material: 'digital', w: 80, h: 66 },

    { id: 'chair',   tier: 3, name: '사무실 의자',   flavor: '삐걱… 부장님 의자 아님',     hp: 700,  value: 1400, weight: 1.1, material: 'metal',   w: 78, h: 100 },
    { id: 'printer', tier: 3, name: '프린터',        flavor: '용지 걸림 (영원히)',         hp: 1000, value: 2000, weight: 1.0, material: 'plastic', w: 96, h: 80 },
    { id: 'board',   tier: 3, name: '화이트보드',    flavor: '지우지 마시오 (3년째)',      hp: 1500, value: 3000, weight: 0.8, material: 'metal',   w: 104, h: 92 },

    { id: 'pantry',  tier: 4, name: '탕비실',        flavor: '믹스커피 0개 남음',          hp: 2.0e4, value: 5.0e4,  weight: 1.1, material: 'concrete', w: 118, h: 104 },
    { id: 'meeting', tier: 4, name: '회의실',        flavor: '예약 꽉 참 (회의는 안 함)',  hp: 3.2e4, value: 8.0e4,  weight: 1.0, material: 'concrete', w: 122, h: 104 },
    { id: 'elevator',tier: 4, name: '엘리베이터',    flavor: '닫힘 버튼 고장',             hp: 5.0e4, value: 1.25e5, weight: 0.8, material: 'metal',    w: 100, h: 116 },

    // 본사 빌딩: 선반에만 가끔 등장(자동 투입기는 못 넣음). 처음 갈면 엔딩
    { id: 'hq',      tier: 5, name: '본사 빌딩',     flavor: '퇴사각 100%',               hp: 2.5e8, value: 5.0e9,  weight: 0,   material: 'concrete', w: 140, h: 190, boss: true },
  ],
};

if (typeof module !== 'undefined') module.exports = CONFIG;
