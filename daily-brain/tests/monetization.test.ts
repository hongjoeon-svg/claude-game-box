// 광고(AdMob)·구독(RevenueCat) 연동 — 네이티브 플러그인을 가짜로 꽂아 흐름을 검증한다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({
  native: true,
  platform: 'ios',
  plugins: {} as Record<string, unknown>,
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => env.native,
    getPlatform: () => (env.native ? env.platform : 'web'),
    isPluginAvailable: (name: string) => name in env.plugins,
  },
  // 실제 Capacitor 처럼 이름당 프록시 하나 — 테스트마다 바뀌는 가짜 플러그인으로 위임
  registerPlugin: (name: string) =>
    new Proxy({}, { get: (_t, key) => (env.plugins[name] as Record<string | symbol, unknown>)[key] }),
}));

const config = vi.hoisted(() => ({ iosApiKey: 'appl_test_key' }));
vi.mock('../src/monetization/config', async (orig) => {
  const real = await orig<typeof import('../src/monetization/config')>();
  return {
    ...real,
    MONETIZATION: {
      ...real.MONETIZATION,
      revenuecat: {
        get iosApiKey() {
          return config.iosApiKey;
        },
        androidApiKey: '',
      },
    },
  };
});

type Fn = (...a: never[]) => unknown;

/** 가짜 AdMob: 이벤트 리스너를 보관했다가 시나리오대로 발생시킨다 */
function fakeAdMob(scenario: 'reward' | 'cancel' | 'loadFail') {
  const listeners = new Map<string, Fn[]>();
  const emit = (e: string, d?: unknown) => listeners.get(e)?.forEach((f) => (f as (x: unknown) => void)(d));
  const calls: string[] = [];
  const ad = {
    calls,
    requestConsentInfo: vi.fn(async () => ({ status: 'NOT_REQUIRED', canRequestAds: true })),
    showConsentForm: vi.fn(),
    trackingAuthorizationStatus: vi.fn(async () => ({ status: 'notDetermined' })),
    requestTrackingAuthorization: vi.fn(async () => calls.push('att')),
    initialize: vi.fn(async () => calls.push('init')),
    addListener: vi.fn(async (e: string, f: Fn) => {
      listeners.set(e, [...(listeners.get(e) ?? []), f]);
      return { remove: async () => listeners.set(e, (listeners.get(e) ?? []).filter((x) => x !== f)) };
    }),
    prepareRewardVideoAd: vi.fn(async (o: { adId: string; isTesting: boolean }) => {
      calls.push(`prepare:${o.adId}:${o.isTesting}`);
      if (scenario === 'loadFail') throw Object.assign(new Error('no fill'), { code: '3' });
      return { adUnitId: o.adId };
    }),
    showRewardVideoAd: vi.fn(async () => {
      if (scenario === 'cancel') {
        setTimeout(() => emit('onRewardedVideoAdDismissed'), 5);
        throw Object.assign(new Error('dismissed'), { code: 'REWARDED_AD_CANCELLED' });
      }
      // 보상은 광고가 떠 있는 동안 지급되고, 사용자가 나중에 닫는다
      setTimeout(() => {
        calls.push('dismissed');
        emit('onRewardedVideoAdDismissed');
      }, 20);
      return { type: 'hint', amount: 1 };
    }),
    showBanner: vi.fn(async () => {
      calls.push('banner');
      emit('bannerAdSizeChanged', { width: 390, height: 62 });
    }),
    removeBanner: vi.fn(async () => calls.push('removeBanner')),
  };
  return ad;
}

function fakePurchases(opts: { active?: boolean; purchase?: 'ok' | 'cancel' | 'error'; restoreActive?: boolean } = {}) {
  const info = (active: boolean) => ({
    entitlements: { active: active ? { archive: { identifier: 'archive', isActive: true } } : {}, all: {} },
  });
  const pkg = { identifier: '$rc_monthly', product: { identifier: 'daily_brain_archive_monthly', priceString: '₩2,200' } };
  return {
    configure: vi.fn(async () => undefined),
    addCustomerInfoUpdateListener: vi.fn(async () => 'cb1'),
    getCustomerInfo: vi.fn(async () => ({ customerInfo: info(!!opts.active) })),
    getOfferings: vi.fn(async () => ({ current: { availablePackages: [pkg] }, all: {} })),
    getProducts: vi.fn(async () => ({ products: [] })),
    purchasePackage: vi.fn(async () => {
      if (opts.purchase === 'cancel') throw Object.assign(new Error('cancelled'), { code: '1', userCancelled: true });
      if (opts.purchase === 'error') throw Object.assign(new Error('network'), { code: '10' });
      return { productIdentifier: pkg.product.identifier, customerInfo: info(true) };
    }),
    purchaseStoreProduct: vi.fn(),
    restorePurchases: vi.fn(async () => ({ customerInfo: info(!!opts.restoreActive) })),
  };
}

async function loadAds() {
  const m = await import('../src/monetization/ads');
  m.__resetAdsForTest();
  return m;
}
async function loadPurchases() {
  const m = await import('../src/monetization/purchases');
  m.__resetPurchasesForTest();
  return m;
}

beforeEach(() => {
  env.native = true;
  env.platform = 'ios';
  env.plugins = {};
  config.iosApiKey = 'appl_test_key';
});
afterEach(() => vi.useRealTimers());

describe('보상형 광고 (AdMob)', () => {
  it('끝까지 보면 rewarded — 광고를 닫을 때까지 기다린 뒤 돌아온다', async () => {
    const ad = fakeAdMob('reward');
    env.plugins.AdMob = ad;
    const { showRewardedAd } = await loadAds();
    expect(await showRewardedAd()).toBe('rewarded');
    expect(ad.calls).toContain('dismissed'); // 닫힘 이후에 resolve
    expect(ad.calls.indexOf('init')).toBeLessThan(ad.calls.findIndex((c) => c.startsWith('prepare')));
    expect(ad.calls).toContain('att'); // iOS 추적 허용 요청
  });

  it('광고 ID 를 안 넣었으면 Google 테스트 광고로 요청한다', async () => {
    const ad = fakeAdMob('reward');
    env.plugins.AdMob = ad;
    const { showRewardedAd } = await loadAds();
    await showRewardedAd();
    expect(ad.calls).toContain('prepare:ca-app-pub-3940256099942544/1712485313:true');
  });

  it('중간에 닫으면 cancelled, 불러오기 실패면 failed', async () => {
    env.plugins.AdMob = fakeAdMob('cancel');
    let m = await loadAds();
    expect(await m.showRewardedAd()).toBe('cancelled');

    env.plugins.AdMob = fakeAdMob('loadFail');
    m = await loadAds();
    expect(await m.showRewardedAd()).toBe('failed');
  });

  it('웹에서는 대체 화면을 쓴다', async () => {
    env.native = false;
    const { showRewardedAd, registerAdUI } = await loadAds();
    registerAdUI({ showPlaceholder: async () => false });
    expect(await showRewardedAd()).toBe('cancelled');
    registerAdUI({ showPlaceholder: async () => true });
    expect(await showRewardedAd()).toBe('rewarded');
  });
});

describe('배너', () => {
  it('앱에서 배너를 띄우고 숨기며, 구독자에게는 띄우지 않는다', async () => {
    const ad = fakeAdMob('reward');
    env.plugins.AdMob = ad;
    const m = await loadAds();
    await m.showBanner('result');
    expect(ad.calls).toContain('banner');
    await m.hideBanner();
    expect(ad.calls).toContain('removeBanner');

    ad.calls.length = 0;
    m.setAdFree(true);
    await m.showBanner('result');
    expect(ad.calls).not.toContain('banner');
  });
});

describe('구독 (RevenueCat)', () => {
  it('구매 성공 → entitlement 활성이면 success', async () => {
    const p = fakePurchases({ purchase: 'ok' });
    env.plugins.Purchases = p;
    const m = await loadPurchases();
    expect(await m.purchasesAvailable()).toBe(true);
    expect(await m.subscriptionPrice()).toBe('₩2,200');
    expect(await m.purchaseSubscription()).toBe('success');
    expect(p.configure).toHaveBeenCalledWith({ apiKey: 'appl_test_key' });
    expect(p.configure).toHaveBeenCalledTimes(1);
  });

  it('결제 시트에서 취소하면 cancelled, 오류면 failed', async () => {
    env.plugins.Purchases = fakePurchases({ purchase: 'cancel' });
    let m = await loadPurchases();
    expect(await m.purchaseSubscription()).toBe('cancelled');
    env.plugins.Purchases = fakePurchases({ purchase: 'error' });
    m = await loadPurchases();
    expect(await m.purchaseSubscription()).toBe('failed');
  });

  it('복원·상태 확인', async () => {
    env.plugins.Purchases = fakePurchases({ active: true, restoreActive: true });
    let m = await loadPurchases();
    expect(await m.refreshSubscription()).toBe(true);
    expect(await m.restorePurchases()).toBe('restored');

    env.plugins.Purchases = fakePurchases({ active: false, restoreActive: false });
    m = await loadPurchases();
    expect(await m.refreshSubscription()).toBe(false);
    expect(await m.restorePurchases()).toBe('none');
  });

  it('API 키가 없거나 웹이면 unavailable (개발자 모드는 success)', async () => {
    env.plugins.Purchases = fakePurchases();
    config.iosApiKey = '';
    let m = await loadPurchases();
    expect(await m.purchaseSubscription()).toBe('unavailable');
    expect(await m.refreshSubscription()).toBeNull();

    config.iosApiKey = 'appl_test_key';
    env.native = false;
    m = await loadPurchases();
    expect(await m.purchaseSubscription()).toBe('unavailable');
    m.setDevPurchaseMode(true);
    expect(await m.purchaseSubscription()).toBe('success');
  });
});
