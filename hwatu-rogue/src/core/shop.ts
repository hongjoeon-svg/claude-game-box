// 상점: 판 클리어 후 돈으로 부적 / 특수 패(덱의 카드에 효과 입히기) / 족보 강화권을 사고, 카드를 뺌.
import { getCardDef } from './cards';
import { RARITY_WEIGHT, RELIC_IDS, RELICS, relicPrice, type RelicId } from './relics';
import type { Rng } from './rng';
import { MIN_DECK, RELIC_SLOTS, withRng, type RunState } from './run';
import type { CardInstance, SpecialId, YakuId } from './types';
import { YAKU_ORDER } from './yaku';

export type ShopItem =
  | { kind: 'relic'; relic: RelicId; price: number; sold: boolean }
  | { kind: 'enhance'; special: SpecialId; price: number; sold: boolean }
  | { kind: 'upgrade'; yaku: YakuId; price: number; sold: boolean };

export interface ShopState {
  items: ShopItem[];
  rerollCost: number;
  /** 이번 상점에서 카드 제거를 이미 했는지 (상점마다 1번) */
  removeUsed: boolean;
}

export const SHOP = {
  relicSlots: 2,
  enhanceSlots: 2,
  upgradeSlots: 1,
  rerollBase: 2,
  removeBase: 3,
  upgradePrice: 4,
};

export const ENHANCE_INFO: Record<SpecialId, { name: string; icon: string; description: string; price: number }> = {
  golden_pi: { name: '황금 칠', icon: '🪙', description: '피 1장을 황금 피로: 피 장수 +1, 칩 2배', price: 3 },
  wild_gwang: { name: '와일드 광 도장', icon: '🌟', description: '카드 1장을 와일드 광으로: 필요하면 광으로 계산', price: 6 },
  copy: { name: '복사 부적', icon: '🪞', description: '카드 1장을 복사 패로: 먹은 패 중 가장 좋은 카드와 똑같이 계산', price: 5 },
};

const SPECIALS = Object.keys(ENHANCE_INFO) as SpecialId[];

function pickRelics(rng: Rng, exclude: Set<RelicId>, n: number): RelicId[] {
  const out: RelicId[] = [];
  for (let k = 0; k < n; k++) {
    const pool = RELIC_IDS.filter((id) => !exclude.has(id) && !out.includes(id));
    if (pool.length === 0) break;
    const total = pool.reduce((s, id) => s + RARITY_WEIGHT[RELICS[id].rarity], 0);
    let roll = rng.next() * total;
    let chosen = pool[pool.length - 1];
    for (const id of pool) {
      roll -= RARITY_WEIGHT[RELICS[id].rarity];
      if (roll < 0) {
        chosen = id;
        break;
      }
    }
    out.push(chosen);
  }
  return out;
}

function rollItems(run: RunState, rng: Rng): ShopItem[] {
  const relics = pickRelics(rng, new Set([...run.relics, ...run.lockedRelics]), SHOP.relicSlots).map(
    (relic): ShopItem => ({ kind: 'relic', relic, price: relicPrice(relic), sold: false }),
  );
  const enhances = Array.from({ length: SHOP.enhanceSlots }, (): ShopItem => {
    const special = rng.pick(SPECIALS);
    return { kind: 'enhance', special, price: ENHANCE_INFO[special].price, sold: false };
  });
  const upgrades = Array.from({ length: SHOP.upgradeSlots }, (): ShopItem => ({
    kind: 'upgrade',
    yaku: rng.pick(YAKU_ORDER),
    price: SHOP.upgradePrice,
    sold: false,
  }));
  return [...relics, ...enhances, ...upgrades];
}

export function openShop(run: RunState): { run: RunState; shop: ShopState } {
  const { run: r, value: items } = withRng(run, (rng) => rollItems(run, rng));
  return { run: r, shop: { items, rerollCost: SHOP.rerollBase, removeUsed: false } };
}

export function removePrice(run: RunState): number {
  return SHOP.removeBase + run.removeCount;
}

/** 특수 효과를 입힐 수 있는 덱의 카드 */
export function enhanceTargets(run: RunState, special: SpecialId): CardInstance[] {
  return run.deck.filter((c) => {
    if (c.special) return false;
    const def = getCardDef(c.defId);
    if (special === 'golden_pi') return def.kind === 'pi';
    if (special === 'wild_gwang') return def.kind !== 'gwang';
    return true;
  });
}

/** 살 수 없으면 이유, 살 수 있으면 null */
export function cannotBuy(run: RunState, shop: ShopState, index: number): string | null {
  const item = shop.items[index];
  if (!item) return '없는 상품';
  if (item.sold) return '이미 샀어요';
  if (run.money < item.price) return '돈이 부족해요';
  if (item.kind === 'relic' && run.relics.length >= RELIC_SLOTS) return `부적은 ${RELIC_SLOTS}개까지 (하나 팔아야 해요)`;
  if (item.kind === 'enhance' && enhanceTargets(run, item.special).length === 0) return '효과를 입힐 카드가 없어요';
  return null;
}

/** 상품 구매. 특수 패는 효과를 입힐 덱 카드 uid 가 필요 */
export function buyItem(
  run: RunState,
  shop: ShopState,
  index: number,
  targetUid?: string,
): { run: RunState; shop: ShopState } {
  const reason = cannotBuy(run, shop, index);
  if (reason) throw new Error(reason);
  const item = shop.items[index];
  let next: RunState = { ...run, money: run.money - item.price };

  if (item.kind === 'relic') {
    next.relics = [...run.relics, item.relic];
  } else if (item.kind === 'enhance') {
    const ok = enhanceTargets(run, item.special).some((c) => c.uid === targetUid);
    if (!ok) throw new Error('효과를 입힐 수 없는 카드');
    next.deck = run.deck.map((c) => (c.uid === targetUid ? { ...c, special: item.special } : c));
  } else {
    next.yakuLevels = { ...run.yakuLevels, [item.yaku]: (run.yakuLevels[item.yaku] ?? 1) + 1 };
  }
  const items = shop.items.map((it, i) => (i === index ? { ...it, sold: true } : it));
  next = { ...next };
  return { run: next, shop: { ...shop, items } };
}

/** 리롤: 남은 상품을 새로 진열. 할 때마다 비용 +1 */
export function rerollShop(run: RunState, shop: ShopState): { run: RunState; shop: ShopState } {
  if (run.money < shop.rerollCost) throw new Error('돈이 부족해요');
  const paid = { ...run, money: run.money - shop.rerollCost };
  const { run: r, value: items } = withRng(paid, (rng) => rollItems(paid, rng));
  return { run: r, shop: { ...shop, items, rerollCost: shop.rerollCost + 1 } };
}

export function cannotRemove(run: RunState, shop: ShopState): string | null {
  if (shop.removeUsed) return '카드 제거는 상점마다 한 번';
  if (run.deck.length <= MIN_DECK) return `덱은 ${MIN_DECK}장 아래로 줄일 수 없어요`;
  if (run.money < removePrice(run)) return '돈이 부족해요';
  return null;
}

/** 덱에서 카드 1장 제거 */
export function removeCard(run: RunState, shop: ShopState, uid: string): { run: RunState; shop: ShopState } {
  const reason = cannotRemove(run, shop);
  if (reason) throw new Error(reason);
  if (!run.deck.some((c) => c.uid === uid)) throw new Error('덱에 없는 카드');
  return {
    run: {
      ...run,
      money: run.money - removePrice(run),
      deck: run.deck.filter((c) => c.uid !== uid),
      removeCount: run.removeCount + 1,
    },
    shop: { ...shop, removeUsed: true },
  };
}

export function sellPrice(id: RelicId): number {
  return Math.floor(relicPrice(id) / 2);
}

/** 부적 팔기: 산 값의 절반 */
export function sellRelic(run: RunState, id: RelicId): RunState {
  if (!run.relics.includes(id)) throw new Error('가지고 있지 않은 부적');
  return { ...run, money: run.money + sellPrice(id), relics: run.relics.filter((r) => r !== id) };
}

/** 부적 순서 바꾸기 (점수 계산 순서가 바뀜) */
export function moveRelic(run: RunState, id: RelicId, dir: -1 | 1): RunState {
  const i = run.relics.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= run.relics.length) return run;
  const relics = [...run.relics];
  [relics[i], relics[j]] = [relics[j], relics[i]];
  return { ...run, relics };
}
