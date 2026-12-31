// 광고 — iOS/Android 앱에서는 AdMob(@capacitor-community/admob), 웹에서는 대체 화면.
//
// showRewardedAd(): 보상형 광고. 끝까지 보면 'rewarded'.
// showBanner()/hideBanner(): 결과 화면 하단 배너 (앱에서만, 구독자는 표시 안 함).

import type { AdMobPlugin } from '@capacitor-community/admob';
import { nativePlugin, platform } from '../platform/capacitor';
import { ADMOB_TEST_IDS, MONETIZATION } from './config';

export type RewardedResult = 'rewarded' | 'cancelled' | 'failed';

export interface RewardedAdUI {
  /** 웹용 대체 화면을 보여 주고, 끝까지 기다리면 true */
  showPlaceholder(seconds: number): Promise<boolean>;
}

let ui: RewardedAdUI | null = null;
let adFree = false;
let initPromise: Promise<boolean> | null = null;
let bannerVisible = false;
let bannerWanted = false;
let bannerListener = false;

type Handle = { remove(): Promise<void> };
/** 플러그인 이벤트 구독 (이벤트 이름 enum 을 런타임에 import 하지 않으려고 문자열로) */
function listen(ad: AdMobPlugin, event: string, fn: (data: never) => void): Promise<Handle> {
  return (ad.addListener as unknown as (e: string, f: (data: never) => void) => Promise<Handle>).call(ad, event, fn);
}

export function registerAdUI(impl: RewardedAdUI): void {
  ui = impl;
}

/** 구독자는 배너를 보지 않는다 */
export function setAdFree(v: boolean): void {
  adFree = v;
  if (v) void hideBanner();
}

function admob(): AdMobPlugin | null {
  return nativePlugin<AdMobPlugin>('AdMob');
}

interface AdUnit {
  adId: string;
  isTesting: boolean;
}

function adUnit(kind: 'rewarded' | 'banner'): AdUnit {
  const android = platform() === 'android';
  const ids = MONETIZATION.admob;
  const configured: string =
    kind === 'rewarded' ? (android ? ids.androidRewardedId : ids.iosRewardedId) : android ? ids.androidBannerId : ids.iosBannerId;
  const test: string =
    kind === 'rewarded'
      ? android ? ADMOB_TEST_IDS.androidRewarded : ADMOB_TEST_IDS.iosRewarded
      : android ? ADMOB_TEST_IDS.androidBanner : ADMOB_TEST_IDS.iosBanner;
  // 개발 빌드이거나 ID 를 아직 안 넣었으면 테스트 광고
  if (!configured || import.meta.env.DEV) return { adId: test, isTesting: true };
  return { adId: configured, isTesting: false };
}

/** 앱 시작 시 1회: 개인정보 동의(UMP) → 추적 허용(ATT) → AdMob 초기화. 실패해도 앱은 계속 동작 */
export function initAds(): Promise<boolean> {
  if (initPromise) return initPromise;
  const ad = admob();
  if (!ad) return (initPromise = Promise.resolve(false));
  initPromise = (async () => {
    try {
      // 1) 유럽 등 동의가 필요한 지역이면 Google 동의 화면
      try {
        const info = await ad.requestConsentInfo();
        if (info.isConsentFormAvailable && info.status === 'REQUIRED') await ad.showConsentForm();
      } catch {
        /* 동의 정보를 못 가져와도 광고 초기화는 진행 */
      }
      // 2) iOS 14.5+ 앱 추적 투명성(ATT) 허용 요청 — Info.plist 의 NSUserTrackingUsageDescription 필요
      if (platform() === 'ios') {
        try {
          const { status } = await ad.trackingAuthorizationStatus();
          if (status === 'notDetermined') await ad.requestTrackingAuthorization();
        } catch {
          /* 무시 */
        }
      }
      await ad.initialize({});
      return true;
    } catch (e) {
      console.warn('[ads] AdMob 초기화 실패', e);
      return false;
    }
  })();
  return initPromise;
}

/** 보상형 광고 — 힌트(선택지 2개 지우기), 지난 문제 하루 열기 */
export async function showRewardedAd(): Promise<RewardedResult> {
  const ad = admob();
  if (!ad) {
    // 웹: 실제 광고가 없으므로 짧은 대체 화면
    if (!ui) return 'rewarded';
    return (await ui.showPlaceholder(3)) ? 'rewarded' : 'cancelled';
  }
  if (!(await initAds())) return 'failed';

  const handles: Handle[] = [];
  let dismissed!: () => void;
  const closed = new Promise<void>((res) => (dismissed = res));
  try {
    // 보상은 광고가 아직 떠 있을 때 지급되므로, 사용자가 광고를 닫을 때까지 기다린 뒤 돌아간다
    // (그동안 퀴즈 타이머는 멈춰 있어야 하므로).
    handles.push(await listen(ad, 'onRewardedVideoAdDismissed', () => dismissed()));
    handles.push(await listen(ad, 'onRewardedVideoAdFailedToShow', () => dismissed()));
    await ad.prepareRewardVideoAd(adUnit('rewarded'));
    let result: RewardedResult;
    try {
      await ad.showRewardVideoAd();
      result = 'rewarded';
    } catch (e) {
      const code = (e as { code?: string })?.code;
      result = code === 'REWARDED_AD_CANCELLED' ? 'cancelled' : 'failed';
      if (result === 'failed') dismissed();
    }
    await Promise.race([closed, wait(120_000)]);
    return result;
  } catch (e) {
    console.warn('[ads] 보상형 광고 실패', e);
    return 'failed';
  } finally {
    for (const h of handles) void h.remove().catch(() => undefined);
  }
}

/** 하단 배너 (결과 화면). 앱에서만 표시하고, 배너 높이만큼 화면 아래 여백을 준다. */
export async function showBanner(_placement: 'home' | 'result' = 'result'): Promise<void> {
  const ad = admob();
  bannerWanted = true;
  if (!ad || adFree) return;
  if (!(await initAds()) || !bannerWanted) return;
  try {
    if (!bannerListener) {
      bannerListener = true;
      await listen(ad, 'bannerAdSizeChanged', (size: { height: number }) => setBannerSpace(bannerWanted ? size.height : 0));
    }
    const opts = { ...adUnit('banner'), adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0 };
    await ad.showBanner(opts as unknown as Parameters<AdMobPlugin['showBanner']>[0]);
    bannerVisible = true;
    if (!bannerWanted) await hideBanner();
  } catch (e) {
    console.warn('[ads] 배너 실패', e);
  }
}

export async function hideBanner(): Promise<void> {
  bannerWanted = false;
  setBannerSpace(0);
  const ad = admob();
  if (!ad || !bannerVisible) return;
  bannerVisible = false;
  try {
    await ad.removeBanner();
  } catch {
    /* 이미 없음 */
  }
}

function setBannerSpace(px: number): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty('--banner-h', `${Math.max(0, Math.round(px))}px`);
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** 테스트용: 모듈 상태 초기화 */
export function __resetAdsForTest(): void {
  ui = null;
  adFree = false;
  initPromise = null;
  bannerVisible = false;
  bannerWanted = false;
  bannerListener = false;
}
