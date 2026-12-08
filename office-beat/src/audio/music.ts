// 채보의 music 항목을 실제 재생 이벤트로 바꾼다.
// - generated: 코드로 만든 프로토타입 비트 (preset 이름으로 선택)
// - file: 음원 파일 (2단계에서 decodeAudioData로 지원 예정)

import type { Chart } from '../rhythm/chart';
import type { AudioEngine } from './AudioEngine';
import type { ScheduledEvent } from './Scheduler';
import { bass, click, crash, hat, kick, pluck, snare } from './synth';

type Preset = (chart: Chart, engine: AudioEngine) => ScheduledEvent[];

// 코드 진행 C - Am - F - G (한 마디씩)
const ROOTS = [65.41, 55.0, 87.31, 98.0];
const TRIADS = [
  [261.63, 329.63, 392.0],
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [196.0, 246.94, 293.66],
];

const stampGroove: Preset = (chart, engine) => {
  const { ctx, music: out } = engine;
  const spb = 60 / chart.bpm;
  const t0 = chart.offsetMs / 1000;
  const ev: ScheduledEvent[] = [];
  const at = (beat: number, play: (when: number) => void) => ev.push({ t: t0 + beat * spb, play });
  const end = chart.lengthBeats - 8; // 마지막 2마디는 여운

  for (let b = 0; b < chart.lengthBeats; b++) {
    const inBar = b % 4;
    const bar = Math.floor(b / 4);
    if (b < 4) {
      // 카운트인 "원 투 쓰리 포"
      at(b, (w) => click(ctx, out, w, inBar === 0));
      continue;
    }
    if (b < 8) {
      at(b, (w) => kick(ctx, out, w, 0.7));
      at(b, (w) => hat(ctx, out, w));
      at(b + 0.5, (w) => hat(ctx, out, w, 0.12));
      continue;
    }
    if (b === end) {
      at(b, (w) => kick(ctx, out, w));
      at(b, (w) => crash(ctx, out, w));
      at(b, (w) => bass(ctx, out, w, ROOTS[0], 1.2));
      continue;
    }
    if (b > end) continue;

    const chord = bar % 4;
    if (inBar === 0 || inBar === 2) at(b, (w) => kick(ctx, out, w));
    if (inBar === 2 && bar % 2 === 1) at(b + 0.5, (w) => kick(ctx, out, w, 0.6));
    if (inBar === 1 || inBar === 3) at(b, (w) => snare(ctx, out, w));
    at(b, (w) => hat(ctx, out, w));
    at(b + 0.5, (w) => hat(ctx, out, w, 0.12, inBar === 3));

    const root = ROOTS[chord];
    if (inBar === 0) at(b, (w) => bass(ctx, out, w, root, spb * 0.9));
    if (inBar === 1) at(b + 0.5, (w) => bass(ctx, out, w, root, spb * 0.4));
    if (inBar === 2) at(b, (w) => bass(ctx, out, w, root, spb * 0.9));
    if (inBar === 3) at(b, (w) => bass(ctx, out, w, root * 2, spb * 0.4));
    if (inBar === 3) at(b + 0.5, (w) => bass(ctx, out, w, root * 1.5, spb * 0.4));

    // 엇박 코드 스탭
    if (inBar === 0 || inBar === 2) {
      for (const f of TRIADS[chord]) at(b + 0.5, (w) => pluck(ctx, out, w, f, 0.045));
    }
  }
  return ev;
};

const PRESETS: Record<string, Preset> = { stampGroove };

export function buildMusicEvents(chart: Chart, engine: AudioEngine): ScheduledEvent[] {
  if (chart.music.type === 'generated') {
    const preset = PRESETS[chart.music.preset];
    if (!preset) throw new Error(`알 수 없는 음악 preset: ${chart.music.preset}`);
    return preset(chart, engine);
  }
  throw new Error('음원 파일(music.type = "file")은 2단계에서 지원합니다');
}
