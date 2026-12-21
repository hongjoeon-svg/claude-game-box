# 하루 한 판 직장인 뇌풀기 🧠☕

매일 전 세계 모든 사용자가 **같은 5문제**를 푸는 3분짜리 데일리 퀴즈입니다.
결과는 Wordle처럼 이모지 카드로 단톡방에 공유해요.

```
뇌풀기 #123 🧠 4/5
🟩🟩🟥🟩🟩
⏱ 47초 | 🔥 12일 연속
```

- 웹 기술(HTML/CSS/TypeScript + Vite, DOM 기반)로 만들었고, 그대로 Capacitor로 감싸 iOS 앱으로 낼 수 있습니다.
- 서버 없음. 문제 은행은 `src/data/questions.json`에 내장되고, **한국 시간(KST) 날짜**를 시드로 그날의 5문제를 고릅니다.

---

## 실행

```bash
npm install
```

```bash
npm run dev          # 개발 서버 (http://localhost:5173)
```

```bash
npm run verify       # 문제 은행 검증 (계산 정답·초성·중복·형식)
```

```bash
npm test             # 단위 테스트 (날짜·스케줄·연속 출석·공유 문구 등)
```

```bash
npm run build        # dist/ 에 앱 빌드 (Capacitor webDir)
```

```bash
npm run build:site   # play/ 에 빌드 (게임박스 사이트용)
```

### 개발자 모드

| URL | 동작 |
|---|---|
| `?date=2027-01-01` | 오늘을 해당 날짜(KST)로 간주. 날짜별 문제·연속 출석·자정 카운트다운 테스트용 |
| `?dev` | 날짜는 그대로, 개발자 모드만 켜기 |

개발자 모드에서는
- 화면 상단에 `개발자 모드 · 오늘 = YYYY-MM-DD` 배지가 보이고,
- 저장소가 실제 기록과 분리됩니다(`daily-brain:dev:v1`). 테스트하다 진짜 연속 기록이 꼬이지 않아요.
- 설정 화면 아래에 하루 앞/뒤로 이동하는 링크가 생기고,
- 구독 결제 스텁이 "성공"으로 동작해 지난 문제 잠금 해제 흐름을 확인할 수 있습니다.

---

## 게임 규칙

| 순서 | 카테고리 | 형식 |
|---|---|---|
| 1 | ✍️ 맞춤법 | 2지선다 (국립국어원 규범, 해설에 조항 표기) |
| 2 | 📚 상식 | 4지선다 (시간이 지나도 변하지 않는 사실만) |
| 3 | 🧮 눈치 계산 | 4지선다 (직장 생활 상황 계산) |
| 4 | 🔤 초성 퍼즐 | 4지선다 (초성 타일 + 힌트) |
| 5 | 🌶️ 보너스 난문 | 4지선다 (논리·수수께끼) |

- 문제당 **20초**. 정답이면 `50 + 150 × 남은시간/20초` 점(최대 200점, 하루 최대 1000점).
- 틀리거나 시간 초과면 즉시 정답과 1~2줄 해설을 보여줍니다.
- 하루 1회만 플레이. 중간에 앱을 닫아도 **타이머는 실제 시간 기준으로 계속 흐릅니다**(재접속해서 시간 벌기 불가). 날이 바뀐 뒤 남은 진행은 시간 초과로 마감됩니다.
- 힌트: 4지선다 문제에서 **광고 보고 오답 2개 지우기**, 하루 1회. 광고 시청 시간은 타이머에서 빠집니다.
- 선택지 표시 순서와 힌트로 지워지는 오답도 날짜+문제 시드로 정해져 **모두가 같은 화면**을 봅니다.

### 리텐션 장치

- 홈: 오늘의 결재 서류(카테고리 5칸 결재란), 연속 출석 🔥/최고 기록, 완료 후 `내일 오전 0시에 새 문제` 카운트다운.
- 통계: 플레이한 날, 평균 점수, 최고 점수, 만점 횟수, 카테고리별 정답률 막대, 정답 수 분포.
- 지난 문제(아카이브): 최근 3일은 무료, 그 이전은 구독 또는 광고 1회로 날짜별 잠금 해제. 복습 기록은 연속 출석·통계에 들어가지 않고, 공유 문구에는 `(복습)`이 붙습니다.
- 설정: 알림 시간, 효과음, 진동, 테마(시스템/라이트/다크), 데이터 초기화.

---

## 날짜 시드 & 60일 중복 방지

`src/core/schedule.ts`

1. `kstDateKey()`는 기기 시간대와 무관하게 `epoch ms + 9시간`의 UTC 값을 읽어 KST 날짜를 만듭니다.
2. 기준일 `EPOCH_DATE = 2026-12-01`이 **#1**. 그 이전 날짜는 문제가 없습니다.
3. 카테고리마다 문제 N개를 id 순으로 정렬한 뒤, 시드(`daily-brain-v1:카테고리:사이클번호`)로 섞은 **사이클**을 만들어 하루 1개씩 꺼냅니다.
4. 다음 사이클은 "직전 사이클에서 늦게 나온 문제는 다음 사이클에서 늦게" 나오도록 제약을 걸어 섞습니다(위치 p였던 문제는 새 사이클에서 `p − (N − 60)` 이후에만 배치). 그래서 사이클 경계에서도 **같은 문제는 최소 60일 간격**이 보장됩니다(카테고리당 60문제 이상 필요).
5. 테스트(`tests/schedule.test.ts`)가 5년치 일정을 돌려 최소 간격 ≥ 60일, 사이클마다 모든 문제가 한 번씩 나오는지, JSON 순서와 무관하게 결과가 같은지 확인합니다.

현재 은행 규모로는 카테고리마다 72~101일 주기로 돌아옵니다.

### ⚠️ 문제 추가·수정 규칙

일정은 **카테고리별 문제 id 목록**으로부터 계산됩니다. 따라서

- 문제 **문구/해설 수정**(id 유지)은 일정에 영향이 없습니다.
- 문제 **추가·삭제**는 해당 카테고리의 **앞으로의 일정 전체**를 바꿉니다(이미 지나간 날짜의 문제도 바뀜 → 지난 문제 아카이브 내용이 달라짐).
- 그래서 출시 후에는
  1. 문제를 지우지 말고 고쳐서 쓰고,
  2. 추가는 묶어서 드물게 하되, 추가할 때 `SCHEDULE_SALT`를 바꾸지 말고 **새 시작일부터 새 은행을 쓰는 버전 분기**를 넣는 것을 권장합니다(예: `if (date >= '2027-06-01') use bankV2`).
- id는 카테고리 접두사 + 3자리 번호(`sp-` 맞춤법, `gk-` 상식, `ca-` 계산, `ch-` 초성, `bn-` 보너스)이며 재사용하지 않습니다.
- 문제를 고친 뒤에는 반드시 `npm run verify`와 `npm test`를 돌리세요.

---

## 문제 은행 & 검증

`src/data/questions.json` — 총 **429문제** (맞춤법 101 · 상식 95 · 눈치 계산 72 · 초성 퍼즐 81 · 보너스 난문 80)

```jsonc
{
  "id": "ca-001",
  "cat": "calc",
  "q": "회식비 84,000원을 4명이 똑같이 나누면 1인당 얼마?",
  "choices": ["21,000원", "20,000원", "22,000원", "24,000원"],
  "answer": "21,000원",
  "explain": "84,000 ÷ 4 = 21,000원.",
  "check": "84000/4"          // verify 스크립트가 실제로 계산해 정답과 비교
}
```

- 모든 문제는 이 앱을 위해 새로 썼습니다(기존 퀴즈집·앱에서 가져오지 않음).
- 정답 선택지는 데이터에서 `choices[0]`과 같지만 화면에서는 시드로 섞습니다(정답 위치가 고르게 분포하는지 테스트).
- 상식에는 현직자·가격·순위·뉴스처럼 바뀌는 정보를 넣지 않았습니다.

`scripts/verify-questions.js`가 확인하는 것:

- id 형식·중복, 문제 문장 중복, 카테고리별 선택지 수(맞춤법 2, 나머지 4), 선택지 중복, 정답이 선택지에 있는지, 해설 길이, 맞춤법 문제의 빈칸(`___`).
- **계산 문제(`check` 필드)를 실제로 계산**해 정답과 비교하고, 오답 선택지가 우연히 정답과 같은 값이 아닌지 확인. (`clock()`, `dur()`, `weekday()`, `permutations()` 도우미 제공) 보너스 문제 일부도 `check`로 검증합니다.
- **초성 문제는 정답 단어에서 초성을 추출해** 문제의 초성과 같은지, 오답이 같은 초성이 아닌지(정답이 둘이 되지 않는지), 힌트에 정답이 노출되지 않는지 확인.
- 카테고리당 60문제·전체 300문제 이상.

마지막 실행 결과:

```
합계 429문제 · 계산식 검증 138개 · 초성 검증 81개
✅ 모든 검사 통과
```

---

## 폴더 구조

```
daily-brain/
├─ index.html                  # 세로 고정, safe-area(viewport-fit=cover)
├─ capacitor.config.json       # iOS 래핑 설정 (webDir: dist)
├─ scripts/verify-questions.js # 문제 은행 검증
├─ src/
│  ├─ main.ts / app.ts         # 앱 상태·화면 전환
│  ├─ core/                    # 순수 로직 (UI·플랫폼 의존 없음, 테스트 대상)
│  │  ├─ date.ts               # KST 날짜, 퍼즐 번호, 자정 카운트다운
│  │  ├─ rng.ts / schedule.ts  # 시드 RNG, 날짜→5문제, 60일 간격
│  │  ├─ scoring.ts / share.ts # 점수·등급, 공유 문구
│  │  └─ progress.ts           # 연속 출석, 통계
│  ├─ game/                    # 세션(타이머/힌트), 저장 데이터, 개발자 모드 시계
│  ├─ platform/                # ★ 네이티브 연결 지점 (아래 표)
│  ├─ monetization/            # ★ 광고·구독 연결 지점
│  ├─ ui/                      # 화면(home/quiz/result/stats/archive/settings), SVG 아트, 결과 이미지 카드
│  └─ data/questions.json
└─ tests/
```

## 네이티브 연결 지점

모든 플러그인은 `window.Capacitor.Plugins`에서 **런타임에만** 꺼내 씁니다(`src/platform/capacitor.ts`의 `nativePlugin()`). 그래서 지금은 `@capacitor/*` 패키지 없이도 웹에서 동작하고, iOS에서 플러그인을 설치하면 코드 수정 없이 네이티브로 바뀝니다.

| 파일 | 함수 | 웹 동작 | iOS(Capacitor) 동작 |
|---|---|---|---|
| `platform/storage.ts` | `createStore()` | localStorage (막혀 있으면 메모리) | `@capacitor/preferences` |
| `platform/haptics.ts` | `hapticSuccess()` / `hapticError()` / `hapticTap()` | `navigator.vibrate` | `@capacitor/haptics` (정답=가벼운 성공, 오답=짧은 오류 진동) |
| `platform/notifications.ts` | `scheduleDailyReminder('08:30')` / `cancelDailyReminder()` | 없음(설정에 안내 표시) | `@capacitor/local-notifications` 매일 반복 — "오늘의 뇌풀기 도착 ☕ 3분이면 끝나요." |
| `platform/share.ts` | `shareText()` / `shareImage()` | Web Share API → 실패 시 클립보드 복사 + 토스트 | `@capacitor/share` |
| `monetization/ads.ts` | `showRewardedAd()` / `showBanner()` / `hideBanner()` | 3초짜리 가짜 광고 화면 / 아무것도 안 함 | TODO: AdMob 등 연결 |
| `monetization/purchases.ts` | `purchaseSubscription()` / `restorePurchases()` / `isSubscribed()` | 실패(개발자 모드에선 성공) | TODO: StoreKit/RevenueCat 연결 |

> 요청하신 `ads.js`는 프로젝트가 TypeScript라 `src/monetization/ads.ts`로 만들었습니다. 함수 이름(`showRewardedAd`, `showBanner`)은 그대로입니다.

---

## iOS(Capacitor) 설정 가이드

Mac + Xcode 15 이상, Apple Developer 계정이 필요합니다.

**1. Capacitor와 플러그인 설치**

```bash
npm install @capacitor/core @capacitor/ios @capacitor/preferences @capacitor/haptics @capacitor/local-notifications @capacitor/share
```

```bash
npm install -D @capacitor/cli
```

**2. 앱 ID 정하기** — `capacitor.config.json`의 `appId`(`com.example.dailybrain`)를 본인 번들 ID로 바꿉니다(예: `com.yourcompany.dailybrain`). App Store Connect에 등록할 ID와 같아야 합니다.

**3. iOS 프로젝트 만들기**

```bash
npm run build
```

```bash
npx cap add ios
```

**4. 웹 코드가 바뀔 때마다**

```bash
npm run build && npx cap sync ios
```

```bash
npx cap open ios
```

**5. Xcode에서**

- *Signing & Capabilities* → Team 선택, Bundle Identifier 확인.
- *Push Notifications* capability는 **필요 없습니다**(로컬 알림만 사용). 앱 첫 실행 후 설정에서 알림을 켜면 권한을 요청합니다.
- *General → Deployment Info*: iPhone만, **Portrait만** 체크.
- `Info.plist`: `UIUserInterfaceStyle`은 넣지 마세요(시스템 다크 모드를 따름). 상태바는 `UIViewControllerBasedStatusBarAppearance = NO` + `UIStatusBarStyle = UIStatusBarStyleDefault` 권장. 더 세밀하게 하려면 `@capacitor/status-bar`를 추가해 `applyTheme()`에서 스타일을 바꾸면 됩니다.
- 앱 아이콘: 1024×1024 PNG 하나를 *Assets → AppIcon*에 넣습니다(`public/favicon.svg` 마스코트를 키워 쓰면 됨). 스플래시는 `@capacitor/splash-screen` 또는 LaunchScreen.storyboard 배경색 `#FFF7EA`.

**6. 실기기 확인 체크리스트**

- 노치/다이내믹 아일랜드·홈 인디케이터 영역에 버튼이 가리지 않는지(`env(safe-area-inset-*)` 적용됨).
- 정답/오답 햅틱, 공유 시트(카카오톡 등), 결과 이미지 저장·공유.
- 설정에서 알림 시간 변경 → 다음 날 해당 시각에 알림.
- 기기 시간대를 바꿔도 문제가 KST 자정에 바뀌는지.

**7. 광고·구독 붙일 때**

- 보상형 광고: `@capacitor-community/admob` 설치 후 `ads.ts`의 `showRewardedAd()`에서 보상 이벤트를 받으면 `true` 반환. iOS 14+ ATT 동의 문구(`NSUserTrackingUsageDescription`)와 `SKAdNetworkItems`를 `Info.plist`에 추가.
- 구독: App Store Connect에 자동 갱신 구독 `daily_brain_archive_monthly` 생성 → RevenueCat(`@revenuecat/purchases-capacitor`) 등으로 `purchases.ts`의 세 함수를 구현. **구독 복원 버튼은 심사 필수**라 이미 지난 문제 잠금 화면에 넣어 두었습니다.
- 심사 노트: 서버·로그인 없음, 개인정보 수집 없음(모든 기록은 기기에만 저장) → App Privacy에 "데이터 수집 안 함"(광고 SDK를 붙이면 그에 맞게 수정).

---

## 디자인

- 사무용품 모티프: 모눈 노트 배경, 포스트잇 문제 카드, 결재란·승인 도장, 커피잔 타이머, 넥타이 맨 뇌 마스코트.
- 그림은 전부 이 프로젝트에서 직접 그린 SVG/Canvas(외부 이미지·폰트·저작권 에셋 없음). 효과음도 Web Audio로 합성합니다.
- 라이트/다크 테마, `prefers-reduced-motion` 대응.
