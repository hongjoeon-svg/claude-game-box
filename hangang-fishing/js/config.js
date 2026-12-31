/*
 * 한강 낚시왕 — 밸런스 설정 (이 파일만 고치면 수치 조정이 됩니다)
 *
 * 단위 메모
 *  - 시간: 초
 *  - 거리 d: 0(발밑) ~ 1(최대 사거리)로 정규화한 값. 화면에 보이는 m는 d × cast.maxMeters
 *  - 텐션: 0 ~ 1. 1에 닿으면 줄이 끊어짐
 *  - 무게: kg
 */
window.CONFIG = {
  // ── 던지기 ───────────────────────────────────────────────
  cast: {
    gaugePeriod: 1.3,     // 파워 게이지가 0→최대→0 왕복하는 시간
    minDistance: 0.12,    // 살짝만 눌러도 날아가는 최소 거리 (d)
    flightTime: 0.85,     // 찌가 날아가는 시간
    maxMeters: 40,        // d = 1일 때 표시되는 거리(m)
  },

  // ── 낚싯대 업그레이드 ─────────────────────────────────────
  // values[레벨] = 그 레벨의 수치 (0레벨 = 처음 상태)
  // costs[레벨] = 그 레벨에서 다음 레벨로 올리는 가격 (코인)
  upgrades: {
    castRange: {
      name: '낚싯대 · 비거리',
      icon: '🎯',
      desc: '더 멀리 던지면 크고 귀한 물고기가 와요',
      values: [0.65, 0.75, 0.85, 0.93, 1.0],   // 최대 사거리 배수 (1 = 화면 끝 근처)
      costs: [120, 350, 800, 1800],
      fmt: (v) => Math.round(v * 40) + 'm',     // 화면 표시용 (cast.maxMeters와 맞춤)
    },
    tensionLimit: {
      name: '낚싯줄 · 내구도',
      icon: '🧵',
      desc: '텐션이 천천히 차올라 줄이 덜 끊겨요',
      values: [1.0, 1.15, 1.3, 1.5, 1.75, 2.05, 2.4],  // 텐션 상승량을 이 값으로 나눔
      costs: [100, 300, 700, 1600, 4000, 9000],
      fmt: (v) => '×' + v.toFixed(2),
    },
    reelSpeed: {
      name: '릴 · 감기 속도',
      icon: '⚙️',
      desc: '물고기를 더 빨리 끌어와요',
      values: [5.5, 6.3, 7.1, 8.0, 9.0, 10.2, 11.5],   // 감기 속도 (m/초)
      costs: [100, 300, 700, 1600, 4000, 9000],
      fmt: (v) => v.toFixed(1) + 'm/s',
    },
    coolerCap: {
      name: '아이스박스 · 용량',
      icon: '🧊',
      desc: '더 많이 담아야 항구에 덜 왔다 갔다 해요',
      values: [8, 12, 18, 28, 40, 60, 90],             // 최대 무게 (kg)
      costs: [150, 400, 900, 2000, 5000, 11000],
      fmt: (v) => v + 'kg',
    },
  },

  // ── 아이스박스 ──────────────────────────────────────────
  cooler: {
    warnRatio: 0.8,       // 이 비율 이상 차면 '항구로 갈까요?' 물어봄 (한 번 나간 사이 1회)
  },

  // ── 무기 (물고기가 수면 위로 점프할 때 탭해서 쏨) ─────────────
  // price: 구매 가격 (0이면 처음부터 보유)
  // damage: 맞히면 남은 거리를 이만큼(m) 줄임 (보스전에서는 HP 데미지)
  // stun: 맞은 물고기가 기절해서 저항 못 하는 시간
  // cooldown: 다시 쏠 수 있을 때까지 시간
  // radius: 물고기에서 이 거리(px) 안을 탭하면 명중 — 클수록 맞히기 쉬움
  // speed: 발사체 속도 (px/초)
  // trick: 한 번 맞힐 때마다 판매가 배수에 더해지는 값 (트릭샷 보너스)
  // unlock: 이 지역을 열어야 살 수 있음 (4단계 지역과 연결)
  weapons: {
    harpoon: {
      name: '작살', icon: '🔱', price: 150,
      damage: 4, stun: 0.8, cooldown: 1.0, radius: 34, speed: 1100, trick: 0.5,
      desc: '한 방이 묵직한 기본 무기',
    },
    slingshot: {
      name: '새총', icon: '🪨', price: 600,
      damage: 1.5, stun: 0.3, cooldown: 0.3, radius: 40, speed: 900, trick: 0.25,
      desc: '약하지만 연사가 빨라요',
    },
    watergun: {
      name: '물대포', icon: '💦', price: 1500,
      damage: 2.5, stun: 0.6, cooldown: 0.45, radius: 54, speed: 1300, trick: 0.3,
      desc: '넓게 쏴서 맞히기 쉬워요',
    },
    netgun: {
      name: '그물총', icon: '🕸️', price: 3500,
      damage: 7, stun: 1.6, cooldown: 2.0, radius: 72, speed: 750, trick: 0.8,
      desc: '느리지만 크게 덮쳐서 꽉 잡아요',
    },
    rocket: {
      name: '로켓 작살', icon: '🚀', price: 9000,
      damage: 14, stun: 1.2, cooldown: 1.5, radius: 64, speed: 1000, trick: 1.2,
      desc: '최종 병기. 쾅!', unlock: 'deepsea', lockText: '심해 해금 후',
    },
  },

  // ── 트릭샷 ──────────────────────────────────────────────
  trick: {
    jumpTime: 1.3,        // 물고기가 공중에 떠 있는 시간
    jumpHeight: 150,      // 점프 높이 (가까울수록 이 값에 가까움)
    forceJumpAt: 0.6,     // 점프를 한 번도 안 했으면 남은 거리가 이 비율 아래일 때 강제 점프
    maxMult: 4,           // 판매가 배수 최대치
    slowmo: 0.3,          // 명중 시 슬로모션 시간 (실제 초)
    slowmoScale: 0.3,     // 슬로모션 중 시간 배속
  },

  // ── 경제 ────────────────────────────────────────────────
  // ── 변종 & 도감 ─────────────────────────────────────────
  // 물고기를 잡을 때마다 변종이 정해짐 (chance 합 = 1). 판매가 × priceMul
  variants: {
    normal: { name: '일반', chance: 0.90, priceMul: 1, prefix: '' },
    rare:   { name: '희귀', chance: 0.08, priceMul: 2.5, prefix: '💎 ' },
    golden: { name: '황금', chance: 0.02, priceMul: 6, prefix: '✨ ' },
  },
  dex: {
    // 지역 물고기를 전부(변종 상관없이) 한 번씩 잡으면 받는 보상
    regionReward: { hangang: 800, westsea: 2500, eastsea: 7000, deepsea: 18000 },
    rareReward: 30000,    // 모든 물고기의 💎희귀 변종을 잡으면
    goldenReward: 100000, // 모든 물고기의 ✨황금 변종을 잡으면
  },

  // ── 튜토리얼 ────────────────────────────────────────────
  tutorial: {
    firstWait: 2.2,       // 첫 입질까지 기다리는 시간 (가짜 입질 없음)
    firstBiteMul: 2.2,    // 첫 입질 탭 제한 시간 배수
    firstFish: 'bungeo',  // 첫 물고기 고정
  },

  // ── 광고 (6단계: 지금은 가짜 광고, 실제 SDK는 js/ads.js 의 연결 지점에) ──
  ads: {
    enabled: true,
    rewardedSeconds: 5,      // 가짜 보상형 광고 길이(초)
    sellMul: 2,              // 광고 보고 팔면 판매가 배수
    reviveWindow: 7,         // 놓친 물고기 '다시 잡기' 버튼이 떠 있는 시간(초)
    reviveMinKgRatio: 0,     // 이 비율(최대 무게 대비) 이상인 물고기만 되살리기 제안 (0 = 전부)
    interstitialEvery: 3,    // 항구에서 낚시하러 나갈 때 N번에 한 번 전면 광고
    interstitialMinPlay: 180,// 처음 이 시간(초) 동안은 전면 광고 없음
    interstitialSeconds: 5,  // 가짜 전면 광고 길이
    interstitialSkipAfter: 3,// 이 시간 뒤부터 닫기 가능
    removeAdsSkipsRewarded: true, // 광고 제거 구매자는 보상형 광고 없이 바로 보상
  },

  // ── 인앱 결제 (6단계: 지금은 테스트 결제, 실제 SDK는 js/iap.js 의 연결 지점에) ──
  // productId 는 App Store Connect 에 만든 상품 ID 와 같아야 함. price 는 표시용 (실제 가격은 스토어가 알려줌)
  iap: {
    removeAds: {
      productId: 'com.hangangfishing.removeads', name: '광고 제거', icon: '🚫',
      price: '₩3,300', desc: '전면 광고가 사라지고\n보상형 광고는 바로 보상!',
    },
    starterPack: {
      productId: 'com.hangangfishing.starterpack', name: '스타터팩', icon: '🎁',
      price: '₩5,500', desc: '코인 15,000 + 새총\n+ 아이스박스 2단계',
      coins: 15000, weapon: 'slingshot', upgrades: { coolerCap: 2 },
    },
  },

  economy: {
    startCoins: 0,        // 처음 시작 코인
    // 트릭샷으로 맞힌 물고기 판매가 = 기본 판매가 × (1 + 맞힌 무기 trick 합) (최대 trick.maxMult)
    // 물고기 판매가 = basePrice + pricePerKg × 무게 (물고기 설정 참고), 반올림
  },

  // ── 입질 ────────────────────────────────────────────────
  bite: {
    waitMin: 1.8,         // 찌가 떨어진 뒤 진짜 입질까지 최소 대기
    waitMax: 5.0,         // 최대 대기
    nibbleMax: 3,         // 가짜 입질(찌 깔짝) 최대 횟수 — 이때 탭하면 헛챔질
    window: 0.85,         // 진짜 입질 후 탭해야 하는 제한 시간 (물고기별 배수 적용)
  },

  // ── 릴링 미니게임 ────────────────────────────────────────
  reel: {
    startTension: 0.30,   // 챔질 직후 텐션
    holdTensionRate: 1.0, // 누르고 있을 때 텐션 상승 배수 (물고기 tensionGain에 곱함)
    struggleTensionMul: 2.6, // 물고기가 저항(파닥) 중일 때 누르면 텐션 상승 배수
    releaseDecay: 0.55,   // 손을 뗐을 때 텐션 감소 (초당)
    struggleReleaseDecay: 0.32, // 저항 중 손을 뗐을 때 텐션 감소 (줄이 풀려나가서 덜 줄어듦)
    struggleReelMul: 0.35, // 저항 중 감기 효율 (0.35 = 35% 속도로만 감김)
    calmDrift: 0.25,      // 손을 뗐을 때 평상시 물고기가 도망가는 속도 비율 (pullSpeed에 곱함)
    reelMulLow: 0.5,      // 텐션 0일 때 감기 속도 배수 (줄이 느슨하면 잘 안 감김)
    reelMulHigh: 1.4,     // 텐션 1일 때 감기 속도 배수 (팽팽할수록 빨리 감김 = 위험과 보상)
    telegraph: 0.45,      // 물고기가 저항하기 직전 경고 표시 시간
    slackThreshold: 0.12, // 이 텐션 아래로 내려가면 '줄 느슨함'
    slackLimit: 1.8,      // 느슨한 상태가 이 시간 이상 지속되면 바늘이 빠짐
    catchMeters: 0.6,     // 남은 거리가 이 이하가 되면 낚아 올림
    dangerZone: 0.8,      // 텐션 게이지에서 빨간 구간 시작
  },

  // ── 지역 ────────────────────────────────────────────────
  // bossUnlock: 이 지역에서 이만큼 잡으면 보스 도전 가능
  // boss: 처치하면 다음 지역이 열림 (bosses 참고)
  // theme: 배경 종류 (scene.js)
  regions: [
    {
      id: 'hangang', name: '한강', theme: 'hangang', bossUnlock: 6, boss: 'giantCatfish',
      desc: '도심 속 낚시터. 붕어부터 쏘가리까지',
      fish: ['bungeo', 'nuchi', 'ingeo', 'megi', 'sogari', 'gangjunchi'],
    },
    {
      id: 'westsea', name: '서해 갯벌', theme: 'westsea', bossUnlock: 8, boss: 'angryOctopus',
      desc: '노을 지는 갯벌. 게와 주꾸미가 우글우글',
      fish: ['mangdung', 'sungeo', 'jukkumi', 'kkotge', 'ureok', 'gwangeo'],
    },
    {
      id: 'eastsea', name: '동해 바다', theme: 'eastsea', bossUnlock: 10, boss: 'giantSquid',
      desc: '깊고 푸른 바다. 힘센 녀석들 주의',
      fish: ['godeungeo', 'dorumuk', 'ojingeo', 'bokeo', 'chamdom', 'munoe', 'bangeo'],
    },
    {
      id: 'deepsea', name: '심해', theme: 'deepsea', bossUnlock: 12, boss: 'unknown',
      desc: '빛이 닿지 않는 곳. 무언가가 기다린다',
      fish: ['angler', 'haepari', 'blobfish', 'isopod', 'sangalchi', 'coelacanth'],
    },
  ],

  // ── 물고기 ───────────────────────────────────────────────
  // rarity: 등장 가중치 (클수록 자주)
  // minDist: 이 거리(d) 이상 던져야 등장
  // weight: [최소, 최대] kg — 멀리 던질수록 큰 개체가 나올 확률 ↑
  // tensionGain: 누르고 있을 때 초당 텐션 상승량 (기본)
  // pullSpeed: 물고기가 끌고 가는 속도 (m/초)
  // struggleEvery: 저항 사이 간격 [최소, 최대]
  // struggleDur: 저항 지속 시간 [최소, 최대]
  // biteWindowMul: 입질 탭 제한시간 배수 (작을수록 빨리 탭해야 함)
  // jumpChance: 저항할 때마다 수면 위로 점프할 확률 (점프 중에 무기로 트릭샷)
  // basePrice / pricePerKg: 판매가 = basePrice + pricePerKg × kg
  fish: {
    bungeo: {
      name: '붕어',
      rarity: 60,
      minDist: 0,
      weight: [0.2, 0.9],
      tensionGain: 0.22,
      pullSpeed: 1.8,
      struggleEvery: [2.4, 3.8],
      struggleDur: [0.7, 1.2],
      biteWindowMul: 1.15,
      jumpChance: 0.35,
      basePrice: 20,
      pricePerKg: 30,
      grade: '흔함',
      // 생김새
      look: {
        bodyH: 0.56, colorTop: '#6b5a2e', color: '#b99a4a', belly: '#efe2a8',
        fin: '#8a6f33', outline: '#2c2416', fins: 'round', pattern: 'scales', face: 'shock',
      },
      quotes: [
        '아직 출근 안 했는데…',
        '붕어빵 아니라고요!',
        '오늘 점심 약속 있었는데…',
        '3초 전 일은 기억 안 나요. 근데 이건 기억할 듯.',
      ],
    },
    ingeo: {
      name: '잉어',
      rarity: 32,
      minDist: 0.3,
      weight: [1.5, 5.5],
      tensionGain: 0.27,
      pullSpeed: 2.6,
      struggleEvery: [1.8, 3.0],
      struggleDur: [1.0, 1.7],
      biteWindowMul: 1.0,
      jumpChance: 0.45,
      basePrice: 60,
      pricePerKg: 25,
      grade: '보통',
      look: {
        bodyH: 0.48, colorTop: '#b8461f', color: '#ee8a3a', belly: '#ffe0b0',
        fin: '#d0602a', outline: '#3a1a0c', fins: 'round', pattern: 'scales', whiskers: true, face: 'smug',
      },
      quotes: [
        '나 이래 봬도 과장이야!',
        '비늘 관리 받은 지 얼마 안 됐다고…',
        '여의도 가는 길이었는데요?',
        '연못 출신이라고 무시하지 마라.',
      ],
    },
    sogari: {
      name: '쏘가리',
      rarity: 10,
      minDist: 0.55,
      weight: [0.6, 2.2],
      tensionGain: 0.32,
      pullSpeed: 3.2,
      struggleEvery: [1.4, 2.4],
      struggleDur: [0.6, 1.1],
      biteWindowMul: 0.75,
      jumpChance: 0.6,
      basePrice: 150,
      pricePerKg: 80,
      grade: '희귀',
      look: {
        bodyH: 0.40, colorTop: '#6a6a22', color: '#c9b046', belly: '#f4ecc0',
        fin: '#8d7a2a', outline: '#24220c', fins: 'spiky', pattern: 'spots', face: 'angry',
      },
      quotes: [
        '내가 바로 한강의 쏘가리다!',
        '가시 조심해, 진짜로.',
        '오늘 운 좋은 줄 알아라.',
        '사진 찍을 거면 왼쪽 얼굴로 부탁해.',
      ],
    },
    // ── 한강 추가 ──
    nuchi: {
      name: '누치', rarity: 34, minDist: 0.12, weight: [0.5, 2.0],
      tensionGain: 0.24, pullSpeed: 2.2, struggleEvery: [2.0, 3.4], struggleDur: [0.8, 1.3],
      biteWindowMul: 1.05, jumpChance: 0.4, basePrice: 40, pricePerKg: 25, grade: '흔함',
      look: { bodyH: 0.36, colorTop: '#6d7885', color: '#b9c3cc', belly: '#eef2f5', fin: '#8a95a1', outline: '#232a31', fins: 'round', pattern: 'scales', face: 'sad' },
      quotes: ['저 누치예요. 누구냐고 묻지 마세요.', '잉어랑 헷갈리면 서운해요…', '오늘따라 미끼가 맛있더라니'],
    },
    megi: {
      name: '메기', rarity: 18, minDist: 0.35, weight: [1.0, 4.0],
      tensionGain: 0.29, pullSpeed: 2.8, struggleEvery: [1.8, 3.0], struggleDur: [1.0, 1.6],
      biteWindowMul: 0.95, jumpChance: 0.3, basePrice: 80, pricePerKg: 30, grade: '보통',
      look: { bodyH: 0.34, colorTop: '#2f3328', color: '#5b6150', belly: '#c9c7ae', fin: '#3f4436', outline: '#161812', fins: 'round', pattern: 'none', whiskers: 'long', face: 'smug' },
      quotes: ['수염 관리가 제일 힘들어.', '우리 아빠 알아? 한강에서 좀 유명한데.', '비 오는 날엔 나 건들지 마라.'],
    },
    gangjunchi: {
      name: '강준치', rarity: 12, minDist: 0.5, weight: [1.0, 3.5],
      tensionGain: 0.31, pullSpeed: 3.4, struggleEvery: [1.4, 2.4], struggleDur: [0.7, 1.2],
      biteWindowMul: 0.8, jumpChance: 0.55, basePrice: 110, pricePerKg: 45, grade: '희귀',
      look: { bodyH: 0.28, colorTop: '#5d7590', color: '#c5d3df', belly: '#f4f8fb', fin: '#7c8fa3', outline: '#1d2733', fins: 'round', pattern: 'scales', face: 'angry' },
      quotes: ['내 턱 각도 봤어? 이게 강준치다.', '한강 최강 포식자 등장!', '방금 그건 일부러 물어준 거야.'],
    },

    // ── 서해 갯벌 ──
    mangdung: {
      name: '망둥어', rarity: 50, minDist: 0, weight: [0.1, 0.4],
      tensionGain: 0.26, pullSpeed: 2.2, struggleEvery: [1.8, 3.0], struggleDur: [0.6, 1.0],
      biteWindowMul: 1.1, jumpChance: 0.5, basePrice: 60, pricePerKg: 120, grade: '흔함',
      look: { bodyH: 0.34, colorTop: '#5a4a33', color: '#9c8562', belly: '#e3d5b5', fin: '#7a6748', outline: '#241c10', fins: 'round', pattern: 'spots', face: 'shock' },
      quotes: ['망둥어가 뛰니까 꼴뚜기도 뛴다던데…', '갯벌 점프 대회 1등이었는데!', '눈이 위에 붙어서 위만 봤어요.'],
    },
    sungeo: {
      name: '숭어', rarity: 34, minDist: 0.2, weight: [1.0, 3.0],
      tensionGain: 0.3, pullSpeed: 3.0, struggleEvery: [1.6, 2.6], struggleDur: [0.8, 1.3],
      biteWindowMul: 0.95, jumpChance: 0.75, basePrice: 130, pricePerKg: 50, grade: '보통',
      look: { bodyH: 0.34, colorTop: '#44576b', color: '#aab8c4', belly: '#f2f5f7', fin: '#6a7c8d', outline: '#1a222b', fins: 'round', pattern: 'scales', face: 'shock' },
      quotes: ['점프 하나는 자신 있었는데…', '숭어 뛰니까 망둥어도 뛴대요. 저 원조예요.', '하늘 나는 거 처음 본 사람?'],
    },
    jukkumi: {
      name: '주꾸미', rarity: 30, minDist: 0.15, weight: [0.1, 0.35],
      tensionGain: 0.27, pullSpeed: 2.4, struggleEvery: [1.8, 3.0], struggleDur: [0.9, 1.4],
      biteWindowMul: 1.0, jumpChance: 0.25, basePrice: 110, pricePerKg: 300, grade: '보통',
      look: { body: 'octopus', bodyH: 0.6, colorTop: '#8a5a52', color: '#c58b7d', belly: '#f0d0c4', fin: '#a56b5f', outline: '#2e1712', face: 'sad' },
      quotes: ['먹물 아까워서 안 쏜 거예요.', '봄에 오지 그랬어요…', '다리가 8개라 도망도 8배일 줄 알았지.'],
    },
    kkotge: {
      name: '꽃게', rarity: 22, minDist: 0.3, weight: [0.3, 0.9],
      tensionGain: 0.33, pullSpeed: 2.6, struggleEvery: [1.6, 2.6], struggleDur: [1.0, 1.6],
      biteWindowMul: 0.9, jumpChance: 0.2, basePrice: 180, pricePerKg: 200, grade: '보통',
      look: { body: 'crab', bodyH: 0.5, colorTop: '#5b4f8c', color: '#8c7cc0', belly: '#e9e2f7', fin: '#d6503b', outline: '#1c1630', face: 'angry' },
      quotes: ['옆으로 걷는 게 죄냐!', '집게 조심해. 진심이야.', '간장이랑은 안 맞아요 저.'],
    },
    ureok: {
      name: '우럭', rarity: 18, minDist: 0.45, weight: [0.8, 2.5],
      tensionGain: 0.34, pullSpeed: 3.2, struggleEvery: [1.5, 2.5], struggleDur: [0.9, 1.4],
      biteWindowMul: 0.9, jumpChance: 0.4, basePrice: 220, pricePerKg: 90, grade: '보통',
      look: { bodyH: 0.46, colorTop: '#2b2b2f', color: '#5e5d63', belly: '#bdbbc2', fin: '#3c3b40', outline: '#0f0f12', fins: 'spiky', pattern: 'spots', face: 'smug' },
      quotes: ['매운탕 얘기는 하지 말자.', '바위 틈에서 잘 살고 있었는데.', '내 본명은 조피볼락이야. 기억해 둬.'],
    },
    gwangeo: {
      name: '광어', rarity: 10, minDist: 0.6, weight: [1.5, 4.5],
      tensionGain: 0.36, pullSpeed: 3.6, struggleEvery: [1.4, 2.4], struggleDur: [0.9, 1.5],
      biteWindowMul: 0.75, jumpChance: 0.45, basePrice: 380, pricePerKg: 110, grade: '희귀',
      look: { body: 'flat', bodyH: 0.62, colorTop: '#5d5135', color: '#8f7d54', belly: '#efe6d0', fin: '#76683f', outline: '#211b0d', fins: 'fringe', pattern: 'spots', twoEyes: true, face: 'smug' },
      quotes: ['두 눈이 한쪽에 있어서 뭐!', '좌광우도, 헷갈리지 마.', '바닥에 숨어 있었는데 어떻게 알았어?'],
    },

    // ── 동해 바다 ──
    godeungeo: {
      name: '고등어', rarity: 48, minDist: 0, weight: [0.3, 1.0],
      tensionGain: 0.3, pullSpeed: 2.8, struggleEvery: [1.6, 2.6], struggleDur: [0.7, 1.1],
      biteWindowMul: 1.0, jumpChance: 0.5, basePrice: 180, pricePerKg: 220, grade: '흔함',
      look: { bodyH: 0.34, colorTop: '#1f5b6e', color: '#5c9aa6', belly: '#eef6f6', fin: '#2d6e80', outline: '#0c222a', fins: 'round', pattern: 'stripes', face: 'shock' },
      quotes: ['등 푸른 생선이라 건강해요!', '국민 생선한테 이러기야?', '자반은 싫어, 자반은 싫다고!'],
    },
    dorumuk: {
      name: '도루묵', rarity: 32, minDist: 0.1, weight: [0.1, 0.3],
      tensionGain: 0.28, pullSpeed: 2.4, struggleEvery: [2.0, 3.2], struggleDur: [0.7, 1.1],
      biteWindowMul: 1.05, jumpChance: 0.3, basePrice: 160, pricePerKg: 500, grade: '흔함',
      look: { bodyH: 0.4, colorTop: '#6b6a4a', color: '#b9b58a', belly: '#f3f1de', fin: '#8b8a63', outline: '#24231a', fins: 'round', pattern: 'spots', face: 'sad' },
      quotes: ['말짱 도루묵 됐네…', '임금님이 이름 바꿔줬었는데 다시 돌려놨대요.', '알 많은 거 자랑 아닙니다.'],
    },
    ojingeo: {
      name: '오징어', rarity: 30, minDist: 0.2, weight: [0.2, 0.7],
      tensionGain: 0.32, pullSpeed: 3.0, struggleEvery: [1.4, 2.4], struggleDur: [0.8, 1.3],
      biteWindowMul: 0.9, jumpChance: 0.35, basePrice: 260, pricePerKg: 300, grade: '보통',
      look: { body: 'squid', bodyH: 0.4, colorTop: '#c96a4a', color: '#f0b39a', belly: '#fde7dc', fin: '#d98468', outline: '#3a1a0e', face: 'shock' },
      quotes: ['불빛 보고 왔는데 이게 뭐야!', '다리 10개 중에 2개는 팔이에요.', '나 땅콩이랑 같이 팔리는 거 싫어!'],
    },
    bokeo: {
      name: '복어', rarity: 20, minDist: 0.3, weight: [0.3, 1.2],
      tensionGain: 0.35, pullSpeed: 2.6, struggleEvery: [1.4, 2.4], struggleDur: [1.0, 1.6],
      biteWindowMul: 0.9, jumpChance: 0.35, basePrice: 420, pricePerKg: 250, grade: '보통',
      look: { body: 'puffer', bodyH: 0.82, colorTop: '#7a6a2a', color: '#d9c25a', belly: '#fbf6dc', fin: '#a8912e', outline: '#2a2408', fins: 'round', pattern: 'spots', spikes: true, face: 'angry' },
      quotes: ['건드리면 부푼다! …이미 부풀었지만!', '자격증 없으면 손대지 마!', '나 화난 거 아니고 원래 이래.'],
    },
    chamdom: {
      name: '참돔', rarity: 15, minDist: 0.45, weight: [1.0, 4.0],
      tensionGain: 0.37, pullSpeed: 3.6, struggleEvery: [1.4, 2.2], struggleDur: [0.9, 1.4],
      biteWindowMul: 0.85, jumpChance: 0.45, basePrice: 600, pricePerKg: 180, grade: '희귀',
      look: { bodyH: 0.5, colorTop: '#c2414f', color: '#f08a8f', belly: '#fde4e3', fin: '#d95a66', outline: '#3a0e14', fins: 'spiky', pattern: 'scales', face: 'smug' },
      quotes: ['생선계의 아이돌 등장!', '사진은 예쁘게 부탁해요.', '돔 중의 돔, 참돔입니다.'],
    },
    munoe: {
      name: '문어', rarity: 12, minDist: 0.4, weight: [1.0, 5.0],
      tensionGain: 0.38, pullSpeed: 3.2, struggleEvery: [1.6, 2.6], struggleDur: [1.2, 1.9],
      biteWindowMul: 0.85, jumpChance: 0.2, basePrice: 500, pricePerKg: 220, grade: '희귀',
      look: { body: 'octopus', bodyH: 0.6, colorTop: '#8c2f2a', color: '#d9655a', belly: '#f7cbc4', fin: '#b2463d', outline: '#2e0c09', face: 'smug' },
      quotes: ['머리 좋은 거 알지? 이건 작전이야.', '다리 하나쯤은 양보할게.', '데치지 마, 데치지 말라고!'],
    },
    bangeo: {
      name: '방어', rarity: 9, minDist: 0.6, weight: [3.0, 9.0],
      tensionGain: 0.4, pullSpeed: 4.0, struggleEvery: [1.3, 2.1], struggleDur: [1.0, 1.6],
      biteWindowMul: 0.75, jumpChance: 0.5, basePrice: 800, pricePerKg: 160, grade: '희귀',
      look: { bodyH: 0.38, colorTop: '#2d4f73', color: '#8fb0c8', belly: '#f1f5f8', fin: '#d9b23a', outline: '#0f1b29', fins: 'round', pattern: 'stripe1', face: 'angry' },
      quotes: ['겨울 방어 무시하지 마라!', '기름진 건 칭찬이지?', '대방어라고 불러줘.'],
    },

    // ── 심해 ──
    angler: {
      name: '초롱아귀', rarity: 40, minDist: 0, weight: [0.5, 2.0],
      tensionGain: 0.38, pullSpeed: 3.2, struggleEvery: [1.6, 2.6], struggleDur: [0.9, 1.4],
      biteWindowMul: 0.95, jumpChance: 0.3, basePrice: 900, pricePerKg: 300, grade: '흔함',
      look: { bodyH: 0.62, colorTop: '#2a2238', color: '#4c3f63', belly: '#8a7aa3', fin: '#3b3050', outline: '#0a0710', fins: 'round', pattern: 'none', lure: true, teeth: true, face: 'angry' },
      quotes: ['내 등불 예쁘지? 그래서 문 거 아니야?', '여긴 왜 이렇게 밝아!', '이빨은 장식이에요… 아마도.'],
    },
    haepari: {
      name: '심해 해파리', rarity: 32, minDist: 0.15, weight: [0.2, 0.8],
      tensionGain: 0.34, pullSpeed: 2.6, struggleEvery: [1.8, 3.0], struggleDur: [1.0, 1.6],
      biteWindowMul: 1.0, jumpChance: 0.2, basePrice: 800, pricePerKg: 700, grade: '보통',
      look: { body: 'jelly', bodyH: 0.6, colorTop: '#7d4ed8', color: '#b99bff', belly: '#efe6ff', fin: '#d6c4ff', outline: '#2a1460', face: 'sad' },
      quotes: ['뇌가 없어서 왜 물었는지 몰라요.', '반짝반짝… 그냥 그게 다예요.', '쏘지 않을게요. 아마도.'],
    },
    blobfish: {
      name: '블롭피쉬', rarity: 24, minDist: 0.3, weight: [0.5, 2.0],
      tensionGain: 0.36, pullSpeed: 2.8, struggleEvery: [1.8, 2.8], struggleDur: [1.0, 1.6],
      biteWindowMul: 0.95, jumpChance: 0.2, basePrice: 1200, pricePerKg: 400, grade: '보통',
      look: { body: 'blob', bodyH: 0.7, colorTop: '#d58a96', color: '#f2b6be', belly: '#fde3e6', fin: '#e39aa6', outline: '#4a1f27', face: 'sad' },
      quotes: ['이게 원래 얼굴이에요. 수압 때문에…', '세상에서 제일 못생긴 물고기 1위라니…', '물속에선 나름 괜찮거든요?'],
    },
    isopod: {
      name: '대왕구족충', rarity: 18, minDist: 0.4, weight: [0.8, 2.0],
      tensionGain: 0.4, pullSpeed: 3.0, struggleEvery: [1.6, 2.6], struggleDur: [1.2, 1.8],
      biteWindowMul: 0.9, jumpChance: 0.15, basePrice: 1500, pricePerKg: 500, grade: '희귀',
      look: { body: 'isopod', bodyH: 0.5, colorTop: '#8a8478', color: '#c9c1ae', belly: '#ece6d7', fin: '#a39c8b', outline: '#2a2620', face: 'smug' },
      quotes: ['5년 동안 안 먹어도 되는데 그냥 물어봤어.', '공벌레 아니고 구족충이다.', '다리 14개로 박수 쳐줄까?'],
    },
    sangalchi: {
      name: '산갈치', rarity: 10, minDist: 0.55, weight: [5.0, 18.0],
      tensionGain: 0.42, pullSpeed: 3.8, struggleEvery: [1.3, 2.2], struggleDur: [1.0, 1.6],
      biteWindowMul: 0.75, jumpChance: 0.4, basePrice: 2200, pricePerKg: 180, grade: '희귀',
      look: { body: 'long', bodyH: 0.13, colorTop: '#9aa6b3', color: '#dfe6ee', belly: '#ffffff', fin: '#e8473c', outline: '#2a3038', fins: 'crest', pattern: 'spots', face: 'shock' },
      quotes: ['용 아니에요. 길쭉한 물고기예요.', '지진 예언 같은 거 못 해요!', '어디까지가 나인지 나도 몰라.'],
    },
    coelacanth: {
      name: '실러캔스', rarity: 4, minDist: 0.7, weight: [10.0, 30.0],
      tensionGain: 0.45, pullSpeed: 4.2, struggleEvery: [1.2, 2.0], struggleDur: [1.1, 1.7],
      biteWindowMul: 0.7, jumpChance: 0.35, basePrice: 6000, pricePerKg: 200, grade: '전설',
      look: { bodyH: 0.44, colorTop: '#1f3a66', color: '#46699c', belly: '#a9bddb', fin: '#2d4c80', outline: '#0a1424', fins: 'round', pattern: 'spots', face: 'smug' },
      quotes: ['4억 년 버텼는데 너한테 잡히네.', '살아있는 화석? 나 아직 팔팔해!', '공룡이랑 친구였다고 하면 믿을래?'],
    },
  },

  // ── 보스 ────────────────────────────────────────────────
  // hp: 체력
  // reelDps: 감을 때 초당 데미지 (텐션이 높을수록, 릴 업그레이드가 좋을수록 ↑)
  // regen: 손을 놓고 있을 때 초당 회복량
  // tensionGain / struggleEvery / struggleDur: 일반 물고기와 같은 의미
  // frenzyEvery: 약점 노출(무기 연타 타임) 간격, frenzyTime: 지속 시간
  // frenzyCdMul: 약점 노출 중 무기 장전 시간 배수 (0.25 = 4배 빠르게 연사)
  // bareDamage: 무기가 없을 때 맨손 꿀밤 데미지
  // special: 'thrash'(몸부림) | 'ink'(먹물로 화면 가림) | 'grab'(촉수로 갑자기 텐션↑) | 'dark'(화면 어두워짐)
  // reward: 처치 보상 코인
  bosses: {
    giantCatfish: {
      name: '거대 메기', region: 'hangang', hp: 120, reelDps: 3.2, regen: 2.0,
      tensionGain: 0.3, struggleEvery: [1.6, 2.6], struggleDur: [1.0, 1.8],
      frenzyEvery: 8, frenzyTime: 3.5, frenzyCdMul: 0.25, bareDamage: 1.0,
      special: 'thrash', reward: 1500, grade: '보스',
      intro: '한강의 주인, 거대 메기 출현!',
      quote: '30년 동안 한강을 지켰는데… 내가 졌다!',
      look: { bodyH: 0.36, colorTop: '#232720', color: '#4a5040', belly: '#b8b59a', fin: '#33382c', outline: '#0c0e0a', fins: 'round', pattern: 'none', whiskers: 'long', face: 'angry' },
    },
    angryOctopus: {
      name: '성난 낙지', region: 'westsea', hp: 240, reelDps: 3.6, regen: 3.0,
      tensionGain: 0.34, struggleEvery: [1.5, 2.4], struggleDur: [1.0, 1.7],
      frenzyEvery: 8, frenzyTime: 3.5, frenzyCdMul: 0.25, bareDamage: 1.0,
      special: 'ink', reward: 5000, grade: '보스',
      intro: '갯벌이 들썩인다! 성난 낙지 출현!',
      quote: '산낙지로만 보지 마라… 나도 꿈이 있었다고!',
      look: { body: 'octopus', bodyH: 0.6, colorTop: '#7a2b4a', color: '#c45a82', belly: '#f2c4d6', fin: '#9c3a62', outline: '#2a0a17', face: 'angry' },
    },
    giantSquid: {
      name: '대왕오징어', region: 'eastsea', hp: 340, reelDps: 4.0, regen: 4.0,
      tensionGain: 0.38, struggleEvery: [1.4, 2.2], struggleDur: [1.0, 1.6],
      frenzyEvery: 8.5, frenzyTime: 3.5, frenzyCdMul: 0.25, bareDamage: 1.0,
      special: 'grab', reward: 14000, grade: '보스',
      intro: '바다가 갈라진다! 대왕오징어 출현!',
      quote: '내 눈이 축구공만 한 건 너 보려고 그런 게 아니었어…',
      look: { body: 'squid', bodyH: 0.4, colorTop: '#8c2a1e', color: '#d4573f', belly: '#f6c7b8', fin: '#b23d29', outline: '#2c0a05', face: 'angry' },
    },
    unknown: {
      name: '미지의 무언가', region: 'deepsea', hp: 600, reelDps: 4.5, regen: 5.0,
      tensionGain: 0.42, struggleEvery: [1.3, 2.1], struggleDur: [1.0, 1.6],
      frenzyEvery: 8.5, frenzyTime: 3.5, frenzyCdMul: 0.25, bareDamage: 1.0,
      special: 'dark', reward: 40000, grade: '보스',
      intro: '…심연이 너를 보고 있다',
      quote: '…사실 나… 그냥 친구가 필요했어.',
      look: { body: 'eldritch', bodyH: 0.7, colorTop: '#2a1240', color: '#5a2d80', belly: '#9d6cc4', fin: '#3d1a5c', outline: '#0c0414', face: 'shock' },
    },
  },
  bossFight: {
    distance: 0.72,       // 보스가 있는 거리 (화면 위치)
    weaponDamageMul: 1.0, // 무기 데미지(m) × 이 값 = 보스 HP 데미지 (약점 노출 중에만 쏠 수 있음)
    rematchRewardMul: 0.3, // 이미 잡은 보스를 다시 잡으면 보상 × 이 값
    minAttackGap: 0.1,    // 약점 노출 중 공격 최소 간격(초) = 초당 최대 10번
    grabWarn: 0.8,        // 'grab' 촉수 예고 시간
    grabTension: 0.35,    // 촉수에 잡히면 오르는 텐션 (손을 떼고 있으면 절반)
  },

  // ── 연출 ────────────────────────────────────────────────
  fx: {
    vibrate: true,        // 웹 진동(navigator.vibrate) 사용 여부
    shakeOnSnap: 10,      // 줄 끊어질 때 화면 흔들림 세기
    shakeOnCatch: 6,
    shakeOnHit: 7,
  },
};
