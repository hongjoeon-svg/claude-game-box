import { makeCard } from '../src/core/cards';
import type { CardInstance, SpecialId } from '../src/core/types';

/** 'm01_gwang' 처럼 id 를 나열하면 uid=id 인 카드 배열을 만듦. 'm01_pi1:golden_pi' 로 특수 효과 지정 */
export function cards(...ids: string[]): CardInstance[] {
  return ids.map((s) => {
    const [id, special] = s.split(':');
    return makeCard(id, special as SpecialId | undefined, s);
  });
}

/** n월 피 1장 id (1~10월) */
export const pi = (m: number, n: 1 | 2 = 1) => `m${String(m).padStart(2, '0')}_pi${n}`;
