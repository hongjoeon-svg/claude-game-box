# 용산 조립왕 (가제)

손님 견적에 맞춰 PC를 조립해 파는 가게 경영 시뮬레이션. TypeScript + Vite (2단계부터 Phaser 3), 나중에 Capacitor로 iOS 빌드.

## 실행

```bash
npm install
npm test          # 단위 테스트 (Vitest)
npm run dev       # http://localhost:5173 — 1단계 견적 시뮬레이터
npm run dev:host  # 같은 Wi-Fi의 아이폰에서 접속할 때
```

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
| `src/debug/` | 1단계 디버그 페이지 (2단계에서 교체) |

## 밸런스 메모

- 평판 → 티어 해금: 0 / 15 / 40 / 80 / 140
- 적정가 = 시장가 합 + 조립비 3만 원. 도매 마진은 부품당 약 13~25%
- 예산 = 최저 정답 견적가 × 여유 배율 (평판이 오를수록 빠듯해짐)
