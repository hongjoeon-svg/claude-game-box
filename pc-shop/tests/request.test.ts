import { describe, expect, it } from 'vitest';
import {
  availableArchetypes, checkBuild, formatWon, generateRequest, josa, relaxTargets, solveCheapest, unlockedFilter,
  type CustomerRequest, type Target,
} from '../src/core';
import { cat } from './helpers';

const solveFor = (req: CustomerRequest, rep: number) =>
  solveCheapest(cat, { targets: req.targets, prefs: req.prefs, filter: unlockedFilter(rep), locked: req.locked, existing: req.existing });

describe('요청 생성', () => {
  it('같은 시드 → 같은 요청', () => {
    const a = generateRequest(cat, { seed: 42, reputation: 30 });
    const c = generateRequest(cat, { seed: 42, reputation: 30 });
    expect(a).toEqual(c);
  });

  it('다른 시드 → 다양한 손님', () => {
    const kinds = new Set(Array.from({ length: 40 }, (_, i) => generateRequest(cat, { seed: i, reputation: 200 }).archetypeId));
    expect(kinds.size).toBeGreaterThanOrEqual(8);
  });

  it('평판이 낮으면 상위 손님은 오지 않는다', () => {
    const ids = availableArchetypes(cat, 0).map((a) => a.id);
    expect(ids).toContain('student_gamer');
    expect(ids).not.toContain('rich');
    for (let s = 0; s < 30; s++) expect(generateRequest(cat, { seed: s, reputation: 0 }).archetypeId).not.toBe('rich');
  });

  // 핵심 보장: 모든 손님 × 다양한 평판 × 시드에서 "지금 가진 부품으로 풀 수 있음"
  for (const arch of cat.archetypes) {
    it(`[${arch.name}] 항상 풀 수 있고 예산 안에 정답이 있다`, () => {
      for (const rep of [arch.minRep, arch.minRep + 20, 80, 150, 250]) {
        for (let seed = 0; seed < 8; seed++) {
          const req = generateRequest(cat, { seed: seed * 7919 + rep, reputation: rep, archetypeId: arch.id });
          const sol = solveFor(req, rep);
          expect(sol, `${arch.id} rep${rep} seed${seed}`).not.toBeNull();
          expect(req.budget).toBeGreaterThanOrEqual(req.referenceCost);
          // 수리 손님은 성능 목표 대신 고장 목록이 있음
          if (arch.special === 'repair') expect(req.repair?.faults.length).toBeGreaterThan(0);
          else expect(req.targets.length).toBeGreaterThan(0);
          expect(req.quantity).toBeGreaterThanOrEqual(arch.quantity[0]);
          expect(req.quantity).toBeLessThanOrEqual(arch.quantity[1]);
        }
      }
    });
  }

  it('평판이 오르면 요구가 높아지고 예산 여유는 줄어든다', () => {
    const stats = (rep: number) => {
      let grade = 0, slack = 0;
      const n = 40;
      for (let s = 0; s < n; s++) {
        const r = generateRequest(cat, { seed: s, reputation: rep, archetypeId: 'student_gamer' });
        grade += Math.max(...r.targets.map((t) => (t.kind === 'game' ? t.minGrade : 0)));
        slack += r.budget / r.referenceCost;
      }
      return { grade: grade / n, slack: slack / n };
    };
    const easy = stats(0), hard = stats(150);
    expect(hard.grade).toBeGreaterThan(easy.grade);
    expect(hard.slack).toBeLessThan(easy.slack);
  });

  it('대사는 비어있지 않고 치환되지 않은 {변수}가 없다', () => {
    for (let s = 0; s < 60; s++) {
      const r = generateRequest(cat, { seed: s, reputation: 250 });
      expect(r.lines.length).toBeGreaterThanOrEqual(2);
      for (const line of r.lines) expect(line, `${r.archetypeId}: ${line}`).not.toMatch(/[{}]/);
    }
  });

  it('예산 문장에 실제 예산이 들어간다', () => {
    const r = generateRequest(cat, { seed: 3, reputation: 0, archetypeId: 'student_gamer' });
    expect(r.lines.join(' ')).toContain(formatWon(r.budget));
  });

  it('업그레이드 손님: 기존 PC가 있고 GPU·파워만 바꿀 수 있다', () => {
    const r = generateRequest(cat, { seed: 1, reputation: 50, archetypeId: 'upgrade' });
    expect(r.existing?.cpu).toBeDefined();
    expect(r.locked).not.toContain('gpu');
    expect(r.locked).not.toContain('psu');
    expect(r.locked).toContain('cpu');
  });

  it('견적 고수: 가져온 견적은 부팅이 안 되고, 오류 부품이 표시돼 있다', () => {
    for (let s = 0; s < 15; s++) {
      const r = generateRequest(cat, { seed: s, reputation: 60, archetypeId: 'quote_expert' });
      const q = r.quote!;
      expect(q.partIds).toContain(q.flawedPartId);
      const build = Object.fromEntries(q.partIds.map((id) => { const p = cat.byId.get(id)!; return [p.category, p]; }));
      expect(checkBuild(build).ok).toBe(false);
      expect(cat.byId.get(q.flawedPartId)!.category).toBe(q.flawedCategory);
    }
  });

  it('목표 완화는 한 번에 한 단계씩, 더 낮출 게 없으면 null', () => {
    const t: Target[] = [{ kind: 'game', gameId: 'royale', minGrade: 3 }, { kind: 'spec', spec: 'ramGB', min: 32 }];
    const r1 = relaxTargets(t)!;
    expect(r1).toContainEqual({ kind: 'game', gameId: 'royale', minGrade: 2 });
    expect(r1).toContainEqual({ kind: 'spec', spec: 'ramGB', min: 32 });
    expect(relaxTargets([{ kind: 'game', gameId: 'rift', minGrade: 1 }])).toBeNull();
  });
});

describe('한국어 유틸', () => {
  it('금액 표기', () => {
    expect(formatWon(1000000)).toBe('100만 원');
    expect(formatWon(1050000)).toBe('105만 원');
    expect(formatWon(1234000)).toBe('123만 4천 원');
    expect(formatWon(12500000)).toBe('1,250만 원');
    expect(formatWon(8000)).toBe('8천 원');
  });
  it('조사', () => {
    expect(josa('협곡', '이랑', '랑')).toBe('협곡이랑');
    expect(josa('배로', '이랑', '랑')).toBe('배로랑');
  });
});
