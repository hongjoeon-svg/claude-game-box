// 부적(렐릭)·보스 규칙·특수 효과가 점수 계산에 끼어드는 훅.
// 점수 엔진은 modifiers 배열을 앞에서부터 순서대로 적용합니다 (부적 배치 순서가 의미 있음).
import type { CardDef, Role, SpecialId, YakuResult } from './types';
import type { YakuRules } from './yaku';

/** 점수 계산에 들어가는 카드 한 장 */
export interface ScoringCard {
  uid: string;
  def: CardDef;
  special?: SpecialId;
}

/** 판 진행 상황 중 점수에 영향을 줄 수 있는 값 */
export interface ScoringState {
  /** 남은 턴 수 */
  turnsLeft: number;
  /** 가진 돈 */
  money: number;
  /** 이번 판 쪽·뻑·따닥 횟수 */
  jjok: number;
  ppeok: number;
  ttadak: number;
}

export const DEFAULT_STATE: Readonly<ScoringState> = { turnsLeft: 0, money: 0, jjok: 0, ppeok: 0, ttadak: 0 };

/** 판 시작 설정 중 부적이 바꿀 수 있는 값 */
export interface RoundShape {
  handSize: number;
  floorSize: number;
  turns: number;
}

/** 판 클리어 보상 계산에 쓰는 정보 */
export interface RewardInfo {
  turnsLeft: number;
  money: number;
  score: number;
  target: number;
  jjok: number;
  ppeok: number;
  ttadak: number;
}

/** 훅 안에서 칩·배율을 바꿀 때 쓰는 도구. 호출할 때마다 연출 단계가 하나씩 기록됨 */
export interface ScoreApi {
  readonly chips: number;
  readonly mult: number;
  readonly state: Readonly<ScoringState>;
  readonly cards: readonly ScoringCard[];
  readonly yaku: readonly YakuResult[];
  roleOf(uid: string): Role;
  addChips(amount: number, label: string): void;
  addMult(amount: number, label: string): void;
  xMult(factor: number, label: string): void;
}

export interface Modifier {
  id: string;
  name: string;
  description: string;
  source: 'relic' | 'boss' | 'special';

  /** 족보 판정 규칙 바꾸기 (전달된 복사본을 직접 수정) */
  rules?(rules: YakuRules): void;
  /** 카드 역할 바꾸기 (예: 쌍피 무효) */
  adjustRole?(role: Role, card: ScoringCard): Role;
  /** 카드 한 장의 기본 칩 바꾸기 */
  adjustCardChips?(chips: number, card: ScoringCard, role: Role): number;
  /** 족보 점수(=더해질 배율) 바꾸기. 0 이하가 되면 족보 무효 */
  adjustYakuPoints?(points: number, yaku: YakuResult): number;

  /** 카드 한 장의 칩이 더해진 직후 */
  onCardScored?(api: ScoreApi, card: ScoringCard, role: Role): void;
  /** 족보 하나의 배율이 더해진 직후 */
  onYakuScored?(api: ScoreApi, yaku: YakuResult): void;
  /** 모든 카드·족보 계산이 끝난 뒤 */
  onFinal?(api: ScoreApi): void;

  /** 판 시작 설정 바꾸기 (손패 장수·턴 수 등). 전달된 복사본을 직접 수정 */
  adjustRound?(shape: RoundShape): void;
  /** 판 클리어 보상에 더할 돈 */
  rewardBonus?(info: RewardInfo): number;
}
