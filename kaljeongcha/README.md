# 🚇 칼정차 기관사

버튼 하나로 전동차를 정차선에 딱 맞춰 세우는 타이밍 게임.
출퇴근길 1~3분 플레이, 결과는 이모지 카드로 공유.

- HTML5 Canvas + TypeScript + Vite (외부 그래픽/사운드 에셋 없음: 전부 코드로 그림, 효과음은 Web Audio 합성)
- Capacitor 8로 iOS 앱 래핑 (`ios/` 프로젝트 포함)
- 서버 없음. 저장은 웹에서 localStorage, 앱에서 Capacitor Preferences

---

## 1. 실행

```bash
cd kaljeongcha
npm install
npm run dev
```

터미널에 뜨는 `Network:` 주소(예: `http://192.168.0.12:5173`)를 같은 Wi-Fi의 아이폰 Safari로 열면 실기기에서 바로 해볼 수 있습니다.

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 개발 서버 (핫 리로드, 외부 접속 허용) |
| `npm run build` | 타입체크 + `dist/` 빌드 |
| `npm run preview` | 빌드 결과 미리보기 |
| `npm test` | 물리·판정·저장·공유문구 테스트 (Vitest) |
| `npm run build:site` | 게임박스용 `play/` 빌드 |
| `npm run ios` | 빌드 → iOS 동기화 → Xcode 열기 (Mac 전용) |

### 개발용 URL 옵션

- `?debug`: 오른쪽 위에 **튜닝 패널**. 슬라이더로 감속률·램프·곡선·여유 시간을 실시간으로 바꾸고, "값 복사"로 `config.ts`에 붙여 넣을 값을 얻을 수 있습니다.
- `?line=loop` / `river` / `airport`: 타이틀 없이 해당 노선 바로 시작 (개발 서버에서는 잠금도 무시).
- 브라우저 콘솔: `__kal.play('airport')`, `__kal.session`, `CONFIG`.

### 조작

화면 아무 곳이나 **누르고 있으면 브레이크**, 떼면 관성 주행. 오래 누를수록 브레이크가 점점 세지므로(램프) 짧게 톡톡 치면 미세 조정이 됩니다. PC에서는 Space / ↓ / B 키도 됩니다.

---

## 2. 튜닝: `src/config.ts` 한 곳

스펙의 `config.js`는 TypeScript 프로젝트에 맞춰 **`src/config.ts`** 로 만들었습니다. 숫자만 바꾸면 되고, 개발 서버가 즉시 반영합니다.

### 물리 (`physics`, `approach`)

| 키 | 기본 | 의미 |
|---|---|---|
| `maxBrakeDecel` | 3.6 | 브레이크 최대 감속 (m/s²). 크면 쉽게 선다 |
| `brakeRampUp` | 2.0 | 누르는 동안 브레이크가 0→1 차오르는 속도 (/s). 작을수록 짧은 탭이 약해짐 |
| `brakeRampDown` | 3.5 | 떼었을 때 브레이크가 빠지는 속도 (/s) |
| `brakeCurve` | 1.5 | 브레이크 곡선 지수. 1보다 크면 초반이 부드러워 미세 조정이 쉬움 |
| `coastDecel` | 0 | 뗐을 때 자연 감속 (0 = 순수 관성) |
| `lowSpeedDragBelow` / `lowSpeedDrag` | 1.0 / 0.3 | 이 속도(m/s) 이하에서 붙는 약한 저항: 영원히 기어가지 않게 |
| `fixedStep` | 1/120 | 물리 고정 스텝 (프레임레이트와 무관하게 같은 결과) |
| `nominalBrakeRatio` | 0.75 | 출발 거리 계산 기준 브레이크 세기 |
| `leadTime` | 1.6 | 출발 지점에 더해 주는 "생각할 시간" (초) |

### 노선 속도 (`lines`)

| 노선 | 첫 역 → 마지막 역 진입 속도 | 해금 별 |
|---|---|---|
| 순환선 `loop` | 40 → 62 km/h | 0 |
| 강변선 `river` | 50 → 78 km/h | 2 |
| 공항급행 `airport` | 65 → 100 km/h | 5 |

### 변수 (`modifiers`)

| 키 | 기본 | 의미 |
|---|---|---|
| `rainBrakeMult` | 0.78 | 비: 브레이크 효율 배수 |
| `crowdMassMult` | 1.28 | 출근 러시: 무게 배수 (감속이 그만큼 약해짐) |
| `shortTolScale` | 0.6 | 짧은 승강장: 판정 범위 배수 (좁아짐) |
| `stumbleMinM` / `stumbleMaxM` | 18 / 55 | 급정거 승객 이벤트가 터지는 남은 거리 범위 |
| `stumbleShakePx` / `stumbleShakeSec` | 9 / 1.3 | 화면 흔들림 세기·시간 |

### 판정·점수 (`judge`, `run`)

| 키 | 기본 | 의미 |
|---|---|---|
| `kalCm` / `goodCm` / `mehCm` | 10 / 50 / 150 | 칼정차 / 좋음 / 아쉬움 경계 (cm). 넘거나 못 미치면 실패 |
| `points.*` | 1000…100 | 등급별 점수 범위 (오차가 작을수록 상한에 가까움) |
| `comboStep` / `comboMax` | 0.25 / 3 | 칼정차 연속 시 배수 +0.25, 최대 ×3 |
| `overrunEmergencyM` | 8 | 정차선을 이만큼 넘으면 ATC 비상제동 (실패) |
| `maxFails` | 3 | 한 노선에서 실패 3번이면 운행 종료 |
| `threeStarAvgCm` / `twoStarAvgCm` | 20 / 50 | 평균 오차 별 기준 (완주 시 최소 1별) |

그 밖에 `camera`(줌/구도), `timing`(결과 표시 0.8초 등), `ads`, `iap`, `share`도 같은 파일에 있습니다.

---

## 3. 폴더 구조

```
src/
  config.ts            ← 튜닝 값 전부
  main.ts / app.ts     부팅, 화면 전환, 게임 루프
  input.ts             원버튼 입력 (터치/마우스/키보드)
  core/                순수 로직 (DOM 없음, 테스트 대상)
    train.ts           브레이크 물리, 출발 거리 계산
    judge.ts           cm 판정, 점수, 콤보
    run.ts             노선 1회 진행, 별 계산
    save.ts            저장 데이터 구조, 기록 갱신, 해금
  data/                노선·역 이름(전부 가상), 승객 대사, 스킨 해금 조건
  game/                역 1개 플레이(StationPlay), 노선 세션, 승객
  render/              캔버스 그리기: 배경·열차·승강장, HUD, 카메라, 이펙트
  ui/                  DOM 메뉴 화면, 디버그 패널
  share/card.ts        공유 카드 PNG(1080×1350) + 공유 문구
  audio/sfx.ts         Web Audio 효과음 합성
  platform/            ★ 네이티브 교체 지점
    storage.ts         저장 (웹 localStorage ↔ 앱 Preferences)
    haptics.ts         진동 (웹 vibrate ↔ 앱 Haptics)
    share.ts           공유 (Web Share/다운로드 ↔ 앱 Share 시트)
    ads.ts             광고 자리 (현재 빈 함수 + 가짜 광고 화면)
    iap.ts             인앱결제 자리 (현재 개발용 즉시 지급)
    native.ts          Capacitor 감지·초기화
ios/                   Capacitor iOS 프로젝트 (Xcode)
tests/                 Vitest
```

---

## 4. 네이티브 교체 지점

| 기능 | 파일 | 현재 | 앱 출시 전 할 일 |
|---|---|---|---|
| 저장 | `platform/storage.ts` | 앱이면 Preferences, 웹이면 localStorage | 완료 |
| 햅틱 | `platform/haptics.ts`, `native.ts` | 앱이면 Taptic(Impact/Notification), 웹이면 vibrate | 완료 |
| 공유 | `platform/share.ts` | 앱이면 PNG를 캐시에 쓰고 iOS 공유 시트 | 완료 |
| 광고 | `platform/ads.ts` | `showRewardedAd()` / `showInterstitial()`: 콘솔 로그 + 1.2초 가짜 광고 | AdMob 플러그인(예: `@capacitor-community/admob`) 연결 |
| 결제 | `platform/iap.ts` | `purchase()`가 `CONFIG.iap.devGrant`면 즉시 성공 | StoreKit 플러그인/RevenueCat 연결, `devGrant: false` |

광고 노출 지점: 실패 시 "광고 보고 이 역 다시 하기"(역당 1회), 노선 3개 완료마다 전면 광고(`ads.interstitialEveryLines`).
상점: 기본·칼정차/별 해금 스킨 + 유료 스킨 2종(`kaljeongcha.skin.cream`, `kaljeongcha.skin.black`).

---

## 5. iOS 앱 만들기 (Capacitor)

`ios/` 폴더는 이미 만들어져 있고, 세로 고정·iPhone 전용으로 설정해 두었습니다. **Mac + Xcode 16 이상**이 필요합니다.

### 5-1. 처음 한 번

1. Xcode 설치 후 한 번 실행해서 추가 구성요소 설치. Xcode → Settings → Accounts에서 Apple ID 로그인.
2. 이 폴더에서:

   ```bash
   npm install
   ```

   ```bash
   npm run ios
   ```

   (`npm run build` → `npx cap sync ios` → Xcode 열기. 플러그인은 Swift Package Manager로 들어가므로 CocoaPods가 필요 없습니다.)
3. **번들 ID 바꾸기**: `capacitor.config.ts`의 `appId`(`com.example.kaljeongcha`)를 본인 것으로 바꾸고(예: `com.내도메인.kaljeongcha`), Xcode에서 App 타깃 → Signing & Capabilities → Bundle Identifier도 같게 맞춥니다.
4. 같은 화면에서 **Team** 선택 (무료 Apple ID도 내 폰 테스트는 가능, 출시는 Apple Developer Program 가입 필요).
5. 아이폰을 USB로 연결 → 상단에서 기기 선택 → ▶ 실행. 처음엔 아이폰 설정 → 일반 → VPN 및 기기 관리에서 개발자 신뢰, 그리고 개발자 모드 켜기.

### 5-2. 코드를 고친 뒤

```bash
npm run ios:sync
```

웹 코드를 빌드해서 `ios/App/App/public`에 복사합니다. 그다음 Xcode에서 ▶.

### 5-3. 이미 해 둔 설정

| 항목 | 위치 | 내용 |
|---|---|---|
| 세로 고정 | `ios/App/App/Info.plist` | `UISupportedInterfaceOrientations` = Portrait만 |
| iPhone 전용 | Xcode 프로젝트 | `TARGETED_DEVICE_FAMILY = 1` (iPad에선 호환 모드로 실행) |
| 노치/다이내믹 아일랜드 | `index.html`, `style.css` | `viewport-fit=cover` + `env(safe-area-inset-*)`, 캔버스 HUD도 안전영역 반영 |
| 웹뷰 스크롤/바운스 끔 | `capacitor.config.ts` | `scrollEnabled: false`, `contentInset: 'never'` |
| 배경색 | `capacitor.config.ts` | `#14181f` (로딩 중 흰 화면 깜빡임 방지) |
| 앱 이름 | Info.plist `CFBundleDisplayName` | 칼정차 기관사 |

### 5-4. 앱 아이콘 / 스플래시

1024×1024 PNG 아이콘을 하나 만든 뒤:

```bash
npm install -D @capacitor/assets
```

`assets/icon.png`(1024×1024), `assets/splash.png`(2732×2732, 가운데에 로고)를 두고:

```bash
npx capacitor-assets generate --ios
```

### 5-5. App Store 제출 전 체크리스트

- [ ] `capacitor.config.ts` `appId`와 Xcode Bundle Identifier를 본인 것으로
- [ ] `src/config.ts` → `iap.devGrant: false` (안 바꾸면 유료 스킨이 무료로 지급됨)
- [ ] `platform/iap.ts`에 실제 StoreKit 연결 + App Store Connect에 상품 ID 2개 등록. 설정의 "구매 복원" 버튼이 `restorePurchases()`를 부르므로 실제 복원 연결 (심사 필수 항목)
- [ ] `platform/ads.ts`에 AdMob 연결 시 Info.plist에 `GADApplicationIdentifier`, `SKAdNetworkItems`, ATT 문구(`NSUserTrackingUsageDescription`) 추가. 광고 없이 낼 거면 `ads.enabled: false`
- [ ] 공유 카드 사진 저장을 넣는다면 `NSPhotoLibraryAddUsageDescription` (현재는 공유 시트만 쓰므로 불필요)
- [ ] 버전/빌드 번호: Xcode → General → Version / Build
- [ ] 개인정보 처리방침 URL (광고 SDK를 넣으면 사실상 필수), App Privacy 설문
- [ ] 스크린샷: 6.9"(1320×2868), 6.5"(1242×2688)
- [ ] Product → Archive → Distribute App → App Store Connect 업로드 → TestFlight로 먼저 확인
- [ ] `src/config.ts` → `share.url`에 앱스토어 링크 넣기 (공유 문구 끝에 붙음)

---

## 6. 저작권 메모

- 노선명(순환선·강변선·공항급행)과 역 이름은 모두 가상이며 실제 노선 번호·색 조합·로고를 쓰지 않았습니다.
- 그래픽은 전부 Canvas 코드로 그리고, 효과음은 Web Audio로 합성합니다. 외부 이미지·폰트·음원 파일이 없습니다 (폰트는 기기 시스템 폰트 사용).
