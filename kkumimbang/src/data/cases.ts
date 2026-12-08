// 폰케이스 데이터 (상점에서 해금)
import type { ColorFamily } from './stickers';

export type CasePattern = 'none' | 'dots' | 'check' | 'stripe' | 'glitter' | 'gradient' | 'hearts';

export interface CaseDef {
  id: string;
  name: string;
  base: string;
  /** 무늬·외곽선용 보조색 */
  accent: string;
  family: ColorFamily;
  pattern: CasePattern;
  price: number;
}

export const CASES: CaseDef[] = [
  { id: 'milk', name: '밀크 화이트', base: '#fbf7f4', accent: '#eadfe0', family: 'mono', pattern: 'none', price: 0 },
  { id: 'pink', name: '딸기우유', base: '#ffcadb', accent: '#f4a6c0', family: 'pink', pattern: 'none', price: 0 },
  { id: 'mint', name: '민트소다', base: '#c3efe2', accent: '#93dcc6', family: 'mint', pattern: 'none', price: 60 },
  { id: 'lemon', name: '레몬셔벗', base: '#fff1aa', accent: '#f2d66b', family: 'yellow', pattern: 'none', price: 60 },
  { id: 'sky', name: '구름하늘', base: '#c8e5ff', accent: '#97c8f2', family: 'blue', pattern: 'none', price: 80 },
  { id: 'lilac', name: '라일락', base: '#e0d3ff', accent: '#bba6f2', family: 'purple', pattern: 'none', price: 80 },
  { id: 'choco', name: '밀크초코', base: '#d2ab8c', accent: '#b48565', family: 'brown', pattern: 'none', price: 100 },
  { id: 'dots', name: '분홍 땡땡이', base: '#ffd3e2', accent: '#ffffff', family: 'pink', pattern: 'dots', price: 150 },
  { id: 'check', name: '민트 체크', base: '#e2f6ee', accent: '#a9e3cf', family: 'mint', pattern: 'check', price: 150 },
  { id: 'stripe', name: '레몬 스트라이프', base: '#fff6cf', accent: '#ffe382', family: 'yellow', pattern: 'stripe', price: 150 },
  { id: 'hearts', name: '하트 가득', base: '#fff0f5', accent: '#ffc2d6', family: 'pink', pattern: 'hearts', price: 200 },
  { id: 'gradient', name: '노을 그라데이션', base: '#ffc9dc', accent: '#cdb8ff', family: 'purple', pattern: 'gradient', price: 220 },
  { id: 'glitter', name: '투명 글리터', base: '#f1eef8', accent: '#d6c9ef', family: 'mono', pattern: 'glitter', price: 260 },
];

export const caseDef = (id: string) => CASES.find((c) => c.id === id) ?? CASES[0];
