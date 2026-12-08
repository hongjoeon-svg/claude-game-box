// lookahead 스케줄러: 25ms마다 깨어나 앞으로 lookahead초 안에 울릴 소리를 start(when)으로 미리 예약.
// 메인 스레드가 잠깐 멈춰도 소리는 오디오 스레드에서 정확한 시각에 난다.
// 예약된 소리는 재생마다 새로 만드는 bus(GainNode)로 보내서, 정지하면 이미 예약된 소리까지 즉시 끊는다.

import type { AudioClock } from './AudioClock';
import type { AudioEngine } from './AudioEngine';

export interface ScheduledEvent {
  /** 곡 시간(초) */
  t: number;
  play: (when: number, out: AudioNode) => void;
}

export class Scheduler {
  private events: ScheduledEvent[] = [];
  private i = 0;
  private timer = 0;
  private bus: GainNode | null = null;

  constructor(
    private readonly engine: AudioEngine,
    private readonly clock: AudioClock,
    private readonly lookahead = 0.15,
  ) {}

  /** fromT 이전 이벤트는 건너뛴다 */
  load(events: ScheduledEvent[], fromT = -Infinity): void {
    this.events = events.filter((e) => e.t >= fromT - 1e-6).sort((a, b) => a.t - b.t);
    this.i = 0;
  }

  start(): void {
    this.stop();
    this.bus = this.engine.ctx.createGain();
    this.bus.connect(this.engine.music);
    this.timer = window.setInterval(() => this.tick(), 25);
    this.tick();
  }

  stop(): void {
    if (this.timer) window.clearInterval(this.timer);
    this.timer = 0;
    if (this.bus) {
      const bus = this.bus;
      const now = this.engine.ctx.currentTime;
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.linearRampToValueAtTime(0, now + 0.02);
      window.setTimeout(() => bus.disconnect(), 100);
      this.bus = null;
    }
  }

  get output(): AudioNode | null {
    return this.bus;
  }

  /** 프레임마다 호출해도 안전 (setInterval이 밀릴 때 보조) */
  tick(): void {
    const ctx = this.engine.ctx;
    if (ctx.state !== 'running' || !this.bus) return;
    const now = ctx.currentTime;
    const horizon = now + this.lookahead;
    while (this.i < this.events.length) {
      const ev = this.events[this.i];
      const when = this.clock.ctxTimeForSong(ev.t);
      if (when > horizon) break;
      // 이미 한참 지난 소리는 버린다 (탭 복귀 직후 등)
      if (when >= now - 0.02) ev.play(Math.max(when, now), this.bus);
      this.i++;
    }
  }
}
