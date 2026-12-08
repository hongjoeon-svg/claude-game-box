// 화면·색상·폰트 공통 설정
// 논리 좌표는 390×844(아이폰 기준). 실제 캔버스는 기기 픽셀비율(ZOOM)만큼 크게 만들고
// 카메라 줌으로 확대해서 레티나에서도 선명하게 보이게 합니다.

export const W = 390;
export const H = 844;
export const ZOOM = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));

export const FONT = '"Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", system-ui, -apple-system, sans-serif';

export const COLOR = {
  bg: 0xf3ebdd,
  wall: 0xe9dcc6,
  floor: 0xcdb595,
  counter: 0x8a6446,
  counterTop: 0xa77b56,
  panel: 0xffffff,
  panelLine: 0xe2d9c8,
  ink: 0x2b2a28,
  sub: 0x857e72,
  accent: 0x3a6ee8,
  accentDark: 0x2a54b8,
  ok: 0x2f9e6b,
  warn: 0xe0a21c,
  bad: 0xd4483b,
  note: 0xfff6c9,
  noteLine: 0xeedd8f,
  slotEmpty: 0xf7f2e8,
  locked: 0xe8e4dc,
  dim: 0x1d1b18,
  gold: 0xf2b705,
} as const;

/** 0xRRGGBB → '#rrggbb' */
export const css = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** 아이폰 노치/홈바 영역 (논리 좌표 기준) */
export interface SafeArea { top: number; bottom: number }

export function measureSafeArea(canvas: HTMLCanvasElement): SafeArea {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const topCss = parseFloat(cs.paddingTop) || 0;
  const bottomCss = parseFloat(cs.paddingBottom) || 0;
  probe.remove();
  const rect = canvas.getBoundingClientRect();
  const k = rect.height > 0 ? H / rect.height : 1;
  const top = Math.max(0, topCss - rect.top) * k;
  const bottom = Math.max(0, bottomCss - (window.innerHeight - rect.bottom)) * k;
  // 개발용: ?safe=1 이면 아이폰 15 노치 영역을 흉내냄
  if (new URLSearchParams(location.search).get('safe') === '1') return { top: 47, bottom: 34 };
  return { top, bottom };
}
