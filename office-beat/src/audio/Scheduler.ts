// lookahead 스케줄러: 25ms마다 깨어나 앞으로 lookahead초 안에 울릴 소리를 start(when)으로 미리 예약.
// 메인 스레드가 잠깐 멈춰도 소리는 오디오 스레드에서 정확한 시각에 난다.

import type { AudioClock } from './AudioClock';
import type { AudioEngine } from './AudioEngine';

export interface ScheduledEvent {
  /** 곡 시간(초) */
  t: number;
  play: (when: number) => void;
}

export class Scheduler {
  private events: ScheduledEvent[] = [];
  private i = 0;
  private timer = 0;

  constructor(
    private readonly engine: AudioEngine,
    private readonly clock: AudioClock,
    private readonly lookahead = 0.15,
  ) {}

  load(events: ScheduledEvent[]): void {
    this.events = [...events].sort((a, b) => a.t - b.t);
    this.i = 0;
  }

  start(): void {
    this.stop();
    this.timer = window.setInterval(() => this.tick(), 25);
    this.tick();
  }

  stop(): void {
    if (this.timer) window.clearInterval(this.timer);
    this.timer = 0;
  }

  /** 프레임마다 호출해도 안전 (setInterval이 밀릴 때 보조) */
  tick(): void {
    const ctx = this.engine.ctx;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const horizon = now + this.lookahead;
    while (this.i < this.events.length) {
      const ev = this.events[this.i];
      const when = this.clock.ctxTimeForSong(ev.t);
      if (when > horizon) break;
      // 이미 한참 지난 소리는 버린다 (탭 복귀 직후 등)
      if (when >= now - 0.02) ev.play(Math.max(when, now));
      this.i++;
    }
  }
}
