// =====================================================================
//  광고 자리 — 실제 광고 SDK 는 아직 연결 안 함 (콘솔 로그 + 테스트용 가짜 화면)
//
//  ★ 광고 SDK 교체 지점 (예: @capacitor-community/admob)
//    showRewardedAd  → AdMob.prepareRewardVideoAd + showRewardVideoAd, 보상 이벤트 받으면 true
//    showInterstitial → AdMob.prepareInterstitial + showInterstitial
//  유료 앱으로 낼 때는 config.ts 의 ads.enabled = false → 광고 버튼이 사라짐
// =====================================================================
import { CONFIG } from '../config';

export function adsEnabled(): boolean {
  return CONFIG.ads.enabled;
}

/** 가짜 광고 화면 (개발용): 실제 SDK 를 붙이면 지우세요 */
function fakeAdOverlay(label: string, seconds: number): Promise<void> {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'fake-ad';
    el.innerHTML = `<div><b>📺 광고 자리</b><span>${label}</span><small>실제 광고 SDK 연결 전 테스트 화면</small></div>`;
    document.getElementById('app')!.append(el);
    setTimeout(() => {
      el.remove();
      resolve();
    }, seconds * 1000);
  });
}

/**
 * 보상형 광고. 끝까지 봤으면 true (보상 지급)
 * @param placement 'retry_station' 등 — 광고 단위 구분용
 */
export async function showRewardedAd(placement: string): Promise<boolean> {
  console.log(`[ads] showRewardedAd("${placement}") — SDK 미연결, 바로 보상 지급`);
  if (!adsEnabled()) return false;
  await fakeAdOverlay('보상형 광고 (이 역 다시 하기)', CONFIG.ads.fakeAdSeconds);
  return true;
}

/** 전면 광고 (노선 3개 완주마다) */
export async function showInterstitial(placement: string): Promise<void> {
  console.log(`[ads] showInterstitial("${placement}") — SDK 미연결`);
  if (!adsEnabled()) return;
  await fakeAdOverlay('전면 광고', CONFIG.ads.fakeAdSeconds);
}
