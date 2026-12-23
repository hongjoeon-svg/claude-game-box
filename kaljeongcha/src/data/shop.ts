// 열차 도색(스킨) 상점: 해금 조건 / 인앱 결제 상품
import type { LineId } from './lines';

export type Unlock =
  | { type: 'free' }
  | { type: 'kal'; n: number }
  | { type: 'stars'; n: number }
  | { type: 'lineStars'; line: LineId; n: number }
  /** 인앱 결제 — productId 는 App Store Connect 에 등록할 ID */
  | { type: 'iap'; productId: string; price: string };

export const SKIN_UNLOCKS: Record<string, Unlock> = {
  basic: { type: 'free' },
  dawn: { type: 'kal', n: 5 },
  cherry: { type: 'lineStars', line: 'loop', n: 3 },
  mint: { type: 'lineStars', line: 'river', n: 1 },
  gold: { type: 'kal', n: 30 },
  neon: { type: 'stars', n: 9 },
  cream: { type: 'iap', productId: 'kaljeongcha.skin.cream', price: '₩1,200' },
  black: { type: 'iap', productId: 'kaljeongcha.skin.black', price: '₩1,200' },
};

export function unlockText(u: Unlock): string {
  switch (u.type) {
    case 'free':
      return '기본';
    case 'kal':
      return `칼정차 누적 ${u.n}회`;
    case 'stars':
      return `별 ${u.n}개 모으기`;
    case 'lineStars':
      return `${u.line === 'loop' ? '순환선' : u.line === 'river' ? '강변선' : '공항급행'} 별 ${u.n}개`;
    case 'iap':
      return u.price;
  }
}
