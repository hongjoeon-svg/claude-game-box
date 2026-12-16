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
      values: [1.0, 1.15, 1.3, 1.5, 1.75],      // 텐션 상승량을 이 값으로 나눔
      costs: [100, 300, 700, 1600],
      fmt: (v) => '×' + v.toFixed(2),
    },
    reelSpeed: {
      name: '릴 · 감기 속도',
      icon: '⚙️',
      desc: '물고기를 더 빨리 끌어와요',
      values: [5.5, 6.3, 7.1, 8.0, 9.0],        // 감기 속도 (m/초)
      costs: [100, 300, 700, 1600],
      fmt: (v) => v.toFixed(1) + 'm/s',
    },
    coolerCap: {
      name: '아이스박스 · 용량',
      icon: '🧊',
      desc: '더 많이 담아야 항구에 덜 왔다 갔다 해요',
      values: [8, 12, 18, 28, 40],              // 최대 무게 (kg)
      costs: [150, 400, 900, 2000],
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
  regions: [
    {
      id: 'hangang',
      name: '한강',
      fish: ['bungeo', 'ingeo', 'sogari'],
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
  },

  // ── 연출 ────────────────────────────────────────────────
  fx: {
    vibrate: true,        // 웹 진동(navigator.vibrate) 사용 여부
    shakeOnSnap: 10,      // 줄 끊어질 때 화면 흔들림 세기
    shakeOnCatch: 6,
    shakeOnHit: 7,
  },
};
