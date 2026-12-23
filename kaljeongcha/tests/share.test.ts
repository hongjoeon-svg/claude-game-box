import { describe, expect, it } from 'vitest';
import { shareText } from '../src/share/card';
import { LINES } from '../src/data/lines';
import type { LineSummary } from '../src/core/run';

describe('공유 문구', () => {
  it('기획 예시 형식', () => {
    const sum: LineSummary = {
      lineId: 'loop', completed: true, score: 7000, avgCm: 12, kalCount: 7, bestCombo: 5, fails: 0, stars: 3,
      stations: (['kal', 'kal', 'good', 'kal', 'meh', 'kal', 'fail', 'kal'] as const).map((g) => ({ name: '', mods: [], grade: g, absCm: 0, errorCm: 0, points: 0, combo: 0 })),
    };
    const t = shareText(sum, LINES[0]);
    expect(t.split('\n')[0]).toBe('오늘 순환선 평균 오차 12cm 🚇 칼정차 7회');
    expect(t).toContain('🟩🟩🟨🟩🟧🟩🟥🟩');
    expect(t).toContain('#칼정차기관사');
  });
});
