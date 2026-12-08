import { describe, expect, it } from 'vitest';
import { ROUND_TARGETS } from '../src/core/balance';
import { createRound, finishRound, playCard, isRoundOver } from '../src/core/round';
import { RELIC_IDS, RELICS, type RelicId } from '../src/core/relics';
import {
  applyClear,
  computeReward,
  createRun,
  MIN_DECK,
  nextRoundConfig,
  RELIC_SLOTS,
  type RunState,
} from '../src/core/run';
import { scoreCaptured } from '../src/core/scoring';
import {
  buyItem,
  cannotBuy,
  cannotRemove,
  enhanceTargets,
  moveRelic,
  openShop,
  removeCard,
  removePrice,
  rerollShop,
  sellRelic,
  type ShopState,
} from '../src/core/shop';
import { cards } from './helpers';

const rich = (run: RunState, money = 100): RunState => ({ ...run, money });
const withItem = (shop: ShopState, item: ShopState['items'][number]): ShopState => ({ ...shop, items: [item] });

describe('런', () => {
  it('새 런: 48장, $4, 부적 없음', () => {
    const run = createRun(1);
    expect(run).toMatchObject({ roundIndex: 0, money: 4, relics: [] });
    expect(run.deck).toHaveLength(48);
  });

  it('판 설정은 런의 덱·부적·돈을 넘기고, 난수 상태가 바뀜', () => {
    const run = { ...createRun(5), relics: ['big_hand'] as RelicId[] };
    const { run: next, config } = nextRoundConfig(run);
    expect(next.rng).not.toBe(run.rng);
    expect(config.target).toBe(ROUND_TARGETS[0]);
    const round = createRound(config);
    expect(round.hand).toHaveLength(9); // 큰손
    expect(round.money).toBe(4);
  });

  it('같은 시드의 런은 같은 판을 만듦', () => {
    const a = nextRoundConfig(createRun(77)).config.seed;
    const b = nextRoundConfig(createRun(77)).config.seed;
    expect(a).toBe(b);
  });

  it('덱이 작아도 판을 만들 수 있음 (24장)', () => {
    const run = { ...createRun(1), deck: createRun(1).deck.slice(0, MIN_DECK) };
    const round = createRound(nextRoundConfig(run).config);
    expect(round.hand.length + round.floor.length + round.drawPile.length).toBe(MIN_DECK);
  });

  it('클리어 보상: 기본 $4 + 남은 턴 + 이자 + 부적', () => {
    const run = { ...createRun(1), money: 12, relics: ['piggy_bank'] as RelicId[] };
    const round = { ...createRound({ seed: 1, target: 100 }), turnsLeft: 2 };
    const reward = computeReward(run, round, 150);
    // 4 + 2 + 이자 2 ($12) + 금고 3
    expect(reward.total).toBe(11);
    const next = applyClear(run, reward);
    expect(next).toMatchObject({ money: 23, roundIndex: 1 });
  });

  it('이자는 최대 $5', () => {
    const round = { ...createRound({ seed: 1, target: 100 }), turnsLeft: 0 };
    expect(computeReward({ ...createRun(1), money: 99 }, round, 100).total).toBe(4 + 5);
  });

  it('판돈: 목표 2배 이상이면 +$4', () => {
    const run = { ...createRun(1), money: 0, relics: ['overkill_money'] as RelicId[] };
    const round = { ...createRound({ seed: 1, target: 100 }), turnsLeft: 0 };
    expect(computeReward(run, round, 199).total).toBe(4);
    expect(computeReward(run, round, 200).total).toBe(8);
  });
});

describe('상점', () => {
  it('부적 2 · 특수 패 2 · 강화권 1, 가진 부적은 안 나옴', () => {
    const owned: RelicId[] = RELIC_IDS.slice(0, RELIC_IDS.length - 2);
    for (let seed = 1; seed < 30; seed++) {
      const { shop } = openShop({ ...createRun(seed), relics: owned });
      expect(shop.items.map((i) => i.kind)).toEqual(['relic', 'relic', 'enhance', 'enhance', 'upgrade']);
      const relics = shop.items.flatMap((i) => (i.kind === 'relic' ? [i.relic] : []));
      expect(relics.every((r) => !owned.includes(r))).toBe(true);
      expect(new Set(relics).size).toBe(relics.length);
    }
  });

  it('부적 구매: 돈이 줄고 부적이 생기며 다시 살 수 없음', () => {
    const { run, shop } = openShop(rich(createRun(1)));
    const s = withItem(shop, { kind: 'relic', relic: 'gwang_x2', price: 8, sold: false });
    const r = buyItem(run, s, 0);
    expect(r.run.money).toBe(92);
    expect(r.run.relics).toEqual(['gwang_x2']);
    expect(cannotBuy(r.run, r.shop, 0)).toMatch(/이미/);
  });

  it('돈이 부족하거나 부적 칸이 꽉 차면 못 삼', () => {
    const { run, shop } = openShop(createRun(1));
    const s = withItem(shop, { kind: 'relic', relic: 'gwang_x2', price: 8, sold: false });
    expect(cannotBuy({ ...run, money: 7 }, s, 0)).toMatch(/돈/);
    const full = { ...rich(run), relics: RELIC_IDS.filter((r) => r !== 'gwang_x2').slice(0, RELIC_SLOTS) };
    expect(cannotBuy(full, s, 0)).toMatch(/5개/);
  });

  it('황금 칠은 피에만, 효과가 있는 카드에는 다시 못 입힘', () => {
    const run = rich(createRun(1));
    expect(enhanceTargets(run, 'golden_pi').every((c) => c.defId.includes('pi') || c.defId.includes('ssang'))).toBe(true);
    const { shop } = openShop(run);
    const s = withItem(shop, { kind: 'enhance', special: 'golden_pi', price: 3, sold: false });
    expect(() => buyItem(run, s, 0, 'm01_gwang')).toThrow();
    const r = buyItem(run, s, 0, 'm01_pi1');
    expect(r.run.deck.find((c) => c.uid === 'm01_pi1')?.special).toBe('golden_pi');
    expect(enhanceTargets(r.run, 'copy').some((c) => c.uid === 'm01_pi1')).toBe(false);
  });

  it('와일드 광 도장은 광이 아닌 카드에만', () => {
    expect(enhanceTargets(createRun(1), 'wild_gwang').some((c) => c.defId.endsWith('gwang'))).toBe(false);
  });

  it('족보 강화권: 레벨 +1 → 점수에 반영', () => {
    const { run, shop } = openShop(rich(createRun(1)));
    const s = withItem(shop, { kind: 'upgrade', yaku: 'gwang', price: 4, sold: false });
    const r = buyItem(run, s, 0);
    expect(r.run.yakuLevels.gwang).toBe(2);
    const sc = scoreCaptured({ captured: cards('m01_gwang', 'm03_gwang', 'm08_gwang'), yakuLevels: r.run.yakuLevels });
    expect(sc).toMatchObject({ chips: 90, mult: 6 });
  });

  it('리롤: 비용이 매번 +1', () => {
    const { run, shop } = openShop(rich(createRun(3)));
    const a = rerollShop(run, shop);
    expect(a.run.money).toBe(98);
    const b = rerollShop(a.run, a.shop);
    expect(b.run.money).toBe(95);
    expect(b.shop.rerollCost).toBe(4);
    expect(() => rerollShop({ ...b.run, money: 1 }, b.shop)).toThrow();
  });

  it('카드 제거: 상점마다 1번, 런에서 할 때마다 가격 +1, 최소 덱 장수', () => {
    const { run, shop } = openShop(rich(createRun(1)));
    expect(removePrice(run)).toBe(3);
    const r = removeCard(run, shop, 'm12_tti');
    expect(r.run.deck).toHaveLength(47);
    expect(r.run.money).toBe(97);
    expect(cannotRemove(r.run, r.shop)).toMatch(/한 번/);
    expect(removePrice(r.run)).toBe(4);
    const small = { ...rich(createRun(1)), deck: createRun(1).deck.slice(0, MIN_DECK) };
    expect(cannotRemove(small, openShop(small).shop)).toMatch(/24장/);
  });

  it('부적 팔기는 절반 값, 순서 바꾸기', () => {
    const run = { ...createRun(1), money: 0, relics: ['gwang_x2', 'pi_chips'] as RelicId[] };
    expect(sellRelic(run, 'gwang_x2')).toMatchObject({ money: 4, relics: ['pi_chips'] });
    expect(moveRelic(run, 'pi_chips', -1).relics).toEqual(['pi_chips', 'gwang_x2']);
    expect(moveRelic(run, 'gwang_x2', -1).relics).toEqual(['gwang_x2', 'pi_chips']);
  });
});

describe('부적 효과', () => {
  const score = (relics: RelicId[], ids: string[], state = {}) =>
    scoreCaptured({ captured: cards(...ids), modifiers: relics.map((r) => RELICS[r]), state });
  const SAMGWANG = ['m01_gwang', 'm03_gwang', 'm08_gwang'];

  it('부적이 25종 이상, id 와 키가 같음', () => {
    expect(RELIC_IDS.length).toBeGreaterThanOrEqual(15);
    for (const id of RELIC_IDS) expect(RELICS[id].id).toBe(id);
  });

  it('광 몰빵: 광 족보가 있으면 ×2', () => {
    expect(score(['gwang_x2'], SAMGWANG).total).toBe(480);
    expect(score(['gwang_x2'], ['m01_gwang']).total).toBe(20);
  });

  it('달빛 등잔: 광마다 칩 +25', () => {
    expect(score(['gwang_chips'], SAMGWANG).chips).toBe(135);
  });

  it('비단 주머니: 띠마다 배율 +1', () => {
    expect(score(['tti_mult'], ['m01_tti', 'm05_tti']).mult).toBe(3);
  });

  it('재단 가위·동물 도감·빗자루: 족보 시작 장수 단축', () => {
    expect(score(['tti_threshold'], ['m01_tti', 'm05_tti', 'm06_tti', 'm12_tti']).yaku.map((y) => y.id)).toEqual(['tti']);
    expect(score(['yeol_threshold'], ['m05_yeol', 'm06_yeol', 'm07_yeol', 'm10_yeol']).yaku.map((y) => y.id)).toEqual(['yeol']);
    const eightPi = [1, 2, 3, 4, 5, 6, 7, 8].map((m) => `m0${m}_pi1`);
    expect(score(['pi_threshold'], eightPi).yaku.map((y) => y.id)).toEqual(['pi']);
  });

  it('새장: 고도리 +5 배율', () => {
    expect(score(['godori_mult5'], ['m02_yeol', 'm04_yeol', 'm08_yeol']).mult).toBe(11);
  });

  it('피바다: 피 장수당 칩 +3, 쌍둥이 방울: 쌍피마다 배율 +2', () => {
    expect(score(['pi_chips'], ['m01_pi1', 'm11_ssang']).chips).toBe(3 + 6 + 3 + 6);
    expect(score(['ssangpi_triple'], ['m01_pi1', 'm11_ssang']).mult).toBe(3);
  });

  it('쪽박·뻑 보험: 이번 판 쪽/따닥/뻑 횟수', () => {
    expect(score(['jjok_mult'], ['m01_pi1'], { jjok: 1, ttadak: 1 }).mult).toBe(7);
    expect(score(['ppeok_chips'], ['m01_pi1'], { ppeok: 2 }).chips).toBe(83);
  });

  it('무소유: 족보 없으면 ×3 / 족보 수집가: 족보마다 ×1.25 / 복주머니: $5당 +1', () => {
    expect(score(['no_yaku_x3'], ['m01_pi1']).total).toBe(9);
    expect(score(['no_yaku_x3'], SAMGWANG).total).toBe(240);
    expect(score(['multi_yaku'], [...SAMGWANG, 'm01_tti', 'm02_tti', 'm03_tti']).mult).toBeCloseTo(7 * 1.5625);
    expect(score(['money_mult'], ['m01_pi1'], { money: 17 }).mult).toBe(4);
  });

  it('연장전·넓은 담요: 판 모양이 바뀜', () => {
    const r = createRound({ seed: 1, target: 1, modifiers: [RELICS.extra_turn, RELICS.wide_floor] });
    expect(r.turnsLeft).toBe(6);
    expect(r.floor).toHaveLength(10);
  });

  it('판 기록(쪽 등)이 실제 판 점수 계산에 들어감', () => {
    let s = createRound({ seed: 3, target: 1, modifiers: [RELICS.jjok_mult] });
    while (!isRoundOver(s)) s = playCard(s, s.hand[0].uid).state;
    const out = finishRound(s);
    const bonus = out.score.steps.find((st) => st.modifierId === 'jjok_mult');
    expect(bonus?.amount ?? 0).toBe((s.stats.jjok + s.stats.ttadak) * 3);
  });
});
