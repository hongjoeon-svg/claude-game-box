import type { CapacitorConfig } from '@capacitor/cli';

// iOS 앱 설정. appId(번들 ID)는 출시 전에 본인 소유 도메인 기준으로 바꿔 주세요 (예: com.내도메인.yongsan)
const config: CapacitorConfig = {
  appId: 'com.example.yongsanpcshop',
  appName: '용산 조립왕',
  webDir: 'dist',
  backgroundColor: '#f3ebdd',
  ios: {
    // 노치·홈바 영역은 게임이 직접 처리 (env(safe-area-inset-*))
    contentInset: 'never',
    backgroundColor: '#f3ebdd',
    scrollEnabled: false,
    allowsLinkPreview: false,
  },
  plugins: {
    StatusBar: { overlaysWebView: true },
  },
};

export default config;
