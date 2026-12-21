import { describe, expect, it } from 'vitest';
import { basePoints, comboMultiplier, judge, scoreStation } from '../src/core/judge';

describe('판정 경계', () => {
  it.each([
    [0, 'kal'],
    [0.1, 'kal'],
    [-0.1, 'kal'],
    [0.11, 'good'],
    [-0.5, 'good'],
    [0.51, 'meh'],
    [-1.5, 'meh'],
    [1.51, 'fail'],
    [-1.51, 'fail'],
    [-40, 'fail'],
  ] as const)('%s m → %s', (m, g) => {
    expect(judge(m).grade).toBe(g);
  });

  it('지나침 / 못 미침 구분', () => {
    expect(judge(2).side).toBe('over');
    expect(judge(-2).side).toBe('short');
    expect(judge(0.001).side).toBe('exact');
  });

  it('짧은 승강장은 허용 오차가 줄어듦', () => {
    expect(judge(0.09).grade).toBe('kal');
    expect(judge(0.09, 0.6).grade).toBe('good');
    expect(judge(1.2, 0.6).grade).toBe('fail');
  });
});

describe('점수', () => {
  it('오차가 작을수록 높음', () => {
    const pts = [0, 0.05, 0.1, 0.2, 0.5, 1, 1.5].map((m) => basePoints(judge(m)));
    for (let i = 1; i < pts.length; i++) expect(pts[i]).toBeLessThanOrEqual(pts[i - 1]);
    expect(pts[0]).toBe(1000);
    expect(basePoints(judge(3))).toBe(0);
  });

  it('칼정차 연속 콤보 보너스', () => {
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(2)).toBe(1.25);
    expect(comboMultiplier(99)).toBe(3);
    let combo = 0;
    const a = scoreStation(judge(0), combo);
    combo = a.combo;
    const b = scoreStation(judge(0), combo);
    expect(b.combo).toBe(2);
    expect(b.points).toBe(1250);
    const c = scoreStation(judge(0.3), b.combo);
    expect(c.combo).toBe(0);
  });
});
