import { describe, expect, it } from 'vitest';
import type { LineSummary } from '../src/core/run';
import { applySummary, defaultSave, isLineUnlocked, normalizeSave, ownedSkins, totalStars } from '../src/core/save';

function sum(lineId: string, stars: number, avgCm: number, completed = true, kal = 0): LineSummary {
  return { lineId, completed, stations: [], score: 1000 * stars, avgCm, kalCount: kal, bestCombo: kal, fails: 0, stars };
}

describe('저장 데이터', () => {
  it('깨진/옛날 저장본도 기본값으로 복구', () => {
    expect(normalizeSave(null).lines.loop.stars).toBe(0);
    const n = normalizeSave({ lines: { loop: { stars: 2 } }, settings: { sound: false } });
    expect(n.lines.loop.stars).toBe(2);
    expect(n.lines.loop.bestAvgCm).toBeNull();
    expect(n.lines.river.stars).toBe(0);
    expect(n.settings.sound).toBe(false);
    expect(n.settings.haptics).toBe(true);
  });

  it('별로 다음 노선 해금', () => {
    let s = defaultSave();
    expect(isLineUnlocked(s, 'loop')).toBe(true);
    expect(isLineUnlocked(s, 'river')).toBe(false);
    const r = applySummary(s, sum('loop', 2, 40), '🟩');
    s = r.save;
    expect(totalStars(s)).toBe(2);
    expect(r.unlockedLines).toEqual(['river']);
    expect(isLineUnlocked(s, 'airport')).toBe(false);
  });

  it('최고 기록은 더 좋을 때만 갱신, 별은 내려가지 않음', () => {
    let s = applySummary(defaultSave(), sum('loop', 3, 12), 'A').save;
    const r = applySummary(s, sum('loop', 1, 80), 'B');
    s = r.save;
    expect(s.lines.loop.stars).toBe(3);
    expect(s.lines.loop.bestAvgCm).toBe(12);
    expect(s.lines.loop.bestRow).toBe('A');
    expect(s.lines.loop.plays).toBe(2);
    expect(r.newBestAvg).toBe(false);
  });

  it('운행 중지 판은 평균 오차 기록에 안 들어감', () => {
    const s = applySummary(defaultSave(), sum('loop', 0, 5, false), 'X').save;
    expect(s.lines.loop.bestAvgCm).toBeNull();
    expect(s.lines.loop.clears).toBe(0);
  });

  it('노선 3판마다 전면 광고 차례', () => {
    let s = defaultSave();
    const due: boolean[] = [];
    for (let i = 0; i < 6; i++) {
      const r = applySummary(s, sum('loop', 1, 90), '');
      due.push(r.interstitialDue);
      s = r.save;
    }
    expect(due).toEqual([false, false, true, false, false, true]);
  });

  it('스킨 해금 (칼정차 누적)', () => {
    const r = applySummary(defaultSave(), sum('loop', 1, 90, true, 5), '');
    expect(ownedSkins(r.save)).toContain('dawn');
    expect(r.unlockedSkins).toContain('dawn');
  });
});
