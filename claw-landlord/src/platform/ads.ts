// =====================================================================
//  광고 자리 — 실제 광고 SDK 는 아직 붙이지 않았습니다.
//  나중에 AdMob 등을 붙일 때 showRewardedAd() 안만 바꾸면 됩니다.
//  유료 앱으로 낼 때는 config.ts 의 ads.enabled = false → 버튼이 사라짐.
// =====================================================================
import { CONFIG } from '../config';

export function adsEnabled(): boolean {
  return CONFIG.ads.enabled;
}

/**
 * 보상형 광고를 보여 주고, 끝까지 봤으면 true.
 * 지금은 광고 없이 바로 true (테스트용).
 */
export async function showRewardedAd(_placement: string): Promise<boolean> {
  if (!adsEnabled()) return false;
  // TODO(광고): 여기서 실제 보상형 광고 호출 → 시청 완료 여부 반환
  return true;
}
