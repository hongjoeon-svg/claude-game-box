// 수익 모델 전환 지점.
// - 'paid'     : 유료 1회 구매. 모든 팩이 열려 있음
// - 'freemium' : 무료 + 인앱 "확장 매장 팩". 구매한 팩만 열림
// 부품/업그레이드/손님 데이터의 `pack` 필드만 보고 걸러내므로,
// 나중에 StoreKit(Capacitor 플러그인)을 붙여도 코어 로직은 바뀌지 않습니다.

export type MonetizationMode = 'paid' | 'freemium';

export interface Entitlements {
  readonly mode: MonetizationMode;
  has(packId: string): boolean;
}

export const KNOWN_PACKS = ['yongsan_plus'] as const;

export function createEntitlements(mode: MonetizationMode, owned: readonly string[] = []): Entitlements {
  const set = new Set(owned);
  return {
    mode,
    has: (packId) => mode === 'paid' || set.has(packId),
  };
}
