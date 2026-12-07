import { describe, expect, it } from 'vitest';
import { ASSEMBLY_FEE, ceilTo, createRng, fairPrice, haggleCounter, reputationDelta, wholesaleCost } from '../src/core';
import { b, BASIC } from './helpers';

describe('경제', () => {
  it('적정가 = 시장가 합 + 조립비, 원가 = 도매가 합', () => {
    const build = b(...BASIC);
    const msrp = Object.values(build).reduce((s, p) => s + (p?.msrp ?? 0), 0);
    const cost = Object.values(build).reduce((s, p) => s + (p?.cost ?? 0), 0);
    expect(fairPrice(build)).toBe(msrp + ASSEMBLY_FEE);
    expect(wholesaleCost(build)).toBe(cost);
    expect(fairPrice(build) - wholesaleCost(build)).toBeGreaterThan(ASSEMBLY_FEE);
  });

  it('평판 변화', () => {
    expect(reputationDelta('sold', 5)).toBe(3);
    expect(reputationDelta('sold', 4.5)).toBe(2);
    expect(reputationDelta('sold', 4)).toBe(1);
    expect(reputationDelta('sold', 3)).toBe(0);
    expect(reputationDelta('sold', 2.5)).toBe(-1);
    expect(reputationDelta('sold', 4, 6)).toBe(2);
    expect(reputationDelta('refused_price', 0)).toBe(-2);
    expect(reputationDelta('boot_fail', 0)).toBe(-3);
  });

  it('흥정: 할인 범위 안에서 만 원 단위로 깎고, 횟수가 끝나면 null', () => {
    const rng = createRng(1);
    const h = { rounds: 2, discount: [0.05, 0.12] as [number, number] };
    const c = haggleCounter(h, 1_000_000, 0, rng.next)!;
    expect(c).toBeLessThanOrEqual(950_000);
    expect(c).toBeGreaterThanOrEqual(880_000);
    expect(c % 10000).toBe(0);
    expect(haggleCounter(h, 1_000_000, 2, rng.next)).toBeNull();
  });

  it('반올림 유틸', () => {
    expect(ceilTo(1_010_000, 50_000)).toBe(1_050_000);
  });
});
