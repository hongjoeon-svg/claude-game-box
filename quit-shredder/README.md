# 퇴사각 파쇄기 (가제)

직장 스트레스를 상징하는 물건을 파쇄기에 넣어 갈아버리고, 그 코인으로 파쇄기를 키우는 방치형(인크리멘털) 게임.
A4 보고서 한 장으로 시작해서 결국 본사 빌딩까지 갈아버리는 게 목표입니다.

- HTML5 Canvas + 바닐라 JavaScript (빌드 도구 없음)
- 세로 화면 고정, safe-area 대응
- 그래픽은 전부 Canvas 도형·직접 만든 SVG, 효과음은 전부 Web Audio 합성 (외부 에셋 없음)
- Capacitor로 iOS 앱 패키징 (`www/` 폴더가 그대로 웹 자산)

## 실행

`www/index.html`을 브라우저로 바로 열면 됩니다. (서버 불필요)

폰에서 테스트하려면 같은 와이파이에서 간단한 서버를 띄우세요.

```bash
cd quit-shredder/www
python3 -m http.server 8080
```

## 진행 단계

- [x] 1단계: 물건 투입 → 파쇄 → 코인, 티어 1 물건 4종
- [x] 2단계: 업그레이드 상점(1개/10개/최대 구매), 한국식 숫자 단위, 저장/불러오기, 설정(소리·진동·초기화)
- [x] 3단계: 자동 투입기(컨베이어 벨트), 오프라인 수익(최대 2시간 → 퇴근 보너스로 8시간), 복귀 팝업, 밸런스 시뮬레이터
- [x] 4단계: 티어 2~5 물건 11종(입구 크기로 해금), 콤보(파쇄기 탭으로도 유지), 본사 빌딩 보스
- [x] 5단계: 퇴사(환생) → 자유 포인트, 영구 업그레이드 6종, 회사 테마 5종(중소기업·스타트업·대기업·공기업·외국계), 엔딩
- [x] 6단계: 모터 부하음·충격파·코인 날림 연출, 튜토리얼, 보상형 광고/인앱 결제 자리, Capacitor iOS 설정

## 조작

- 선반(결재 대기함)의 물건을 **탭** → 파쇄기로 쏙
- 물건을 **끌어서** 파쇄기 위에 놓거나 파쇄기 쪽으로 **휙 던지기**
- 파쇄 중에 **파쇄기를 탭** → 꾹 밀어넣기 (조금 더 빨리 갈림, 콤보 유지)

## 밸런스 조정

수치는 전부 `www/js/config.js`에 있습니다. 고친 뒤 시뮬레이터로 처음 30분 흐름을 확인하세요.

```bash
node tools/simulate.js          # 처음 30분, 1분 간격
node tools/simulate.js 120 5    # 처음 2시간, 5분 간격
node tools/simulate.js 30 1 --write   # tools/simulation.md 로 저장
```

## 광고 · 결제 (지금은 자리만)

| 기능 | 위치 | 지금 동작 | 실제로 바꾸려면 |
| --- | --- | --- | --- |
| 보상형 광고 | `www/js/ads.js` `Ads.showRewardedAd(placement, callback)` | 3초짜리 가짜 광고 화면 → `callback(true)` | 파일 위 주석대로 AdMob(`@capacitor-community/admob`) 호출로 교체 |
| 복귀 보상 ×2 | 복귀 팝업 "광고 보고 ×2" | 광고 보면 오프라인 수익 2배 | 수치: `CONFIG.ads.offlineMult` |
| 파쇄 속도 ×2 (3분) | 오른쪽 아래 노란 번개 버튼 | 튜토리얼 끝난 뒤 나타남, 끝나고 1분 충전 | 수치: `CONFIG.ads.boost*` |
| 광고 제거 패키지 | 상점 맨 아래 "특별 상품" | 광고 없이 바로 보상 + 모든 코인 영구 ×2 | `www/js/iap.js` 주석대로 RevenueCat 등으로 교체 |
| 자동 투입기 +1 | 상점 맨 아래 "특별 상품" | 투입기 한 줄 추가(속도 +100%), 최대 3개 | 상품 ID·가격: `CONFIG.iap` |

- 결제 내역(`iap`)은 퇴사·진행 초기화를 해도 유지됩니다.
- 설정의 "구매 복원" 버튼은 애플 심사 필수 항목이라 미리 넣어뒀습니다. 실제 결제 붙일 때 `IAP.restore`를 바꾸면 됩니다.

## iOS 앱 만들기 (Capacitor)

준비물: Mac, Xcode 16 이상, **Node.js 24 이상** (Capacitor 9 CLI 요구사항), Apple 개발자 계정(실기기·배포용)

```bash
cd quit-shredder
npm install
```

```bash
npx cap add ios
```

```bash
node tools/ios-portrait.js
```

```bash
npm run ios:assets
```

```bash
npx cap open ios
```

1. `npm install` — Capacitor 9 + 플러그인 3개(App: 백그라운드 저장, Haptics: 진동, StatusBar: 상태바 색)
2. `npx cap add ios` — `ios/` 폴더에 Xcode 프로젝트 생성 (Swift Package Manager 사용, CocoaPods 불필요)
3. `node tools/ios-portrait.js` — Info.plist 를 **세로 고정**으로 패치 (아이패드 포함 + `UIRequiresFullScreen`)
4. `npm run ios:assets` — `resources/icon.png`(1024×1024)·`splash.png`로 앱 아이콘/스플래시 생성
5. Xcode가 열리면: App 타깃 → Signing & Capabilities 에서 Team 선택, **Bundle Identifier**를 내 것으로 변경
   (`capacitor.config.json` 의 `appId`도 같은 값으로 바꿔두세요) → 실기기 선택 후 ▶ 실행

게임 코드를 고친 뒤에는 `npx cap sync ios`만 다시 실행하면 `www/`가 앱으로 복사됩니다.

알아둘 점
- 아이폰 무음 스위치가 켜져 있으면 Web Audio 효과음도 안 들립니다 (iOS 기본 동작).
- 진동은 앱에서는 Capacitor Haptics(탭틱 엔진), 웹에서는 `navigator.vibrate`(안드로이드만)로 동작합니다.
- 저장은 WKWebView의 localStorage 를 씁니다. 앱을 지우면 진행도 사라집니다 (서버 없음).

## 파일 구조

| 파일 | 내용 |
| --- | --- |
| `www/js/config.js` | **밸런스 수치 전부** (가격, 성장 배율, 물건 HP·보상, 퇴사 보상, 테마, 광고/결제 수치) |
| `www/js/game.js` | 화면 배치, 물건 등장·투입·파쇄, 입력, 그리기 |
| `www/js/items.js` | 물건 그림 (Canvas 도형) |
| `www/js/fx.js` | 재질별 파티클, 파쇄통 더미, 충격파, 날아가는 코인, 숫자 팝업, 화면 흔들림 |
| `www/js/audio.js` | 효과음 합성 (모터 부하음 + 재질별 갈림음 + UI 소리) |
| `www/js/haptics.js` | 진동 (Capacitor Haptics / navigator.vibrate) |
| `www/js/format.js` | 한국식 숫자 표기 (만/억/조/경…) |
| `www/js/economy.js` | 가격·파쇄량·배수 공식 (게임과 시뮬레이터가 같이 씀) |
| `www/js/state.js` | 진행 상태, 저장/불러오기 (localStorage), 퇴사 처리 |
| `www/js/theme.js` | 회사 테마 (회차별 색·물건 이름) |
| `www/js/ads.js` | 보상형 광고 자리 (가짜 광고) |
| `www/js/iap.js` | 인앱 결제 자리 (가짜 결제) |
| `www/js/tutorial.js` | 손가락 + 말풍선 튜토리얼 |
| `www/js/ui.js` | 상단 코인, 하단 버튼, 업그레이드·퇴사 시트, 설정, 팝업, 부스트 버튼 |
| `www/js/main.js` | 시작, 메인 루프, 자동저장(10초)·백그라운드 저장, 오프라인 수익 |
| `tools/simulate.js` | 밸런스 시뮬레이터 (config.js를 그대로 읽음) |
| `tools/ios-portrait.js` | iOS 세로 고정 패치 |
| `resources/` | 앱 아이콘·스플래시 원본 (직접 만든 SVG → PNG) |
| `capacitor.config.json` | Capacitor 설정 (`webDir: www`) |
