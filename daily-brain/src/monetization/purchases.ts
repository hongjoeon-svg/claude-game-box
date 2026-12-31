// 구독 결제 — iOS/Android 앱에서는 RevenueCat(@revenuecat/purchases-capacitor), 웹에서는 결제 불가.
//
// '뇌풀기 플러스' 구독(entitlement: MONETIZATION.entitlementId)이 있으면 지난 문제 전체가 열리고 배너가 사라진다.

import type { CustomerInfo, PurchasesPackage, PurchasesPlugin, PurchasesStoreProduct } from '@revenuecat/purchases-capacitor';
import { nativePlugin, platform } from '../platform/capacitor';
import { MONETIZATION } from './config';

export const SUBSCRIPTION_PRODUCT_ID = MONETIZATION.productId;

export type PurchaseOutcome = 'success' | 'cancelled' | 'unavailable' | 'failed';
export type RestoreOutcome = 'restored' | 'none' | 'unavailable' | 'failed';

let devUnlock = false;
let configured: Promise<PurchasesPlugin | null> | null = null;
let onChange: ((active: boolean) => void) | null = null;

/** 개발자 모드(?date= / ?dev)에서는 결제 없이 해금 테스트 */
export function setDevPurchaseMode(v: boolean): void {
  devUnlock = v;
}

function apiKey(): string {
  return platform() === 'android' ? MONETIZATION.revenuecat.androidApiKey : MONETIZATION.revenuecat.iosApiKey;
}

/** 앱 시작 시 1회. 구독 상태가 바뀌면(갱신·만료·다른 기기 복원) listener 로 알려 준다. */
export function initPurchases(listener?: (active: boolean) => void): Promise<PurchasesPlugin | null> {
  if (listener) onChange = listener;
  if (configured) return configured;
  const p = nativePlugin<PurchasesPlugin>('Purchases');
  const key = apiKey();
  if (!p || !key) return (configured = Promise.resolve(null));
  configured = (async () => {
    try {
      await p.configure({ apiKey: key });
      await p.addCustomerInfoUpdateListener((info) => onChange?.(hasEntitlement(info)));
      return p;
    } catch (e) {
      console.warn('[purchases] RevenueCat 설정 실패', e);
      return null;
    }
  })();
  return configured;
}

function hasEntitlement(info: CustomerInfo | undefined): boolean {
  return !!info?.entitlements?.active?.[MONETIZATION.entitlementId]?.isActive;
}

/** 결제를 할 수 있는 환경인지 (앱 + API 키 설정됨, 또는 개발자 모드) */
export async function purchasesAvailable(): Promise<boolean> {
  return devUnlock || !!(await initPurchases());
}

/** 스토어에 물어본 현재 구독 상태. 알 수 없으면(웹·오프라인) null — 저장된 값을 유지한다. */
export async function refreshSubscription(): Promise<boolean | null> {
  const p = await initPurchases();
  if (!p) return null;
  try {
    const { customerInfo } = await p.getCustomerInfo();
    return hasEntitlement(customerInfo);
  } catch {
    return null;
  }
}

/** 구독 상품 (가격 표시용). 없으면 null */
async function findPackage(p: PurchasesPlugin): Promise<{ pkg?: PurchasesPackage; product?: PurchasesStoreProduct } | null> {
  try {
    const offerings = await p.getOfferings();
    const pkgs = offerings.current?.availablePackages ?? [];
    const pkg = pkgs.find((x) => x.product.identifier === MONETIZATION.productId) ?? pkgs[0];
    if (pkg) return { pkg };
  } catch {
    /* 오퍼링이 없으면 상품 ID 로 직접 */
  }
  try {
    const { products } = await p.getProducts({ productIdentifiers: [MONETIZATION.productId] });
    if (products[0]) return { product: products[0] };
  } catch {
    /* 없음 */
  }
  return null;
}

/** 구독 버튼에 보여 줄 가격 (예: '₩2,200'). 모르면 null */
export async function subscriptionPrice(): Promise<string | null> {
  const p = await initPurchases();
  if (!p) return null;
  const found = await findPackage(p);
  return found?.pkg?.product.priceString ?? found?.product?.priceString ?? null;
}

/** 구독 결제 시작 (App Store 결제 시트) */
export async function purchaseSubscription(): Promise<PurchaseOutcome> {
  const p = await initPurchases();
  if (!p) return devUnlock ? 'success' : 'unavailable';
  const found = await findPackage(p);
  if (!found) return 'failed';
  try {
    const res = found.pkg ? await p.purchasePackage({ aPackage: found.pkg }) : await p.purchaseStoreProduct({ product: found.product! });
    return hasEntitlement(res.customerInfo) ? 'success' : 'failed';
  } catch (e) {
    return isCancel(e) ? 'cancelled' : 'failed';
  }
}

/** 구독 복원 (앱스토어 심사 필수 버튼) */
export async function restorePurchases(): Promise<RestoreOutcome> {
  const p = await initPurchases();
  if (!p) return devUnlock ? 'restored' : 'unavailable';
  try {
    const { customerInfo } = await p.restorePurchases();
    return hasEntitlement(customerInfo) ? 'restored' : 'none';
  } catch {
    return 'failed';
  }
}

function isCancel(e: unknown): boolean {
  const err = e as { code?: string | number; userCancelled?: boolean; data?: { userCancelled?: boolean } } | null;
  return !!err && (err.userCancelled === true || err.data?.userCancelled === true || String(err.code) === '1');
}

/** 테스트용: 모듈 상태 초기화 */
export function __resetPurchasesForTest(): void {
  devUnlock = false;
  configured = null;
  onChange = null;
}
