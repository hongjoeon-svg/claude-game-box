# 꾸밈방 — 폰꾸 ASMR 가게

작은 폰케이스 꾸미기 가게 사장이 되어 손님 주문대로 스티커를 붙여 납품하는 2D 모바일 캐주얼 게임.
핵심은 손맛: 스티커를 **떼고(찍~) → 붙이고(톡) → 꾹 눌러 압착(뽁) → 문질러 코팅(샤라락)** 하는 순간의 소리·진동·애니메이션.

Vite + TypeScript + Canvas 2D. 서버 없음, 외부 이미지·사운드 파일 없음(전부 코드로 그리고 Web Audio로 합성).

## 실행

```bash
npm install
npm run dev          # PC 브라우저: http://localhost:5173 (개발자도구에서 390x844 모바일로 보면 편함)
npm run dev:host     # 같은 와이파이의 폰에서 접속 (터미널에 나오는 Network 주소)
npm run build        # dist/ 생성 (Capacitor 의 webDir)
npm run web          # 빌드 결과를 HTML 한 파일로 합쳐 저장소 루트의 kkumimbang.html 로 내보냄
```

- `?debug` : 화면 아래에 FPS / 프레임 작업 시간 / 파티클 품질 표시
- PC 조작: 마우스로 떼기·드래그, 휠 = 크기, Shift+휠 또는 Q/E = 회전, Delete = 선택 스티커 떼기, Ctrl+Z = 되돌리기

## 플레이 루프
1. 가게에 손님 입장 → 말풍선 주문 (예: "분홍 계열로, 하트 3개 이상! 곰돌이 하나는 꼭")
2. 꾸미기: 서랍의 스티커 시트에서 스티커를 잡고 끌면 가장자리부터 말려 올라가며 떨어짐 → 케이스에 놓으면 톡 붙음
   - 들고 있을 때 두 번째 손가락으로 회전·크기 조절
   - 붙인 스티커를 꾹 누르면 눌리면서 기포가 빠지고 뽁! (압착)
   - 붙인 스티커를 끌면 다시 떼어짐, 시트 쪽으로 놓으면 제거
   - 코팅 버튼 → 케이스를 문지르면 홀로그램 코팅이 칠해짐
   - 상단 주문 카드의 조건 칩이 실시간으로 ✓ 로 바뀜
3. 납품 → 조건 충족도 + 보너스로 별 1~5개 → 코인
4. 코인으로 스티커 시트 / 케이스 / 인테리어 해금 (인테리어 소품 하나당 팁 +5%)
5. 완성작은 앨범에 저장, 크게 보기 → 이미지로 저장·공유

## 구조

```
src/
  main.ts                  부팅: 에셋·저장소·네이티브 준비 → 씬 등록
  native.ts                Capacitor 네이티브일 때 햅틱 백엔드 교체
  core/
    app.ts                 캔버스 맞춤(390x844 논리 좌표), 게임 루프, 씬 전환, 포인터 입력, 자동 품질
    math.ts                스프링(바운스), 이징, 시드 난수
    particles.ts           고정 풀 파티클(최대 120개)
  scenes/
    title.ts  shop.ts  store.ts  decorate.ts  result.ts  album.ts
  ui/
    draw.ts                테마 색, 둥근 카드, 텍스트, 별·하트 경로
    button.ts              눌림 스프링 버튼
    customers.ts           손님 캐릭터 6종 + 반응 대사
    interiorArt.ts         벽지·바닥·소품 그림
    hud.ts                 코인 표시 등
  audio/sfx.ts             Web Audio 합성 효과음 (매번 피치 랜덤)
  haptics/haptics.ts       진동 모듈 (navigator.vibrate ↔ Capacitor Haptics 교체 지점)
  save/storage.ts          ★ 저장 로직 전부 (localStorage + iOS Preferences 이중 저장)
  assets/
    manifest.ts            ★ 진짜 이미지·사운드로 교체할 때 경로만 적는 곳
    assets.ts              스티커 스프라이트 캐시(다이컷 테두리·뒷면·그림자·터치 마스크)
    stickerArt.ts          스티커 36종 코드 그림
  data/
    stickers.ts            스티커·시트 정의 (색 계열, 종류 태그)
    cases.ts               케이스 13종
    interior.ts            인테리어 12종
    orders.json            ★ 주문 데이터 (판정 규칙)
  game/
    design.ts              완성작 데이터 구조 + 케이스/스티커/코팅 그리기
    judge.ts               주문 판정·별점·코인 계산, 주문 뽑기
    state.ts               코인·해금·앨범 상태 (저장 연동)
    exportImage.ts         완성작 카드 이미지(1080x1350) 저장·공유
  monetization/
    ads.ts                 보상형/전면 광고 (가짜 구현)
    iap.ts                 한정 스티커 팩 인앱 결제 (가짜 구현)
```

## 주문 추가하기 (`src/data/orders.json`)

```json
{
  "id": "pink_heart_bear",
  "text": "분홍 계열로, 하트 3개 이상! 곰돌이 하나는 꼭 넣어주세요",
  "need": ["basic"],
  "reward": 40,
  "customer": "bunny",
  "rules": [
    { "type": "color", "family": "pink", "min": 0.5 },
    { "type": "tag", "tag": "heart", "min": 3 },
    { "type": "sticker", "id": "bear", "min": 1 }
  ]
}
```

| type | 의미 | 필드 |
|---|---|---|
| `color` | 색 계열 비율 (스티커 면적 가중 + 케이스 색은 스티커 2개 분량) | `family`, `min` |
| `tag` | 종류 태그 개수 (`max: 0` 이면 "빼주세요") | `tag`, `min?`, `max?` |
| `sticker` | 특정 스티커 개수 | `id`, `min?`, `max?` |
| `variety` | 서로 다른 스티커 종류 수 | `tag?`, `min` |
| `coverage` | 케이스 면적 대비 꾸민 비율 (빈 공간 주문은 `max`) | `min?`, `max?` |
| `count` | 전체 스티커 수 | `min?`, `max?` |
| `case` | 케이스 색 계열 | `family` |
| `coated` | 코팅 여부 | |

- `need` 의 시트를 모두 가졌을 때만 등장, `case` 규칙은 그 색 케이스를 가졌을 때만 등장
- 색 계열: `pink yellow mint blue purple brown mono` / 태그: `heart star animal bear cat flower sky fruit space ribbon face plant sweet`
- 별점: 조건 전부 충족 3개 · 하나 빼고 2개 · 그 외 1개, 보너스 +1 "풍성한 꾸밈"(면적 20% 이상 & 겹침 35% 이하), +1 "꼼꼼한 마감"(80% 이상 압착 & 코팅)

## 진짜 에셋으로 바꾸기
`src/assets/manifest.ts` 에 경로만 추가하면 코드 그림·합성음 대신 파일이 쓰인다. 파일은 `public/` 에 넣는다.
- 스티커: 투명 PNG(512x512 권장). 흰 다이컷 테두리·그림자·터치 마스크는 자동 생성
- 효과음: `peel place press coatDone jingle star coin tap whoosh bubble meh unlock shutter lift`

## 성능 메모
- 스티커마다 그림자·테두리를 미리 구운 스프라이트로 그림 (매 프레임 `shadowBlur` 없음)
- 남은 스티커 스프라이트는 시작 후 한 프레임에 하나씩 미리 구움
- 백버퍼 배율 최대 2, 파티클 최대 120개, 프레임 저하 2초 지속 시 파티클 절반
- 스티커 18개 기준 update+render ≈ 1ms (데스크톱 크롬), 케이스당 최대 40개

## iOS 앱 (Capacitor 8)

`ios/` 에 Xcode 프로젝트가 들어 있다. 의존성은 Swift Package Manager 로 받으므로 CocoaPods 는 필요 없다.

### 준비물
- macOS + Xcode 16 이상, Node.js 20 이상
- Apple Developer 계정 (실기기 테스트는 무료 계정도 가능, 앱스토어 출시는 유료 멤버십 필요)

### 빌드 & 실행
```bash
npm install
npm run ios        # 웹 빌드 → ios/ 로 복사(cap sync) → Xcode 열기
```
웹 코드를 고친 뒤에는 `npm run ios:sync` 만 다시 실행하면 된다.

Xcode 에서:
1. 왼쪽에서 App 프로젝트 → App 타깃 → **Signing & Capabilities** → Team 선택
2. **Bundle Identifier** 를 본인 것으로 변경 (`capacitor.config.ts` 의 `appId` 도 같은 값으로)
3. 실기기 연결 → 상단에서 기기 선택 → ▶ 실행
   (처음엔 기기에서 설정 > 일반 > VPN 및 기기 관리 > 개발자 앱 신뢰)

### 이미 해 둔 설정
- 앱 이름 "꾸밈방", 번들 ID `com.example.kkumimbang` (**출시 전 반드시 변경**)
- iPhone 전용, 세로 고정, 웹뷰 바운스 스크롤 끔, 노치·홈 인디케이터는 CSS safe-area 로 처리
- 플러그인: `@capacitor/haptics`(Taptic Engine 진동), `@capacitor/preferences`(저장 이중화),
  `@capacitor/filesystem` + `@capacitor/share`(완성작 이미지 공유 시트 → "이미지 저장"으로 사진 앱 저장)
- Info.plist: 사진 추가 권한 문구(`NSPhotoLibraryAddUsageDescription`), 암호화 수출 규정 면제

### 앱스토어 출시 전 할 일
1. **앱 아이콘**: `ios/App/App/Assets.xcassets/AppIcon.appiconset` 에 1024x1024 PNG (지금은 Capacitor 기본 아이콘)
2. **스플래시**: `Assets.xcassets/Splash.imageset` 교체 (배경색 `#ffe9f1` 권장)
3. **광고**: `src/monetization/ads.ts` 를 AdMob 등 실제 SDK 로 교체
   (예: `@capacitor-community/admob`). 개인 맞춤 광고를 쓰면 App Tracking Transparency 권한 문구(`NSUserTrackingUsageDescription`)와 개인정보 라벨 작성 필요
4. **인앱 결제**: App Store Connect 에 `pack_dessert` (비소모성) 상품 등록 →
   `src/monetization/iap.ts` 를 RevenueCat 또는 `cordova-plugin-purchase` 로 교체. **구매 복원** 버튼(설정 화면)은 심사 필수
5. 버전/빌드 번호: Xcode App 타깃 > General > Version / Build
6. Product > **Archive** → Distribute App → App Store Connect → TestFlight 로 테스트 후 심사 제출
7. 개인정보 처리방침 URL (광고·결제를 붙이면 필수)

### 문제 해결
- 소리가 안 남: iOS 는 첫 터치 이후에만 오디오가 켜진다 (타이틀 화면 터치 시 잠금 해제). 무음 스위치도 확인
- 진동이 안 남: 웹 브라우저(사파리)에선 지원 안 됨. 앱으로 빌드해야 Taptic Engine 동작
- 흰 화면: `npm run ios:sync` 를 안 했거나 빌드 에러. Safari > 개발자 메뉴 > 기기 > 웹 인스펙터로 콘솔 확인
