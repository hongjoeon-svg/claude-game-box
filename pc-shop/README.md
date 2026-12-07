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

예: `http://localhost:5173/?rep=10&cust=cheapskate` → 흥정하는 손님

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
| `src/core/session.ts` | 돈·평판·손님 시드 (지금은 메모리, 4단계에서 저장) |
| `src/game/` | Phaser 3 화면. `scenes/ShopScene.ts` 가 흐름을, `views/` 가 각 화면 조각을 담당 |
| `src/game/assets.ts` | 에셋 레이어. 텍스처 키만 쓰므로 `ASSET_URLS`에 이미지 경로만 넣으면 교체됨 |
| `src/debug/` | 계산 로직 디버그 페이지 (`debug.html`) |

## 밸런스 메모

- 평판 → 티어 해금: 0 / 15 / 40 / 80 / 140
- 적정가 = 시장가 합 + 조립비 3만 원. 도매 마진은 부품당 약 13~25%
- 예산 = 최저 정답 견적가 × 여유 배율 (평판이 오를수록 빠듯해짐)
