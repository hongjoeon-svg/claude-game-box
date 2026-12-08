// Web Audio 코드로 만드는 프로토타입 음색들. 저작권 걱정 없는 순수 합성음.
// 모든 함수는 (ctx, 출력 노드, 재생 시각 when) 을 받는다.

let noiseBuf: AudioBuffer | null = null;
function noise(ctx: BaseAudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const len = ctx.sampleRate;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return noiseBuf;
}

function env(ctx: BaseAudioContext, out: AudioNode, when: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(peak, when + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay);
  g.connect(out);
  return g;
}

function noiseBurst(ctx: BaseAudioContext, out: AudioNode, when: number, dur: number, filter: BiquadFilterType, freq: number, peak: number, q = 1): void {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = env(ctx, out, when, peak, 0.002, dur);
  src.connect(f).connect(g);
  src.start(when, Math.random() * 0.5);
  src.stop(when + dur + 0.05);
}

export function kick(ctx: BaseAudioContext, out: AudioNode, when: number, vol = 0.9): void {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(150, when);
  o.frequency.exponentialRampToValueAtTime(45, when + 0.12);
  const g = env(ctx, out, when, vol, 0.003, 0.28);
  o.connect(g);
  o.start(when);
  o.stop(when + 0.35);
}

export function snare(ctx: BaseAudioContext, out: AudioNode, when: number, vol = 0.45): void {
  noiseBurst(ctx, out, when, 0.16, 'bandpass', 1900, vol, 0.7);
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(220, when);
  o.frequency.exponentialRampToValueAtTime(160, when + 0.08);
  const g = env(ctx, out, when, vol * 0.6, 0.002, 0.09);
  o.connect(g);
  o.start(when);
  o.stop(when + 0.12);
}

export function hat(ctx: BaseAudioContext, out: AudioNode, when: number, vol = 0.18, open = false): void {
  noiseBurst(ctx, out, when, open ? 0.12 : 0.035, 'highpass', 7500, vol);
}

export function crash(ctx: BaseAudioContext, out: AudioNode, when: number, vol = 0.3): void {
  noiseBurst(ctx, out, when, 1.4, 'highpass', 4500, vol);
}

export function bass(ctx: BaseAudioContext, out: AudioNode, when: number, freq: number, dur: number, vol = 0.32): void {
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = freq;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(900, when);
  f.frequency.exponentialRampToValueAtTime(220, when + dur);
  const g = env(ctx, out, when, vol, 0.005, dur);
  o.connect(f).connect(g);
  o.start(when);
  o.stop(when + dur + 0.05);
}

export function pluck(ctx: BaseAudioContext, out: AudioNode, when: number, freq: number, vol = 0.08, dur = 0.18): void {
  const o = ctx.createOscillator();
  o.type = 'square';
  o.frequency.value = freq;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 2200;
  const g = env(ctx, out, when, vol, 0.004, dur);
  o.connect(f).connect(g);
  o.start(when);
  o.stop(when + dur + 0.05);
}

/** 메트로놈 클릭 (캘리브레이션) */
export function click(ctx: BaseAudioContext, out: AudioNode, when: number, accent = false): void {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = accent ? 1760 : 1320;
  const g = env(ctx, out, when, accent ? 0.7 : 0.5, 0.001, 0.045);
  o.connect(g);
  o.start(when);
  o.stop(when + 0.08);
}

/** 서류가 컨베이어에 올라오는 "슉" 신호음 */
export function paperCue(ctx: BaseAudioContext, out: AudioNode, when: number): void {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 2.5;
  f.frequency.setValueAtTime(1500, when);
  f.frequency.exponentialRampToValueAtTime(5200, when + 0.1);
  const g = env(ctx, out, when, 0.35, 0.01, 0.11);
  src.connect(f).connect(g);
  src.start(when, Math.random() * 0.5);
  src.stop(when + 0.2);
  pluck(ctx, out, when, 1046.5, 0.06, 0.08);
}

/** 도장 "쾅" */
export function stampHit(ctx: BaseAudioContext, out: AudioNode, when: number, strong = true): void {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(strong ? 120 : 95, when);
  o.frequency.exponentialRampToValueAtTime(40, when + 0.1);
  const g = env(ctx, out, when, strong ? 1.0 : 0.6, 0.002, 0.18);
  o.connect(g);
  o.start(when);
  o.stop(when + 0.25);
  noiseBurst(ctx, out, when, strong ? 0.09 : 0.06, 'lowpass', strong ? 2600 : 1600, strong ? 0.7 : 0.4);
}

/** 빈 탭: 도장이 벨트에 닿는 둔탁한 소리 */
export function thud(ctx: BaseAudioContext, out: AudioNode, when: number): void {
  noiseBurst(ctx, out, when, 0.05, 'lowpass', 700, 0.35);
}
