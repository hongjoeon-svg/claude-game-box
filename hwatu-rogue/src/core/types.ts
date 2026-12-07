// 게임 규칙의 공통 타입. core/ 폴더는 Phaser·DOM을 전혀 모르는 순수 TypeScript 입니다.

export type Month = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

/** 카드 종류: 광 / 열끗(동물) / 띠 / 피 */
export type CardKind = 'gwang' | 'yeol' | 'tti' | 'pi';

/** 족보 판정에 쓰는 표식 */
export type CardTag =
  | 'bigwang' // 12월 비광 (3광에 끼면 2점)
  | 'godori' // 2·4·8월 새
  | 'hongdan' // 1·2·3월 띠
  | 'cheongdan' // 6·9·10월 띠
  | 'chodan' // 4·5·7월 띠
  | 'gukjin'; // 9월 열끗 — 열끗 또는 쌍피로 쓸 수 있음

/** cards.json 에 정의된 원본 카드 48장 */
export interface CardDef {
  id: string;
  month: Month;
  kind: CardKind;
  name: string;
  /** 코드로 그리는 임시 카드에만 쓰는 그림 기호 */
  icon: string;
  tags: CardTag[];
  /** 피 장수. 피=1, 쌍피=2, 피가 아니면 0 */
  pi: number;
}

export interface MonthDef {
  month: Month;
  name: string;
  color: string;
  icon: string;
}

/** 특수 패 효과 (3단계에서 상점으로 얻음) */
export type SpecialId =
  | 'golden_pi' // 황금 피: 피 장수 +1 (피 → 2장, 쌍피 → 3장)
  | 'wild_gwang' // 와일드 광: 원래 카드로 쓰거나 일반 광으로 쓸 수 있음
  | 'copy'; // 복사 패: 먹은 다른 패 하나와 똑같이 취급

/** 덱에 실제로 들어 있는 카드 한 장. 같은 원본이 여러 장일 수 있어 uid 로 구분 */
export interface CardInstance {
  uid: string;
  defId: string;
  special?: SpecialId;
}

/** 점수 계산 시 카드 한 장이 맡는 역할 (국진·와일드·복사 때문에 원본과 다를 수 있음) */
export interface Role {
  kind: CardKind;
  tags: CardTag[];
  /** 피로 쓰일 때 장수 */
  piValue: number;
  /** 이 역할의 설명 (예: "국진 → 쌍피") */
  label: string;
}

export type YakuId =
  | 'gwang'
  | 'godori'
  | 'hongdan'
  | 'cheongdan'
  | 'chodan'
  | 'yeol'
  | 'tti'
  | 'pi';

export interface YakuResult {
  id: YakuId;
  /** 화면 표시 이름 (삼광, 비삼광, 홍단 …) */
  label: string;
  /** 고스톱 기준 점수 — 이 값이 그대로 배율에 더해짐 */
  points: number;
  /** 족보를 이룬 카드 uid */
  cardUids: string[];
}

/** 점수 연출용 한 단계. 연출은 이 배열을 순서대로 재생하기만 하면 됨 */
export interface ScoreStep {
  op: 'chips' | 'mult' | 'xmult';
  /** chips/mult 는 더한 값, xmult 는 곱한 배수 */
  amount: number;
  /** 이 단계가 끝난 뒤 누적값 */
  chips: number;
  mult: number;
  source: 'card' | 'yaku' | 'level' | 'modifier';
  label: string;
  cardUid?: string;
  yakuId?: YakuId;
  modifierId?: string;
}
