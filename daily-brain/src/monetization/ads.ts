// 광고 연결 지점 (실제 SDK 는 나중에 — 예: AdMob 용 @capacitor-community/admob)
//
// showRewardedAd(): 보상형 광고를 끝까지 보면 true. 지금은 개발용 가짜 광고 화면을 띄운다.
// showBanner()/hideBanner(): 배너 자리. 지금은 아무것도 하지 않는다.

export interface RewardedAdUI {
  /** 가짜 광고 화면을 보여 주고 끝나면 resolve (UI 레이어가 주입) */
  showPlaceholder(seconds: number): Promise<boolean>;
}

let ui: RewardedAdUI | null = null;

export function registerAdUI(impl: RewardedAdUI): void {
  ui = impl;
}

/** 보상형 광고 — 힌트(선택지 2개 지우기) 1회 */
export async function showRewardedAd(): Promise<boolean> {
  // TODO(SDK): AdMob.prepareRewardVideoAd({ adId }) → AdMob.showRewardVideoAd() → 보상 이벤트에서 true
  if (ui) return ui.showPlaceholder(3);
  return true;
}

/** 하단 배너 자리 (결과 화면 등) */
export async function showBanner(_placement: 'home' | 'result' = 'result'): Promise<void> {
  // TODO(SDK): AdMob.showBanner({ adId, position: BannerAdPosition.BOTTOM_CENTER, margin: 0 })
}

export async function hideBanner(): Promise<void> {
  // TODO(SDK): AdMob.hideBanner()
}
