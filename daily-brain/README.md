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
├─ ios/                        # Xcode 프로젝트 (Capacitor 9, SPM)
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
│  ├─ monetization/            # ★ 광고(AdMob)·구독(RevenueCat) + config.ts
│  ├─ ui/                      # 화면(home/quiz/result/stats/archive/settings), SVG 아트, 결과 이미지 카드
│  └─ data/questions.json
└─ tests/
```

## 네이티브 연결 지점

`src/platform/capacitor.ts`의 `nativePlugin()`이 앱 안에서만 `registerPlugin()`으로 네이티브 플러그인에 연결합니다. 웹(게임박스 사이트)에서는 항상 `null`이라 웹 대체 동작을 씁니다.

| 파일 | 함수 | 웹 동작 | iOS 앱 동작 |
|---|---|---|---|
| `platform/storage.ts` | `createStore()` | localStorage (막혀 있으면 메모리) | `@capacitor/preferences` |
| `platform/haptics.ts` | `hapticSuccess()` / `hapticError()` / `hapticTap()` | `navigator.vibrate` | `@capacitor/haptics` (정답=가벼운 성공, 오답=짧은 오류 진동) |
| `platform/notifications.ts` | `scheduleDailyReminder('08:30')` / `cancelDailyReminder()` | 없음(설정에 안내 표시) | `@capacitor/local-notifications` 매일 반복 — "오늘의 뇌풀기 도착 ☕ 3분이면 끝나요." |
| `platform/share.ts` | `shareText()` / `shareImage()` | Web Share API → 실패 시 클립보드 복사 + 토스트 | `@capacitor/share` |
| `monetization/ads.ts` | `showRewardedAd()` / `showBanner()` / `hideBanner()` | 3초 대기 화면 / 배너 없음 | **AdMob** (`@capacitor-community/admob`) 보상형 광고·하단 배너 |
| `monetization/purchases.ts` | `purchaseSubscription()` / `restorePurchases()` / `refreshSubscription()` | "iOS 앱에서 할 수 있어요" 안내 (개발자 모드에선 바로 성공) | **RevenueCat** (`@revenuecat/purchases-capacitor`) 자동 갱신 구독 |

> 요청하신 `ads.js`는 프로젝트가 TypeScript라 `src/monetization/ads.ts`로 만들었습니다. 함수 이름(`showRewardedAd`, `showBanner`)은 그대로입니다.

---

## 광고·구독

### 동작

- **보상형 광고**(AdMob): 퀴즈 힌트(오답 2개 지우기)와 지난 문제 하루 열기. 광고가 떠 있는 동안은 퀴즈 타이머가 멈추고, 사용자가 광고를 **닫은 뒤에** 보상이 적용됩니다. 끝까지 안 보면 "광고를 끝까지 봐야…", 광고를 못 불러오면 "잠시 후 다시 시도해 주세요".
- **배너**(AdMob 적응형 배너): 결과 화면 하단에만. 배너 높이만큼 화면 아래 여백(`--banner-h`)을 자동으로 늘려 버튼을 가리지 않습니다. 구독자에게는 보이지 않습니다.
- **앱 시작 시**: Google 동의 화면(유럽 등 필요한 지역만) → iOS 추적 허용(ATT) 요청 → AdMob 초기화. 실패해도 게임은 그대로 돌아갑니다.
- **구독 '뇌풀기 플러스'**(RevenueCat): 지난 문제 전체 열기 + 배너 제거. 잠금 시트에 스토어 가격(예: `월 ₩2,200`), 자동 갱신·해지 안내, 약관·개인정보 링크, **구독 복원** 버튼이 있습니다. 앱을 켤 때마다 스토어에 구독 상태를 물어 만료·환불이 반영되고, 갱신·복원 이벤트도 실시간으로 반영됩니다.
- `tests/monetization.test.ts`가 가짜 AdMob·RevenueCat 플러그인을 꽂아 위 흐름(보상/중간 닫기/로드 실패, 배너 표시·숨김·구독자 제외, 구매 성공/취소/오류, 복원, 키 없음·웹)을 검사합니다.

### 출시 전에 채울 것 — `src/monetization/config.ts` 한 파일

| 항목 | 어디서 | 비워 두면 |
|---|---|---|
| `admob.iosRewardedId`, `admob.iosBannerId` | AdMob → 앱 → 광고 단위 | Google **테스트 광고** (수익 없음) |
| `revenuecat.iosApiKey` (`appl_…`) | RevenueCat → Project → API keys | 구독 버튼이 "준비 중" 안내 |
| `entitlementId` (`archive`), `productId` (`daily_brain_archive_monthly`) | RevenueCat Entitlement / App Store Connect 구독 상품 | — |
| `termsUrl`, `privacyUrl` | 직접 만든 약관·개인정보 처리방침 페이지 | 링크 숨김 (**심사 전 필수**) |

그리고 **`ios/App/App/Info.plist`의 `GADApplicationIdentifier`** 를 본인 AdMob **앱 ID**(`ca-app-pub-…~…`)로 바꿉니다. 지금은 Google 테스트 앱 ID가 들어 있습니다.

> 개발 빌드(`npm run dev`)에서는 config 에 실제 ID 가 있어도 항상 테스트 광고를 씁니다. 본인 실제 광고를 직접 누르면 AdMob 계정이 정지될 수 있어요.

### 계정 준비 순서

1. **App Store Connect**: 앱 등록(번들 ID = `capacitor.config.json`의 `appId`) → *구독* → 구독 그룹 '뇌풀기 플러스' → 자동 갱신 구독 `daily_brain_archive_monthly`(1개월, 가격 선택) → 현지화 이름·설명 입력. *유료 앱 계약*(은행·세금) 완료 필수.
2. **RevenueCat**: 프로젝트 → App Store 앱 추가(App Store Connect API 키 / In-App Purchase 키 연결) → Products에 위 상품 추가 → Entitlement `archive`에 연결 → Offering `default`에 월간 패키지로 추가 → Public API key를 config에.
3. **AdMob**: 앱 추가(iOS) → 광고 단위 *보상형* 1개, *배너* 1개 → ID를 config와 Info.plist에. *개인정보 보호 및 메시지*에서 GDPR 동의 메시지와 IDFA(ATT) 안내 메시지를 만들어 두면 앱 시작 시 자동으로 뜹니다.
4. `Info.plist`의 `SKAdNetworkItems`에는 Google 것(`cstr6suwn9`)만 들어 있습니다. 광고 수익을 높이려면 [Google 문서](https://developers.google.com/admob/ios/quick-start#update_your_infoplist)의 전체 목록으로 바꾸세요.
5. App Store Connect *앱 개인정보*: AdMob 때문에 "광고 데이터·기기 ID·사용 데이터 — 제3자 광고, 추적" 등을 신고해야 합니다(AdMob 개인정보 가이드 참고). 게임 기록 자체는 기기에만 저장됩니다.
6. 테스트: Xcode에서 *StoreKit Configuration* 파일을 만들거나 Sandbox 테스터 계정으로 구독 결제·복원·해지를 확인합니다.

---

## iOS(Capacitor) 설정 가이드

`ios/` 폴더에 Xcode 프로젝트가 **이미 만들어져 있습니다**(Capacitor 9, Swift Package Manager — CocoaPods 불필요). 플러그인 6개(Preferences·Haptics·Local Notifications·Share·AdMob·RevenueCat)가 연결돼 있고, `Info.plist`에 AdMob 앱 ID, ATT 문구(`NSUserTrackingUsageDescription`), SKAdNetwork, 세로 고정이 들어 있습니다. iPhone 전용, iOS 16 이상, 마스코트 앱 아이콘·스플래시 포함.

필요한 것: Mac + 최신 Xcode, **Node 24 이상**(Capacitor 9 CLI 요구), Apple Developer 계정.

**1. 설치**

```bash
npm install
```

**2. 앱 ID 정하기** — `capacitor.config.json`의 `appId`(`com.example.dailybrain`)를 본인 번들 ID로 바꿉니다(예: `com.yourcompany.dailybrain`). Xcode의 Bundle Identifier도 같은 값으로 맞춥니다.

**3. 웹 빌드를 iOS 프로젝트에 복사 (웹 코드가 바뀔 때마다)**

```bash
npm run ios:sync
```

**4. Xcode 열기**

```bash
npm run ios:open
```

**5. Xcode에서**

- *Signing & Capabilities* → Team 선택. **In-App Purchase** capability 추가(구독에 필요). Push Notifications는 필요 없습니다(로컬 알림만 사용).
- 처음 열면 Swift 패키지(Capacitor, Google Mobile Ads, RevenueCat)를 내려받느라 시간이 걸립니다.
- 실기기 또는 시뮬레이터에서 ▶︎ 실행.

**6. 실기기 확인 체크리스트**

- 첫 실행 시 추적 허용(ATT) 팝업 → 이후 힌트 버튼에서 **"Test Ad"** 라벨이 붙은 테스트 보상형 광고가 나오고, 닫으면 오답 2개가 지워지는지.
- 결과 화면 하단 테스트 배너, 배너가 버튼을 가리지 않는지.
- 지난 문제 잠금 시트에 가격이 보이고, Sandbox 계정으로 구독 → 전체 해금 + 배너 사라짐, 앱 삭제 후 재설치 → *구독 복원*.
- 노치/다이내믹 아일랜드·홈 인디케이터 영역, 정답/오답 햅틱, 공유 시트(카카오톡 등), 결과 이미지 공유, 알림 시간 설정.
- 기기 시간대를 바꿔도 문제가 KST 자정에 바뀌는지.

**7. 제출 전**

- config·Info.plist의 테스트 ID를 실제 ID로 교체, 약관·개인정보 링크 입력.
- 심사 노트: 서버·로그인 없음, 구독은 지난 문제 열람과 배너 제거만, 복원 버튼은 지난 문제 잠금 화면에 있음.

## 디자인

- 사무용품 모티프: 모눈 노트 배경, 포스트잇 문제 카드, 결재란·승인 도장, 커피잔 타이머, 넥타이 맨 뇌 마스코트.
- 그림은 전부 이 프로젝트에서 직접 그린 SVG/Canvas(외부 이미지·폰트·저작권 에셋 없음). 효과음도 Web Audio로 합성합니다.
- 라이트/다크 테마, `prefers-reduced-motion` 대응.
