// 채보의 music 항목을 실제 소리로 바꾼다.
// - generated: 코드로 만든 프로토타입 비트 (preset 이름으로 선택)
// - file: 음원 파일. music/ 폴더의 파일은 빌드에 포함되고(한 파일 HTML이면 내장), 그 밖의 경로는 fetch로 읽는다.

import { beatToSec, secPerBeat, type Chart } from '../rhythm/chart';
import type { AudioEngine } from './AudioEngine';
import type { ScheduledEvent } from './Scheduler';
import { remixSegments } from '../rhythm/remix';
import { elevatorBossa, punchoutDisco, sneakyPizz, trotParty, typingFunk } from './songs';
import { bass, click, crash, hat, kick, pluck, snare } from './synth';

type Preset = (chart: Chart, ctx: BaseAudioContext) => ScheduledEvent[];

// 코드 진행 C - Am - F - G (한 마디씩)
const ROOTS = [65.41, 55.0, 87.31, 98.0];
const TRIADS = [
  [261.63, 329.63, 392.0],
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [196.0, 246.94, 293.66],
];

const stampGroove: Preset = (chart, ctx) => {
  const spb = secPerBeat(chart);
  const ev: ScheduledEvent[] = [];
  const at = (beat: number, play: ScheduledEvent['play']) => ev.push({ t: beatToSec(chart, beat), play });
  const end = chart.lengthBeats - 8; // 마지막 2마디는 여운

  for (let b = 0; b < chart.lengthBeats; b++) {
    const inBar = b % 4;
    const bar = Math.floor(b / 4);
    if (b < 4) {
      at(b, (w, o) => click(ctx, o, w, inBar === 0)); // 카운트인
      continue;
    }
    if (b < 8) {
      at(b, (w, o) => kick(ctx, o, w, 0.7));
      at(b, (w, o) => hat(ctx, o, w));
      at(b + 0.5, (w, o) => hat(ctx, o, w, 0.12));
      continue;
    }
    if (b === end) {
      at(b, (w, o) => kick(ctx, o, w));
      at(b, (w, o) => crash(ctx, o, w));
      at(b, (w, o) => bass(ctx, o, w, ROOTS[0], 1.2));
      continue;
    }
    if (b > end) continue;

    const chord = bar % 4;
    if (inBar === 0 || inBar === 2) at(b, (w, o) => kick(ctx, o, w));
    if (inBar === 2 && bar % 2 === 1) at(b + 0.5, (w, o) => kick(ctx, o, w, 0.6));
    if (inBar === 1 || inBar === 3) at(b, (w, o) => snare(ctx, o, w));
    at(b, (w, o) => hat(ctx, o, w));
    at(b + 0.5, (w, o) => hat(ctx, o, w, 0.12, inBar === 3));

    const root = ROOTS[chord];
    if (inBar === 0) at(b, (w, o) => bass(ctx, o, w, root, spb * 0.9));
    if (inBar === 1) at(b + 0.5, (w, o) => bass(ctx, o, w, root, spb * 0.4));
    if (inBar === 2) at(b, (w, o) => bass(ctx, o, w, root, spb * 0.9));
    if (inBar === 3) at(b, (w, o) => bass(ctx, o, w, root * 2, spb * 0.4));
    if (inBar === 3) at(b + 0.5, (w, o) => bass(ctx, o, w, root * 1.5, spb * 0.4));
    if (inBar === 0 || inBar === 2) {
      for (const f of TRIADS[chord]) at(b + 0.5, (w, o) => pluck(ctx, o, w, f, 0.045));
    }
  }
  return ev;
};

/** 새 채보용: 마디 첫 박을 강조한 메트로놈 + 킥 */
const metronome: Preset = (chart, ctx) => {
  const ev: ScheduledEvent[] = [];
  for (let b = 0; b < chart.lengthBeats; b++) {
    const accent = b % 4 === 0;
    ev.push({ t: beatToSec(chart, b), play: (w, o) => click(ctx, o, w, accent) });
    if (accent) ev.push({ t: beatToSec(chart, b), play: (w, o) => kick(ctx, o, w, 0.5) });
  }
  return ev;
};

/** 리믹스 메들리: 채보의 "view:" 구간마다 그 스테이지 곡을 같은 BPM으로 이어 붙인다. 마무리는 마지막 구간 곡의 엔딩 */
const MEDLEY_PART: Record<string, Preset> = { stamp: stampGroove, elevator: elevatorBossa, toast: trotParty, tabclose: sneakyPizz, typing: typingFunk, punchout: punchoutDisco };
const remixMedley: Preset = (chart, ctx) => {
  const segs = remixSegments(chart);
  const ev: ScheduledEvent[] = [];
  segs.forEach((seg, i) => {
    const last = i === segs.length - 1;
    const part = MEDLEY_PART[seg.view] ?? metronome;
    // 중간 구간은 엔딩(lengthBeats-8)이 구간 끝에 오게 해서 잘라낸다
    const sub = { ...chart, lengthBeats: last ? chart.lengthBeats : seg.end + 8 };
    const from = beatToSec(chart, seg.start) - 1e-6;
    const to = last ? Infinity : beatToSec(chart, seg.end) - 1e-6;
    for (const e of part(sub, ctx)) if (e.t >= from && e.t < to) ev.push(e);
  });
  return ev.sort((a, b) => a.t - b.t);
};

export const PRESETS: Record<string, Preset> = { stampGroove, elevatorBossa, trotParty, sneakyPizz, typingFunk, punchoutDisco, remixMedley, metronome };
export const PRESET_NAMES = Object.keys(PRESETS);

export function buildGeneratedEvents(chart: Chart, ctx: BaseAudioContext): ScheduledEvent[] {
  if (chart.music.type !== 'generated') return [];
  const preset = PRESETS[chart.music.preset];
  if (!preset) throw new Error(`알 수 없는 음악 preset: "${chart.music.preset}" (가능: ${PRESET_NAMES.join(', ')})`);
  return preset(chart, ctx);
}

// music/ 폴더 파일 → URL (vite가 빌드에 포함. web 빌드에선 data URI로 내장)
const BUNDLED = import.meta.glob('../../music/*.{mp3,m4a,aac,wav,ogg}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

export const BUNDLED_MUSIC = Object.keys(BUNDLED).map((k) => k.replace('../../', ''));

function resolveMusicUrl(path: string): string {
  const key = '../../' + path.replace(/^\.?\//, '');
  return BUNDLED[key] ?? new URL(path, document.baseURI).href;
}

const bufferCache = new Map<string, Promise<AudioBuffer>>();

export function loadMusicBuffer(engine: AudioEngine, path: string): Promise<AudioBuffer> {
  let p = bufferCache.get(path);
  if (!p) {
    p = (async () => {
      const url = resolveMusicUrl(path);
      const res = await fetch(url);
      if (!res.ok) throw new Error(`음원을 못 읽었습니다 (${res.status}): ${path}`);
      const data = await res.arrayBuffer();
      // Safari 구버전은 Promise형 decodeAudioData가 없어 콜백형으로 감싼다
      return await new Promise<AudioBuffer>((resolve, reject) =>
        engine.ctx.decodeAudioData(data, resolve, () => reject(new Error(`음원 디코딩 실패: ${path}`))),
      );
    })();
    bufferCache.set(path, p);
    p.catch(() => bufferCache.delete(path));
  }
  return p;
}
