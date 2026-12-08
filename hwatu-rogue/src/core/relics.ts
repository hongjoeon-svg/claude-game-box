// 부적(렐릭) 목록. 상점에서 사고, 최대 RELIC_SLOTS 개까지 가짐.
// 점수 계산 순서는 "가진 순서"대로라서 배율 + 와 × 의 순서가 결과를 바꿈.
import type { Modifier } from './modifiers';

export type Rarity = 'common' | 'uncommon' | 'rare';

export interface RelicDef extends Modifier {
  source: 'relic';
  rarity: Rarity;
  icon: string;
}

export const RELIC_PRICE: Record<Rarity, number> = { common: 4, uncommon: 6, rare: 8 };
export const RARITY_LABEL: Record<Rarity, string> = { common: '일반', uncommon: '고급', rare: '희귀' };
/** 상점에 나올 확률 가중치 */
export const RARITY_WEIGHT: Record<Rarity, number> = { common: 60, uncommon: 30, rare: 10 };

const relic = (r: Omit<RelicDef, 'source'>): RelicDef => ({ ...r, source: 'relic' });

export const RELICS = {
  // ── 광 빌드 ──
  bigwang_full: relic({
    id: 'bigwang_full',
    name: '우산 부적',
    icon: '☂️',
    rarity: 'common',
    description: '비광이 낀 삼광도 3점으로 계산',
    rules: (r) => {
      r.biGwangFull = true;
    },
  }),
  gwang_x2: relic({
    id: 'gwang_x2',
    name: '광 몰빵',
    icon: '🌕',
    rarity: 'rare',
    description: '광 족보가 있으면 배율 ×2',
    onFinal: (api) => {
      if (api.yaku.some((y) => y.id === 'gwang')) api.xMult(2, '광 몰빵');
    },
  }),
  gwang_chips: relic({
    id: 'gwang_chips',
    name: '달빛 등잔',
    icon: '🏮',
    rarity: 'common',
    description: '광 카드마다 칩 +25',
    onCardScored: (api, _c, role) => {
      if (role.kind === 'gwang') api.addChips(25, '달빛 등잔');
    },
  }),

  // ── 단 빌드 ──
  hongdan_mult3: relic({
    id: 'hongdan_mult3',
    name: '붉은 매듭',
    icon: '🎀',
    rarity: 'common',
    description: '홍단 완성 시 배율 +3',
    onYakuScored: (api, y) => {
      if (y.id === 'hongdan') api.addMult(3, '붉은 매듭');
    },
  }),
  cheongdan_mult3: relic({
    id: 'cheongdan_mult3',
    name: '푸른 매듭',
    icon: '🎽',
    rarity: 'common',
    description: '청단 완성 시 배율 +3',
    onYakuScored: (api, y) => {
      if (y.id === 'cheongdan') api.addMult(3, '푸른 매듭');
    },
  }),
  chodan_mult3: relic({
    id: 'chodan_mult3',
    name: '풀빛 매듭',
    icon: '🎗️',
    rarity: 'common',
    description: '초단 완성 시 배율 +3',
    onYakuScored: (api, y) => {
      if (y.id === 'chodan') api.addMult(3, '풀빛 매듭');
    },
  }),
  tti_mult: relic({
    id: 'tti_mult',
    name: '비단 주머니',
    icon: '🧧',
    rarity: 'uncommon',
    description: '띠 카드마다 배율 +1',
    onCardScored: (api, _c, role) => {
      if (role.kind === 'tti') api.addMult(1, '비단 주머니');
    },
  }),
  tti_threshold: relic({
    id: 'tti_threshold',
    name: '재단 가위',
    icon: '✂️',
    rarity: 'uncommon',
    description: '띠 점수가 4장부터 시작',
    rules: (r) => {
      r.ttiMin = 4;
    },
  }),

  // ── 열끗·고도리 빌드 ──
  godori_mult5: relic({
    id: 'godori_mult5',
    name: '새장',
    icon: '🪺',
    rarity: 'uncommon',
    description: '고도리 완성 시 배율 +5',
    onYakuScored: (api, y) => {
      if (y.id === 'godori') api.addMult(5, '새장');
    },
  }),
  yeol_chips: relic({
    id: 'yeol_chips',
    name: '사냥꾼',
    icon: '🏹',
    rarity: 'common',
    description: '열끗 카드마다 칩 +12',
    onCardScored: (api, _c, role) => {
      if (role.kind === 'yeol') api.addChips(12, '사냥꾼');
    },
  }),
  yeol_threshold: relic({
    id: 'yeol_threshold',
    name: '동물 도감',
    icon: '📖',
    rarity: 'uncommon',
    description: '열끗 점수가 4장부터 시작',
    rules: (r) => {
      r.yeolMin = 4;
    },
  }),

  // ── 피 빌드 ──
  pi_chips: relic({
    id: 'pi_chips',
    name: '피바다',
    icon: '🌊',
    rarity: 'common',
    description: '피 1장(쌍피는 2장)마다 칩 +3',
    onCardScored: (api, _c, role) => {
      if (role.kind === 'pi') api.addChips(3 * role.piValue, '피바다');
    },
  }),
  pi_threshold: relic({
    id: 'pi_threshold',
    name: '빗자루',
    icon: '🧹',
    rarity: 'uncommon',
    description: '피 점수가 8장부터 시작',
    rules: (r) => {
      r.piMin = 8;
    },
  }),
  ssangpi_triple: relic({
    id: 'ssangpi_triple',
    name: '쌍둥이 방울',
    icon: '🔔',
    rarity: 'uncommon',
    description: '쌍피(피 2장 이상) 카드마다 배율 +2',
    onCardScored: (api, _c, role) => {
      if (role.kind === 'pi' && role.piValue >= 2) api.addMult(2, '쌍둥이 방울');
    },
  }),

  // ── 판 운영 ──
  turns_left_chips10: relic({
    id: 'turns_left_chips10',
    name: '모래시계',
    icon: '⏳',
    rarity: 'common',
    description: '남은 턴 1개당 칩 +10 (스톱과 궁합)',
    onFinal: (api) => {
      api.addChips(api.state.turnsLeft * 10, `모래시계 (남은 턴 ${api.state.turnsLeft})`);
    },
  }),
  jjok_mult: relic({
    id: 'jjok_mult',
    name: '쪽박',
    icon: '🥣',
    rarity: 'uncommon',
    description: '이번 판 쪽·따닥 1번마다 배율 +3',
    onFinal: (api) => {
      api.addMult((api.state.jjok + api.state.ttadak) * 3, '쪽박');
    },
  }),
  ppeok_chips: relic({
    id: 'ppeok_chips',
    name: '뻑 보험',
    icon: '🩹',
    rarity: 'common',
    description: '이번 판 뻑 1번마다 칩 +40',
    onFinal: (api) => {
      api.addChips(api.state.ppeok * 40, '뻑 보험');
    },
  }),
  big_hand: relic({
    id: 'big_hand',
    name: '큰손',
    icon: '🖐️',
    rarity: 'rare',
    description: '손패 +1장',
    adjustRound: (s) => {
      s.handSize += 1;
    },
  }),
  extra_turn: relic({
    id: 'extra_turn',
    name: '연장전',
    icon: '⏱️',
    rarity: 'rare',
    description: '턴 +1',
    adjustRound: (s) => {
      s.turns += 1;
    },
  }),
  wide_floor: relic({
    id: 'wide_floor',
    name: '넓은 담요',
    icon: '🧺',
    rarity: 'uncommon',
    description: '바닥패 +2장',
    adjustRound: (s) => {
      s.floorSize += 2;
    },
  }),

  // ── 특이 조건 ──
  no_yaku_x3: relic({
    id: 'no_yaku_x3',
    name: '무소유',
    icon: '🍃',
    rarity: 'uncommon',
    description: '족보가 하나도 없으면 배율 ×3',
    onFinal: (api) => {
      if (api.yaku.length === 0) api.xMult(3, '무소유');
    },
  }),
  multi_yaku: relic({
    id: 'multi_yaku',
    name: '족보 수집가',
    icon: '🗂️',
    rarity: 'rare',
    description: '족보 1개마다 배율 ×1.25',
    onFinal: (api) => {
      if (api.yaku.length > 0) api.xMult(Math.pow(1.25, api.yaku.length), `족보 수집가 (${api.yaku.length}개)`);
    },
  }),
  money_mult: relic({
    id: 'money_mult',
    name: '복주머니',
    icon: '💰',
    rarity: 'uncommon',
    description: '가진 돈 $5당 배율 +1',
    onFinal: (api) => {
      api.addMult(Math.floor(api.state.money / 5), `복주머니 ($${api.state.money})`);
    },
  }),
  piggy_bank: relic({
    id: 'piggy_bank',
    name: '금고',
    icon: '🏦',
    rarity: 'common',
    description: '판 클리어 보상 +$3',
    rewardBonus: () => 3,
  }),
  overkill_money: relic({
    id: 'overkill_money',
    name: '판돈',
    icon: '🎲',
    rarity: 'uncommon',
    description: '목표 점수의 2배를 넘기면 보상 +$4',
    rewardBonus: (i) => (i.score >= i.target * 2 ? 4 : 0),
  }),
} satisfies Record<string, RelicDef>;

export type RelicId = keyof typeof RELICS;
export const RELIC_IDS = Object.keys(RELICS) as RelicId[];

export function relicPrice(id: RelicId): number {
  return RELIC_PRICE[RELICS[id].rarity];
}
