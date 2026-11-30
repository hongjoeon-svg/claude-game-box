// 스티커·스티커 시트 데이터. 그림은 assets/stickerArt.ts 에 같은 id로 정의되어 있다.

/** 색상 계열 (주문 판정에 사용) */
export type ColorFamily = 'pink' | 'yellow' | 'mint' | 'blue' | 'purple' | 'brown' | 'mono';

export const FAMILY_NAME: Record<ColorFamily, string> = {
  pink: '분홍', yellow: '노랑', mint: '초록·민트', blue: '하늘·파랑', purple: '보라', brown: '갈색', mono: '흰색·무채색',
};
export const FAMILY_SWATCH: Record<ColorFamily, string> = {
  pink: '#ff8fb8', yellow: '#ffd96b', mint: '#7fdcc4', blue: '#8ccaff', purple: '#c6a8ff', brown: '#c8996b', mono: '#e9e4ec',
};

/** 스티커 종류 태그 → 한국어 이름 (주문 문구 생성용) */
export const TAG_NAME: Record<string, string> = {
  heart: '하트', star: '별', animal: '동물', bear: '곰돌이', cat: '고양이', flower: '꽃', sky: '하늘 모티프',
  fruit: '과일', space: '우주', ribbon: '리본', face: '스마일', plant: '풀잎', sweet: '디저트',
};

export interface StickerDef {
  id: string;
  name: string;
  sheet: string;
  family: ColorFamily;
  tags: string[];
}

export interface SheetDef {
  id: string;
  name: string;
  price: number;
  /** 인앱 구매 전용이면 상품 id */
  iap?: string;
  color: string;
  stickers: string[];
}

const S = (id: string, name: string, sheet: string, family: ColorFamily, tags: string[]): StickerDef => ({ id, name, sheet, family, tags });

export const STICKERS: StickerDef[] = [
  // 기본 시트
  S('heart', '하트', 'basic', 'pink', ['heart']),
  S('star', '별', 'basic', 'yellow', ['star']),
  S('bear', '곰돌이', 'basic', 'brown', ['animal', 'bear']),
  S('cat', '고양이', 'basic', 'mono', ['animal', 'cat']),
  S('flower', '꽃', 'basic', 'purple', ['flower']),
  S('cloud', '구름', 'basic', 'blue', ['sky']),
  // 과일 시트
  S('strawberry', '딸기', 'fruit', 'pink', ['fruit']),
  S('cherry', '체리', 'fruit', 'pink', ['fruit']),
  S('lemon', '레몬', 'fruit', 'yellow', ['fruit']),
  S('melon', '수박', 'fruit', 'mint', ['fruit']),
  S('grape', '포도', 'fruit', 'purple', ['fruit']),
  S('apple', '풋사과', 'fruit', 'mint', ['fruit']),
  // 밤하늘 시트
  S('moon', '달', 'night', 'yellow', ['sky', 'space']),
  S('planet', '행성', 'night', 'purple', ['space']),
  S('shooting', '별똥별', 'night', 'yellow', ['star', 'space']),
  S('rocket', '로켓', 'night', 'blue', ['space']),
  S('sparkle', '반짝이', 'night', 'blue', ['star']),
  S('ufo', '비행접시', 'night', 'mint', ['space']),
  // 러블리 시트
  S('ribbon', '리본', 'lovely', 'pink', ['ribbon']),
  S('balloon', '하트풍선', 'lovely', 'pink', ['heart']),
  S('butterfly', '나비', 'lovely', 'blue', ['animal']),
  S('rainbow', '무지개', 'lovely', 'blue', ['sky']),
  S('smile', '스마일', 'lovely', 'yellow', ['face']),
  S('clover', '네잎클로버', 'lovely', 'mint', ['plant', 'heart']),
  // 동물친구 시트
  S('puppy', '강아지', 'friends', 'brown', ['animal']),
  S('bunny', '토끼', 'friends', 'mono', ['animal']),
  S('duck', '오리', 'friends', 'yellow', ['animal']),
  S('penguin', '펭귄', 'friends', 'blue', ['animal']),
  S('frog', '개구리', 'friends', 'mint', ['animal']),
  S('pig', '아기돼지', 'friends', 'pink', ['animal']),
  // 한정: 말랑 디저트 (인앱)
  S('macaron', '마카롱', 'dessert', 'pink', ['sweet']),
  S('cupcake', '컵케이크', 'dessert', 'purple', ['sweet']),
  S('donut', '도넛', 'dessert', 'brown', ['sweet']),
  S('icecream', '아이스크림', 'dessert', 'mint', ['sweet']),
  S('pudding', '푸딩', 'dessert', 'yellow', ['sweet']),
  S('cookie', '쿠키', 'dessert', 'brown', ['sweet']),
];

export const SHEETS: SheetDef[] = [
  { id: 'basic', name: '기본', price: 0, color: '#ffb3cf', stickers: ['heart', 'star', 'bear', 'cat', 'flower', 'cloud'] },
  { id: 'fruit', name: '과일', price: 120, color: '#ff9e9e', stickers: ['strawberry', 'cherry', 'lemon', 'melon', 'grape', 'apple'] },
  { id: 'lovely', name: '러블리', price: 180, color: '#ffa8d8', stickers: ['ribbon', 'balloon', 'butterfly', 'rainbow', 'smile', 'clover'] },
  { id: 'night', name: '밤하늘', price: 240, color: '#a9a3f5', stickers: ['moon', 'planet', 'shooting', 'rocket', 'sparkle', 'ufo'] },
  { id: 'friends', name: '동물친구', price: 320, color: '#f5c08e', stickers: ['puppy', 'bunny', 'duck', 'penguin', 'frog', 'pig'] },
  { id: 'dessert', name: '말랑디저트', price: 0, iap: 'pack_dessert', color: '#ffc2a8', stickers: ['macaron', 'cupcake', 'donut', 'icecream', 'pudding', 'cookie'] },
];

const byId = new Map(STICKERS.map((s) => [s.id, s]));
export const stickerDef = (id: string) => byId.get(id)!;
export const sheetDef = (id: string) => SHEETS.find((s) => s.id === id)!;
