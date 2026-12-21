// =====================================================================
//  진동(햅틱) 연결 지점
//  웹: navigator.vibrate (안드로이드 크롬만 지원, iOS 사파리는 조용히 무시)
//  iOS 앱: Capacitor Haptics (7단계에서 native() 안에서 연결)
//
//  게임 코드는 아래 hapticXxx() 만 부릅니다 — 진동 방식을 바꿔도 게임 코드는 그대로.
// =====================================================================

export type ImpactStyle = 'light' | 'medium' | 'heavy';
export type NotifyType = 'success' | 'warning' | 'error';

let enabled = true;
export function setHapticsEnabled(on: boolean): void {
  enabled = on;
}

/**
 * 네이티브 햅틱 구현 자리. null 을 돌려주면 웹 진동으로 대체.
 * (7단계: Capacitor 앱 안에서는 @capacitor/haptics 로 연결됨 → src/platform/native.ts)
 */
export interface NativeHaptics {
  impact(style: ImpactStyle): void;
  notify(type: NotifyType): void;
}
let native: NativeHaptics | null = null;
export function setNativeHaptics(n: NativeHaptics | null): void {
  native = n;
}

function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* 미지원 */
  }
}

function impact(style: ImpactStyle): void {
  if (!enabled) return;
  if (native) return native.impact(style);
  vibrate(style === 'light' ? 8 : style === 'medium' ? 18 : 35);
}

function notify(type: NotifyType): void {
  if (!enabled) return;
  if (native) return native.notify(type);
  vibrate(type === 'success' ? [30, 40, 30] : type === 'warning' ? [20, 30, 20] : [50, 40, 50]);
}

/** 버튼 누름 */
export const hapticTap = () => impact('light');
/** 브레이크 누르는 순간 (톡톡 미세 조정 손맛) */
export const hapticBrake = () => impact('light');
/** 정차 덜컹 */
export const hapticStop = () => impact('medium');
/** ★ 칼정차: 강한 진동 (묵직한 쿵 + 성공 패턴) */
export function hapticKal(): void {
  impact('heavy');
  setTimeout(() => notify('success'), 90);
  setTimeout(() => impact('heavy'), 260);
}
export const hapticGood = () => notify('success');
export const hapticFail = () => notify('error');
/** 급정거 승객 흔들림 */
export function hapticStumble(): void {
  impact('heavy');
  setTimeout(() => impact('medium'), 120);
  setTimeout(() => impact('light'), 260);
}
export const hapticEmergency = () => notify('warning');
