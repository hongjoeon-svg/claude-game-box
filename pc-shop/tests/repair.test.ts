import { describe, expect, it } from 'vitest';
import {
  REPAIR_QUICK_MINUTES, Visit, generateRequest, type Category, type Part,
} from '../src/core';
import { cat } from './helpers';

function job(seed: number, rep = 60, archetypeId = 'repair_worker') {
  const req = generateRequest(cat, { seed, reputation: rep, archetypeId });
  return new Visit(cat, req, { reputation: rep });
}

/** 정답대로 고치기: 고장 부품은 같은 모델로 교체, 먼지는 청소 */
function fix(v: Visit) {
  for (const f of v.request.repair!.faults) {
    if (f.kind === 'dust') v.clean(f.category);
    else v.place(cat.byId.get(f.partId)!);
  }
}

describe('수리 의뢰', () => {
  it('고장 난 PC·증상·대사가 만들어진다', () => {
    for (let s = 0; s < 40; s++) {
      const v = job(s);
      const r = v.request.repair!;
      expect(r.faults.length).toBeGreaterThanOrEqual(1);
      expect(v.request.existing?.cpu).toBeDefined();
      for (const f of r.faults) expect(v.request.existing![f.category]!.id).toBe(f.partId);
      expect(v.request.lines.length).toBeGreaterThanOrEqual(3);
      for (const l of v.request.lines) expect(l).not.toMatch(/[{}]/);
      expect(v.request.budget).toBeGreaterThanOrEqual(v.request.referenceCost);
    }
  });

  it('고치기 전엔 전원 테스트에 실패하고, 메시지는 원인을 알려주지 않는다', () => {
    const v = job(3);
    const r = v.powerOn();
    expect(r.ok).toBe(false);
    expect(r.issues[0].code).toBe('FAULT');
    expect(r.issues[0].categories).toEqual([]);
  });

  it('정답대로 고치면 부팅되고 판매(수리 완료)된다', () => {
    for (let s = 0; s < 30; s++) {
      const v = job(s);
      fix(v);
      expect(v.powerOn().ok, `seed ${s}`).toBe(true);
      const r = v.offer(v.request.referenceCost);
      expect(r.kind).toBe('final');
      if (r.kind === 'final') {
        expect(r.result.outcome).toBe('sold');
        expect(r.result.revenue).toBe(v.request.referenceCost);
      }
    }
  });

  it('같은 모델로 바꿔도 새 부품으로 인정되고 원가가 잡힌다', () => {
    const v = [...Array(40).keys()].map((s) => job(s)).find((x) => x.request.repair!.faults.some((f) => f.kind === 'dead'))!;
    const f = v.request.repair!.faults.find((x) => x.kind === 'dead')!;
    const part = cat.byId.get(f.partId)!;
    expect(v.fairPrice).toBe(20000);
    v.place(part);
    expect(v.newParts().map((p) => p.id)).toContain(part.id);
    expect(v.unitCost).toBeGreaterThanOrEqual(part.cost);
    v.restore(f.category);
    expect(v.newParts()).toEqual([]);
  });

  it('테스터기: 고장 부품은 faulty, 정상은 ok, 메인보드는 테스트 불가', () => {
    let checked = 0;
    for (let s = 0; s < 40; s++) {
      const v = job(s);
      for (const f of v.request.repair!.faults) {
        const r = v.test(f.category).result;
        if (f.category === 'mobo' || f.category === 'case') expect(r).toBe('untestable'); // 케이스 먼지는 육안 점검으로
        else { expect(r).toBe(f.kind === 'dust' ? 'dirty' : 'faulty'); checked++; }
      }
      const ok = (['ram', 'psu', 'ssd'] as Category[]).find((c) => !v.request.repair!.faults.some((f) => f.category === c))!;
      expect(v.test(ok).result).toBe('ok');
    }
    expect(checked).toBeGreaterThan(20);
  });

  it('먼지 고장은 청소로 해결된다', () => {
    const v = [...Array(80).keys()].map((s) => job(s, 10)).find((x) => x.request.repair!.faults.some((f) => f.kind === 'dust'))!;
    const f = v.request.repair!.faults.find((x) => x.kind === 'dust')!;
    expect(v.canClean(f.category)).toBe(true);
    v.clean(f.category);
    expect(v.canClean(f.category)).toBe(false);
    expect(v.test(f.category).result === 'ok' || f.category === 'case').toBe(true);
  });

  it('멀쩡한 부품까지 바꾸면 적정 수리비가 오르고 원가도 늘어난다', () => {
    const v = job(5);
    fix(v);
    const fair0 = v.fairPrice, cost0 = v.unitCost;
    const extra = (['ssd', 'ram', 'psu'] as Category[]).find((c) => !v.request.repair!.faults.some((f) => f.category === c))!;
    v.place(v.build[extra] as Part);
    expect(v.fairPrice).toBeGreaterThan(fair0);
    expect(v.unitCost).toBeGreaterThan(cost0);
  });

  it('오래 걸리면 별점이 깎인다', () => {
    const fast = job(7), slow = job(7);
    fix(fast); fix(slow);
    for (let i = 0; i < 8; i++) slow.test('ram');
    expect(slow.repairMinutes).toBeGreaterThan(REPAIR_QUICK_MINUTES + 40);
    fast.powerOn(); slow.powerOn();
    const a = fast.offer(fast.request.referenceCost), b = slow.offer(slow.request.referenceCost);
    if (a.kind !== 'final' || b.kind !== 'final') throw new Error();
    expect(b.result.stars).toBeLessThan(a.result.stars);
  });

  it('예산을 크게 넘기면 거절', () => {
    const v = job(2);
    fix(v);
    v.powerOn();
    const r = v.offer(v.request.budget * 2);
    expect(r.kind === 'final' && r.result.outcome).toBe('refused_price');
  });

  it('PC방 사장님은 고장이 2개일 수 있고, 증상이 서로 다르다', () => {
    let two = 0;
    for (let s = 0; s < 40; s++) {
      const r = generateRequest(cat, { seed: s, reputation: 80, archetypeId: 'pcbang_owner' }).repair!;
      if (r.faults.length === 2) {
        two++;
        expect(r.faults[0].symptom).not.toBe(r.faults[1].symptom);
      }
    }
    expect(two).toBeGreaterThan(5);
  });
});
