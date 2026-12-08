// 보스판 규칙. 3판마다 보스판, 8판은 최종 보스.
// 보스도 부적과 같은 Modifier 훅을 쓰고, 부적 뒤에 적용됨 (부적 효과를 덮어씀).
import type { Modifier } from './modifiers';
import type { YakuId } from './types';

export interface BossDef extends Modifier {
  source: 'boss';
  icon: string;
  /** 최종 보스(8판) 전용 */
  final?: boolean;
  /** 이번 판에 작동할 부적을 고름 (예: 맨 왼쪽 부적 봉인) */
  filterRelics?<T>(relics: readonly T[]): T[];
}

const boss = (b: Omit<BossDef, 'source'>): BossDef => ({ ...b, source: 'boss' });
const zeroYaku = (ids: YakuId[]) => (points: number, y: { id: YakuId }) => (ids.includes(y.id) ? 0 : points);

export const BOSSES = {
  no_ssangpi: boss({
    id: 'no_ssangpi',
    name: '쌍피 무효',
    icon: '🚫',
    description: '쌍피·황금 피도 피 1장으로만 계산',
    adjustRole: (role) => (role.kind === 'pi' && role.piValue > 1 ? { ...role, piValue: 1 } : role),
  }),
  half_gwang: boss({
    id: 'half_gwang',
    name: '광 점수 절반',
    icon: '🌑',
    description: '광 족보 점수와 광 카드 칩이 절반 (내림)',
    adjustCardChips: (chips, _card, role) => (role.kind === 'gwang' ? Math.floor(chips / 2) : chips),
    adjustYakuPoints: (points, y) => (y.id === 'gwang' ? Math.floor(points / 2) : points),
  }),
  small_hand: boss({
    id: 'small_hand',
    name: '빈손',
    icon: '🤏',
    description: '손패 -2장 (기본 6장)',
    adjustRound: (s) => {
      s.handSize -= 2;
    },
  }),
  short_turns: boss({
    id: 'short_turns',
    name: '조급증',
    icon: '⌛',
    description: '턴 -1 (기본 4턴)',
    adjustRound: (s) => {
      s.turns -= 1;
    },
  }),
  narrow_floor: boss({
    id: 'narrow_floor',
    name: '좁은 방석',
    icon: '🪑',
    description: '바닥패 4장으로 시작',
    adjustRound: (s) => {
      s.floorSize = Math.min(s.floorSize, 4);
    },
  }),
  dan_blind: boss({
    id: 'dan_blind',
    name: '끊어진 실',
    icon: '🧵',
    description: '홍단·청단·초단 족보 무효',
    adjustYakuPoints: zeroYaku(['hongdan', 'cheongdan', 'chodan']),
  }),
  yeol_blind: boss({
    id: 'yeol_blind',
    name: '사냥 금지',
    icon: '🚷',
    description: '열끗·고도리 족보 무효',
    adjustYakuPoints: zeroYaku(['yeol', 'godori']),
  }),
  pi_hard: boss({
    id: 'pi_hard',
    name: '깐깐한 셈',
    icon: '🧮',
    description: '피 점수가 12장부터 시작',
    rules: (r) => {
      r.piMin = Math.max(r.piMin, 12);
    },
  }),
  chip_tax: boss({
    id: 'chip_tax',
    name: '자릿세',
    icon: '💸',
    description: '모든 카드 칩이 절반 (내림)',
    adjustCardChips: (chips) => Math.floor(chips / 2),
  }),
  seal_relic: boss({
    id: 'seal_relic',
    name: '봉인',
    icon: '🔒',
    description: '맨 왼쪽 부적이 이번 판에 작동하지 않음',
    filterRelics: (relics) => relics.slice(1),
  }),

  // ── 최종 보스 (8판) ──
  final_ox: boss({
    id: 'final_ox',
    name: '황소 고집',
    icon: '🐂',
    final: true,
    description: '모든 족보 점수 -1, 피 점수가 11장부터',
    adjustYakuPoints: (points) => points - 1,
    rules: (r) => {
      r.piMin = Math.max(r.piMin, 11);
    },
  }),
  final_storm: boss({
    id: 'final_storm',
    name: '폭풍우',
    icon: '🌪️',
    final: true,
    description: '손패 -2장, 바닥패 -2장, 턴 -1',
    adjustRound: (s) => {
      s.handSize -= 2;
      s.floorSize -= 2;
      s.turns -= 1;
    },
  }),
  final_tax: boss({
    id: 'final_tax',
    name: '세리',
    icon: '🧾',
    final: true,
    description: '모든 카드 칩 절반, 쌍피 무효',
    adjustCardChips: (chips) => Math.floor(chips / 2),
    adjustRole: (role) => (role.kind === 'pi' && role.piValue > 1 ? { ...role, piValue: 1 } : role),
  }),
} satisfies Record<string, BossDef>;

export type BossId = keyof typeof BOSSES;
export const BOSS_IDS = Object.keys(BOSSES) as BossId[];
export const NORMAL_BOSSES = BOSS_IDS.filter((id) => !(BOSSES[id] as BossDef).final);
export const FINAL_BOSSES = BOSS_IDS.filter((id) => (BOSSES[id] as BossDef).final);
