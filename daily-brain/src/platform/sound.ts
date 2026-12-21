// 효과음 — 외부 파일 없이 WebAudio 로 짧게 합성

let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(v: boolean): void {
  enabled = v;
}

function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12): void {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const sfx = {
  tap() {
    tone(660, 0, 0.05, 'triangle', 0.06);
  },
  correct() {
    tone(784, 0, 0.12, 'triangle');
    tone(1175, 0.09, 0.2, 'triangle');
  },
  wrong() {
    tone(220, 0, 0.18, 'square', 0.06);
    tone(185, 0.12, 0.22, 'square', 0.05);
  },
  tick() {
    tone(1000, 0, 0.03, 'sine', 0.04);
  },
  stamp() {
    tone(120, 0, 0.12, 'sine', 0.25);
    tone(90, 0.02, 0.18, 'triangle', 0.12);
  },
  fanfare() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.1));
  },
  /** iOS 는 사용자 제스처 안에서 한 번 깨워야 소리가 난다 */
  unlock() {
    ac();
  },
};
