// 사운드: 효과음 + 배경음악
// 지금은 Web Audio로 즉석 합성한 플레이스홀더 소리. 나중에 진짜 음원으로 바꾸려면
// SOUND_FILES 에 경로만 넣으면 됩니다 (예: tap: 'sfx/tap.mp3'). 합성음 대신 그 파일을 재생해요.
import { settings } from './settings';
import { isNative, nativeHaptic } from './native';

export type SfxKey =
  | 'tap' | 'place' | 'remove' | 'error' | 'bell' | 'pop' | 'toast'
  | 'boot_ok' | 'boot_click' | 'boot_bang' | 'boot_beep' | 'boot_heat' | 'boot_nodisk' | 'clunk'
  | 'coin' | 'cash' | 'star' | 'sad' | 'unlock' | 'test' | 'clean' | 'buy' | 'quick' | 'morning' | 'close';

export type BgmKey = 'shop' | 'office' | 'title';

/** 진짜 음원으로 교체할 때 경로를 넣어 주세요 (public/ 폴더 기준) */
export const SOUND_FILES: Partial<Record<SfxKey | `bgm_${BgmKey}`, string>> = {};

type Wave = OscillatorType;

class AudioEngine {
  private ctx?: AudioContext;
  private master?: GainNode;
  private sfxBus?: GainNode;
  private bgmBus?: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private noise?: AudioBuffer;
  private bgm?: { key: BgmKey; timer: number; step: number; next: number; src?: AudioBufferSourceNode };
  private wantBgm?: BgmKey;
  private last = new Map<SfxKey, number>();

  /** 첫 터치 때 호출 (iOS는 사용자 입력 안에서만 소리를 켤 수 있음) */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.bgmBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      this.bgmBus.connect(this.master);
      this.applyVolumes();
      void this.loadFiles();
      // 무음 한 번 재생 (iOS 잠금 해제)
      const b = this.ctx.createBuffer(1, 1, 22050);
      const s = this.ctx.createBufferSource();
      s.buffer = b; s.connect(this.master); s.start(0);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (this.wantBgm && !this.bgm) this.playBgm(this.wantBgm);
  }

  /** 앱이 백그라운드로 가면 멈추고, 돌아오면 다시 */
  setPaused(paused: boolean) {
    if (!this.ctx) return;
    if (paused) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  applyVolumes() {
    if (!this.sfxBus || !this.bgmBus) return;
    this.sfxBus.gain.value = settings.get().sfx ? 0.9 : 0;
    this.bgmBus.gain.value = settings.get().bgm ? 0.32 : 0;
  }

  private async loadFiles() {
    const ctx = this.ctx!;
    await Promise.all(Object.entries(SOUND_FILES).map(async ([k, url]) => {
      try {
        const res = await fetch(url!);
        this.buffers.set(k, await ctx.decodeAudioData(await res.arrayBuffer()));
      } catch { /* 파일이 없으면 합성음 사용 */ }
    }));
  }

  // ── 합성 도구 ──

  private tone(freq: number, dur: number, o: { type?: Wave; vol?: number; at?: number; to?: number; attack?: number; bus?: GainNode } = {}) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + (o.at ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    const v = o.vol ?? 0.2;
    const a = o.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(o.bus ?? this.sfxBus!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noiseBuffer(): AudioBuffer {
    if (!this.noise) {
      const ctx = this.ctx!;
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noise;
  }

  private hiss(dur: number, o: { vol?: number; at?: number; freq?: number; q?: number } = {}) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + (o.at ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = o.freq ?? 1200;
    f.Q.value = o.q ?? 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(o.vol ?? 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxBus!);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private notes(seq: [number, number][], o: { type?: Wave; vol?: number; gap?: number } = {}) {
    let at = 0;
    for (const [f, d] of seq) {
      if (f > 0) this.tone(f, d * 1.6, { type: o.type ?? 'triangle', vol: o.vol ?? 0.16, at });
      at += d + (o.gap ?? 0);
    }
  }

  // ── 효과음 ──

  play(key: SfxKey) {
    if (!this.ctx || !settings.get().sfx || this.ctx.state !== 'running') return;
    // 같은 소리가 너무 촘촘히 겹치지 않게
    const now = performance.now();
    if (now - (this.last.get(key) ?? 0) < 40) return;
    this.last.set(key, now);
    const file = this.buffers.get(key);
    if (file) {
      const s = this.ctx.createBufferSource();
      s.buffer = file; s.connect(this.sfxBus!); s.start();
      return;
    }
    const N = { C5: 523, D5: 587, E5: 659, F5: 698, G5: 784, A5: 880, B5: 988, C6: 1047, E6: 1319, G6: 1568, G4: 392, C4: 262, E4: 330, A4: 440 };
    switch (key) {
      case 'tap': this.tone(900, 0.05, { type: 'triangle', vol: 0.08, to: 700 }); break;
      case 'pop': this.tone(600, 0.08, { type: 'sine', vol: 0.12, to: 1100 }); break;
      case 'place':
        this.tone(220, 0.07, { type: 'square', vol: 0.06, to: 120 });
        this.tone(1400, 0.06, { type: 'triangle', vol: 0.08, at: 0.03 });
        break;
      case 'remove': this.tone(500, 0.1, { type: 'triangle', vol: 0.1, to: 260 }); break;
      case 'error': this.tone(220, 0.12, { type: 'square', vol: 0.07 }); this.tone(180, 0.16, { type: 'square', vol: 0.07, at: 0.12 }); break;
      case 'toast': this.tone(N.E5, 0.08, { type: 'sine', vol: 0.07 }); break;
      case 'bell':
        this.tone(N.E6, 0.9, { type: 'sine', vol: 0.12 });
        this.tone(N.C6, 1.1, { type: 'sine', vol: 0.1, at: 0.14 });
        this.tone(N.E6 * 2.01, 0.4, { type: 'sine', vol: 0.03 });
        break;
      case 'boot_ok':
        this.hiss(1.4, { vol: 0.05, freq: 400, q: 0.5 }); // 팬 도는 소리
        this.tone(1000, 0.15, { type: 'square', vol: 0.05, at: 0.3 }); // 삑
        break;
      case 'boot_click': this.tone(140, 0.03, { type: 'square', vol: 0.1 }); this.hiss(0.04, { vol: 0.1, freq: 3000 }); break;
      case 'boot_bang': this.hiss(0.6, { vol: 0.45, freq: 700, q: 0.4 }); this.tone(90, 0.4, { type: 'sawtooth', vol: 0.2, to: 40 }); break;
      case 'boot_beep': this.tone(950, 0.5, { type: 'square', vol: 0.06 }); this.tone(950, 0.12, { type: 'square', vol: 0.06, at: 0.6 }); this.tone(950, 0.12, { type: 'square', vol: 0.06, at: 0.8 }); break;
      case 'boot_heat': this.tone(300, 1.3, { type: 'sawtooth', vol: 0.04, to: 900 }); this.tone(160, 0.4, { type: 'sine', vol: 0.15, at: 1.3, to: 40 }); break;
      case 'boot_nodisk': this.tone(330, 0.25, { type: 'triangle', vol: 0.12 }); this.tone(247, 0.4, { type: 'triangle', vol: 0.12, at: 0.25 }); break;
      case 'clunk': this.tone(110, 0.15, { type: 'square', vol: 0.12, to: 60 }); this.hiss(0.1, { vol: 0.15, freq: 500 }); break;
      case 'coin': this.tone(N.B5, 0.07, { type: 'square', vol: 0.05 }); this.tone(N.E6, 0.25, { type: 'square', vol: 0.05, at: 0.07 }); break;
      case 'cash':
        this.hiss(0.08, { vol: 0.15, freq: 2500 });
        this.tone(N.C6, 0.12, { type: 'triangle', vol: 0.12, at: 0.06 });
        this.tone(N.E6, 0.12, { type: 'triangle', vol: 0.12, at: 0.14 });
        this.tone(N.G6, 0.4, { type: 'triangle', vol: 0.12, at: 0.22 });
        break;
      case 'star': this.tone(N.A5, 0.18, { type: 'triangle', vol: 0.12, to: N.E6 }); break;
      case 'sad': this.notes([[N.E5, 0.18], [N.C5 * 0.94, 0.18], [N.A4 * 0.94, 0.4]], { type: 'triangle', vol: 0.11 }); break;
      case 'unlock': this.notes([[N.C5, 0.09], [N.E5, 0.09], [N.G5, 0.09], [N.C6, 0.3]], { type: 'square', vol: 0.06 }); break;
      case 'test': this.tone(1800, 0.06, { type: 'square', vol: 0.04 }); this.tone(1800, 0.06, { type: 'square', vol: 0.04, at: 0.12 }); break;
      case 'clean': this.hiss(0.5, { vol: 0.12, freq: 4000, q: 0.3 }); break;
      case 'buy': this.notes([[N.G5, 0.07], [N.C6, 0.2]], { type: 'square', vol: 0.06 }); break;
      case 'quick': this.tone(300, 0.25, { type: 'sawtooth', vol: 0.05, to: 500 }); this.tone(N.A5, 0.15, { type: 'triangle', vol: 0.1, at: 0.25 }); break;
      case 'morning': this.notes([[N.G4, 0.14], [N.C5, 0.14], [N.E5, 0.14], [N.G5, 0.4]], { type: 'triangle', vol: 0.12 }); break;
      case 'close': this.notes([[N.G5, 0.18], [N.E5, 0.18], [N.C5, 0.5]], { type: 'triangle', vol: 0.11 }); break;
    }
  }

  // ── 배경음악: 짧은 코드 진행을 반복 재생하는 미니 시퀀서 ──

  playBgm(key: BgmKey) {
    this.wantBgm = key;
    if (!this.ctx) return; // 첫 터치 후 시작
    if (this.bgm?.key === key) return;
    this.stopBgm();
    const file = this.buffers.get(`bgm_${key}`);
    if (file) {
      const src = this.ctx.createBufferSource();
      src.buffer = file; src.loop = true; src.connect(this.bgmBus!); src.start();
      this.bgm = { key, timer: 0, step: 0, next: 0, src };
      return;
    }
    const song = SONGS[key];
    const stepDur = 60 / song.bpm / 2; // 8분음표
    const state = { key, timer: 0, step: 0, next: this.ctx.currentTime + 0.1 };
    const tick = () => {
      const ctx = this.ctx!;
      // 0.3초 앞까지 미리 예약
      while (state.next < ctx.currentTime + 0.3) {
        const bar = Math.floor(state.step / 8) % song.chords.length;
        const i = state.step % 8;
        const chord = song.chords[bar];
        const at = state.next - ctx.currentTime;
        if (i === 0 || i === 4) this.tone(chord[0] / 2, stepDur * 3.5, { type: 'triangle', vol: 0.22, at, bus: this.bgmBus });
        const arp = song.arp[i];
        if (arp >= 0) this.tone(chord[arp % chord.length] * (arp >= chord.length ? 2 : 1), stepDur * 1.8, { type: song.lead, vol: 0.07, at, attack: 0.01, bus: this.bgmBus });
        if (song.hat && i % 2 === 1) this.hissBgm(at);
        state.next += stepDur;
        state.step++;
      }
    };
    tick();
    state.timer = window.setInterval(tick, 100);
    this.bgm = state;
  }

  private hissBgm(at: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    const f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.025, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f).connect(g).connect(this.bgmBus!);
    src.start(t); src.stop(t + 0.06);
  }

  stopBgm() {
    if (!this.bgm) return;
    clearInterval(this.bgm.timer);
    this.bgm.src?.stop();
    this.bgm = undefined;
  }
}

// 코드 = [근음, 3음, 5음, 7음] 주파수
const C = [261.6, 329.6, 392.0, 493.9], Am = [220.0, 261.6, 329.6, 392.0], F = [174.6, 220.0, 261.6, 329.6], G = [196.0, 246.9, 293.7, 349.2];
const Dm = [146.8, 174.6, 220.0, 261.6], Em = [164.8, 196.0, 246.9, 293.7];
const SONGS: Record<BgmKey, { bpm: number; chords: number[][]; arp: number[]; lead: Wave; hat: boolean }> = {
  // 가게: 통통 튀는 시티팝풍
  shop: { bpm: 104, chords: [F, G, Em, Am, Dm, G, C, C], arp: [0, 2, 4, 2, 1, 3, 4, -1], lead: 'triangle', hat: true },
  // 사무실(아침·정산): 느긋한 로파이
  office: { bpm: 76, chords: [C, Am, F, G], arp: [0, -1, 2, 3, -1, 2, 1, -1], lead: 'sine', hat: false },
  title: { bpm: 90, chords: [C, Em, F, G], arp: [0, 1, 2, 4, 2, 1, 3, -1], lead: 'triangle', hat: false },
};

export const audio = new AudioEngine();
export const sfx = (k: SfxKey) => audio.play(k);

/** 진동: 아이폰 앱은 탭틱 엔진, 브라우저는 지원하는 기기만 (아이폰 사파리는 미지원) */
export function haptic(kind: 'light' | 'medium' | 'success' | 'error') {
  if (!settings.get().haptics) return;
  if (isNative) { nativeHaptic(kind); return; }
  const pattern = { light: 8, medium: 18, success: [10, 40, 18], error: [30, 50, 30] }[kind];
  try { navigator.vibrate?.(pattern); } catch { /* 무시 */ }
}
