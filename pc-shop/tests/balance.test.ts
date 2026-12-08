// 밸런스 회귀 검사: 자동 플레이 봇으로 30일을 돌려 진행 속도가 크게 틀어지지 않았는지 확인
// (수치 표는 npm run sim)
import { describe, expect, it } from 'vitest';
import { ShopSession, TIER_UNLOCK_REP } from '../src/core';
import { runBot, type DayLog } from '../src/sim/bot';
import { cat } from './helpers';

const run = (seed: number, opts = {}) => runBot(cat, new ShopSession(cat, { seed }), 30, { seed, ...opts });
const dayOf = (logs: DayLog[], f: (l: DayLog) => boolean) => logs.find(f)?.day ?? Infinity;

describe('밸런스 (자동 플레이 30일)', () => {
  const normal = [11, 42].map((s) => run(s));

  it('보통 플레이어는 망하지 않고 첫날부터 흑자', () => {
    for (const logs of normal) {
      expect(logs[0].netProfit).toBeGreaterThan(0);
      expect(Math.min(...logs.map((l) => l.money))).toBeGreaterThan(0);
    }
  });

  it('티어 해금 속도: 5티어는 1주일 이후 ~ 4주 이내', () => {
    for (const logs of normal) {
      const d5 = dayOf(logs, (l) => l.reputation >= TIER_UNLOCK_REP[5]);
      expect(d5).toBeGreaterThanOrEqual(8);
      expect(d5).toBeLessThanOrEqual(28);
    }
  });

  it('가게 확장: 2칸 매장은 2주 안에, 대형 매장은 첫 2주 안엔 불가', () => {
    for (const logs of normal) {
      expect(dayOf(logs, (l) => l.shopLevel >= 2)).toBeLessThanOrEqual(14);
      expect(dayOf(logs, (l) => l.shopLevel >= 4)).toBeGreaterThan(14);
    }
  });

  it('바가지(적정가 ×1.15)는 돈은 벌어도 평판이 확실히 느리다', () => {
    const greedy = run(11, { markup: 1.15 });
    const at10 = (logs: DayLog[]) => logs[9].reputation;
    expect(at10(greedy)).toBeLessThan(at10(normal[0]) * 0.6);
  });
});
