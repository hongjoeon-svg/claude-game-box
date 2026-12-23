import { describe, expect, it } from 'vitest';
import { getChart } from './charts';
import { judgePoints } from './chart';
import { remixSegments, splitRemix } from './remix';

describe('리믹스 구간', () => {
  const chart = getChart('remix');
  const points = judgePoints(chart);

  it('6개 화면이 순서대로', () => {
    expect(remixSegments(chart).map((s) => s.view)).toEqual(['stamp', 'elevator', 'toast', 'tabclose', 'typing', 'punchout']);
  });

  it('모든 시점이 정확히 한 구간에, 시간 그대로', () => {
    const subs = splitRemix(chart, points);
    const all = subs.flatMap((s) => s.global).sort((a, b) => a - b);
    expect(all).toEqual(points.map((_, i) => i));
    for (const s of subs) {
      expect(s.points.length).toBeGreaterThan(0);
      s.points.forEach((p, li) => {
        expect(p.time).toBe(points[s.global[li]].time);
        expect(s.chart.notes[p.noteIndex]).toBe(chart.notes[points[s.global[li]].noteIndex]);
        // 노트는 구간 안에서 끝나야 화면이 바뀌기 전에 판정이 끝난다
        expect(p.beat).toBeLessThan(s.seg.end);
        expect(p.beat).toBeGreaterThanOrEqual(s.seg.start);
      });
      expect(s.chart.events.every((e) => !e.type.startsWith('view:'))).toBe(true);
    }
  });

  it('구간 채보의 홀드 짝', () => {
    for (const s of splitRemix(chart, points)) {
      s.releaseOf.forEach((r, i) => {
        if (r >= 0) expect(s.points[r].noteIndex).toBe(s.points[i].noteIndex);
      });
    }
  });
});
