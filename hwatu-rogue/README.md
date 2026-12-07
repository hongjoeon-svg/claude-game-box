# 화투 로그 (가제)

고스톱 족보를 빌드하는 화투 로그라이트. TypeScript + Phaser 3 + Vite, 세로 390×844 기준, 나중에 Capacitor로 iOS 빌드.

## 실행

```bash
cd hwatu-rogue
npm install
npm test        # 단위 테스트 (Vitest)
npm run dev     # 개발 서버 → 브라우저에서 http://localhost:5173
```

같은 와이파이의 아이폰에서 보려면 `npm run dev` 가 출력하는 `Network:` 주소(예: `http://192.168.0.10:5173`)를 사파리로 여세요.

| 명령 | 설명 |
|---|---|
| `npm test` | 카드 데이터·족보·점수 엔진 테스트 |
| `npm run typecheck` | 타입 검사 |
| `npm run build` | `dist/` 에 배포용 빌드 (Capacitor `webDir`) |
| `npm run build:site` | `play/` 에 빌드 (게임 박스 사이트용) |
| `npm run sim` | 간단한 전략으로 2000판 돌려 점수 분포 확인 (목표 점수 조정용) |

주소 끝에 `?debug` 를 붙이면 1단계 점수 확인 화면이 열립니다 (예: `http://localhost:5173/?debug`).

## 폴더 구조

```
src/
  core/        순수 게임 규칙 (Phaser·DOM 없음, 테스트 대상)
    types.ts       공통 타입
    cards.ts       cards.json 로드 + 검증
    yaku.ts        고스톱 족보 판정
    scoring.ts     칩 × 배율 계산 + 연출용 단계 로그
    modifiers.ts   부적·보스·특수 효과 훅 인터페이스
    relics.ts      부적 (현재 예시 3종)
    bosses.ts      보스 규칙 (현재 예시 2종)
    balance.ts     밸런스 수치 모음
    rng.ts         시드 난수 (런 재현·저장)
    round.ts       한 판 규칙: 패 내기·뒤집기·쪽·뻑·따닥·스톱
  data/
    cards.json         화투 48장
    art-manifest.json  카드 id → 이미지 파일 (비어 있으면 코드로 그린 카드)
  platform/    저장소(localStorage → Capacitor Preferences 교체 지점), safe area
  render/      카드 텍스처 (이미지 or 코드 그림)
  scenes/      Phaser 씬
  ui/          버튼 등
public/assets/cards/   직접 만든 카드 이미지 넣는 곳
tests/                 단위 테스트
```

## 한 판 규칙

- 손패 8장, 바닥 8장, 5턴. 손패는 다시 채워지지 않음 (8장 중 5장을 고르는 싸움)
- 한 턴: 손패 1장 내기 → 더미 1장 뒤집기. 같은 월이면 먹음
- 쪽: 짝 없이 놓은 패를 뒤집은 패가 맞춤 → 둘 다 먹음
- 뻑: 짝을 지었는데 뒤집은 패도 같은 월 → 3장 모두 바닥에 남음 (4번째 패로 한꺼번에 먹을 수 있음)
- 따닥: 바닥 2장 중 하나와 짝 + 뒤집은 패도 같은 월 → 4장 모두 먹음
- 바닥에 같은 월이 2장이면 끌어다 놓은 카드(또는 탭한 카드)를 먹고, 고르지 않으면 점수가 높은 쪽 자동
- 스톱: 언제든 그 자리에서 점수 확정 (남은 턴은 "남은 턴당 +칩" 같은 부적에 쓰임)
- 목표 점수: 1판 100점부터 `src/core/balance.ts` 의 `ROUND_TARGETS`

## 조작

- 손패를 끌어서 바닥에 놓기 (같은 월 카드 위에 놓으면 그 카드와 짝)
- 또는 손패 탭 → 노란 테두리 → 한 번 더 탭하거나 바닥의 노란 카드 탭
- 초록 테두리 = 바닥에 짝이 있는 손패

## 점수 공식

- **칩** = 먹은 카드마다 광 20 / 열끗 10 / 띠 10 / 피 3 (쌍피 6)
- **배율** = 1 + 고스톱 족보 점수 합 (+ 족보 강화 레벨 보너스)
- 족보: 삼광 3 (비광 포함 2) · 사광 4 · 오광 15 · 고도리 5 · 홍단/청단/초단 3 · 열끗·띠 5장부터 1점(+1/장) · 피 10장부터 1점(+1/장, 쌍피=2장)
- 국진·와일드 광·복사 패는 최종 점수가 가장 높은 쪽으로 자동 배정
- 박·흔들기는 없음 (상대가 없는 게임)

## 카드 이미지 교체

1. `public/assets/cards/m01_gwang.png` 처럼 파일 추가 (권장 180×279)
2. `src/data/art-manifest.json` 의 `cards` 에 `"m01_gwang": "m01_gwang.png"` 추가
3. 등록 안 된 카드는 계속 코드로 그린 카드로 나옴
