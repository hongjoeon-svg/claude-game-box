// 탭으로 BPM·오프셋 측정: 음악에 맞춰 박마다 탭한 시각들 → 직선 회귀로 박 간격과 첫 박 위치를 구한다.

export interface TempoFit {
  ok: boolean;
  bpm: number;
  /** beat 0 위치(ms). 0 이상, 한 박 미만 (곡 앞부분의 첫 박) */
  offsetMs: number;
  /** 회귀 잔차 표준편차(ms) — 작을수록 정확 */
  errorMs: number;
  used: number;
}

export const MIN_TEMPO_TAPS = 8;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * @param taps 곡 시간(초), 오름차순
 * @param roundBpm true면 정수 BPM에 가까울 때(±0.15) 정수로 맞추고 오프셋을 다시 계산
 */
export function fitTempo(taps: readonly number[], roundBpm = true): TempoFit {
  const fail: TempoFit = { ok: false, bpm: 0, offsetMs: 0, errorMs: 0, used: taps.length };
  if (taps.length < MIN_TEMPO_TAPS) return fail;
  const diffs: number[] = [];
  for (let i = 1; i < taps.length; i++) {
    const d = taps[i] - taps[i - 1];
    if (d > 0.15 && d < 2) diffs.push(d);
  }
  if (diffs.length < MIN_TEMPO_TAPS - 1) return fail;
  const spb0 = median(diffs);
  // 박 번호 매기기 (탭을 한두 번 빼먹어도 번호가 맞게)
  const idx = taps.map((t) => Math.round((t - taps[0]) / spb0));
  // 같은 박에 두 번 친 탭은 버린다
  const pts: [number, number][] = [];
  idx.forEach((n, i) => {
    if (!pts.length || pts[pts.length - 1][0] !== n) pts.push([n, taps[i]]);
  });
  const n = pts.length;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n;
  const my = pts.reduce((a, p) => a + p[1], 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const [x, y] of pts) {
    sxx += (x - mx) ** 2;
    sxy += (x - mx) * (y - my);
  }
  let spb = sxy / sxx;
  let bpm = 60 / spb;
  if (roundBpm && Math.abs(bpm - Math.round(bpm)) <= 0.15) {
    bpm = Math.round(bpm);
    spb = 60 / bpm;
  }
  const a = pts.reduce((acc, [x, y]) => acc + (y - x * spb), 0) / n; // 첫 탭 박의 위치(절편)
  const resid = pts.map(([x, y]) => y - (a + x * spb));
  const err = Math.sqrt(resid.reduce((acc, r) => acc + r * r, 0) / n);
  const offset = ((a % spb) + spb) % spb;
  return { ok: true, bpm: Math.round(bpm * 1000) / 1000, offsetMs: Math.round(offset * 10000) / 10, errorMs: Math.round(err * 10000) / 10, used: n };
}
