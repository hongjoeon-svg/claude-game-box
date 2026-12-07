# 칼박자 직장생활 (가칭)

직장 생활 소재 원버튼 리듬 미니게임 모음. TypeScript + Phaser 3 + Vite, 오디오는 Web Audio API 직접 제어.
세로 390×844 기준, 서버 없음.

**현재: 1단계 — 리듬 엔진 + 테스트 스테이지 "결재 도장"**

## 실행

```bash
npm install
npm run dev          # PC 브라우저: http://localhost:5173
npm run dev:host     # 같은 와이파이의 폰에서 접속 (터미널의 Network 주소)
npm test             # 판정·캘리브레이션·채보 단위 테스트
npm run build        # dist/ 생성 (나중에 Capacitor webDir)
npm run web          # 한 파일 HTML → 저장소 루트 office-beat.html
npm run sync-test    # (dev 서버 켠 상태) 헤드리스 크롬 자동 싱크 테스트, playwright 필요
```

URL 옵션
- `?debug` : 오디오 시계 상태, 마지막 탭 오차(ms), 박자 램프, FPS 표시. 판정 팝업에 ms도 표시
- `?jank=30` : 매 프레임 30ms씩 메인 스레드를 일부러 막아 프레임 저하 상황 재현

## 타이밍 설계 (중요)

- **시계는 AudioContext 하나.** `songTime = 들리는 ctx 시간 − 곡 시작 ctx 시간 − 캘리브레이션 오프셋`
  (`src/audio/AudioClock.ts`). 화면 위치도 판정도 이 값만 쓴다. 프레임 dt 누적 없음.
- **"들리는" 시간**은 `getOutputTimestamp()`로 출력 지연까지 반영, 미지원이면 `currentTime − outputLatency − baseLatency`.
- **탭 시각은 `event.timeStamp`**(입력이 실제로 들어온 시각)를 오디오 시간으로 환산한다. 판정용 입력은 Phaser가 아니라
  DOM `pointerdown`을 직접 듣는다(`src/platform/tapInput.ts`). 그래서 프레임이 밀려도 판정이 밀리지 않는다.
- 프레임이 크게 밀리면 입력 이벤트가 판정 윈도우보다 늦게 도착할 수 있다 → miss 선언을 1~2프레임 미루고,
  그래도 늦으면 정확한 타임스탬프를 가진 탭이 자동 miss를 되살린다(`Judge.tap`의 `revived`).
- 소리는 lookahead 스케줄러(`src/audio/Scheduler.ts`)로 0.15초 앞서 `start(when)` 예약.

판정 윈도우는 `src/config.ts`의 `JUDGE_WINDOWS` (Perfect ±45ms / Good ±100ms).

## 캘리브레이션

처음 실행하면 자동으로 열린다(메뉴에서 다시 가능). 100BPM 클릭 20번 중 처음 4번은 버리고, 16번의 (탭 − 박자) 오차에서
이상치를 걸러낸 중앙값을 저장. 결과 화면에서 클릭과 램프를 보며 ±1/±10ms 미세 조정 가능.
스테이지 결과 화면에서 평균 오차가 15ms 넘게 치우치면 "보정값에 반영" 버튼이 나온다.

## 채보 (stages/*.json)

```json
{
  "id": "stamp",
  "title": "결재 도장",
  "bpm": 120,
  "offsetMs": 0,            // 음원 파일에서 beat 0의 위치(ms). 코드 생성 음악은 0
  "lengthBeats": 80,        // 이 박이 지나면 스테이지 종료
  "music": { "type": "generated", "preset": "stampGroove" },   // 나중엔 { "type": "file", "path": "music/xxx.mp3" }
  "approachBeats": 2,       // 서류가 나타나 판정선까지 오는 박 수 (신호음도 이만큼 앞에서 울림)
  "notes": [ { "beat": 8, "type": "tap" }, { "beat": 41.5, "type": "tap" } ]
}
```
노트 위치는 **박 단위**(0.5 = 8분음표 엇박). BPM만 바꾸면 전체가 따라온다. `hold`/`double`은 3단계에서 구현.
(JSON은 주석을 못 쓰므로 위 주석은 설명용)

## 구조

```
src/
  main.ts                 Phaser 설정, iOS 오디오 잠금 해제 리스너
  config.ts               해상도·판정 윈도우·색·URL 옵션
  services.ts             AudioEngine/AudioClock/TapInput 싱글턴, 보정값 저장
  audio/AudioEngine.ts    AudioContext, unlock(무음 버퍼·audioSession), 일시정지
  audio/AudioClock.ts     songTime, event.timeStamp → 오디오 시간 환산
  audio/Scheduler.ts      lookahead 스케줄러
  audio/synth.ts          킥·스네어·하이햇·클릭·도장·신호음 합성
  audio/music.ts          채보 music → 재생 이벤트 (preset)
  rhythm/Judge.ts         판정 (+ Judge.test.ts)
  rhythm/calibrate.ts     캘리브레이션 계산
  rhythm/chart.ts         채보 타입·검증
  platform/haptics.ts     햅틱 인터페이스 (→ Capacitor Haptics로 교체)
  platform/storage.ts     저장소 래퍼 (→ Capacitor Preferences로 교체)
  platform/safeArea.ts    safe-area-inset → 게임 좌표
  platform/tapInput.ts    판정용 DOM 입력
  scenes/                 Title, Menu, Calibration, StageStamp, Debug
  ui/ui.ts                텍스트·버튼, 레티나용 내부 해상도(카메라 줌)
stages/stamp.json         테스트 스테이지 채보
scripts/sync-test.cjs     자동 싱크 테스트
scripts/inline.mjs        한 파일 HTML 내보내기
```
