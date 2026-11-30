// 효과음: Web Audio API로 실시간 합성.
// 매번 피치를 살짝 랜덤하게 바꿔 반복해도 질리지 않게 한다.
// assets/manifest.ts 의 SOUND_FILES 에 파일이 등록되면 합성음 대신 그 파일을 재생한다.
import { SOUND_FILES } from '../assets/manifest';

export type SfxName =
  | 'peel' | 'place' | 'press' | 'coatDone' | 'jingle' | 'star' | 'coin'
  | 'tap' | 'whoosh' | 'bubble' | 'meh' | 'unlock' | 'shutter' | 'lift';

let ac: AudioContext | null = null;
let master: GainNode;
let noiseBuf: AudioBuffer;
const fileBufs = new Map<string, AudioBuffer>();
let enabled = true;

// 연속 코팅 소리용 노드
let coatGain: GainNode | null = null;

/** ±amount 비율의 피치 랜덤 */
const jitter = (amount = 0.06) => 1 + (Math.random() * 2 - 1) * amount;

function ensure(): AudioContext | null {
  if (ac) return ac;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ac = new AC();
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master = ac.createGain();
  master.gain.value = 0.8;
  master.connect(comp).connect(ac.destination);
  // 1초짜리 화이트 노이즈 (재사용)
  noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  loadFiles();
  return ac;
}

/** 교체용 사운드 파일 미리 로딩 */
async function loadFiles() {
  for (const [name, url] of Object.entries(SOUND_FILES)) {
    if (!url || !ac) continue;
    try {
      const res = await fetch(url);
      const buf = await ac.decodeAudioData(await res.arrayBuffer());
      fileBufs.set(name, buf);
    } catch (e) {
      console.warn('[sfx] 사운드 파일 로딩 실패, 합성음 사용:', name, e);
    }
  }
}

// ── 합성 도우미 ──────────────────────────────

function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function osc(type: OscillatorType, f0: number, f1: number, t: number, glide: number, peak: number, attack: number, decay: number, dest: AudioNode = master) {
  const a = ac!;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + glide);
  env(g, t, peak, attack, decay);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + attack + decay + 0.05);
}

function noise(t: number, dur: number, filterType: BiquadFilterType, f0: number, f1: number, q: number, peak: number, attack = 0.003) {
  const a = ac!;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = a.createBiquadFilter();
  f.type = filterType;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = a.createGain();
  env(g, t, peak, attack, dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + attack + dur + 0.05);
  return g;
}

/** 종소리 (사인 + 비정수배 배음) */
function bell(f: number, t: number, peak: number, decay = 0.5) {
  osc('sine', f, f, t, 0, peak, 0.004, decay);
  osc('sine', f * 2.76, f * 2.76, t, 0, peak * 0.25, 0.002, decay * 0.4);
  osc('sine', f * 5.4, f * 5.4, t, 0, peak * 0.08, 0.001, decay * 0.2);
}

const NOTE = (semi: number) => 523.25 * Math.pow(2, semi / 12); // C5 기준

// ── 개별 효과음 ──────────────────────────────

const synth: Record<SfxName, (t: number, p: number, arg: number) => void> = {
  /** 찍~ : 끈적한 스티커가 떨어지는 소리. 밴드패스 노이즈 + 불규칙한 크래클 */
  peel(t, p) {
    const a = ac!;
    const dur = 0.17 + Math.random() * 0.07;
    const src = a.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const bp = a.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(3600 * p, t);
    bp.frequency.exponentialRampToValueAtTime(1300 * p, t + dur);
    const hp = a.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 500;
    const g = a.createGain();
    g.gain.setValueAtTime(0, t);
    // 끈적임: 수 ms 간격으로 진폭이 들쭉날쭉
    let tt = 0;
    while (tt < dur) {
      const e = Math.sin(Math.min(1, tt / dur) * Math.PI) ** 0.6; // 전체 envelope
      g.gain.setValueAtTime(e * (0.15 + Math.random() * 0.85) * 0.9, t + tt);
      tt += 0.003 + Math.random() * 0.007;
    }
    g.gain.setValueAtTime(0, t + dur);
    src.connect(bp).connect(hp).connect(g).connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
    // 끝에 살짝 '찍' 떨어지는 클릭
    noise(t + dur * 0.92, 0.025, 'bandpass', 2600 * p, 2600 * p, 2, 0.35);
  },
  /** 톡 : 붙이는 소리. 짧게 떨어지는 사인 + 클릭 + 낮은 몸통 */
  place(t, p, size) {
    // size(스티커 배율)가 클수록 피치를 낮춤
    const k = p / Math.pow(Math.max(0.5, size || 1), 0.35);
    osc('sine', 1350 * k, 520 * k, t, 0.035, 0.5, 0.002, 0.08);
    osc('sine', 230 * k, 160 * k, t, 0.06, 0.32 + (size > 1.3 ? 0.1 : 0), 0.003, 0.07);
    noise(t, 0.014, 'bandpass', 4200, 4200, 1.2, 0.22, 0.001);
  },
  /** 뽁 : 압착. 위로 튀는 팝 + 둥근 저음. arg(0~1)=누른 깊이 → 피치 상승 */
  press(t, p, depth) {
    const k = p * (1 + depth * 0.25);
    osc('sine', 330 * k, 1050 * k, t, 0.05, 0.55, 0.003, 0.11);
    osc('triangle', 165 * k, 330 * k, t, 0.05, 0.18, 0.003, 0.09);
    osc('sine', 120, 70, t, 0.08, 0.35, 0.004, 0.1);
    noise(t, 0.02, 'lowpass', 1800, 900, 0.7, 0.18, 0.001);
  },
  /** 샤라락 : 코팅 완료. 위로 올라가는 반짝 종소리 + 쉬익 */
  coatDone(t, p) {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    scale.forEach((s, i) => bell(NOTE(s + 12) * p, t + i * 0.045, 0.12 * (1 - i * 0.04), 0.45));
    noise(t, 0.55, 'highpass', 4000, 9000, 0.6, 0.12, 0.08);
  },
  /** 납품 성공 징글 */
  jingle(t, p) {
    const seq = [0, 4, 7, 12];
    seq.forEach((s, i) => {
      osc('triangle', NOTE(s) * p, NOTE(s) * p, t + i * 0.1, 0, 0.22, 0.005, 0.28);
      bell(NOTE(s + 12) * p, t + i * 0.1, 0.08, 0.35);
    });
    [0, 4, 7, 12].forEach((s) => osc('sine', NOTE(s) * p, NOTE(s) * p, t + 0.42, 0, 0.12, 0.01, 0.7));
    bell(NOTE(24) * p, t + 0.42, 0.12, 0.8);
    noise(t + 0.4, 0.4, 'highpass', 6000, 9000, 0.5, 0.06, 0.05);
  },
  /** 별점 팡 (arg = 몇 번째 별) */
  star(t, p, i) {
    const steps = [0, 2, 4, 7, 9, 12];
    const f = NOTE(steps[Math.min(i, 5)] + 7) * p;
    bell(f, t, 0.22, 0.5);
    osc('sine', f / 2, f, t, 0.04, 0.2, 0.002, 0.08);
    noise(t, 0.03, 'bandpass', 3000, 3000, 1, 0.2, 0.001);
  },
  coin(t, p) {
    osc('square', 988 * p, 988 * p, t, 0, 0.08, 0.002, 0.06);
    osc('square', 1319 * p, 1319 * p, t + 0.06, 0, 0.08, 0.002, 0.16);
  },
  tap(t, p) {
    osc('sine', 900 * p, 620 * p, t, 0.035, 0.22, 0.002, 0.05);
  },
  whoosh(t, p) {
    const g = noise(t, 0.26, 'bandpass', 500 * p, 2600 * p, 0.9, 0.22, 0.08);
    void g;
  },
  /** 기포가 톡 터지는 작은 소리 */
  bubble(t, p) {
    osc('sine', 1700 * p, 2900 * p, t, 0.025, 0.08, 0.001, 0.035);
  },
  meh(t, p) {
    osc('triangle', NOTE(4) * p, NOTE(2) * p, t, 0.12, 0.15, 0.01, 0.2);
    osc('triangle', NOTE(0) * p, NOTE(-3) * p, t + 0.16, 0.15, 0.15, 0.01, 0.3);
  },
  unlock(t, p) {
    [0, 7, 12, 16].forEach((s, i) => bell(NOTE(s + 7) * p, t + i * 0.06, 0.14, 0.5));
  },
  /** 스티커 모서리를 손톱으로 살짝 들 때: 아주 짧은 끈적 틱 */
  lift(t, p) {
    noise(t, 0.035, 'bandpass', 5200 * p, 3000 * p, 1.4, 0.16, 0.002);
    osc('sine', 2400 * p, 1800 * p, t, 0.02, 0.04, 0.001, 0.02);
  },
  shutter(t) {
    noise(t, 0.03, 'highpass', 2000, 2000, 0.7, 0.3, 0.001);
    noise(t + 0.07, 0.05, 'bandpass', 1500, 900, 1, 0.25, 0.001);
  },
};

export const sfx = {
  /** 첫 터치 때 호출: iOS 오디오 잠금 해제 */
  unlock() {
    const a = ensure();
    if (!a) return;
    if (a.state === 'suspended') a.resume();
    const b = a.createBuffer(1, 1, 22050);
    const s = a.createBufferSource();
    s.buffer = b;
    s.connect(a.destination);
    s.start(0);
  },
  /** 효과음 재생. arg는 효과음별 추가 파라미터 */
  play(name: SfxName, arg = 0, pitchJitter = 0.06) {
    if (!enabled) return;
    const a = ensure();
    if (!a || a.state !== 'running') {
      a?.resume();
      if (!a || a.state !== 'running') return;
    }
    const t = a.currentTime + 0.005;
    const p = jitter(pitchJitter);
    const file = fileBufs.get(name);
    if (file) {
      const s = a.createBufferSource();
      s.buffer = file;
      s.playbackRate.value = p;
      s.connect(master);
      s.start(t);
      return;
    }
    synth[name](t, p, arg);
  },
  /** 코팅 문지르는 동안 이어지는 쉬익-반짝 소리. intensity 0~1 */
  setCoat(intensity: number) {
    if (!enabled && intensity > 0) return;
    const a = ensure();
    if (!a || a.state !== 'running') return;
    if (!coatGain) {
      const src = a.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const bp = a.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 6500;
      bp.Q.value = 0.8;
      const bp2 = a.createBiquadFilter();
      bp2.type = 'peaking';
      bp2.frequency.value = 3200;
      bp2.gain.value = 6;
      coatGain = a.createGain();
      coatGain.gain.value = 0;
      src.connect(bp).connect(bp2).connect(coatGain).connect(master);
      src.start();
    }
    coatGain.gain.setTargetAtTime(Math.min(1, intensity) * 0.28, a.currentTime, 0.04);
  },
  /** 앱이 백그라운드로 가면 오디오 정지 (iOS 배터리·다른 앱 소리 배려) */
  suspend() {
    ac?.suspend();
  },
  resume() {
    if (ac && ac.state === 'suspended') ac.resume();
  },
  setEnabled(v: boolean) {
    enabled = v;
    if (!v) sfx.setCoat(0);
  },
  get enabled() { return enabled; },
};
