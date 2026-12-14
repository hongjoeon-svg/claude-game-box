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

  // ---- 퇴사(환생) -----------------------------------------------------------
  // 본사 빌딩을 한 번이라도 갈면 퇴사 가능. 코인·업그레이드는 초기화, 대신 '자유 포인트'
  // 받는 포인트 = floor( (이번 회사에서 번 총 코인 ÷ divisor) ^ exponent )
  prestige: {
    divisor: 1e9,
    exponent: 0.5,
    // 자유 포인트로 사는 영구 업그레이드. 가격 = ceil(baseCost × growth^레벨)
    perks: {
      salary:   { name: '연봉 협상',     desc: '모든 코인 보상',        baseCost: 1, growth: 1.6, per: 0.5,  maxLevel: null },
      sharpen:  { name: '장인의 칼날',   desc: '파쇄 속도',            baseCost: 1, growth: 1.6, per: 0.5,  maxLevel: null },
      knowhow:  { name: '자동화 노하우', desc: '자동 투입 속도',        baseCost: 2, growth: 1.7, per: 0.5,  maxLevel: null },
      severance:{ name: '퇴직금',        desc: '새 회사 시작 코인',     baseCost: 2, growth: 2.2, base: 2000, mult: 12, maxLevel: 6 },
      headhunt: { name: '헤드헌팅',      desc: '처음부터 높은 티어로 입사', baseCost: 4, growth: 3,  maxLevel: 3 },
      nightowl: { name: '칼퇴 본능',     desc: '오프라인 수익 효율',     baseCost: 2, growth: 1.8, per: 0.1,  maxLevel: 5 },
    },
  },

  // ---- 회사 테마 (퇴사할 때마다 다음 회사로. 끝까지 가면 처음부터 반복) ---------------
  // 색감과 물건 이름만 바뀜. items 에 없는 물건은 기본 이름 그대로
  themes: [
    {
      id: 'sme', type: '중소기업', company: '(주)대충물산', motto: ['오늘 할 일을', '내일의 나에게'],
      pal: { wall0: '#2e3b4e', wall1: '#233042', floor: '#1a2230', sky0: '#141a33', sky1: '#3a2c5a', accent: '#ff8a3d', body0: '#3a3f4b', body1: '#24272f', feeder0: '#4dabf7', feeder1: '#1971c2' },
      items: {},
    },
    {
      id: 'startup', type: '스타트업', company: '(주)혁신팩토리', motto: ['우리는 가족입니다', '(야근도 가족처럼)'],
      pal: { wall0: '#3b2f63', wall1: '#2a2148', floor: '#1d1733', sky0: '#1b1440', sky1: '#5b2a6e', accent: '#20c997', body0: '#2f3650', body1: '#1e2235', feeder0: '#63e6be', feeder1: '#0ca678' },
      items: {
        postit: { name: '회고 포스트잇', flavor: 'Keep / Problem / 퇴사' },
        report: { name: '피치덱 v27', flavor: '투자 유치 D-1' },
        minutes: { name: '스탠드업 회의록', flavor: '15분이라며 (1시간째)' },
        nightpad: { name: 'OKR 시트', flavor: '목표 달성률 3%' },
        chat: { name: '슬랙 멘션', flavor: '@channel 다들 보셨죠?' },
        mail: { name: '노션 알림 999+', flavor: '페이지를 수정했습니다' },
        excel: { name: '지표 대시보드', flavor: '리텐션이 이상해요' },
        chair: { name: '짐볼 의자', flavor: '자세 교정 (효과 없음)' },
        printer: { name: '3D 프린터', flavor: '출력 실패 47%' },
        board: { name: '칸반 보드', flavor: 'Doing에만 87개' },
        pantry: { name: '스낵바', flavor: '그래놀라만 남음' },
        meeting: { name: '폰부스', flavor: '통화 중 (3시간째)' },
        elevator: { name: '공유오피스 출입문', flavor: '카드 미등록' },
        hq: { name: '공유오피스 빌딩', flavor: '월세 3배 인상' },
      },
    },
    {
      id: 'chaebol', type: '대기업', company: '대한그룹 본사', motto: ['고객 감동', '직원은 감동 중'],
      pal: { wall0: '#1f2f4a', wall1: '#162238', floor: '#101827', sky0: '#0c1428', sky1: '#24375e', accent: '#fcc419', body0: '#343b4a', body1: '#1f2430', feeder0: '#ffd43b', feeder1: '#e8a400' },
      items: {
        postit: { name: '결재 메모', flavor: '검토 바람 (전무님)' },
        report: { name: '주간보고서', flavor: '보고를 위한 보고' },
        minutes: { name: '임원 회의록', flavor: '말씀 잘 들었습니다' },
        nightpad: { name: '품의서', flavor: '결재 라인 11단계' },
        chat: { name: '그룹웨어 쪽지', flavor: '전 직원 필독' },
        mail: { name: '인사팀 메일', flavor: '평가 시즌 안내' },
        excel: { name: '실적 집계표', flavor: '목표 대비 98.9%' },
        chair: { name: '임원 의자', flavor: '앉으면 승진?' },
        printer: { name: '복합기', flavor: '출력 대기 47건' },
        board: { name: '전략 보드', flavor: 'Vision 2030 (2031)' },
        pantry: { name: '사내 카페', flavor: '줄 30명' },
        meeting: { name: '대회의실', flavor: '보고 리허설 중' },
        elevator: { name: '임원 전용 엘리베이터', flavor: '직원 탑승 금지' },
        hq: { name: '그룹 사옥', flavor: '퇴사각 120%' },
      },
    },
    {
      id: 'public', type: '공기업', company: '한국무사안일공사', motto: ['규정대로', '전례대로'],
      pal: { wall0: '#2f4038', wall1: '#22302a', floor: '#18211d', sky0: '#121c1a', sky1: '#2f4a3a', accent: '#94d82d', body0: '#3d4440', body1: '#262b28', feeder0: '#a9e34b', feeder1: '#5c940d' },
      items: {
        postit: { name: '인수인계 메모', flavor: '전임자 연락 두절' },
        report: { name: '공문', flavor: '협조 요청 (재재요청)' },
        minutes: { name: '회의 결과 보고', flavor: '추후 재논의' },
        nightpad: { name: '기안문', flavor: '예산 없음' },
        chat: { name: '내부 메신저', flavor: '감사 대비 자료 요청' },
        mail: { name: '공람 문서 999+', flavor: '확인 후 서명 바람' },
        excel: { name: '예산 집행표', flavor: '불용액 발생' },
        chair: { name: '팔걸이 없는 의자', flavor: '직급 미달' },
        printer: { name: '도트 프린터', flavor: '지지직… (1998년산)' },
        board: { name: '업무 분장표', flavor: '담당자: 미정' },
        pantry: { name: '휴게실', flavor: '녹차 티백 1개' },
        meeting: { name: '세미나실', flavor: '외부 강사 대기 중' },
        elevator: { name: '화물용 엘리베이터', flavor: '정원 초과' },
        hq: { name: '본청 청사', flavor: '정년 보장 (퇴사함)' },
      },
    },
    {
      id: 'global', type: '외국계', company: '글로벌시너지코리아', motto: ['Synergy!', 'Alignment!'],
      pal: { wall0: '#3a3a44', wall1: '#2a2a33', floor: '#1c1c23', sky0: '#15151f', sky1: '#40304a', accent: '#ff6b6b', body0: '#3b3d46', body1: '#24252c', feeder0: '#ff8787', feeder1: '#e03131' },
      items: {
        postit: { name: 'To-do 메모', flavor: 'Action item 37개' },
        report: { name: 'Weekly Report', flavor: 'ASAP 부탁드립니다' },
        minutes: { name: 'Global Call 노트', flavor: '새벽 2시 미팅' },
        nightpad: { name: 'Expense 정산', flavor: '영수증 분실' },
        chat: { name: 'Teams 알림', flavor: 'Quick sync 가능?' },
        mail: { name: '본사 메일 999+', flavor: 'Per my last email' },
        excel: { name: 'Forecast 시트', flavor: '#N/A #N/A' },
        chair: { name: '스탠딩 데스크', flavor: '앉고 싶다' },
        printer: { name: '보안 프린터', flavor: '사원증 태그 실패' },
        board: { name: 'Roadmap 보드', flavor: 'Q3 → Q4 → Next year' },
        pantry: { name: 'Pantry', flavor: '카페인 고갈' },
        meeting: { name: 'Huddle Room', flavor: "Let's take it offline" },
        elevator: { name: '출입 게이트', flavor: 'Access denied' },
        hq: { name: 'APAC 헤드쿼터', flavor: 'Restructuring 진행 중' },
      },
    },
  ],

  // ---- 오프라인(방치) 수익 -------------------------------------------------
  // 앱을 꺼둔 동안: (자동 투입기 기준 초당 수익) × efficiency × 꺼둔 시간(최대치까지)
  offline: {
    minSeconds: 60,       // 이보다 짧게 비우면 팝업 없음
    efficiency: 0.5,      // 켜놓고 방치할 때 대비 효율 (광고 보면 2배)
  },

  // ---- 보상형 광고 (지금은 가짜 광고. ads.js 참고) ---------------------------
  ads: {
    fakeSeconds: 3,        // 가짜 광고 길이(초)
    offlineMult: 2,        // 복귀 팝업: 광고 보면 오프라인 수익 ×2
    boostMult: 2,          // 광고 보면 파쇄 속도 ×2
    boostSeconds: 180,     //   ...3분 동안
    boostCooldownSec: 60,  // 부스트가 끝나고 다시 볼 수 있을 때까지(초)
  },

  // ---- 인앱 결제 (지금은 자리만. iap.js 참고) ---------------------------------
  // productId 는 App Store Connect 에 등록할 ID 와 맞추세요
  iap: {
    removeAds: { productId: 'quitshredder.removeads', price: '₩5,900', coinMult: 2 },
    feederPlus: { productId: 'quitshredder.feederplus', price: '₩2,900', max: 3 }, // 하나당 투입기 한 줄 추가(속도 +100%)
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
