// 곡 재생 담당: 음악(생성/파일) + 추가 이벤트(신호음, 편집기 틱)를 오디오 시계에 맞춰 재생.
//   await player.load(chart)  →  player.play(fromT, rate)  →  매 프레임 player.tick()  →  player.stop()

import type { Chart } from '../rhythm/chart';
import type { AudioClock } from './AudioClock';
import type { AudioEngine } from './AudioEngine';
import { buildGeneratedEvents, loadMusicBuffer } from './music';
import { Scheduler, type ScheduledEvent } from './Scheduler';

export class SongPlayer {
  private readonly scheduler: Scheduler;
  private musicEvents: ScheduledEvent[] = [];
  private extra: ScheduledEvent[] = [];
  private buffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;
  playing = false;

  constructor(
    private readonly engine: AudioEngine,
    private readonly clock: AudioClock,
  ) {
    this.scheduler = new Scheduler(engine, clock);
  }

  async load(chart: Chart): Promise<void> {
    this.buffer = null;
    this.musicEvents = [];
    if (chart.music.type === 'file') this.buffer = await loadMusicBuffer(this.engine, chart.music.path);
    else this.musicEvents = buildGeneratedEvents(chart, this.engine.ctx);
  }

  /** 음원 파일 길이(초). 생성 음악이면 null */
  get bufferDuration(): number | null {
    return this.buffer ? this.buffer.duration : null;
  }

  /** 신호음·틱 등 음악 외 이벤트 (다음 play부터 적용) */
  setExtraEvents(events: ScheduledEvent[]): void {
    this.extra = events;
  }

  play(fromT = 0, rate = 1, leadSec = 0.5): void {
    this.stop();
    this.clock.sample();
    this.clock.startSong(leadSec, fromT, rate);
    this.scheduler.load([...this.musicEvents, ...this.extra], fromT);
    this.scheduler.start();
    const out = this.scheduler.output;
    if (this.buffer && out && fromT < this.buffer.duration) {
      const src = this.engine.ctx.createBufferSource();
      src.buffer = this.buffer;
      src.playbackRate.value = rate;
      src.connect(out);
      // 곡 시간 = 파일 위치. 음수 위치(카운트인 등)에서 시작하면 그만큼 늦게 시작
      const startAt = Math.max(0, fromT);
      src.start(this.clock.ctxTimeForSong(startAt), startAt);
      this.source = src;
    }
    this.playing = true;
  }

  stop(): void {
    this.scheduler.stop();
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        /* 이미 멈춤 */
      }
      this.source.disconnect();
      this.source = null;
    }
    this.playing = false;
  }

  tick(): void {
    if (this.playing) this.scheduler.tick();
  }
}
