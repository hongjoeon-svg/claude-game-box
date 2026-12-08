# 용산 조립왕 (가제)

손님 견적에 맞춰 PC를 조립해 파는 가게 경영 시뮬레이션. TypeScript + Vite (2단계부터 Phaser 3), 나중에 Capacitor로 iOS 빌드.

## 실행

```bash
npm install
npm test          # 단위 테스트 (Vitest)
npm run dev       # http://localhost:5173 — 게임
                  # http://localhost:5173/debug.html — 계산 로직 디버그 페이지
npm run dev:host  # 같은 Wi-Fi의 아이폰에서 접속할 때 (표시되는 Network 주소로 접속)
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

위 옵션을 하나라도 쓰면 **테스트 모드**: 타이틀을 건너뛰고, 저장은 별도 슬롯(`yongsan.save.dev`)에 해서 실제 저장(`yongsan.save.v1`)을 건드리지 않음.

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
| `src/debug/` | 계산 로직 디버그 페이지 (`debug.html`) |

## 밸런스 메모

- 평판 → 티어 해금: 0 / 15 / 40 / 80 / 140
- 적정가 = 시장가 합 + 조립비 3만 원. 도매 마진은 부품당 약 13~25%
- 예산 = 최저 정답 견적가 × 여유 배율 (평판이 오를수록 빠듯해짐)
- 시작 현금 100만 원 + 1티어 부품 2개씩. 임대료 하루 5만 원
- 시간 소모(분): 손님 간격 10~30, 대화 10, 전원 테스트 10(실패 시 +10), 판매 마무리 20, 퀵 주문 20 → 하루 손님 5~7명
- 도매 특가: 날마다 해금된 부품 1개 10~20% 할인 (마감 후 주문에 적용)
