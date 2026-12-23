import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // ⚠️ 앱스토어에 올리기 전에 본인 소유 도메인 기반 번들 ID 로 바꾸세요 (예: kr.내도메인.kaljeongcha)
  //    바꾼 뒤 Xcode > Signing & Capabilities > Bundle Identifier 도 같은 값인지 확인
  appId: 'com.example.kaljeongcha',
  appName: '칼정차 기관사',
  webDir: 'dist',
  backgroundColor: '#14181f',
  ios: {
    contentInset: 'never', // 노치/다이내믹 아일랜드 영역은 CSS env(safe-area-inset-*) 로 직접 처리
    scrollEnabled: false, // WKWebView 바운스 스크롤 끔
    backgroundColor: '#14181f',
    preferredContentMode: 'mobile',
  },
};

export default config;
