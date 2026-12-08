// AudioContext 하나를 만들고 아이폰 오디오 잠금 해제를 담당한다.
// Phaser 사운드 시스템은 쓰지 않는다(main.ts에서 noAudio). 모든 소리는 이 ctx로만 낸다.

type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

export class AudioEngine {
  readonly ctx: AudioContext;
  readonly master: GainNode;
  readonly music: GainNode;
  readonly sfx: GainNode;
  private silentPlayed = false;
  /** 게임이 일부러 일시정지한 상태. 이때는 아무 데나 탭해도 unlock()이 오디오를 되살리지 않는다. */
  userPaused = false;
  private stateListeners = new Set<(state: string) => void>();

  constructor() {
    const Ctor: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctor({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.music = this.ctx.createGain();
    this.music.gain.value = 0.8;
    this.music.connect(this.master);
    this.sfx = this.ctx.createGain();
    this.sfx.gain.value = 1;
    this.sfx.connect(this.master);
    this.ctx.addEventListener('statechange', () => {
      for (const l of this.stateListeners) l(this.ctx.state);
    });
  }

  get running(): boolean {
    return this.ctx.state === 'running';
  }

  onStateChange(fn: (state: string) => void): () => void {
    this.stateListeners.add(fn);
    return () => this.stateListeners.delete(fn);
  }

  /**
   * 반드시 사용자 제스처(터치/클릭) 핸들러 안에서 동기적으로 호출할 것.
   * iOS: resume + 무음 버퍼 1회 재생으로 오디오 잠금 해제.
   */
  unlock(): Promise<void> {
    try {
      // Safari 16.4+: 무음 스위치가 켜져 있어도 소리 재생 (미지원 브라우저는 무시)
      const nav = navigator as AudioSessionNavigator;
      if (nav.audioSession && nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback';
    } catch {
      /* 무시 */
    }
    if (this.userPaused) return Promise.resolve();
    if (this.running && this.silentPlayed) return Promise.resolve();
    const p = this.ctx.state === 'running' ? Promise.resolve() : this.ctx.resume();
    try {
      const buf = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
      this.silentPlayed = true;
    } catch {
      /* 무시 */
    }
    return p.catch(() => undefined);
  }

  /** 게임 일시정지: 오디오 시계가 멈추므로 곡 시간도 그대로 멈춘다 */
  pause(): Promise<void> {
    this.userPaused = true;
    return this.suspend();
  }

  /** 반드시 사용자 제스처 안에서 호출 */
  resumeFromPause(): Promise<void> {
    this.userPaused = false;
    return this.unlock();
  }

  suspend(): Promise<void> {
    return this.ctx.state === 'running' ? this.ctx.suspend().catch(() => undefined) : Promise.resolve();
  }

  /** 출력 지연 추정치(초). getOutputTimestamp를 못 쓸 때의 폴백용. */
  latencyEstimate(): number {
    const c = this.ctx as AudioContext & { outputLatency?: number; baseLatency?: number };
    return (c.outputLatency || 0) + (c.baseLatency || 0);
  }
}
