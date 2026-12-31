// 밸런스 시뮬레이션: npm run sim  (DAYS=40 npm run sim, VERBOSE=1 이면 하루씩 출력)
// 검사(회귀 방지)는 tests/balance.test.ts
import { it } from 'vitest';
import { ShopSession, TIER_UNLOCK_REP, loadDefaultCatalog } from '../src/core';
import { formatLog, runBot, type DayLog } from '../src/sim/bot';

const cat = loadDefaultCatalog();
const DAYS = Number(process.env.DAYS ?? 30);
const SEEDS = [11, 42, 7, 2024];

function milestones(logs: DayLog[]) {
  const first = (f: (l: DayLog) => boolean) => logs.find(f)?.day ?? '-';
  return [
    ...[2, 3, 4, 5].map((t) => `${t}티어 D${first((l) => l.reputation >= TIER_UNLOCK_REP[t as 2])}`),
    `2칸 D${first((l) => l.shopLevel >= 2)}`, `코너 D${first((l) => l.shopLevel >= 3)}`, `대형 D${first((l) => l.shopLevel >= 4)}`,
    `적자일 ${logs.filter((l) => l.netProfit < 0).length}`, `마지막 돈 ${Math.round(logs.at(-1)!.money / 10000)}만`,
  ].join(' · ');
}

for (const [name, opts] of [
  ['보통 플레이어', {}],
  ['비싸게 파는 플레이어 (×1.15)', { markup: 1.15 }],
  ['싸게 파는 플레이어 (×0.95)', { markup: 0.95 }],
  ['서툰 수리 (테스트 3회)', { testsPerFault: 3 }],
  ['투자 안 함', { invest: false }],
] as const) {
  it(name, () => {
    const out: string[] = [`\n=== ${name} ===`];
    for (const seed of SEEDS) {
      const logs = runBot(cat, new ShopSession(cat, { seed }), DAYS, { ...opts, seed });
      out.push(`seed ${String(seed).padStart(4)}: ${milestones(logs)}`);
      if (process.env.VERBOSE) out.push(logs.map(formatLog).join('\n'));
    }
    console.log(out.join('\n'));
  });
}
