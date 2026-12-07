// 부적(렐릭). 1단계에서는 훅 구조가 동작하는지 확인용으로 3종만 둠. 3단계에서 15종 이상으로 확장.
import type { Modifier } from './modifiers';

export const RELICS = {
  /** 비광도 광 점수 정상 계산 */
  bigwang_full: {
    id: 'bigwang_full',
    name: '우산 부적',
    description: '비광이 낀 삼광도 3점으로 계산',
    source: 'relic',
    rules: (r) => {
      r.biGwangFull = true;
    },
  },
  /** 홍단 완성 시 배율 +3 */
  hongdan_mult3: {
    id: 'hongdan_mult3',
    name: '붉은 매듭',
    description: '홍단 완성 시 배율 +3',
    source: 'relic',
    onYakuScored: (api, y) => {
      if (y.id === 'hongdan') api.addMult(3, '붉은 매듭');
    },
  },
  /** 남은 턴당 칩 +10 */
  turns_left_chips10: {
    id: 'turns_left_chips10',
    name: '모래시계',
    description: '남은 턴 1개당 칩 +10',
    source: 'relic',
    onFinal: (api) => {
      api.addChips(api.state.turnsLeft * 10, `모래시계 (남은 턴 ${api.state.turnsLeft})`);
    },
  },
} satisfies Record<string, Modifier>;

export type RelicId = keyof typeof RELICS;
