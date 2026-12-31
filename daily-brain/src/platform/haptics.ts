// 햅틱 연결 지점 — iOS 앱: Capacitor Haptics / 웹: navigator.vibrate (iOS 사파리는 미지원이라 조용히 무시)

import { nativePlugin } from './capacitor';

interface HapticsPlugin {
  impact(o: { style: 'HEAVY' | 'MEDIUM' | 'LIGHT' }): Promise<void>;
  notification(o: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }): Promise<void>;
  vibrate(o?: { duration?: number }): Promise<void>;
  selectionChanged?(): Promise<void>;
}

let enabled = true;
export function setHapticsEnabled(v: boolean): void {
  enabled = v;
}

function webVibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* noop */
  }
}

/** 정답: 가벼운 톡 */
export function hapticSuccess(): void {
  if (!enabled) return;
  const h = nativePlugin<HapticsPlugin>('Haptics');
  if (h) void h.notification({ type: 'SUCCESS' }).catch(() => {});
  else webVibrate(15);
}

/** 오답·시간 초과: 짧은 진동 */
export function hapticError(): void {
  if (!enabled) return;
  const h = nativePlugin<HapticsPlugin>('Haptics');
  if (h) void h.notification({ type: 'ERROR' }).catch(() => {});
  else webVibrate([40, 40, 40]);
}

/** 버튼 탭 같은 아주 가벼운 피드백 */
export function hapticTap(): void {
  if (!enabled) return;
  const h = nativePlugin<HapticsPlugin>('Haptics');
  if (h) void h.impact({ style: 'LIGHT' }).catch(() => {});
}
