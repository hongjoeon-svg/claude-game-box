// 런 전체 밸런스 시뮬레이션: 간단한 봇이 8판 런을 끝까지 돌려서 몇 판까지 가는지 봄.
// 실행: npm run sim:run [런 수]
// 봇 전략 (사람보다 확실히 약함):
//  - 패: 짝이 있는 카드 중 먹은 뒤 점수가 가장 높은 것 (뒤집을 패는 모름)
//  - 스톱: 목표를 넘으면 바로 (남은 턴 보상)
//  - 상점: 살 수 있는 부적은 사고, 남는 돈으로 피 강화권·황금 칠
import { ROUND_TARGETS } from '../src/core/balance';
import { getCardDef } from '../src/core/cards';
import { createRound, finishRound, floorMatches, isRoundOver, playCard, scoreRound, stopRound } from '../src/core/round';
import type { RoundState } from '../src/core/round';
import { ANTE_ROUNDS, applyClear, computeReward, createRun, nextRoundConfig, type RunState } from '../src/core/run';
import { buyItem, cannotBuy, enhanceTargets, openShop } from '../src/core/shop';

function greedyPick(s: RoundState): string {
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

const bossStats = new Map<string, { n: number; win: number; ratio: number[] }>();

function playRound(run: RunState): { run: RunState; cleared: boolean; score: number } {
  const next = nextRoundConfig(run);
  let s = createRound(next.config);
  while (!isRoundOver(s)) {
    s = playCard(s, greedyPick(s)).state;
    if (!isRoundOver(s) && scoreRound(s).total >= s.target) s = stopRound(s);
  }
  const { score, cleared } = finishRound(s);
  if (next.boss) {
    const b = bossStats.get(next.boss) ?? { n: 0, win: 0, ratio: [] };
    b.n++;
    if (cleared) b.win++;
    b.ratio.push(score.total / s.target);
    bossStats.set(next.boss, b);
  }
  if (!cleared) return { run: next.run, cleared, score: score.total };
  const reward = computeReward(next.run, s, score.total);
  return { run: applyClear(next.run, reward), cleared, score: score.total };
}

function shop(run: RunState): RunState {
  let { run: r, shop: sh } = openShop(run);
  const order = sh.items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => (a.it.kind === 'relic' ? 0 : a.it.kind === 'upgrade' ? 1 : 2) - (b.it.kind === 'relic' ? 0 : b.it.kind === 'upgrade' ? 1 : 2));
  for (const { it, i } of order) {
    if (cannotBuy(r, sh, i)) continue;
    if (it.kind === 'enhance') {
      if (it.special !== 'golden_pi') continue;
      const t = enhanceTargets(r, it.special).find((c) => getCardDef(c.defId).pi >= 1);
      if (!t) continue;
      ({ run: r, shop: sh } = buyItem(r, sh, i, t.uid));
    } else {
      ({ run: r, shop: sh } = buyItem(r, sh, i));
    }
  }
  return r;
}

const N = Number(process.argv[2] ?? 1000);
// 실험용: TARGETS=60,90,... 로 목표 점수 바꿔 보기
if (process.env.TARGETS) ROUND_TARGETS.splice(0, ROUND_TARGETS.length, ...process.env.TARGETS.split(",").map(Number));
const reached: number[] = new Array(ANTE_ROUNDS + 1).fill(0);
const ratioByRound: number[][] = Array.from({ length: ANTE_ROUNDS }, () => []);
for (let seed = 1; seed <= N; seed++) {
  let run = createRun(seed * 7919);
  let cleared = 0;
  while (run.roundIndex < ANTE_ROUNDS) {
    const target = nextRoundConfig(run).config.target;
    const idx = run.roundIndex;
    const res = playRound(run);
    ratioByRound[idx].push(res.score / target);
    if (!res.cleared) break;
    cleared++;
    run = res.run;
    if (run.roundIndex < ANTE_ROUNDS) run = shop(run);
  }
  reached[cleared]++;
}
const pct = (n: number) => `${((n / N) * 100).toFixed(1)}%`.padStart(6);
console.log(`런 ${N}개 (봇)`);
let alive = N;
for (let i = 0; i < ANTE_ROUNDS; i++) {
  const arr = ratioByRound[i].sort((a, b) => a - b);
  const med = arr.length ? arr[Math.floor(arr.length / 2)] : 0;
  const lost = reached[i];
  console.log(`  ${i + 1}판: 도전 ${pct(alive)}  이 판에서 탈락 ${pct(lost)}  점수/목표 중앙값 ${med.toFixed(2)}`);
  alive -= lost;
}
console.log(`  엔딩: ${pct(reached[ANTE_ROUNDS])}`);
console.log('보스별 (등장 / 클리어율 / 점수÷목표 중앙값):');
for (const [id, b] of [...bossStats].sort((a, b) => a[1].win / a[1].n - b[1].win / b[1].n)) {
  const r = b.ratio.sort((x, y) => x - y)[Math.floor(b.ratio.length / 2)];
  console.log(`  ${id.padEnd(12)} ${String(b.n).padStart(4)}  ${pct(b.win * N / b.n)}  ${r.toFixed(2)}`);
}
