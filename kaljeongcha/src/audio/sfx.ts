// =====================================================================
//  효과음 — 전부 Web Audio API 로 합성 (음원 파일 없음)
//  계속 나는 소리: 주행 소음(웅~), 모터음(위잉), 레일 이음매(덜컹), 브레이크 끼익
//  한 번 나는 소리: 안내 차임, 문 열림 딩동, 공기 빠지는 소리, 박수, 한숨, 실패 부저 …
//  iOS 는 첫 터치 이후에만 소리가 나므로 unlock() 을 첫 pointerdown 에서 호출
// =====================================================================

type AC = AudioContext;

export class Sfx {
  private ac: AC | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  enabled = true;

  // 연속음 노드
  private rumbleGain: GainNode | null = null;
  private rumbleFilter: BiquadFilterNode | null = null;
  private motorOsc: OscillatorNode | null = null;
  private motorGain: GainNode | null = null;
  private squealOsc: OscillatorNode | null = null;
  private squealGain: GainNode | null = null;
  private hissGain: GainNode | null = null;
  private lastJoint = 0;

  /** 첫 사용자 입력 때 호출 (iOS 오디오 잠금 해제) */
  unlock(): void {
    if (!this.ac) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ac = new Ctx();
      this.master = this.ac.createGain();
      this.master.gain.value = this.enabled ? 0.9 : 0;
      this.master.connect(this.ac.destination);
      this.noise = this.makeNoise();
      this.buildContinuous();
    }
    if (this.ac.state === 'suspended') void this.ac.resume();
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (this.master && this.ac) this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ac.currentTime, 0.05);
  }

  /** 앱이 백그라운드로 갈 때 */
  suspend(): void {
    if (this.ac && this.ac.state === 'running') void this.ac.suspend();
  }

  private makeNoise(): AudioBuffer {
    const ac = this.ac!;
    const len = ac.sampleRate * 2;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    // 약간 분홍빛 노이즈 (덜 거칠게)
    let b = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b = 0.97 * b + 0.03 * w;
      d[i] = w * 0.35 + b * 2.2;
    }
    return buf;
  }

  private buildContinuous(): void {
    const ac = this.ac!;
    // 주행 웅웅 소리: 노이즈 → 저역 필터
    const src = ac.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    this.rumbleFilter = ac.createBiquadFilter();
    this.rumbleFilter.type = 'lowpass';
    this.rumbleFilter.frequency.value = 150;
    this.rumbleGain = ac.createGain();
    this.rumbleGain.gain.value = 0;
    src.connect(this.rumbleFilter).connect(this.rumbleGain).connect(this.master!);
    src.start();

    // 모터(인버터) 위잉 소리
    this.motorOsc = ac.createOscillator();
    this.motorOsc.type = 'sawtooth';
    this.motorOsc.frequency.value = 100;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 6;
    bp.frequency.value = 900;
    this.motorGain = ac.createGain();
    this.motorGain.gain.value = 0;
    this.motorOsc.connect(bp).connect(this.motorGain).connect(this.master!);
    this.motorOsc.start();

    // 브레이크 끼익 (고음 + 떨림)
    this.squealOsc = ac.createOscillator();
    this.squealOsc.type = 'sine';
    this.squealOsc.frequency.value = 3100;
    const lfo = ac.createOscillator();
    lfo.frequency.value = 9;
    const lfoGain = ac.createGain();
    lfoGain.gain.value = 60;
    lfo.connect(lfoGain).connect(this.squealOsc.frequency);
    lfo.start();
    this.squealGain = ac.createGain();
    this.squealGain.gain.value = 0;
    this.squealOsc.connect(this.squealGain).connect(this.master!);
    this.squealOsc.start();

    // 브레이크 마찰 쉬익
    const hsrc = ac.createBufferSource();
    hsrc.buffer = this.noise;
    hsrc.loop = true;
    const hp = ac.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 2500;
    hp.Q.value = 0.8;
    this.hissGain = ac.createGain();
    this.hissGain.gain.value = 0;
    hsrc.connect(hp).connect(this.hissGain).connect(this.master!);
    hsrc.start();
  }

  /**
   * 매 프레임: 속도(m/s)·브레이크(0~1)·누적 거리로 연속음 갱신
   * active=false 면 (메뉴 등) 조용히
   */
  drive(speed: number, brake: number, odometer: number, active: boolean): void {
    const ac = this.ac;
    if (!ac || !this.rumbleGain) return;
    const t = ac.currentTime;
    const v = active ? speed : 0;
    const k = 0.08;
    this.rumbleGain.gain.setTargetAtTime(active ? 0.05 + Math.min(0.22, v * 0.009) : 0, t, k);
    this.rumbleFilter!.frequency.setTargetAtTime(110 + v * 14, t, k);
    // 모터음: 저속에서 음이 오르내리는 전동차 느낌
    this.motorOsc!.frequency.setTargetAtTime(70 + v * 11, t, k);
    this.motorGain!.gain.setTargetAtTime(active && v > 0.2 ? 0.012 + Math.min(0.03, v * 0.0012) : 0, t, k);
    // 끼익: 브레이크 + 느릴수록 큼
    const lowSpeed = v > 0.05 ? Math.max(0, 1 - v / 9) : 0;
    this.squealGain!.gain.setTargetAtTime(active ? Math.pow(brake, 1.3) * lowSpeed * 0.045 : 0, t, 0.05);
    this.squealOsc!.frequency.setTargetAtTime(2900 + v * 40, t, 0.1);
    this.hissGain!.gain.setTargetAtTime(active && v > 0.05 ? brake * 0.06 * Math.min(1, v / 3) : 0, t, 0.05);
    // 레일 이음매 덜컹 (18m 마다, 앞뒤 대차 두 번)
    if (active && v > 1) {
      const joint = Math.floor(odometer / 18);
      if (joint !== this.lastJoint) {
        this.lastJoint = joint;
        const gap = Math.min(0.35, 2.2 / v);
        this.thump(0, Math.min(0.5, 0.15 + v * 0.012));
        this.thump(gap, Math.min(0.45, 0.12 + v * 0.01));
      }
    } else {
      this.lastJoint = Math.floor(odometer / 18);
    }
  }

  private now(): number {
    return this.ac ? this.ac.currentTime : 0;
  }

  private ok(): boolean {
    return !!this.ac && this.enabled;
  }

  private noiseBurst(at: number, dur: number, type: BiquadFilterType, freq: number, gain: number, q = 1): void {
    const ac = this.ac!;
    const src = ac.createBufferSource();
    src.buffer = this.noise;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ac.createGain();
    const t = this.now() + at;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master!);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  private tone(at: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine', slideTo?: number): void {
    const ac = this.ac!;
    const o = ac.createOscillator();
    o.type = type;
    const t = this.now() + at;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** 종소리 같은 음 (배음 섞음) */
  private bell(at: number, freq: number, dur: number, gain: number): void {
    this.tone(at, freq, dur, gain, 'sine');
    this.tone(at, freq * 2, dur * 0.6, gain * 0.35, 'sine');
    this.tone(at, freq * 3.01, dur * 0.3, gain * 0.12, 'sine');
  }

  private thump(at: number, gain: number): void {
    if (!this.ok()) return;
    this.noiseBurst(at, 0.09, 'lowpass', 260, gain, 0.7);
    this.tone(at, 70, 0.08, gain * 0.5, 'sine', 45);
  }

  // ---------------- 한 번 나는 소리 ----------------

  /** UI 버튼 */
  click(): void {
    if (!this.ok()) return;
    this.tone(0, 1400, 0.05, 0.05, 'triangle', 900);
  }

  /** 브레이크 핸들 누름 (짧은 공기 소리) */
  brakeOn(): void {
    if (!this.ok()) return;
    this.noiseBurst(0, 0.12, 'highpass', 3000, 0.05);
    this.tone(0, 220, 0.04, 0.04, 'square', 160);
  }

  /** 안내 방송 차임 (직접 만든 4음 아르페지오) */
  announce(): void {
    if (!this.ok()) return;
    const notes = [659.25, 783.99, 987.77, 1318.5]; // E5 G5 B5 E6
    notes.forEach((f, i) => this.bell(i * 0.16, f, 0.9, 0.07));
  }

  /** 정차: 공기 빠지는 "칙~" */
  airRelease(): void {
    if (!this.ok()) return;
    this.noiseBurst(0.05, 0.7, 'highpass', 1800, 0.09);
    this.thump(0, 0.3);
  }

  /** 문 열림 딩동 + 문 미끄러지는 소리 */
  doors(): void {
    if (!this.ok()) return;
    this.bell(0, 880, 0.7, 0.08);
    this.bell(0.28, 698.46, 0.9, 0.08);
    this.noiseBurst(0.05, 0.45, 'bandpass', 700, 0.04, 0.6);
  }

  /** 칼정차 팡파르 + 박수 */
  kal(combo: number): void {
    if (!this.ok()) return;
    const base = 523.25 * Math.pow(2, Math.min(combo, 6) / 12);
    [1, 1.25, 1.5, 2].forEach((m, i) => this.tone(i * 0.07, base * m, 0.35, 0.07, 'triangle'));
    this.tone(0.3, base * 2.5, 0.5, 0.05, 'sine');
    this.applause(0.25, 1.3, 26);
  }

  good(): void {
    if (!this.ok()) return;
    this.tone(0, 660, 0.18, 0.07, 'triangle');
    this.tone(0.09, 880, 0.3, 0.07, 'triangle');
    this.applause(0.2, 0.7, 8);
  }

  meh(): void {
    if (!this.ok()) return;
    this.tone(0, 392, 0.25, 0.06, 'triangle', 370);
  }

  /** 실패 부저 + 한숨 */
  fail(): void {
    if (!this.ok()) return;
    this.tone(0, 220, 0.25, 0.06, 'square', 200);
    this.tone(0.28, 185, 0.4, 0.06, 'square', 150);
    this.sigh(0.55);
  }

  /** 승객 한숨 "하아…" (노이즈 + 내려가는 필터) */
  sigh(at = 0): void {
    if (!this.ok()) return;
    const ac = this.ac!;
    const src = ac.createBufferSource();
    src.buffer = this.noise;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 3;
    const g = ac.createGain();
    const t = this.now() + at;
    f.frequency.setValueAtTime(1400, t);
    f.frequency.exponentialRampToValueAtTime(500, t + 0.9);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1);
    src.connect(f).connect(g).connect(this.master!);
    src.start(t, Math.random());
    src.stop(t + 1.1);
  }

  /** 박수 (짧은 노이즈 여러 개) */
  applause(at: number, dur: number, n: number): void {
    if (!this.ok()) return;
    for (let i = 0; i < n; i++) {
      const tt = at + Math.random() * dur;
      this.noiseBurst(tt, 0.05, 'bandpass', 1500 + Math.random() * 1500, 0.05 + Math.random() * 0.04, 1.2);
    }
  }

  /** 급정거 승객: 쿵 + 웅성 */
  stumble(): void {
    if (!this.ok()) return;
    this.thump(0, 0.6);
    this.thump(0.12, 0.4);
    this.noiseBurst(0.05, 0.5, 'bandpass', 900, 0.05, 2);
  }

  /** ATC 비상제동 경보 */
  emergency(): void {
    if (!this.ok()) return;
    for (let i = 0; i < 4; i++) this.tone(i * 0.22, 1046.5, 0.15, 0.05, 'square');
  }
}

export const sfx = new Sfx();
