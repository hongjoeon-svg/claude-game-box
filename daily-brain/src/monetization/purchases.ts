// 구독 결제 연결 지점 (아카이브 해금) — 실제 연동은 나중에
// 후보: RevenueCat(@revenuecat/purchases-capacitor) 또는 StoreKit 직접 연동

export const SUBSCRIPTION_PRODUCT_ID = 'daily_brain_archive_monthly';

let devUnlock = false;

/** 개발자 모드(?date= / ?dev)에서는 결제 없이 해금 테스트 */
export function setDevPurchaseMode(v: boolean): void {
  devUnlock = v;
}

/** 저장된 구독 상태 확인 */
export async function isSubscribed(cached: boolean): Promise<boolean> {
  // TODO(SDK): Purchases.getCustomerInfo() → entitlements.active['archive'] 확인
  return cached;
}

/** 구독 결제 시작. 성공하면 true */
export async function purchaseSubscription(): Promise<boolean> {
  // TODO(SDK): Purchases.purchaseStoreProduct({ product }) — 결제 시트 표시
  return devUnlock;
}

/** 구독 복원 (앱스토어 심사 필수 버튼) */
export async function restorePurchases(): Promise<boolean> {
  // TODO(SDK): Purchases.restorePurchases()
  return false;
}
