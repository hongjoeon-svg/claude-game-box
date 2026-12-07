// 보스판 규칙. 1단계에서는 훅 구조 확인용 2종. 4단계에서 확장.
import type { Modifier } from './modifiers';

export const BOSSES = {
  /** 쌍피 무효: 모든 피는 1장으로만 계산 */
  no_ssangpi: {
    id: 'no_ssangpi',
    name: '쌍피 무효',
    description: '쌍피·황금 피도 피 1장으로만 계산',
    source: 'boss',
    adjustRole: (role) => (role.kind === 'pi' && role.piValue > 1 ? { ...role, piValue: 1 } : role),
  },
  /** 광 점수 절반: 광 족보 점수와 광 카드 칩이 절반 (내림) */
  half_gwang: {
    id: 'half_gwang',
    name: '광 점수 절반',
    description: '광 족보 점수와 광 카드 칩이 절반 (내림)',
    source: 'boss',
    adjustCardChips: (chips, _card, role) => (role.kind === 'gwang' ? Math.floor(chips / 2) : chips),
    adjustYakuPoints: (points, y) => (y.id === 'gwang' ? Math.floor(points / 2) : points),
  },
} satisfies Record<string, Modifier>;

export type BossId = keyof typeof BOSSES;
