import { describe, expect, it } from 'vitest';
import { checkBuild, computePerf, isSmallCase, solveCheapest, targetRatio, unlockedFilter, CATEGORIES, type Build, type Part, type Target } from '../src/core';
import { cat } from './helpers';

const meets = (build: Build, targets: Target[]) => {
  const perf = computePerf(build, cat.games);
  return targets.every((t) => targetRatio(t, perf, cat.gamesById) >= 1);
};
const msrpOf = (build: Build) => Object.values(build).reduce((s, p) => s + ((p as Part | undefined)?.msrp ?? 0), 0);

describe('최저가 견적 탐색', () => {
  const targets: Target[] = [{ kind: 'game', gameId: 'royale', minGrade: 3 }];
  const res = solveCheapest(cat, { targets })!;

  it('결과는 경고 없이 부팅되고 목표를 만족한다', () => {
    expect(res).not.toBeNull();
    expect(checkBuild(res.build).issues).toEqual([]);
    expect(meets(res.build, targets)).toBe(true);
    expect(res.msrp).toBe(msrpOf(res.build));
  });

  it('부품 1개를 더 싼 것으로 바꾸면 반드시 어딘가 깨진다 (국소 최적)', () => {
    for (const c of CATEGORIES) {
      const current = res.build[c];
      const cheaper = (cat.byCategory[c] as Part[]).filter((p) => p.msrp < (current?.msrp ?? 0));
      const options: (Part | undefined)[] = current ? [undefined, ...cheaper] : [];
      for (const alt of options) {
        const trial = { ...res.build, [c]: alt } as Build;
        const ok = checkBuild(trial);
        const valid = ok.ok && ok.issues.length === 0 && meets(trial, targets);
        expect(valid, `${c}: ${alt?.id ?? '(없음)'} 로 바꿔도 성립`).toBe(false);
      }
    }
  });

  it('필터(해금)를 지킨다', () => {
    const r = solveCheapest(cat, { targets: [{ kind: 'game', gameId: 'rift', minGrade: 2 }], filter: unlockedFilter(0) })!;
    for (const p of Object.values(r.build)) if (p) expect((p as Part).tier).toBe(1);
  });

  it('불가능한 요청이면 null', () => {
    expect(solveCheapest(cat, { targets: [{ kind: 'game', gameId: 'cyber', minGrade: 4 }], filter: unlockedFilter(0) })).toBeNull();
  });

  it('small 취향이면 ATX가 안 들어가는 케이스를 고른다', () => {
    const r = solveCheapest(cat, { targets: [{ kind: 'game', gameId: 'spike', minGrade: 3 }], prefs: { small: true } })!;
    expect(isSmallCase(r.build.case!)).toBe(true);
  });

  it('잠긴 부품은 그대로 두고, 새 부품 값만 센다', () => {
    const old = solveCheapest(cat, { targets: [{ kind: 'game', gameId: 'rift', minGrade: 2 }], filter: unlockedFilter(0) })!.build;
    const locked = ['cpu', 'mobo', 'ram', 'ssd', 'case', 'cooler'] as const;
    const r = solveCheapest(cat, { targets: [{ kind: 'game', gameId: 'royale', minGrade: 2 }], locked: [...locked], existing: old })!;
    for (const c of locked) expect(r.build[c]?.id).toBe(old[c]?.id);
    const keptPsu = r.build.psu?.id === old.psu?.id;
    expect(r.msrp).toBe((r.build.gpu?.msrp ?? 0) + (keptPsu ? 0 : r.build.psu!.msrp));
  });
});
