// ─────────────────────────────────────────────────────────────
// 효과음: Web Audio로 직접 합성 (외부 사운드 파일 없음)
// iOS는 사용자 터치 이후에만 소리가 나므로 첫 터치에서 unlock() 호출
// ─────────────────────────────────────────────────────────────
type Wave = OscillatorType;

class Sfx {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private lastBrush = 0;
  enabled = true;

  unlock() {
    if (!this.ac) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ac = new AC();
      this.master = this.ac.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ac.destination);
      // 붓 소리용 화이트 노이즈
      const len = this.ac.sampleRate * 0.5;
      this.noiseBuf = this.ac.createBuffer(1, len, this.ac.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ac.state === 'suspended') void this.ac.resume();
  }

  private tone(freq: number, dur: number, type: Wave = 'sine', vol = 0.2, slideTo?: number, delay = 0) {
    if (!this.enabled || !this.ac || !this.master) return;
    const t = this.ac.currentTime + delay;
    const o = this.ac.createOscillator();
    const g = this.ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, freq: number, q = 1, delay = 0) {
    if (!this.enabled || !this.ac || !this.master || !this.noiseBuf) return;
    const t = this.ac.currentTime + delay;
    const src = this.ac.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur + 0.02);
  }

  tap() { this.tone(720, 0.07, 'triangle', 0.18, 900); }
  pick() { this.tone(420, 0.12, 'sine', 0.3, 1100); this.tone(1400, 0.06, 'sine', 0.08, undefined, 0.07); }
  /** 칠하는 중 — 너무 자주 울리지 않게 간격 제한 */
  brush(speed: number) {
    const now = performance.now();
    if (now - this.lastBrush < 70) return;
    this.lastBrush = now;
    this.noise(0.09, Math.min(0.12, 0.03 + speed * 0.004), 2400 + Math.random() * 1200, 0.8);
  }
  fill() { this.noise(0.35, 0.18, 900, 0.6); this.tone(300, 0.3, 'sine', 0.12, 700); }
  undo() { this.tone(600, 0.1, 'triangle', 0.16, 300); }
  plop() { this.tone(180, 0.14, 'sine', 0.35, 90); this.noise(0.08, 0.06, 500); }
  lift() { this.tone(300, 0.1, 'sine', 0.15, 520); }
  tick() { this.tone(1000, 0.05, 'square', 0.06); }
  whoosh() { this.noise(0.3, 0.12, 1400, 0.5); }
  drum(i: number) { this.noise(0.06, 0.14, 180 + (i % 2) * 60, 2); }
  count() { this.tone(900, 0.03, 'square', 0.04); }
  stamp() { this.tone(110, 0.2, 'sine', 0.5, 50); this.noise(0.15, 0.25, 300, 0.7); }
  fanfare(stars: number) {
    const notes = stars >= 3 ? [523, 659, 784, 1047] : stars === 2 ? [523, 659, 784] : stars === 1 ? [523, 659] : [392, 330];
    notes.forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.22, undefined, i * 0.11));
  }
  buzz() { this.tone(160, 0.35, 'sawtooth', 0.12, 110); }
}

export const sfx = new Sfx();
