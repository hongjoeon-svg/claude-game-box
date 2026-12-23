# 용산 조립왕 (가제)

손님 견적에 맞춰 PC를 조립해 파는 가게 경영 시뮬레이션. TypeScript + Vite (2단계부터 Phaser 3), 나중에 Capacitor로 iOS 빌드.

## 실행

```bash
npm install
npm test          # 단위 테스트 (Vitest)
npm run dev       # http://localhost:5173 — 게임
                  # http://localhost:5173/debug.html — 계산 로직 디버그 페이지
npm run dev:host  # 같은 Wi-Fi의 아이폰에서 접속할 때 (표시되는 Network 주소로 접속)
npm run sim       # 밸런스 시뮬레이션 (자동 플레이 봇, 플레이 성향별 30일 진행표)
```

### 확인용 URL 옵션

| 옵션 | 예 | 설명 |
|---|---|---|
| `rep` | `?rep=40` | 시작 평판 (상위 부품·손님 해금) |
| `cust` | `?cust=quote_expert` | 첫 손님 유형 고정 (`customers.json`의 id) |
| `seed` | `?seed=5` | 손님 시드 고정 |
| `safe` | `?safe=1` | PC 브라우저에서 아이폰 노치 영역 흉내 |
| `money` | `?money=5000000` | 시작 현금 |
| `stock` | `?stock=full` | 해금된 부품을 10개씩 들고 시작 (높은 `rep`과 함께) |
| `level` | `?level=3` | 가게 규모 1~4로 시작 |
| `new` | `?new=1` | 테스트용 새 세션 |
| `tut` | `?tut=1` | 테스트 모드에서도 튜토리얼 보기 |
| `fps` | `?fps=1` | 왼쪽 아래에 FPS·오브젝트 수·메모리 표시 (실기기 성능 확인용) |

`rep`~`new` 옵션을 하나라도 쓰면 **테스트 모드**: 타이틀과 튜토리얼을 건너뛰고, 저장은 별도 슬롯(`yongsan.save.dev`)에 해서 실제 저장(`yongsan.save.v1`)을 건드리지 않음.

예: `http://localhost:5173/?rep=10&cust=cheapskate` → 흥정하는 손님
예: `http://localhost:5173/?rep=60&stock=full&cust=rich` → 상위 부품으로 부자 손님
예: `http://localhost:5173/?rep=20&cust=repair_worker` → 수리 손님

### 하루 흐름 (3단계)

아침(입고·오늘의 특가) → 영업(10:00~18:30, 손님 응대할 때마다 시계가 흐름) → 마감 정산 → 도매 주문(내일 아침 입고) → 다음 날 아침

- 선반엔 재고가 있는 부품만 담을 수 있고, 판매하면 재고가 빠짐. 대량 주문은 대수만큼 재고 필요
- 재고가 없으면 카드를 탭해서 **퀵 주문**(도매가 +15%, 20분 소요, 바로 입고)
- 상단 시계를 누르면 일찍 마감 가능. 감당 못 할 손님은 **돌려보내기**(평판 변화 없음)

### 4단계: 수리 · 가게 관리 · 저장

- **수리 손님**(평판 8+, PC방 사장님 45+): 증상만 듣고 고장 부위를 찾는 퍼즐. 🔍 점검(육안 단서, 5분), 슬롯 탭 → 🧪 테스터(10분, 파워/램/그래픽/SSD/쿨러), 🧹 청소(15분, 쿨러/케이스), 선반에서 끌어와 교체(재고 사용). 메인보드·CPU는 테스터가 안 돼서 교체해 보며 확인. 적정 수리비 = 진단비 2만 + (부품가+공임 1만) + 청소 1.5만. 엉뚱한 부품을 갈거나 35분을 넘기면 별점 감점
- **가게 관리**(마감 후 '가게 관리' 탭): 확장 4단계(손님 증가·임대료·꾸미기 칸), 장비 5종(테스트 벤치·진단 키트·퀵 단골·알바생·도매 VIP), 꾸미기 10종(분위기 → 별점 보너스 최대 +0.6)
- **저장**: 행동할 때마다 자동 저장(localStorage). `src/game/storage.ts`의 `KeyValueStore`만 Capacitor Preferences로 바꾸면 iOS에서도 그대로 동작. 타이틀에서 이어하기/새로 시작

### 5단계: 연출 · 사운드 · 튜토리얼 · 밸런스

- **사운드** (`src/game/audio.ts`): 효과음 25종과 배경음악 3곡(타이틀·가게·사무실)을 Web Audio로 즉석 합성 — 음원 파일 없음. 진짜 음원이 생기면 `SOUND_FILES`에 경로만 넣으면 교체됨. iOS는 첫 터치 이후에만 소리가 나고, 아이폰 무음 스위치를 켜면 소리가 꺼짐
- **설정** (⚙️: 타이틀·아침·정산 화면, 영업 중엔 시계 → 설정): 효과음 / 배경음악 / 진동 / 튜토리얼 다시 보기
- **진동**: `haptic()` 한 곳에서 처리. 지금은 `navigator.vibrate`(안드로이드), Capacitor로 감싼 뒤 `@capacitor/haptics`로 바꾸면 아이폰에서도 동작
- **튜토리얼** (`src/game/views/Coach.ts`): 화면 일부를 비추는 코치마크. 처음 보는 화면마다 한 번씩(개업 아침, 손님 메모, 조립, 첫 부팅 실패, 가격, 수리, 정산, 도매, 가게 관리). 본 기록은 세이브에 저장, "튜토리얼 건너뛰기" 가능
- **연출**: 손님 입장 종소리·통통 걸음, 부품 장착 반짝임, 돈·평판이 굴러가는 HUD와 +/− 표시, 별 4.5개 이상 꽃가루, 부팅 성공/실패별 효과음
- **입소문**: 최근 손님 별점 평균. 좋으면 손님이 더 자주 옴(최대 1.25배), 나쁘면 뜸해짐. 아침·정산 화면에 표시

## 구조

| 경로 | 내용 |
|---|---|
| `src/core/` | 순수 게임 로직 (Phaser·DOM 의존 없음) |
| `src/core/compat.ts` | 호환성·전력·발열·크기 검사 → 부팅 실패 연출 종류 |
| `src/core/perf.ts` | 병목 공식 기반 성능, 게임별 예상 옵션 등급 |
| `src/core/solver.ts` | 요청을 만족하는 최저가 견적 탐색 (요청이 항상 풀 수 있음을 보장, 예산 산정 기준) |
| `src/core/request.ts` | 손님 유형 + 평판(난이도) + 시드 → 요청·대사 |
| `src/core/satisfaction.ts` | 성능·가격·취향 → 별점, 구매 여부, 이익, 평판 |
| `src/core/economy.ts` | 조립비, 원가, 평판 변화, 흥정 |
| `src/core/entitlements.ts` | 유료(paid) ↔ 무료+인앱(freemium) 전환 지점 |
| `src/data/*.json` | 부품 / 게임 / 손님 데이터 (모두 가상 브랜드·패러디 이름) |
| `src/core/visit.ts` | 손님 1명 응대 흐름 (조립 → 전원 → 가격 → 흥정 → 결과) |
| `src/core/session.ts` | 돈·평판·재고·하루 사이클 (state는 JSON 객체 → 그대로 저장) |
| `src/core/inventory.ts` | 재고, 퀵 주문가, 개업 기본 재고 |
| `src/core/repair.ts` | 수리 손님 고장 생성, 테스터·전원 판정, 수리 평가 |
| `src/core/shop.ts`, `src/data/shop.json` | 가게 확장·장비·꾸미기 데이터 |
| `src/core/storage.ts` | 저장 직렬화·검증·마이그레이션 (`SaveManager`) |
| `src/core/day.ts` | 영업 시계·시간 소모, 임대료, 오늘의 특가, 평판 해금 계산 |
| `src/game/` | Phaser 3 화면. `scenes/ShopScene.ts` 가 영업 중 흐름을, `scenes/OfficeScene.ts` 가 아침·정산·도매 주문을, `views/` 가 화면 조각을 담당 |
| `src/game/assets.ts` | 에셋 레이어. 텍스처 키만 쓰므로 `ASSET_URLS`에 이미지 경로만 넣으면 교체됨 |
| `src/game/audio.ts`, `settings.ts` | 사운드 엔진·진동, 사용자 설정 |
| `src/game/views/Coach.ts` | 튜토리얼 코치마크 |
| `src/sim/bot.ts` | 밸런스 확인용 자동 플레이 봇 (`npm run sim`, `tests/balance.test.ts`) |
| `src/debug/` | 계산 로직 디버그 페이지 (`debug.html`) |

## 밸런스 메모

- 평판 → 티어 해금: 0 / 15 / 40 / 80 / 140. 판매 별점 5 → +2, 4~4.5 → +1, 3~3.5 → 0, 그 이하 −1
- 적정가 = 시장가 합 + 조립·세팅비 5만 원. 도매 마진은 부품당 약 13~25%
- 적정가보다 비싸게 받으면 가격 만족도가 빠르게 떨어짐(`OVERPRICE_SLOPE`). 적정가 ×1.05 넘는 가격에선 흥정 수락 보너스 없음
- 퀵 주문 할증 15% (단골 계약 7%)
- 가게 확장 300만(평판 20) / 800만(50) / 1500만(100)
- 예산 = 최저 정답 견적가 × 여유 배율 (평판이 오를수록 빠듯해짐)
- 시작 현금 100만 원 + 1티어 부품 2개씩. 임대료 하루 5만 원
- 시간 소모(분): 손님 간격 10~30, 대화 10, 전원 테스트 10(실패 시 +10), 판매 마무리 20, 퀵 주문 20 → 하루 손님 5~7명
- 도매 특가: 날마다 해금된 부품 1개 10~20% 할인 (마감 후 주문에 적용)

### 시뮬레이션 결과 (자동 플레이 봇, 30일, 시드 4개 평균 경향)

| 플레이 성향 | 5티어 해금 | 2칸 매장 | 코너 매장 | 대형 매장 |
|---|---|---|---|---|
| 보통 (적정가에 판매) | 11~12일 | 8~9일 | 14~18일 | 23~29일 |
| 바가지 (적정가 ×1.15) | 20~22일 | 9~10일 | 12~14일 | 16~19일 |
| 싸게 (적정가 ×0.95) | 11~12일 | 12~13일 | 20~26일 | 30일 안에 못 함 |

봇은 정답 견적을 바로 아는 "잘하는 플레이어"라서 실제 사람은 이보다 1.5배쯤 느릴 것으로 예상. 바가지는 돈은 많이 벌지만 평판·해금이 크게 느려지는 선택지.

## 성능 메모 (5단계 측정)

- 화면당 WebGL 드로콜: 아침 3 · 대화 2 · 조립 13 (Phaser가 텍스처를 묶어서 그림) → 실기기 GPU 부담은 매우 낮음
- 손님 30명을 연속으로 받아도 화면 오브젝트·트윈·메모리 증가 없음 (누수 없음)
- 번들: Phaser 포함 약 1.6MB (gzip 383KB). 앱 안에 파일로 들어가므로 다운로드 지연 없음
- 실기기 확인: `npm run dev:host` → 아이폰 Safari에서 `http://<PC IP>:5173/?fps=1` 접속. 조립 화면에서 부품을 끌고, 전원 ON 연출 중에도 55~60fps면 정상

## iOS 앱 빌드 (Capacitor 8)

`ios/` 폴더에 Xcode 프로젝트가 들어 있습니다 (Swift Package Manager 방식이라 CocoaPods 불필요). **Mac + Xcode 16 이상**이 필요해요.

```bash
npm install
npm run ios:sync   # 게임을 앱용으로 빌드(dist) → ios/App/App/public 으로 복사
npm run ios:open   # Xcode 열기
```

Xcode에서 처음 한 번만:

1. 왼쪽에서 **App** 프로젝트 → TARGETS **App** → **Signing & Capabilities**
   - **Team**: 본인 Apple 개발자 계정 선택
   - **Bundle Identifier**: `com.example.yongsanpcshop` 은 임시값. 본인 도메인으로 변경 (예: `com.내이름.yongsan`)
   - 같은 값을 `capacitor.config.ts` 의 `appId` 에도 맞춰 주세요
2. 아이폰을 케이블로 연결 → 위쪽 기기 선택 → ▶ 실행 (처음엔 아이폰 설정 > 일반 > VPN 및 기기 관리에서 개발자 신뢰 필요)
3. 게임 코드를 고친 뒤에는 항상 `npm run ios:sync` 후 다시 ▶

설정해 둔 것:

- 세로 고정 · 아이폰 전용 · 상태바 숨김 · iOS 15 이상 · 한국어 기본
- 저장: 앱에서는 `@capacitor/preferences`(UserDefaults)에 저장 — iOS가 WebView 저장소를 지워도 세이브가 안전 (`src/game/native.ts`)
- 진동: `@capacitor/haptics` 탭틱 엔진 (설정에서 끌 수 있음)
- 홈으로 나가면 즉시 저장하고 소리 멈춤 (`@capacitor/app`)
- 앱 아이콘·스플래시: 임시 그림 (`ios/App/App/Assets.xcassets`). 1024×1024 불투명 PNG 하나만 바꾸면 됨
- 앱 빌드에는 디버그 페이지(debug.html)를 넣지 않음 (`vite build --mode app`)
- 수출 규정 질문 자동 통과 (`ITSAppUsesNonExemptEncryption = NO`)

### App Store 출시

1. [App Store Connect](https://appstoreconnect.apple.com)에서 새 앱 생성 (위 번들 ID 선택, 카테고리: 게임 > 시뮬레이션)
2. **유료 앱**: 가격 및 사용 가능 여부에서 가격 등급 선택 (유료 앱 계약·세금·은행 정보 입력 필요)
3. Xcode: 기기를 **Any iOS Device (arm64)** 로 → Product > **Archive** → Distribute App > App Store Connect > Upload
4. TestFlight로 실기기 테스트 → 스크린샷(6.9"·6.5"), 설명, 개인정보 처리방침 URL(수집 데이터 없음으로 신고) 입력 → 심사 제출
5. 버전 올릴 때: Xcode의 **Version**(MARKETING_VERSION)과 **Build** 번호를 올리고 다시 Archive

나중에 **무료 + 인앱결제**로 바꾸려면 `@capacitor-community/in-app-purchases` 같은 플러그인(또는 RevenueCat)을 붙이고, 해금 여부를 저장 데이터의 플래그로 확인하는 구조로 바꾸면 됩니다.

### 컴파일 확인 (GitHub Actions)

`.github/workflows/pc-shop-ios.yml` 이 push 때마다 macOS에서 테스트 → `ios:sync` → 서명 없이 시뮬레이터용 `xcodebuild` 를 돌려서 Xcode 프로젝트가 깨지지 않았는지 확인합니다.
