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

// ───────── 3단계: 악기 ─────────

function tone(ctx: BaseAudioContext, out: AudioNode, when: number, type: OscillatorType, freq: number, vol: number, attack: number, decay: number, detune = 0): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.detune.value = detune;
  const g = env(ctx, out, when, vol, attack, decay);
  o.connect(g);
  o.start(when);
  o.stop(when + attack + decay + 0.05);
  return o;
}

/** 전자 피아노 (엘리베이터 음악) */
export function rhodes(ctx: BaseAudioContext, out: AudioNode, when: number, freq: number, dur = 0.6, vol = 0.07): void {
  tone(ctx, out, when, 'sine', freq, vol, 0.006, dur);
  tone(ctx, out, when, 'sine', freq * 2, vol * 0.35, 0.003, dur * 0.4);
  tone(ctx, out, when, 'triangle', freq, vol * 0.3, 0.004, dur * 0.25, 7);
}

export function shaker(ctx: BaseAudioContext, out: AudioNode, when: number, vol = 0.07): void {
  noiseBurst(ctx, out, when, 0.05, 'bandpass', 6500, vol, 1.5);
}

/** 림샷 (보사노바 클라베) */
export function rim(ctx: BaseAudioContext, out: AudioNode, when: number, vol = 0.18): void {
  tone(ctx, out, when, 'triangle', 1750, vol, 0.001, 0.03);
  noiseBurst(ctx, out, when, 0.02, 'bandpass', 3200, vol * 0.8, 3);
}

/** 아코디언풍 리드 (트로트) */
export function reed(ctx: BaseAudioContext, out: AudioNode, when: number, freq: number, dur: number, vol = 0.05): void {
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 2400;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(vol, when + 0.03);
  g.gain.setValueAtTime(vol, when + Math.max(0.03, dur - 0.05));
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.04);
  f.connect(g).connect(out);
  for (const d of [-9, 9]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = freq;
    o.detune.value = d;
    o.connect(f);
    o.start(when);
    o.stop(when + dur + 0.08);
  }
}

/** 피치카토 (살금살금) */
export function pizz(ctx: BaseAudioContext, out: AudioNode, when: number, freq: number, vol = 0.18): void {
  tone(ctx, out, when, 'triangle', freq, vol, 0.002, 0.14);
  tone(ctx, out, when, 'sine', freq * 2, vol * 0.3, 0.002, 0.06);
}

/** 클라비넷풍 (펑크) */
export function clav(ctx: BaseAudioContext, out: AudioNode, when: number, freq: number, vol = 0.06): void {
  const o = ctx.createOscillator();
  o.type = 'square';
  o.frequency.value = freq;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(2800, when);
  f.frequency.exponentialRampToValueAtTime(700, when + 0.12);
  f.Q.value = 3;
  const g = env(ctx, out, when, vol * 2, 0.002, 0.12);
  o.connect(f).connect(g);
  o.start(when);
  o.stop(when + 0.18);
}

/** 신스 코드 스탭 (디스코) */
export function stab(ctx: BaseAudioContext, out: AudioNode, when: number, freqs: number[], vol = 0.035): void {
  for (const f of freqs) {
    tone(ctx, out, when, 'sawtooth', f, vol, 0.004, 0.16, -6);
    tone(ctx, out, when, 'sawtooth', f, vol, 0.004, 0.16, 6);
  }
}

export function clap(ctx: BaseAudioContext, out: AudioNode, when: number, vol = 0.3): void {
  for (const d of [0, 0.011, 0.022]) noiseBurst(ctx, out, when + d, d === 0.022 ? 0.12 : 0.012, 'bandpass', 1200, vol, 1.2);
}

// ───────── 3단계: 효과음 · 신호음 ─────────

/** 발소리. heavy면 부장님 구두 */
export function footstep(ctx: BaseAudioContext, out: AudioNode, when: number, heavy = false, vol = 0.5): void {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(heavy ? 110 : 170, when);
  o.frequency.exponentialRampToValueAtTime(heavy ? 50 : 90, when + 0.06);
  const g = env(ctx, out, when, vol * (heavy ? 1 : 0.6), 0.002, 0.07);
  o.connect(g);
  o.start(when);
  o.stop(when + 0.12);
  noiseBurst(ctx, out, when, heavy ? 0.05 : 0.03, heavy ? 'lowpass' : 'bandpass', heavy ? 1400 : 3800, vol * 0.5, 1.5);
}

/** 사람 목소리 흉내 한 음절 ("뿌" 같은 블립). pitch(Hz)로 캐릭터 구분 */
export function voice(ctx: BaseAudioContext, out: AudioNode, when: number, pitch: number, dur = 0.12, vol = 0.12): void {
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(pitch * 1.06, when);
  o.frequency.exponentialRampToValueAtTime(pitch * 0.94, when + dur);
  const f1 = ctx.createBiquadFilter();
  f1.type = 'bandpass';
  f1.frequency.value = 800;
  f1.Q.value = 4;
  const f2 = ctx.createBiquadFilter();
  f2.type = 'bandpass';
  f2.frequency.value = 1300;
  f2.Q.value = 5;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(vol, when + 0.015);
  g.gain.setValueAtTime(vol, when + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  g.connect(out);
  o.connect(f1).connect(g);
  o.connect(f2).connect(g);
  o.start(when);
  o.stop(when + dur + 0.03);
}

/** 엘리베이터 문 "쾅" */
export function doorSlam(ctx: BaseAudioContext, out: AudioNode, when: number, strong = true): void {
  kick(ctx, out, when, strong ? 0.9 : 0.6);
  noiseBurst(ctx, out, when, strong ? 0.14 : 0.08, 'lowpass', 2000, strong ? 0.6 : 0.35);
  tone(ctx, out, when + 0.005, 'square', 420, 0.05, 0.002, 0.08);
}

/** 엘리베이터 "띵" */
export function ding(ctx: BaseAudioContext, out: AudioNode, when: number, vol = 0.18): void {
  tone(ctx, out, when, 'sine', 1318.5, vol, 0.003, 0.9);
  tone(ctx, out, when + 0.2, 'sine', 1046.5, vol, 0.003, 1.1);
}

/** 술잔 "짠" */
export function clink(ctx: BaseAudioContext, out: AudioNode, when: number, strong = true): void {
  const v = strong ? 0.16 : 0.09;
  tone(ctx, out, when, 'sine', 2637, v, 0.001, 0.5);
  tone(ctx, out, when, 'sine', 3951, v * 0.6, 0.001, 0.35);
  tone(ctx, out, when, 'sine', 5274, v * 0.3, 0.001, 0.2);
  noiseBurst(ctx, out, when, 0.02, 'highpass', 6000, v);
}

/** 꿀꺽 (원샷 중) */
export function gulp(ctx: BaseAudioContext, out: AudioNode, when: number): void {
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(260, when);
  o.frequency.exponentialRampToValueAtTime(520, when + 0.07);
  const g = env(ctx, out, when, 0.25, 0.01, 0.08);
  o.connect(g);
  o.start(when);
  o.stop(when + 0.12);
}

/** 키보드 "탁" */
export function keyClick(ctx: BaseAudioContext, out: AudioNode, when: number, vol = 0.35, low = false): void {
  noiseBurst(ctx, out, when, 0.025, 'bandpass', low ? 2200 : 4200, vol, 2);
  tone(ctx, out, when, 'square', low ? 380 : 620, vol * 0.12, 0.001, 0.02);
}

/** 카드 찍는 "삑" */
export function beep(ctx: BaseAudioContext, out: AudioNode, when: number, freq = 1980, dur = 0.09, vol = 0.12): void {
  tone(ctx, out, when, 'square', freq, vol, 0.002, dur);
}

/** 실패 부저 "삐빅" */
export function buzzer(ctx: BaseAudioContext, out: AudioNode, when: number): void {
  tone(ctx, out, when, 'square', 220, 0.1, 0.002, 0.09);
  tone(ctx, out, when + 0.12, 'square', 196, 0.1, 0.002, 0.12);
}

/** 화면 전환 "휙" */
export function swish(ctx: BaseAudioContext, out: AudioNode, when: number, up = true, vol = 0.3): void {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 3;
  f.frequency.setValueAtTime(up ? 900 : 5000, when);
  f.frequency.exponentialRampToValueAtTime(up ? 5000 : 900, when + 0.09);
  const g = env(ctx, out, when, vol, 0.005, 0.09);
  src.connect(f).connect(g);
  src.start(when, Math.random() * 0.5);
  src.stop(when + 0.15);
}

/** 성공 팡파레 (결과 화면) */
export function fanfare(ctx: BaseAudioContext, out: AudioNode, when: number, good = true): void {
  const notes = good ? [523.25, 659.25, 783.99, 1046.5] : [392, 369.99, 349.23, 329.63];
  notes.forEach((f, i) => tone(ctx, out, when + i * 0.09, good ? 'square' : 'triangle', f, 0.06, 0.004, i === 3 ? 0.5 : 0.1));
}

/** UI 버튼 "톡" */
export function uiTap(ctx: BaseAudioContext, out: AudioNode, when: number, high = false): void {
  tone(ctx, out, when, 'triangle', high ? 1175 : 880, 0.1, 0.002, 0.06);
  tone(ctx, out, when + 0.025, 'sine', high ? 1760 : 1320, 0.05, 0.002, 0.05);
}

/** 무결점(미스 0) 축하 팡파레: 상승 아르페지오 + 반짝 */
export function jingleClean(ctx: BaseAudioContext, out: AudioNode, when: number): void {
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(ctx, out, when + i * 0.07, 'square', f, 0.07, 0.003, 0.25));
  [2093, 2637, 3136].forEach((f, i) => tone(ctx, out, when + 0.4 + i * 0.05, 'sine', f, 0.06, 0.002, 0.4));
}
