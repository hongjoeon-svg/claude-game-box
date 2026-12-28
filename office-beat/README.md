# 칼박자 직장생활 (가칭)

직장 생활 소재 원버튼 리듬 미니게임 모음. TypeScript + Phaser 3 + Vite, 오디오는 Web Audio API 직접 제어.
세로 390×844 기준, 서버 없음.

**현재: 5단계 — 다듬기·사운드·튜토리얼·난이도** (1단계: 리듬 엔진·캘리브레이션, 2단계: 채보 JSON·편집 모드, 3단계: 스테이지 6종 + 결과 화면, 4단계: 승진 스토리·저장·리믹스)

## 실행

```bash
npm install
npm run dev          # PC 브라우저: http://localhost:5173
npm run dev:host     # 같은 와이파이의 폰에서 접속 (터미널의 Network 주소)
npm test             # 판정·캘리브레이션·채보·편집기 단위 테스트
npm run build        # dist/ 생성 (나중에 Capacitor webDir)
npm run web          # 한 파일 HTML → 저장소 루트 office-beat.html (music/ 음원도 내장)
npm run sync-test    # (dev 서버 켠 상태) 헤드리스 크롬 자동 싱크·편집기 테스트, playwright 필요
```

URL 옵션
- `?debug` : 오디오 시계 상태, 마지막 탭 오차(ms), 박자 램프, FPS 표시. 판정 팝업에 ms도 표시
- `?jank=30` : 매 프레임 30ms씩 메인 스레드를 일부러 막아 프레임 저하 상황 재현
- `?autoplay` : 자동 연주 (화면·연출 확인용, 판정은 전부 Perfect)
- `?unlockall` : 모든 업무 열기 + 컷씬 건너뛰기 (저장 기록은 그대로, 확인·자동 테스트용)
- `?autoplay` 일 때는 시작 카드도 건너뛴다

키보드(PC): Space / F / J = 탭(누르고 있으면 홀드), Esc = 일시정지

## 스테이지

| # | 스테이지 | view | BPM | 신호 → 입력 | double | hold |
|---|---|---|---|---|---|---|
| 1 | 결재 도장 | `stamp` | 120 | 서류 "슉" 2박 뒤 노란 칸에서 탭 | 서류 2장 | 두꺼운 보고서 (끝날 때까지 꾹) |
| 2 | 엘리베이터 | `elevator` | 110 | "타닥타닥 잠깐만요!" 사람이 문 앞에 오면 [닫힘] | 두 명 연달아 | 사장님: [열림] 꾹 → 타면 떼기 |
| 3 | 회식 건배 | `toast` | 130 | 부장님 "우리 팀의~ / 발전을!" 다음 박에 "위하여!" | 위하여 ×2 | 원~샷! (다 마실 때까지) |
| 4 | 몰래 탭 닫기 | `tabclose` | 100 | 구두 "뚜벅×3" 다음 박에 엑셀로 전환. 가벼운 발소리+흥얼 = 동료(가짜) | "아 그리고!" | 부장님이 뒤에서 지켜보는 동안 꾹 |
| 5 | 키보드 타자 | `typing` | 96 | 부장님이 4박 동안 친 리듬을 다음 4박에 그대로 | — | ㅋㅋㅋㅋ (누르는 동안 입력) |
| 6 | 퇴근 카드 찍기 | `punchout` | 124 | 앞 사람 "삑" 2박 뒤 내 카드 "삑". 마지막 노트 = 18:00:00 | 사원증+출입증 | 카드 인식 중 꾹 |
| ★ | 팀장 승진 시험 (리믹스) | `remix` | 120 | 한 곡 안에서 1~6번 업무가 차례로 바뀜 (업무 전환 배너 + "휙·딩") | 각 업무 그대로 | 각 업무 그대로 |

- 판정: 난이도 보통 기준 Perfect ±45ms / Good ±100ms / 그 밖 Miss. 난이도별 폭은 아래 표.
- 홀드: 누르는 순간 판정 + 끝 판정. 끝보다 100ms 넘게 일찍 떼면 Miss, 끝까지 누르고 있으면 끝 시각에 자동 Perfect(늦게 떼는 건 상관없음).
- 평가: 정확도 = (Perfect + Good×0.7) ÷ 판정 수 → **S 93% / A 80% / B 60% / 그 아래 C** (`src/rhythm/Judge.ts`의 `GRADE_CUTS`).
- 결과 화면: 평가 도장 + 스테이지별 부장님 한마디(평가마다 2개 중 무작위, 각 view 파일 맨 아래 `comments`) + 평균 오차가 치우치면 "싱크 보정값에 반영".

## 튜토리얼·난이도·설정 (5단계)

**시작 카드**: 업무를 고르면 규칙 설명(2줄) + 난이도 + [연습하기] [시작 ▶]. 처음 하는 업무면 "처음이면 추천!".
"다시"나 "본게임 ▶"으로 들어올 때는 카드 없이 바로 시작. 설정에서 카드를 끌 수 있다.

**연습하기**: 같은 BPM·음악으로 노트 5~8개짜리 짧은 채보 (tap → double → hold 순서로 하나씩 맛보기).
끝나면 결과 화면 대신 "연습 끝!" 패널: Perfect/Good/Miss + 조언(빠름·늦음) + [한 번 더] [본게임 ▶]. 기록은 저장하지 않는다.
규칙 문구·연습 채보는 `src/stage/tutorials.ts` 에서 고친다.

| 난이도 | Perfect | Good | |
|---|---|---|---|
| 여유 | ±70ms | ±140ms | 리듬 게임이 처음이면 |
| 보통 | ±45ms | ±100ms | 기본 |
| 칼박자 | ±30ms | ±70ms | 진짜 칼박자 |

- 난이도는 시작 카드(탭하면 순환)나 설정에서 바꾼다. 어느 난이도로 깨도 다음 업무가 열리고, 최고 기록에 난이도가 함께 남는다(메뉴에 "칼박자 · 100%"처럼 표시, 보통은 생략).
- 설정(메뉴 → 설정): 난이도, 음악/효과음 볼륨(5% 단위), 진동, 시작 안내 카드, 싱크 보정 다시 하기, 진행 기록 초기화. `settings` 키에 저장 (`src/settings.ts`, `src/settingsStore.ts`).

**다듬기**: 모든 버튼 "톡" 효과음, 화면 전환 페이드, 결과 화면 미스 0이면 "무결점 처리!"(전부 Perfect면 "올 퍼펙트!") 리본 + 반짝 팡파레 + 성공 햅틱, 리믹스 첫 배너는 곡 시작 때.

## 승진 스토리·저장 (4단계)

신입 → 대리 → 과장 → 팀장. 메뉴가 곧 스토리 화면이다 (명함 = 현재 직급, 챕터별 업무 목록 + 최고 평가).

| 챕터 | 업무 | 다 깨면 |
|---|---|---|
| 신입 시절 | 결재 도장, 엘리베이터 | 컷씬 "대리 승진" |
| 대리 시절 | 회식 건배, 몰래 탭 닫기 | 컷씬 "과장 승진" |
| 과장 시절 | 키보드 타자, 퇴근 카드 찍기 | 컷씬 "팀장 승진 시험" 예고 |
| 팀장 승진 시험 | 리믹스 | 컷씬 "팀장 승진" (엔딩) |

- 처음 실행하면 컷씬 "입사 첫날" → 메뉴. 업무는 **바로 앞 업무를 B 이상**으로 끝내면 열린다 (C는 재도전).
- 결과 화면이 기록을 저장한다: 업무별 최고 평가(평가가 같으면 정확도), 플레이·클리어 횟수. 첫 클리어면 "다음 업무 ▶", 승진하면 "승진 소식 ▶".
- 본 컷씬은 챕터 제목 옆 "다시 보기"로 다시 볼 수 있다. 컷씬은 탭 = 다음 줄, "건너뛰기"/Esc = 끝으로.
- 대사는 `src/progress/cutscenes.ts` (한 줄 = 화자 + 대사 + 연출 `promote`/`confetti`/`shake`), 챕터 구성은 `src/progress/story.ts`의 `DEPARTMENTS`.
- 저장: `progress` 키 하나에 JSON (`src/progress/save.ts` → `platform/storage.ts` 래퍼 → 나중에 Capacitor Preferences). 깨진 데이터는 읽을 수 있는 만큼만 살린다.
- 메뉴 → 설정 → "진행 기록 초기화" (두 번 눌러야 지워짐).

### 추가 부서 (유료 팩 자리)
`DEPARTMENTS`에 부서를 추가하면 된다: 부서 = 챕터 목록 + 시작 컷씬 + 상품 id(`sku`). 지금은 "개발팀 (준비 중)" 자리만 있다.
구매 확인은 `src/platform/purchases.ts` 인터페이스(`owns/buy/restore`)로 분리해 두었다. 기본 앱은 유료 1회 구매라 기본 부서엔 sku가 없고, 팩을 낼 때 StoreKit용 Capacitor 플러그인으로 `setPurchaseDriver(...)`만 붙이면 된다.

## 채보 (stages/*.json)

`stages/` 폴더에 JSON 파일을 넣으면 **자동으로 빌드에 포함**되고 편집 모드 목록에 나온다(테스트 플레이 가능). 스토리 메뉴에 넣으려면 `src/progress/story.ts`의 챕터에 id를 추가한다. 형식(v1):

```json
{
  "version": 1,
  "id": "stamp",                 // 파일 이름과 맞추기: stages/stamp.json
  "title": "결재 도장",
  "bpm": 120,
  "offsetMs": 0,                 // beat 0의 곡 위치(ms) = 음원에서 첫 박이 나오는 시점. 코드 생성 음악은 0
  "lengthBeats": 80,             // 이 박이 지나면 스테이지 종료
  "approachBeats": 2,            // 서류가 나타나 판정선까지 오는 박 수 (신호음도 이만큼 앞에서 울림)
  "order": 1,                    // 메뉴 순서 (작을수록 위, 생략하면 100)
  "view": "stamp",               // 어느 스테이지 화면으로 플레이할지 (위 표의 view, 생략하면 stamp)
  "music": {"type":"generated","preset":"stampGroove"},
  "events": [                    // (선택) 판정 없는 화면 연출
    { "beat": 26, "type": "fake" }          // tabclose: 가짜 발소리(동료). punchout: "countdown" = 3·2·1
  ],
  "notes": [
    { "beat": 8, "type": "tap" },
    { "beat": 41.5, "type": "tap" },             // 0.5 = 8분음표 엇박
    { "beat": 30, "type": "double", "gap": 0.5 },  // 두 번 탭: 30박, 30.5박
    { "beat": 38, "type": "hold", "len": 2 }       // 38박에 눌러서 2박 동안 유지
  ]
}
```
(JSON은 주석을 못 쓰므로 위 주석은 설명용)

- 노트 위치는 **박 단위**. BPM만 바꾸면 전체가 따라온다.
- 곡 시간(초) = `offsetMs/1000 + beat × 60/bpm`
- 잘못 쓰면 메뉴/테스트에서 "채보 오류: notes[3]: hold에는 0보다 큰 len이 필요합니다" 처럼 알려 준다.
- `double`은 탭 2개, `hold`는 누름 + 뗌 2개로 판정한다.
- 같은 채보를 다른 `view`로 바꿔 끼워도 플레이된다 (모든 화면이 tap/double/hold를 처리).
- 생성 음악은 0~3박이 카운트인, `lengthBeats - 8`박에 마무리 한 방. 노트는 8박부터, 마무리 박 전까지 두는 것을 권장.

### 음악 교체

```json
"music": {"type":"file","path":"music/my-song.mp3"}
```
1. 음원을 `office-beat/music/`에 넣는다 (mp3 권장, 아이폰 호환). 이 폴더 파일은 빌드에 자동 포함되고, `npm run web`이면 HTML 안에 내장된다.
2. 편집 모드 → ⚙ 설정 → 음악을 "음원 파일"로, 경로 선택.
3. **탭으로 BPM·오프셋 재기**: 음악을 틀어 놓고 박마다 8번 이상 탭 → BPM과 offsetMs를 계산해 준다.
4. "곡 길이를 음원에 맞추기"로 lengthBeats 설정.

예제: `music/sample-105bpm.mp3` (`scripts/make-sample-music.py`로 numpy 합성한 저작권 없는 음원, 첫 박 420ms) + `stages/sample-file.json`.
코드 생성 비트 preset: `stampGroove`, `elevatorBossa`, `trotParty`, `sneakyPizz`, `typingFunk`, `punchoutDisco`, `remixMedley`, `metronome` (`src/audio/music.ts`, `src/audio/songs.ts`).

### 리믹스 채보
`"view": "remix"` + events에 구간 표시 `{ "beat": 24, "type": "view:elevator" }`. 그 박부터 다음 표시 전까지 해당 화면이 뜨고,
그 구간 노트·이벤트만 든 채보로 원래 화면이 그대로 돈다(`src/rhythm/remix.ts`, `src/stage/views/remix.ts`).
노트는 구간이 끝나기 전에 끝나게 두고, 구간 시작 후 첫 노트까지 그 화면의 신호 길이(대개 2~4박)를 비워 둔다.
음악 preset `remixMedley`는 구간마다 그 스테이지 곡을 같은 BPM으로 이어 붙인다.

### 새 스테이지 화면 추가
1. `src/stage/views/`에 `StageView`를 상속한 파일을 만든다 (`build` 화면, `cues` 신호음, `update(t)` 위치, `onHit/onMiss/onEmpty/onHoldStart/onHoldEnd` 리액션). 시계·판정·입력·일시정지·결과는 공통 씬이 처리한다.
2. `src/stage/views/index.ts`에 등록하고, 채보에 `"view": "이름"`.

## 채보 편집 모드 (메뉴 → 채보 편집)

| 기능 | 방법 |
|---|---|
| 녹음 | **● 녹음** → 1마디 준비 후 음악에 맞춰 타임라인 아무 데나 탭. 오래 누르면(0.75박↑) hold. 그리드(1/4·1/3·1/2·1박·끔)에 맞춰 기록 |
| 녹음 방식 | 설정에서 **덮어쓰기**(녹음한 구간의 예전 노트 교체, 기본) / **추가** |
| 느리게 | 속도 1x → 0.75x → 0.5x (음원 피치도 같이 내려감) |
| 이동 | 멈춘 상태에서 타임라인을 위아래로 끌기 (PC: 휠, ↑↓) |
| 노트 수정 | 노트를 탭해 선택 → 삭제 / 종류(tap→double→hold) / ◀ 앞 · 뒤 ▶ (그리드 한 칸) / 길이(hold 길이·double 간격) |
| 노트 추가 | 재생선 위치에 **+ 노트** |
| 되돌리기 | ↶ 취소 (녹음 한 번은 통째로 되돌림) |
| 미리듣기 | ▶ 재생: 음악 + 노트 위치에서 "틱" |
| 테스트 플레이 | ▶ 테스트: 결재 도장 화면으로 바로 플레이, 끝나면 "편집으로" |
| 내보내기 | JSON → 복사 / 파일로 저장 → `stages/<id>.json`으로 저장하면 게임에 등록. 여기서 직접 고쳐 "적용"도 가능 |
| 임시저장 | 바꿀 때마다 자동 저장. 원래 파일로 돌아가려면 설정 → 원본으로 되돌리기 |

PC 키보드: Space 재생/정지 · R 녹음 · F/J/D/K 탭(녹음) · Z 되돌리기 · Delete 삭제 · ↑↓ 이동 · ←→ 노트 이동 · N 노트 추가

녹음 시각도 게임 판정과 똑같이 **오디오 시계 + event.timeStamp + 캘리브레이션 보정**으로 계산한다.

## 타이밍 설계 (중요)

- **시계는 AudioContext 하나.** `songTime = startPos + (들리는 ctx 시간 − 보정 − 시작 ctx 시간) × 재생속도`
  (`src/audio/AudioClock.ts`). 화면 위치도 판정도 이 값만 쓴다. 프레임 dt 누적 없음.
- **"들리는" 시간**은 `getOutputTimestamp()`로 출력 지연까지 반영, 미지원이면 `currentTime − outputLatency − baseLatency`.
- **탭 시각은 `event.timeStamp`**(입력이 실제로 들어온 시각)를 오디오 시간으로 환산한다. 판정용 입력은 Phaser가 아니라
  DOM `pointerdown`을 직접 듣는다(`src/platform/tapInput.ts`). 그래서 프레임이 밀려도 판정이 밀리지 않는다.
- 프레임이 크게 밀리면 입력 이벤트가 판정 윈도우보다 늦게 도착할 수 있다 → miss 선언을 1~2프레임 미루고,
  그래도 늦으면 정확한 타임스탬프를 가진 탭이 자동 miss를 되살린다(`Judge.tap`의 `revived`).
- 소리는 lookahead 스케줄러(`src/audio/Scheduler.ts`)로 0.15초 앞서 `start(when)` 예약. 음원 파일은
  `AudioBufferSourceNode.start(when, 곡 위치)`. 정지하면 재생마다 만드는 bus를 끊어 예약된 소리까지 멈춘다.

판정 윈도우는 `src/config.ts`의 `JUDGE_WINDOWS` (Perfect ±45ms / Good ±100ms).

## 캘리브레이션

처음 실행하면 자동으로 열린다(메뉴에서 다시 가능). 100BPM 클릭 20번 중 처음 4번은 버리고, 16번의 (탭 − 박자) 오차에서
이상치를 걸러낸 중앙값을 저장. 결과 화면에서 클릭과 램프를 보며 ±1/±10ms 미세 조정 가능.
스테이지 결과 화면에서 평균 오차가 15ms 넘게 치우치면 "싱크 보정값에 반영" 버튼이 나온다(홀드 뗌은 계산에서 제외).

## 구조

```
src/
  main.ts                 Phaser 설정, iOS 오디오 잠금 해제 리스너
  config.ts               해상도·판정 윈도우·색·URL 옵션
  services.ts             AudioEngine/AudioClock/TapInput 싱글턴, 보정값 저장
  audio/AudioEngine.ts    AudioContext, unlock(무음 버퍼·audioSession), 일시정지
  audio/AudioClock.ts     songTime(시작 위치·재생 속도 포함), event.timeStamp → 오디오 시간
  audio/Scheduler.ts      lookahead 스케줄러
  audio/SongPlayer.ts     음악(생성/파일) + 신호음 재생
  audio/music.ts          생성 비트 preset 목록, 음원 파일 로딩(music/ 번들)
  audio/songs.ts          스테이지 2~6 생성 음악 (보사노바·트로트·피치카토·펑크·디스코)
  audio/synth.ts          악기·효과음 합성 (도장, 문, 술잔, 키보드, 카드 삑, 목소리 블립…)
  rhythm/chart.ts         채보 스키마 v1·검증·직렬화 (+ chart.test.ts)
  rhythm/charts.ts        stages/*.json 자동 등록
  rhythm/Judge.ts         판정: 누름/뗌(홀드), 평가 S/A/B/C (+ Judge.test.ts)
  rhythm/calibrate.ts     캘리브레이션 계산
  rhythm/tempo.ts         탭 → BPM·오프셋 회귀
  rhythm/remix.ts         리믹스 구간 나누기 (+ remix.test.ts)
  progress/story.ts       승진 스토리·부서·잠금·최고 기록 계산 (+ story.test.ts)
  progress/cutscenes.ts   컷씬 대본
  progress/save.ts        진행 저장/불러오기
  settings.ts             난이도·볼륨·햅틱 설정 값과 판정 폭 (+ settings.test.ts)
  settingsStore.ts        설정 불러오기/저장 + 오디오·햅틱 반영
  stage/tutorials.ts      시작 카드 규칙 문구 + 연습 채보
  editor/EditorModel.ts   편집 로직: 스냅·녹음 구간·덮어쓰기·되돌리기 (+ 테스트)
  editor/drafts.ts        임시저장
  platform/haptics.ts     햅틱 인터페이스 (→ Capacitor Haptics로 교체)
  platform/storage.ts     저장소 래퍼 (→ Capacitor Preferences로 교체)
  platform/purchases.ts   인앱 구매 인터페이스 (추가 부서 팩용, 지금은 비어 있음)
  platform/safeArea.ts    safe-area-inset → 게임 좌표
  platform/tapInput.ts    판정·녹음용 DOM 입력 (누름/뗌)
  scenes/RhythmStageScene 공통 리듬 씬: 시계·판정·탭/홀드 입력·일시정지 (view만 갈아 끼움)
  scenes/ResultScene      결과 화면: 평가 도장·판정 수·부장님 한마디·보정 추천
  scenes/MenuScene        승진 스토리 메뉴: 명함·챕터·최고 평가·잠금·부서
  scenes/CutsceneScene    승진 컷씬 (대사 타이핑, 명함 도장, 색종이)
  scenes/SettingsScene    설정 화면
  scenes/                 그 밖에 Title, Calibration, Editor, Debug
  stage/StageView.ts      스테이지 화면 인터페이스
  stage/art.ts            부장님·동료 캐릭터(표정), 연출 글자
  stage/views/*.ts        스테이지 화면 6종 + 리믹스 + 등록(index.ts)
  ui/ui.ts                텍스트·버튼·토스트, 레티나용 내부 해상도(카메라 줌)
  ui/domPanel.ts          편집기 설정/JSON 패널 (HTML)
stages/                   채보 JSON
music/                    음원 파일
scripts/sync-test.cjs     자동 싱크·편집기 테스트
scripts/make-sample-music.py  예제 음원 생성
scripts/inline.mjs        한 파일 HTML 내보내기
```
