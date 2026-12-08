// 목표 점수 조정용 시뮬레이션: 간단한 전략으로 여러 판을 돌려 점수 분포를 봄.
// 실행: npx vite-node scripts/simulate.ts  (또는 npm run sim)
import { createRound, finishRound, floorMatches, isRoundOver, playCard, scoreRound } from '../src/core/round';
import type { RoundState } from '../src/core/round';

function greedyPick(s: RoundState): string {
  // 짝이 있는 카드 중 먹었을 때 점수가 가장 높은 것, 없으면 아무거나
  let best = s.hand[0].uid;
  let bestScore = -1;
  for (const c of s.hand) {
    const m = floorMatches(s, c);
    const gain = m.length ? scoreRound({ ...s, captured: [...s.captured, c, ...m.slice(0, m.length === 2 ? 1 : 3)] }).total : 0;
    if (gain > bestScore) {
      bestScore = gain;
      best = c.uid;
    }
  }
  return best;
}

const N = Number(process.argv[2] ?? 2000);
const scores: number[] = [];
for (let seed = 1; seed <= N; seed++) {
  let s = createRound({ seed, target: 0 });
  while (!isRoundOver(s)) s = playCard(s, greedyPick(s)).state;
  scores.push(finishRound(s).score.total);
}
scores.sort((a, b) => a - b);
const q = (p: number) => scores[Math.floor((scores.length - 1) * p)];
console.log(`판 ${N}개  평균 ${Math.round(scores.reduce((a, b) => a + b, 0) / N)}`);
for (const p of [0.1, 0.25, 0.5, 0.75, 0.9]) console.log(`  하위 ${p * 100}%: ${q(p)}`);
