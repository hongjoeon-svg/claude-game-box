# 한강 낚시왕 — iPhone 앱으로 만들기 (Capacitor)

게임 코드는 그대로 두고, Capacitor가 앱 껍데기(Xcode 프로젝트)를 만들어 줍니다.
아래 순서대로 **Mac**에서 하면 돼요. (Xcode는 Mac에서만 돌아가요)

## 0. 준비물

| 준비물 | 설명 |
|---|---|
| Mac + Xcode | App Store에서 Xcode 설치 → 한 번 실행해서 추가 구성요소 설치 |
| Node.js 24 이상 | https://nodejs.org 에서 LTS 설치 (Capacitor 9가 Node 24 이상을 요구) |
| Apple ID | 내 폰에 설치만 할 땐 무료 Apple ID로 충분 |
| Apple Developer Program | App Store에 올릴 때 필요 (연 129,000원) |

## 1. 처음 한 번: iOS 프로젝트 만들기

터미널을 열고 `hangang-fishing` 폴더에서:

```bash
npm install
```

```bash
npm run build
```

```bash
npx cap add ios
```

```bash
npm run ios:portrait
```

- `npm run build`: 게임 파일(index.html, css, js)을 `www/` 폴더로 복사해요.
- `npx cap add ios`: `ios/` 폴더에 Xcode 프로젝트가 생겨요.
- `npm run ios:portrait`: 앱을 **세로 고정**으로 바꿔요 (Info.plist 수정).

## 2. 앱 아이콘 넣기

`assets/icon-only.png` (1024×1024, 직접 그린 `assets/icon.svg`에서 만든 그림)가 들어 있어요.

```bash
npx @capacitor/assets generate --ios
```

아이콘을 바꾸려면 `assets/icon.svg`를 고친 뒤 1024px PNG로 다시 저장하세요.

## 3. 내 iPhone에서 실행

```bash
npm run ios
```

1. Xcode가 열리면 왼쪽에서 **App** 프로젝트 → **Signing & Capabilities** 탭으로 가요.
2. **Team**에 내 Apple ID를 고르세요. 처음이면 Xcode → Settings → Accounts에서 추가해요.
3. **Bundle Identifier**가 겹친다는 오류가 나면 `com.내이름.hangangfishing`처럼 바꾸세요.
   - `capacitor.config.json`의 `appId`도 같은 값으로 맞춰 주세요.
4. iPhone을 케이블로 연결하고, 위쪽 기기 목록에서 내 폰을 고른 뒤 ▶ 를 눌러요.
5. 폰에서 "신뢰할 수 없는 개발자"가 뜨면 **설정 → 일반 → VPN 및 기기 관리**에서 신뢰를 눌러요.

## 4. 게임 코드를 고친 뒤

```bash
npm run sync
```

이 명령이 `www/`를 다시 만들고 iOS 프로젝트로 복사해요. 그다음 Xcode에서 ▶ 를 다시 누르면 돼요.

## 5. 이미 연결되어 있는 것

| 기능 | 어떻게 동작하나 |
|---|---|
| 세로 고정 | `npm run ios:portrait`. 웹에서는 가로로 돌리면 "세로로 돌려주세요"가 떠요 |
| 노치·홈 바(safe area) | `viewport-fit=cover`와 `env(safe-area-inset-*)`로 버튼이 가려지지 않아요 |
| 진동(햅틱) | `@capacitor/haptics`가 설치되면 `js/platform.js`가 자동으로 써요. 웹에서는 `navigator.vibrate` |
| 상태 바 | `@capacitor/status-bar`. 게임 화면 위에 투명하게 겹쳐요 |
| 저장 | localStorage. 앱을 지우면 저장도 지워져요 |
| 효과음 | Web Audio. 첫 터치 때 켜져요. **무음 스위치가 켜져 있으면 소리가 안 날 수 있어요** |

## 6. 진짜 광고·결제 붙이기 (출시 직전)

지금은 둘 다 **가짜**예요.
- 광고: "테스트 광고" 화면이 떠요.
- 결제: "테스트 결제" 창이 떠요.

게임 쪽 연결은 끝나 있어서 SDK만 끼우면 돼요.

### 광고 (예: AdMob)

1. https://admob.google.com 에서 앱과 광고 단위를 만들어요. 보상형 1개, 전면 1개.
2. 플러그인을 설치해요.

   ```bash
   npm i @capacitor-community/admob
   ```

3. `js/ads.js` 맨 위 설명대로 연결해요.
   - `HG.ads.native = { rewarded(placement), interstitial(placement) }`를 만들어요.
   - `rewarded`는 끝까지 봤으면 `true`를 돌려주면 돼요.
4. 광고 SDK를 쓰면 **앱 추적 투명성(ATT)** 권한 문구와 App Store의 개인정보 항목을 채워야 해요.

광고가 쓰이는 곳:

| 자리 | 위치 | 보상 |
|---|---|---|
| `doubleSell` | 항구 판매 탭 "📺 2배로 팔기" | 판매가 × `CONFIG.ads.sellMul` |
| `reviveEscaped` | 아이스박스가 넘쳤을 때 | 도망간 물고기를 되살려서 항구로 |
| `reviveLost` | 줄이 끊기거나 바늘이 빠진 직후 몇 초 | 놓친 물고기를 바로 획득 |
| `leaveHarbor` | 항구에서 나갈 때 (전면 광고) | `interstitialEvery`번에 한 번 |

### 결제 (예: RevenueCat 또는 cordova-plugin-purchase)

1. App Store Connect에서 **비소모성** 인앱 상품 2개를 만들어요.
   - 상품 ID는 `config.js`의 `iap.*.productId`와 똑같이 맞춰요.
   - `com.hangangfishing.removeads`: 광고 제거
   - `com.hangangfishing.starterpack`: 스타터팩
2. 결제 플러그인을 설치하고 `js/iap.js` 맨 위 설명대로 연결해요.
   - `HG.iap.native = { purchase(productId), restore() }`를 만들어요.
3. 상품 지급(`_grant`)과 **구매 복원** 버튼은 이미 있어요. 애플 심사에 꼭 필요해요.

## 7. App Store에 올리기 (요약)

1. Apple Developer Program에 가입해요.
2. App Store Connect에서 새 앱을 만들어요. 번들 ID는 `appId`와 같아야 해요.
3. Xcode에서 기기를 **Any iOS Device**로 고르고 **Product → Archive** → **Distribute App**을 눌러요.
4. TestFlight로 내 폰에서 먼저 테스트해요.
5. 스크린샷을 준비해요. 6.7인치·6.5인치 iPhone이 필요해요.
6. 설명·개인정보 처리방침 URL·연령 등급을 채우고 심사를 제출해요.

## 문제 해결

| 증상 | 해결 |
|---|---|
| `The Capacitor CLI requires NodeJS >=24` | Node.js 24 이상을 설치하세요 |
| 화면이 하얗게 나옴 | `npm run sync`를 했는지 확인하세요 (`www/`가 비면 하얀 화면) |
| 진동이 안 옴 | 실제 기기에서만 돼요. 시뮬레이터에서는 진동이 없어요 |
| 소리가 안 남 | 폰 옆 무음 스위치를 확인하고, 화면을 한 번 터치하세요 |
