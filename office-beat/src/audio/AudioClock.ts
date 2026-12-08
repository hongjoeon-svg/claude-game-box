// 게임의 유일한 시계. 화면 위치와 판정은 전부 여기서 나온 songTime만 사용한다.
//
//  heardCtxTime : 지금 스피커에서 "들리고 있는" 샘플의 AudioContext 시간
//  songTime     = startPos + (heardCtxTime - offset(캘리브레이션) - songStartCtx) * rate
//  (rate: 재생 속도. 편집 모드의 0.5x/0.75x 재생용, 게임은 항상 1)
//
// performance.now()(입력 이벤트·프레임 시각) ↔ AudioContext 시간의 대응을 매 프레임 측정해 두고,
// 탭 이벤트의 event.timeStamp를 오디오 시간으로 환산한다. 그래서 프레임이 늦게 돌아도 판정은 정확하다.

import type { AudioEngine } from './AudioEngine';

export type ClockMode = 'outputTimestamp' | 'fallback' | 'paused';

export class AudioClock {
  /** heardCtxTime - performance.now()/1000 의 추정치 (지수 평활) */
  private est = NaN;
  mode: ClockMode = 'paused';
  /** 곡 시간 startPos가 "스케줄링 기준"으로 시작하는 ctx 시간 */
  songStartCtx = 0;
  /** 재생을 시작한 곡 위치(초) */
  startPos = 0;
  /** 재생 속도 */
  rate = 1;
  /** 사용자 캘리브레이션 오프셋(초). +면 탭이 늦게 찍히는 기기 → 그만큼 빼서 판정 */
  offsetSec = 0;

  constructor(private readonly engine: AudioEngine) {}

  /** 매 프레임(또는 판정 직전) 호출 */
  sample(): void {
    const ctx = this.engine.ctx;
    if (ctx.state !== 'running') {
      this.est = NaN;
      this.mode = 'paused';
      return;
    }
    const perfSec = performance.now() / 1000;
    let o: number | null = null;
    if (typeof ctx.getOutputTimestamp === 'function') {
      const ts = ctx.getOutputTimestamp();
      const ct = ts.contextTime ?? 0;
      const pt = ts.performanceTime ?? 0;
      if (ct > 0 && pt > 0) {
        const cand = ct - pt / 1000;
        // 지금 들리는 시간은 currentTime(처리 중인 시간)보다 미래일 수 없다. 이상하면 폴백.
        if (perfSec + cand <= ctx.currentTime + 0.01) o = cand;
      }
    }
    if (o !== null) {
      this.mode = 'outputTimestamp';
    } else {
      this.mode = 'fallback';
      o = ctx.currentTime - this.engine.latencyEstimate() - perfSec;
    }
    // 50ms 이상 튀면(일시정지 복귀 등) 즉시 재설정, 아니면 천천히 따라간다.
    if (!Number.isFinite(this.est) || Math.abs(o - this.est) > 0.05) this.est = o;
    else this.est += (o - this.est) * 0.05;
  }

  /** performance.now() 기준 시각(ms)에 들리고 있던 ctx 시간 */
  heardCtxAt(perfMs: number): number {
    if (!Number.isFinite(this.est)) {
      // 일시정지 중: 시간이 멈춰 있다
      return this.engine.ctx.currentTime - this.engine.latencyEstimate();
    }
    return perfMs / 1000 + this.est;
  }

  /** 캘리브레이션 오프셋을 적용하지 않은 곡 시간 (캘리브레이션 측정용) */
  rawSongTimeAt(perfMs: number): number {
    return this.startPos + (this.heardCtxAt(perfMs) - this.songStartCtx) * this.rate;
  }

  songTimeAt(perfMs: number): number {
    return this.startPos + (this.heardCtxAt(perfMs) - this.offsetSec - this.songStartCtx) * this.rate;
  }

  /** 렌더링용 현재 곡 시간 */
  now(): number {
    return this.songTimeAt(performance.now());
  }

  /** leadSec 뒤에 곡 위치 fromT부터 rate 속도로 재생하도록 기준점을 잡는다 */
  startSong(leadSec = 0.5, fromT = 0, rate = 1): void {
    this.songStartCtx = this.engine.ctx.currentTime + leadSec;
    this.startPos = fromT;
    this.rate = rate;
  }

  /** 곡 시간 t의 소리를 예약할 ctx 시간 */
  ctxTimeForSong(t: number): number {
    return this.songStartCtx + (t - this.startPos) / this.rate;
  }

  /** 곡 시간 t의 소리가 실제로 "들리는" performance.now() 시각(ms, 오프셋 미적용). 자동 테스트용 */
  heardPerfMsForSong(t: number): number {
    return (this.ctxTimeForSong(t) - this.est) * 1000;
  }
}
