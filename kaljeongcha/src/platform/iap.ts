// =====================================================================
//  인앱 결제 자리 — 아직 연결 안 함
//
//  ★ 결제 SDK 교체 지점 (예: RevenueCat @revenuecat/purchases-capacitor, 또는 cordova-plugin-purchase)
//    purchase(productId)  → 결제 진행, 성공하면 true
//    restorePurchases()   → 앱스토어 심사 필수: "구매 복원" 버튼이 있어야 함
//  상품 ID 는 App Store Connect 에 등록한 것과 같아야 합니다 (src/data/shop.ts)
// =====================================================================
import { CONFIG } from '../config';

export async function purchase(productId: string): Promise<boolean> {
  console.log(`[iap] purchase("${productId}") — 결제 SDK 미연결`);
  // 개발 중에는 바로 지급해서 상점 흐름을 확인 (출시 전 config.iap.devGrant = false)
  return CONFIG.iap.devGrant;
}

/** 구매 복원 → 복원된 상품 ID 목록 */
export async function restorePurchases(): Promise<string[]> {
  console.log('[iap] restorePurchases() — 결제 SDK 미연결');
  return [];
}
