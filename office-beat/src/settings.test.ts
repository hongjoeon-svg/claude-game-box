import { describe, expect, it } from 'vitest';
import { JUDGE_WINDOWS } from './config';
import { judgePoints, parseChart, serializeChart } from './rhythm/chart';
import { getChart } from './rhythm/charts';
import { recordPlay, emptyProgress } from './progress/story';
import { DEFAULT_SETTINGS, DIFFICULTY_WINDOWS, sanitizeSettings } from './settings';
import { TUTORIALS, practiceChart } from './stage/tutorials';

describe('설정', () => {
  it('보통 난이도 = 기본 판정 폭, 쉬울수록 넓다', () => {
    expect(DIFFICULTY_WINDOWS.normal).toEqual(JUDGE_WINDOWS);
    expect(DIFFICULTY_WINDOWS.easy.good).toBeGreaterThan(DIFFICULTY_WINDOWS.normal.good);
    expect(DIFFICULTY_WINDOWS.hard.perfect).toBeLessThan(DIFFICULTY_WINDOWS.normal.perfect);
  });
  it('깨진 설정은 기본값으로', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings({ difficulty: 'nightmare', music: 7, sfx: -1, haptics: 'y' })).toEqual({ ...DEFAULT_SETTINGS, music: 1, sfx: 0 });
  });
  it('최고 기록에 난이도가 남는다', () => {
    let p = recordPlay(emptyProgress(), 'stamp', 'A', 0.85, 'easy').progress;
    p = recordPlay(p, 'stamp', 'B', 0.7, 'hard').progress;
    expect(p.best.stamp.diff).toBe('easy');
  });
});

describe('연습 채보', () => {
  for (const [name, def] of Object.entries(TUTORIALS)) {
    if (!def.practice) continue;
    it(`${name}: 형식이 맞고 마무리 박 전에 끝난다`, () => {
      const base = getChart(name);
      const c = practiceChart(base, def.practice!);
      const again = parseChart(JSON.parse(serializeChart(c)));
      expect(again.notes.length).toBe(c.notes.length);
      const pts = judgePoints(c);
      expect(pts.length).toBeGreaterThan(3);
      expect(Math.max(...pts.map((p) => p.beat))).toBeLessThanOrEqual(c.lengthBeats - 8);
      expect(Math.min(...pts.map((p) => p.beat))).toBeGreaterThanOrEqual(8);
      expect(def.howto.length).toBeGreaterThan(0);
    });
  }
});
