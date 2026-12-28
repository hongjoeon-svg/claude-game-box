// 광고·구독 설정 — 출시 전에 이 파일의 빈 값만 채우면 됩니다.
//
// ▸ AdMob (https://admob.google.com)
//   앱 추가 → 광고 단위 2개(보상형, 배너) 만들기 → 아래에 광고 단위 ID 붙여넣기.
//   앱 ID(ca-app-pub-…~…)는 이 파일이 아니라 ios/App/App/Info.plist 의 GADApplicationIdentifier 에 넣습니다.
//   비워 두면 Google 공식 '테스트 광고'가 나옵니다(실제 수익 없음, 계정 정지 위험 없음).
//
// ▸ RevenueCat (https://app.revenuecat.com)
//   프로젝트 → App Store 앱 추가 → Public API key(appl_…) 를 아래에 붙여넣기.
//   Entitlement 'archive' 를 만들고, App Store Connect 의 자동 갱신 구독 상품을 연결합니다.
//   비워 두면 구독 버튼이 "준비 중" 안내만 띄웁니다.

export const MONETIZATION = {
  admob: {
    /** iOS 보상형 광고 단위 ID (ca-app-pub-XXXXXXXX/YYYYYYYY) */
    iosRewardedId: '',
    /** iOS 배너 광고 단위 ID */
    iosBannerId: '',
    /** Android 를 낼 때 */
    androidRewardedId: '',
    androidBannerId: '',
  },
  revenuecat: {
    /** RevenueCat iOS Public API key (appl_…) — 앱에 넣어도 되는 공개 키 */
    iosApiKey: '',
    androidApiKey: '',
  },
  /** RevenueCat Entitlement ID — 지난 문제 전체 해금 */
  entitlementId: 'archive',
  /** App Store Connect 자동 갱신 구독 상품 ID */
  productId: 'daily_brain_archive_monthly',
  /** 구독 화면에 보여 줄 약관·개인정보 처리방침 주소 (앱 심사 필수). 비우면 링크를 숨깁니다. */
  termsUrl: '',
  privacyUrl: '',
} as const;

/** Google 공식 테스트 광고 단위 ID — https://developers.google.com/admob/ios/test-ads */
export const ADMOB_TEST_IDS = {
  iosRewarded: 'ca-app-pub-3940256099942544/1712485313',
  iosBanner: 'ca-app-pub-3940256099942544/2435281174',
  androidRewarded: 'ca-app-pub-3940256099942544/5224354917',
  androidBanner: 'ca-app-pub-3940256099942544/9214589741',
} as const;
