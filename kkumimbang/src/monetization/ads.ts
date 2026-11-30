// 광고 모듈 (가짜 구현). 지금은 콘솔 로그만 찍고 바로 "시청 완료"로 처리한다.
// ▶ 실제 연동 시: @capacitor-community/admob 등으로 아래 두 함수 내부만 교체하면 된다.
//    - showRewardedAd: AdMob.prepareRewardVideoAd → showRewardVideoAd, 보상 이벤트에서 true 반환
//    - showInterstitial: AdMob.prepareInterstitial → showInterstitial
//    광고 단위 ID는 AD_UNITS 에 채워 넣기 (테스트 중엔 반드시 테스트 ID 사용)

export const AD_UNITS = {
  rewarded: 'TEST_REWARDED_UNIT_ID',
  interstitial: 'TEST_INTERSTITIAL_UNIT_ID',
};

/** 전면광고를 몇 번 납품마다 보여줄지 */
export const INTERSTITIAL_EVERY = 3;

let busy = false;

/** 보상형 광고. 끝까지 보면 true */
export async function showRewardedAd(placement: string): Promise<boolean> {
  if (busy) return false;
  busy = true;
  console.log(`[ads] (가짜) 보상형 광고 표시 — placement=${placement}, unit=${AD_UNITS.rewarded}`);
  await new Promise((r) => setTimeout(r, 700));
  console.log('[ads] (가짜) 보상형 광고 시청 완료 → 보상 지급');
  busy = false;
  return true;
}

/** 전면광고 */
export async function showInterstitial(placement: string): Promise<void> {
  if (busy) return;
  busy = true;
  console.log(`[ads] (가짜) 전면광고 표시 — placement=${placement}, unit=${AD_UNITS.interstitial}`);
  await new Promise((r) => setTimeout(r, 400));
  busy = false;
}

/** 납품 횟수 기준으로 전면광고를 띄울 차례인지 */
export function shouldShowInterstitial(deliveries: number) {
  return deliveries > 0 && deliveries % INTERSTITIAL_EVERY === 0;
}
