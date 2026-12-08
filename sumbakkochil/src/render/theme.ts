// ─────────────────────────────────────────────────────────────
// 아트 방향: "캔디 파스텔 + 굵은 잉크 외곽선 + 셀 셰이딩"
//  - 외곽선은 짙은 자두색 잉크 하나로 통일 (검정보다 부드러움)
//  - 물체마다 오른쪽 그림자 띠 + 왼쪽 하이라이트 줄 → 납작하지 않게
//  - UI는 잉크색 트레이 위에 스티커 버튼 (게임 화면과 확실히 분리)
// ─────────────────────────────────────────────────────────────
export const INK = '#2a2340';
export const OUTLINE = INK;
export const OUTLINE_W = 7;

export const C = {
  ink: INK,
  ink2: '#3b3257', // 트레이 버튼 바탕
  ink3: '#51466f',
  paper: '#fff8ef',
  cream: '#fff1de',
  mute: '#8b80a6',
  white: '#ffffff',
  strawberry: '#ff7aa2',
  pink: '#ffb8cc',
  pinkLight: '#ffe0e9',
  mint: '#5fd9b8',
  mintLight: '#c3f2e3',
  lemon: '#ffd84d',
  lemonLight: '#fff1ad',
  sky: '#6cc4ff',
  skyLight: '#c9eaff',
  grape: '#a98bff',
  grapeLight: '#e0d5ff',
  tangerine: '#ffa25a',
  peachLight: '#ffdcc2',
  coral: '#ff6464',
  leaf: '#7fd38b',
} as const;

/** 시스템 폰트만 사용 (외부 폰트 다운로드 금지) */
export const FONT = `"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", system-ui, -apple-system, sans-serif`;

/** 셀 셰이딩용 그림자/하이라이트 */
export const SHADE = 'rgba(42,35,64,0.14)';
export const SHADE_DEEP = 'rgba(42,35,64,0.26)';
export const SHINE = 'rgba(255,255,255,0.55)';
