// 캘리브레이션 계산: 탭 오차 목록 → 오프셋. 이상치(딴짓 탭)를 MAD로 걸러낸 뒤 중앙값.

export interface CalibrationResult {
  ok: boolean;
  /** 오프셋(초). +면 기기에서 탭이 늦게 찍힘(소리가 늦게 들림) */
  offset: number;
  used: number;
  /** 사용한 탭들의 표준편차(초) — 크면 측정이 불안정 */
  spread: number;
}

export const MIN_CALIBRATION_TAPS = 8;

export function median(xs: readonly number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function computeCalibration(deltas: readonly number[]): CalibrationResult {
  if (deltas.length < MIN_CALIBRATION_TAPS) return { ok: false, offset: 0, used: deltas.length, spread: 0 };
  const med = median(deltas);
  const mad = median(deltas.map((d) => Math.abs(d - med)));
  const limit = Math.max(3 * 1.4826 * mad, 0.02);
  const kept = deltas.filter((d) => Math.abs(d - med) <= limit);
  const offset = median(kept);
  const mean = kept.reduce((a, b) => a + b, 0) / kept.length;
  const spread = Math.sqrt(kept.reduce((a, b) => a + (b - mean) ** 2, 0) / kept.length);
  return { ok: kept.length >= MIN_CALIBRATION_TAPS, offset, used: kept.length, spread };
}
