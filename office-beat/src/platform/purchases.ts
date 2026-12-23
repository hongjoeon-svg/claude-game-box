// 인앱 구매 인터페이스 (추가 부서 팩용). 지금은 아무것도 팔지 않는다.
// 앱은 유료 1회 구매가 기본이고, 나중에 부서 팩을 StoreKit(Capacitor 플러그인)으로 붙일 때 드라이버만 바꾼다:
//   setPurchaseDriver({ owns: async (sku) => ..., buy: async (sku) => ..., restore: async () => ... });

export interface PurchaseDriver {
  owns(sku: string): Promise<boolean>;
  buy(sku: string): Promise<boolean>;
  restore(): Promise<void>;
}

const none: PurchaseDriver = {
  owns: async () => false,
  buy: async () => false,
  restore: async () => {},
};

let driver: PurchaseDriver = none;

export function setPurchaseDriver(d: PurchaseDriver): void {
  driver = d;
}

export const purchases = {
  owns: (sku: string) => driver.owns(sku),
  buy: (sku: string) => driver.buy(sku),
  restore: () => driver.restore(),
};
