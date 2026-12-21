// 화면 크기 / 카메라 / safe area

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface View {
  /** CSS 픽셀 */
  W: number;
  H: number;
  dpr: number;
  insets: Insets;
  /** 1m 당 픽셀 */
  ppm: number;
  /** 카메라가 보는 월드 x (= 열차 앞머리) */
  camX: number;
  /** 카메라 x 가 찍히는 화면 위치 */
  anchorX: number;
  /** 선로 윗면 화면 y */
  railY: number;
  /** 흔들림 */
  shakeX: number;
  shakeY: number;
}

export function sx(v: View, x: number): number {
  return v.anchorX + (x - v.camX) * v.ppm + v.shakeX;
}

/** 선로 기준 높이 h(m) → 화면 y */
export function sy(v: View, h: number): number {
  return v.railY - h * v.ppm + v.shakeY;
}

/** CSS env(safe-area-inset-*) 값을 읽음 (index.html 의 #safe-probe) */
export function readInsets(): Insets {
  const el = document.getElementById('safe-probe');
  if (!el) return { top: 0, right: 0, bottom: 0, left: 0 };
  const cs = getComputedStyle(el);
  return {
    top: parseFloat(cs.paddingTop) || 0,
    right: parseFloat(cs.paddingRight) || 0,
    bottom: parseFloat(cs.paddingBottom) || 0,
    left: parseFloat(cs.paddingLeft) || 0,
  };
}
