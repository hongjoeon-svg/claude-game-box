# 칼박자 직장생활 (가칭)

직장 생활 소재 원버튼 리듬 미니게임 모음. TypeScript + Phaser 3 + Vite, 오디오는 Web Audio API 직접 제어.
세로 390×844 기준, 서버 없음.

**현재: 3단계 — 스테이지 6종 + 결과 화면** (1단계: 리듬 엔진·캘리브레이션, 2단계: 채보 JSON·편집 모드)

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

키보드(PC): Space / F / J = 탭(누르고 있으면 홀드), Esc = 일시정지

## 스테이지 (3단계)

| # | 스테이지 | view | BPM | 신호 → 입력 | double | hold |
|---|---|---|---|---|---|---|
| 1 | 결재 도장 | `stamp` | 120 | 서류 "슉" 2박 뒤 노란 칸에서 탭 | 서류 2장 | 두꺼운 보고서 (끝날 때까지 꾹) |
| 2 | 엘리베이터 | `elevator` | 110 | "타닥타닥 잠깐만요!" 사람이 문 앞에 오면 [닫힘] | 두 명 연달아 | 사장님: [열림] 꾹 → 타면 떼기 |
| 3 | 회식 건배 | `toast` | 130 | 부장님 "우리 팀의~ / 발전을!" 다음 박에 "위하여!" | 위하여 ×2 | 원~샷! (다 마실 때까지) |
| 4 | 몰래 탭 닫기 | `tabclose` | 100 | 구두 "뚜벅×3" 다음 박에 엑셀로 전환. 가벼운 발소리+흥얼 = 동료(가짜) | "아 그리고!" | 부장님이 뒤에서 지켜보는 동안 꾹 |
| 5 | 키보드 타자 | `typing` | 96 | 부장님이 4박 동안 친 리듬을 다음 4박에 그대로 | — | ㅋㅋㅋㅋ (누르는 동안 입력) |
| 6 | 퇴근 카드 찍기 | `punchout` | 124 | 앞 사람 "삑" 2박 뒤 내 카드 "삑". 마지막 노트 = 18:00:00 | 사원증+출입증 | 카드 인식 중 꾹 |

- 판정: Perfect ±45ms / Good ±100ms / 그 밖 Miss (`src/config.ts`).
- 홀드: 누르는 순간 판정 + 끝 판정. 끝보다 100ms 넘게 일찍 떼면 Miss, 끝까지 누르고 있으면 끝 시각에 자동 Perfect(늦게 떼는 건 상관없음).
- 평가: 정확도 = (Perfect + Good×0.7) ÷ 판정 수 → **S 93% / A 80% / B 60% / 그 아래 C** (`src/rhythm/Judge.ts`의 `GRADE_CUTS`).
- 결과 화면: 평가 도장 + 스테이지별 부장님 한마디(평가마다 2개 중 무작위, 각 view 파일 맨 아래 `comments`) + 평균 오차가 치우치면 "싱크 보정값에 반영".

## 채보 (stages/*.json)

`stages/` 폴더에 JSON 파일을 넣으면 **자동으로 메뉴에 나온다**(빌드에 포함). 형식(v1):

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
코드 생성 비트 preset: `stampGroove`, `elevatorBossa`, `trotParty`, `sneakyPizz`, `typingFunk`, `punchoutDisco`, `metronome` (`src/audio/music.ts`, `src/audio/songs.ts`).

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
  editor/EditorModel.ts   편집 로직: 스냅·녹음 구간·덮어쓰기·되돌리기 (+ 테스트)
  editor/drafts.ts        임시저장
  platform/haptics.ts     햅틱 인터페이스 (→ Capacitor Haptics로 교체)
  platform/storage.ts     저장소 래퍼 (→ Capacitor Preferences로 교체)
  platform/safeArea.ts    safe-area-inset → 게임 좌표
  platform/tapInput.ts    판정·녹음용 DOM 입력 (누름/뗌)
  scenes/RhythmStageScene 공통 리듬 씬: 시계·판정·탭/홀드 입력·일시정지 (view만 갈아 끼움)
  scenes/ResultScene      결과 화면: 평가 도장·판정 수·부장님 한마디·보정 추천
  scenes/                 그 밖에 Title, Menu, Calibration, Editor, Debug
  stage/StageView.ts      스테이지 화면 인터페이스
  stage/art.ts            부장님·동료 캐릭터(표정), 연출 글자
  stage/views/*.ts        스테이지 화면 6종 + 등록(index.ts)
  ui/ui.ts                텍스트·버튼·토스트, 레티나용 내부 해상도(카메라 줌)
  ui/domPanel.ts          편집기 설정/JSON 패널 (HTML)
stages/                   채보 JSON
music/                    음원 파일
scripts/sync-test.cjs     자동 싱크·편집기 테스트
scripts/make-sample-music.py  예제 음원 생성
scripts/inline.mjs        한 파일 HTML 내보내기
```
