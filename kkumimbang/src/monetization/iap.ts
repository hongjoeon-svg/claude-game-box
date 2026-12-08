// 인앱 결제 모듈 (가짜 구현). 지금은 콘솔 로그 후 구매 성공으로 처리한다.
// ▶ 실제 연동 시: cordova-plugin-purchase(CdvPurchase) 또는 RevenueCat Capacitor SDK 로
//    purchase()/restorePurchases() 내부만 교체. App Store Connect 에 아래 productId 로
//    "비소모성(Non-Consumable)" 상품을 등록해야 한다.

export interface Product {
  id: string;
  title: string;
  /** 표시용 가격 (실제로는 스토어에서 받아온 현지화 가격을 써야 함) */
  price: string;
  /** 구매 시 해금되는 스티커 시트 */
  unlocksSheet: string;
}

export const PRODUCTS: Product[] = [
  { id: 'pack_dessert', title: '한정 말랑디저트 스티커 팩', price: '₩1,200', unlocksSheet: 'dessert' },
];

export const productById = (id: string) => PRODUCTS.find((p) => p.id === id);

/** 구매. 성공하면 true */
export async function purchase(productId: string): Promise<boolean> {
  const p = productById(productId);
  if (!p) return false;
  console.log(`[iap] (가짜) 구매 요청: ${p.id} (${p.price})`);
  await new Promise((r) => setTimeout(r, 600));
  console.log(`[iap] (가짜) 구매 완료: ${p.id}`);
  return true;
}

/** 구매 복원 (앱스토어 심사 필수 기능). 보유 중인 상품 id 목록 */
export async function restorePurchases(): Promise<string[]> {
  console.log('[iap] (가짜) 구매 복원 요청 — 복원할 항목 없음');
  return [];
}
