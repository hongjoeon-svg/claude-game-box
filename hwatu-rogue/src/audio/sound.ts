// 효과음·배경음. 음원 파일 없이 Web Audio 로 직접 합성 → 완전 오프라인, 용량 0.
// 직접 만든 음원으로 바꾸려면 src/data/sound-manifest.json 에 이름 → 파일을 적고
// public/assets/sfx/ 에 파일을 넣으면 그 소리만 파일로 재생됨 (없으면 합성음).
import manifest from '../data/sound-manifest.json';

export type SfxName =
  | 'click'
  | 'deal'
  | 'place'
  | 'flip'
  | 'capture'
  | 'chip'
  | 'mult'
  | 'xmult'
  | 'total'
  | 'clear'
  | 'fail'
  | 'buy'
  | 'sell'
  | 'boss'
  | 'jjok'
  | 'ppeok'
  | 'ttadak'
  | 'ending'
  | 'error';

// 가야금 느낌의 5음계 (D 평조 계열)
const PENTA = [293.66, 329.63, 392.0, 440.0, 493.88];
const note = (step: number) => PENTA[((step % 5) + 5) % 5] * Math.pow(2, Math.floor(step / 5));

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuf: AudioBuffer | null = null;
  private files = new Map<string, AudioBuffer>();
  private musicTimer: number | null = null;
  sfxOn = true;
  musicOn = true;

  /** 첫 터치 때 호출 (iOS 는 사용자 입력 안에서만 오디오가 켜짐) */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.22;
      this.musicBus.connect(this.master);
      void this.loadFiles();
      if (this.musicOn) this.startMusic();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private async loadFiles() {
    const base = (manifest as { basePath: string }).basePath;
    for (const [name, file] of Object.entries((manifest as { sounds: Record<string, string> }).sounds)) {
      try {
        const res = await fetch(base + file);
        if (!res.ok) continue;
        this.files.set(name, await this.ctx!.decodeAudioData(await res.arrayBuffer()));
      } catch {
        /* 파일이 없거나 깨졌으면 합성음 사용 */
      }
    }
  }

  setSfx(on: boolean) {
    this.sfxOn = on;
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    if (on && this.ctx) this.startMusic();
    else this.stopMusic();
  }

  // ───────────────────────── 합성 재료 ─────────────────────────

  private noise(): AudioBuffer {
    if (!this.noiseBuf) {
      const len = this.ctx!.sampleRate * 0.5;
      this.noiseBuf = this.ctx!.createBuffer(1, len, this.ctx!.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuf;
  }

  /** 카드가 담요에 '탁' 닿는 소리: 짧은 잡음 + 저역 통과 */
  private slap(t: number, vol = 0.5, freq = 1800, dur = 0.07, bus = this.sfxBus) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise();
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t, Math.random() * 0.3, dur + 0.02);
  }

  /** 뜯는 현 소리 (가야금 흉내): 삼각파 + 빠른 감쇠 + 살짝 내려가는 음정 */
  private pluck(t: number, freq: number, vol = 0.3, dur = 0.5, bus = this.sfxBus, type: OscillatorType = 'triangle') {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq * 1.01, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + 0.05);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** 북 소리: 낮은 사인파가 빠르게 내려감 */
  private drum(t: number, vol = 0.6, from = 160, to = 50, dur = 0.25) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // ───────────────────────── 재생 ─────────────────────────

  /** step: 점수 연출 중 몇 번째인지 (갈수록 음이 올라감) */
  play(name: SfxName, step = 0) {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== 'running') return;
    const file = this.files.get(name);
    if (file) {
      const src = this.ctx.createBufferSource();
      src.buffer = file;
      src.connect(this.sfxBus);
      src.start();
      return;
    }
    const t = this.ctx.currentTime + 0.005;
    switch (name) {
      case 'click':
        this.slap(t, 0.15, 3500, 0.03);
        break;
      case 'deal':
        this.slap(t, 0.18, 2500, 0.04);
        break;
      case 'place':
        this.slap(t, 0.55, 1500, 0.08);
        this.drum(t, 0.15, 120, 60, 0.08);
        break;
      case 'flip':
        this.slap(t, 0.3, 4000, 0.05);
        break;
      case 'capture':
        this.slap(t, 0.5, 1400, 0.07);
        this.slap(t + 0.07, 0.4, 1800, 0.06);
        break;
      case 'chip':
        this.pluck(t, note(5 + Math.min(step, 14)), 0.22, 0.25);
        break;
      case 'mult':
        this.pluck(t, note(3 + Math.min(step, 14)) / 2, 0.3, 0.4, this.sfxBus, 'square');
        break;
      case 'xmult':
        this.pluck(t, note(8 + Math.min(step, 10)) / 2, 0.3, 0.5, this.sfxBus, 'sawtooth');
        this.drum(t, 0.4, 200, 80, 0.2);
        break;
      case 'total':
        [0, 2, 4, 7].forEach((s, i) => this.pluck(t + i * 0.06, note(10 + s), 0.18, 0.4));
        break;
      case 'clear':
        [0, 1, 2, 3, 4, 5, 7].forEach((s, i) => this.pluck(t + i * 0.08, note(5 + s), 0.25, 0.8));
        this.drum(t, 0.5);
        break;
      case 'ending':
        [0, 2, 4, 5, 7, 9, 10, 12].forEach((s, i) => this.pluck(t + i * 0.11, note(5 + s), 0.25, 1.2));
        [0, 0.44, 0.88].forEach((d) => this.drum(t + d, 0.6));
        break;
      case 'fail':
        [4, 2, 0, -3].forEach((s, i) => this.pluck(t + i * 0.16, note(5 + s), 0.25, 0.7));
        break;
      case 'buy':
        this.pluck(t, 1318, 0.15, 0.15, this.sfxBus, 'sine');
        this.pluck(t + 0.07, 1760, 0.15, 0.3, this.sfxBus, 'sine');
        break;
      case 'sell':
        this.pluck(t, 1760, 0.15, 0.15, this.sfxBus, 'sine');
        this.pluck(t + 0.07, 1318, 0.15, 0.3, this.sfxBus, 'sine');
        break;
      case 'boss':
        this.drum(t, 0.7, 120, 40, 0.5);
        this.drum(t + 0.3, 0.7, 120, 40, 0.5);
        this.pluck(t + 0.3, note(-5), 0.2, 1.2, this.sfxBus, 'sawtooth');
        break;
      case 'jjok':
        this.drum(t, 0.6, 220, 90, 0.15);
        this.pluck(t + 0.05, note(12), 0.2, 0.3);
        break;
      case 'ppeok':
        this.drum(t, 0.7, 90, 40, 0.35);
        this.slap(t, 0.5, 600, 0.2);
        break;
      case 'ttadak':
        this.drum(t, 0.6, 220, 90, 0.12);
        this.drum(t + 0.12, 0.6, 260, 100, 0.12);
        this.pluck(t + 0.12, note(14), 0.2, 0.4);
        break;
      case 'error':
        this.pluck(t, 180, 0.15, 0.15, this.sfxBus, 'square');
        break;
    }
  }

  // ───────────────────────── 배경음 ─────────────────────────
  // 5음계 현을 느리게 뜯는 잔잔한 배경음. 매번 조금씩 다르게 흘러감.

  private startMusic() {
    if (this.musicTimer !== null || !this.ctx) return;
    let step = 5;
    let beat = 0;
    const tick = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime + 0.05;
      if (beat % 8 === 0) this.pluck(t, note(-5 + (Math.floor(beat / 8) % 2 ? 3 : 0)), 0.35, 2.5, this.musicBus, 'sine');
      if (Math.random() < 0.7) {
        step = Math.max(2, Math.min(12, step + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
        this.pluck(t, note(step), 0.25, 1.4, this.musicBus);
        if (Math.random() < 0.2) this.pluck(t + 0.18, note(step + 2), 0.15, 1.0, this.musicBus);
      }
      beat++;
    };
    this.musicTimer = window.setInterval(tick, 420);
  }

  private stopMusic() {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }
}

export const sound = new SoundEngine();
