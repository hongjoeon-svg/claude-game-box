// 3단계 스테이지 음악 (코드 생성, 저작권 걱정 없음).
// 모든 곡 공통 뼈대: 0~3박 카운트인 → 본편 → (lengthBeats - 8)박에 마무리 한 방 → 여운.
// 채보의 마지막 노트는 마무리 박 이전에 두는 것을 권장.

import { beatToSec, secPerBeat, type Chart } from '../rhythm/chart';
import type { ScheduledEvent } from './Scheduler';
import { bass, clap, clav, click, crash, hat, kick, pizz, pluck, reed, rhodes, rim, shaker, snare, stab } from './synth';

type Play = ScheduledEvent['play'];
type At = (beat: number, play: Play) => void;
export type SongPreset = (chart: Chart, ctx: BaseAudioContext) => ScheduledEvent[];

/** MIDI 노트 번호 → Hz */
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const chord = (...ms: number[]) => ms.map(hz);

function frame(chart: Chart, body: (b: number, at: At, bar: number, end: number) => void, ending: (at: At, b: number) => void): ScheduledEvent[] {
  const ev: ScheduledEvent[] = [];
  const at: At = (beat, play) => ev.push({ t: beatToSec(chart, beat), play });
  const end = chart.lengthBeats - 8;
  for (let b = 0; b < end; b++) {
    if (b < 4) continue;
    body(b, at, Math.floor(b / 4), end);
  }
  ending(at, end);
  return ev;
}

function countIn(chart: Chart, ctx: BaseAudioContext, ev: ScheduledEvent[]): ScheduledEvent[] {
  for (let b = 0; b < 4; b++) ev.push({ t: beatToSec(chart, b), play: (w, o) => click(ctx, o, w, b === 0) });
  return ev;
}

/** 엘리베이터: 느긋한 보사노바 (110) */
export const elevatorBossa: SongPreset = (chart, ctx) => {
  const spb = secPerBeat(chart);
  // Fmaj7 - Em7 - Dm7 - G7 (두 마디씩)
  const prog = [chord(65, 69, 72, 76), chord(64, 67, 71, 74), chord(62, 65, 69, 72), chord(67, 71, 74, 77)];
  const roots = [41, 40, 38, 43].map(hz);
  const clave = [0, 0.75, 1.5, 2.5, 3.25]; // 2마디짜리 보사 클라베의 앞 마디
  const ev = frame(
    chart,
    (b, at, bar) => {
      const inBar = b % 4;
      const ch = Math.floor(bar / 2) % 4;
      at(b, (w, o) => kick(ctx, o, w, inBar % 2 === 0 ? 0.45 : 0.25));
      at(b, (w, o) => shaker(ctx, o, w, 0.06));
      at(b + 0.5, (w, o) => shaker(ctx, o, w, 0.035));
      for (const c of clave) if (Math.floor(c) === inBar && bar % 2 === 0) at(b + (c % 1), (w, o) => rim(ctx, o, w, 0.12));
      if (inBar === 1 && bar % 2 === 1) at(b, (w, o) => rim(ctx, o, w, 0.12));
      if (inBar === 3 && bar % 2 === 1) at(b, (w, o) => rim(ctx, o, w, 0.12));
      const root = roots[ch];
      if (inBar === 0) at(b, (w, o) => bass(ctx, o, w, root, spb * 1.4, 0.22));
      if (inBar === 2) at(b, (w, o) => bass(ctx, o, w, root * 1.5, spb * 1.4, 0.2));
      // 코드는 엇박에서 살짝
      if (inBar === 0 || inBar === 2) for (const f of prog[ch]) at(b + (inBar === 0 ? 0 : 0.5), (w, o) => rhodes(ctx, o, w, f, spb * 1.2));
      if (inBar === 1) for (const f of prog[ch]) at(b + 0.5, (w, o) => rhodes(ctx, o, w, f, spb * 0.6, 0.05));
      // 가끔 멜로디 한 소절 (따분한 엘리베이터 느낌)
      if (bar % 4 === 3 && inBar < 3) at(b, (w, o) => rhodes(ctx, o, w, prog[ch][3] * 2, spb, 0.05));
    },
    (at, b) => {
      at(b, (w, o) => kick(ctx, o, w, 0.6));
      for (const f of prog[0]) at(b, (w, o) => rhodes(ctx, o, w, f, 2.5, 0.08));
      at(b, (w, o) => bass(ctx, o, w, roots[0], 1.5, 0.25));
    },
  );
  return countIn(chart, ctx, ev);
};

/** 회식: 뽕짝 트로트 (130). 쿵-짝-쿵-짝 + 아코디언 */
export const trotParty: SongPreset = (chart, ctx) => {
  const spb = secPerBeat(chart);
  // Am - Dm - E7 - Am (한 마디씩)
  const roots = [45, 38, 40, 45].map(hz);
  const chords = [chord(69, 72, 76), chord(62, 65, 69), chord(64, 68, 71), chord(69, 72, 76)];
  // 4마디 멜로디 (박 오프셋, MIDI, 길이)
  const mel: [number, number, number][] = [
    [0, 76, 1], [1, 74, 0.5], [1.5, 72, 0.5], [2, 71, 1], [3, 72, 1],
    [4, 74, 1.5], [5.5, 72, 0.5], [6, 69, 2],
    [8, 71, 1], [9, 72, 0.5], [9.5, 74, 0.5], [10, 76, 1], [11, 74, 1],
    [12, 72, 1], [13, 71, 1], [14, 69, 2],
  ];
  const ev = frame(
    chart,
    (b, at, bar) => {
      const inBar = b % 4;
      const ch = bar % 4;
      at(b, (w, o) => kick(ctx, o, w, 0.75));
      at(b + 0.5, (w, o) => snare(ctx, o, w, inBar % 2 ? 0.32 : 0.22));
      at(b + 0.5, (w, o) => hat(ctx, o, w, 0.1));
      // 오-파 베이스
      at(b, (w, o) => bass(ctx, o, w, inBar % 2 ? roots[ch] * 1.5 : roots[ch], spb * 0.45, 0.26));
      for (const f of chords[ch]) at(b + 0.5, (w, o) => pluck(ctx, o, w, f, 0.03, 0.12));
      // 멜로디: 8마디 중 뒤 4마디에만 (앞은 부장님 선창 자리)
      if (bar % 8 >= 4) {
        const local = (bar % 4) * 4 + inBar;
        for (const [ob, m, len] of mel) if (Math.floor(ob) === local) at(b + (ob % 1), (w, o) => reed(ctx, o, w, hz(m), len * spb * 0.9));
      }
    },
    (at, b) => {
      at(b, (w, o) => kick(ctx, o, w));
      at(b, (w, o) => crash(ctx, o, w));
      at(b, (w, o) => reed(ctx, o, w, hz(81), spb * 2));
      at(b, (w, o) => bass(ctx, o, w, roots[0], 1, 0.3));
    },
  );
  return countIn(chart, ctx, ev);
};

/** 몰래 탭 닫기: 살금살금 피치카토 (100) */
export const sneakyPizz: SongPreset = (chart, ctx) => {
  // Dm 스케일 워킹 (한 마디 4음)
  const walk = [
    [50, 53, 57, 53],
    [50, 53, 57, 58],
    [55, 58, 62, 58],
    [57, 56, 55, 54],
  ];
  const ev = frame(
    chart,
    (b, at, bar) => {
      const inBar = b % 4;
      const w4 = walk[bar % 4];
      at(b, (w, o) => pizz(ctx, o, w, hz(w4[inBar]), 0.2));
      if (bar % 2 === 1 && inBar === 3) at(b + 0.5, (w, o) => pizz(ctx, o, w, hz(w4[inBar] + 12), 0.1));
      at(b, (w, o) => hat(ctx, o, w, 0.06));
      if (inBar === 0) at(b, (w, o) => kick(ctx, o, w, 0.35));
      if (inBar === 2) at(b, (w, o) => rim(ctx, o, w, 0.1));
      // 높은 음 "띠링" 장식
      if (bar % 4 === 2 && inBar === 0) at(b + 0.5, (w, o) => pluck(ctx, o, w, hz(81), 0.03, 0.1));
    },
    (at, b) => {
      at(b, (w, o) => pizz(ctx, o, w, hz(38), 0.3));
      at(b, (w, o) => pizz(ctx, o, w, hz(50), 0.2));
      at(b + 0.5, (w, o) => pizz(ctx, o, w, hz(62), 0.15));
    },
  );
  return countIn(chart, ctx, ev);
};

/** 키보드 타자: 느긋한 펑크 (96) */
export const typingFunk: SongPreset = (chart, ctx) => {
  const spb = secPerBeat(chart);
  const roots = [40, 40, 45, 43].map(hz); // E E A G
  const ev = frame(
    chart,
    (b, at, bar) => {
      const inBar = b % 4;
      const r = roots[bar % 4];
      if (inBar === 0) at(b, (w, o) => kick(ctx, o, w, 0.8));
      if (inBar === 2) at(b + 0.5, (w, o) => kick(ctx, o, w, 0.55));
      if (inBar === 1 || inBar === 3) at(b, (w, o) => snare(ctx, o, w, 0.32));
      for (const s of [0, 0.5]) at(b + s, (w, o) => hat(ctx, o, w, s ? 0.07 : 0.11));
      if (inBar === 0) at(b, (w, o) => bass(ctx, o, w, r, spb * 0.4, 0.28));
      if (inBar === 0) at(b + 0.75, (w, o) => bass(ctx, o, w, r * 2, spb * 0.2, 0.2));
      if (inBar === 1) at(b + 0.5, (w, o) => bass(ctx, o, w, r * 1.5, spb * 0.3, 0.22));
      if (inBar === 3) at(b + 0.5, (w, o) => bass(ctx, o, w, r * 1.78, spb * 0.3, 0.2));
      // 클라비넷 엇박 코드
      if (inBar === 1 || inBar === 3) for (const f of [r * 4, r * 4 * 1.19, r * 4 * 1.5]) at(b + 0.5, (w, o) => clav(ctx, o, w, f, 0.025));
    },
    (at, b) => {
      at(b, (w, o) => kick(ctx, o, w));
      at(b, (w, o) => crash(ctx, o, w));
      at(b, (w, o) => bass(ctx, o, w, roots[0], 1.2, 0.3));
    },
  );
  return countIn(chart, ctx, ev);
};

/** 퇴근 카드: 신나는 디스코 (124) */
export const punchoutDisco: SongPreset = (chart, ctx) => {
  const spb = secPerBeat(chart);
  // Dm7 - G7 - Cmaj7 - A7
  const roots = [38, 43, 36, 45].map(hz);
  const chords = [chord(62, 65, 69, 72), chord(62, 65, 67, 71), chord(60, 64, 67, 71), chord(61, 64, 67, 69)];
  const ev = frame(
    chart,
    (b, at, bar, end) => {
      const inBar = b % 4;
      const ch = bar % 4;
      at(b, (w, o) => kick(ctx, o, w, 0.8));
      at(b + 0.5, (w, o) => hat(ctx, o, w, 0.13, true));
      at(b + 0.25, (w, o) => hat(ctx, o, w, 0.05));
      at(b + 0.75, (w, o) => hat(ctx, o, w, 0.05));
      if (inBar === 1 || inBar === 3) at(b, (w, o) => clap(ctx, o, w, 0.25));
      // 옥타브 베이스
      at(b, (w, o) => bass(ctx, o, w, roots[ch], spb * 0.35, 0.26));
      at(b + 0.5, (w, o) => bass(ctx, o, w, roots[ch] * 2, spb * 0.35, 0.2));
      if (inBar === 1 || (inBar === 3 && bar % 2 === 0)) at(b + 0.5, (w, o) => stab(ctx, o, w, chords[ch]));
      // 끝나기 직전 2마디는 스네어 빌드업
      if (b >= end - 4) for (const s of [0, 0.25, 0.5, 0.75]) at(b + s, (w, o) => snare(ctx, o, w, 0.12 + (b - end + 4) * 0.04));
    },
    (at, b) => {
      at(b, (w, o) => kick(ctx, o, w));
      at(b, (w, o) => crash(ctx, o, w, 0.4));
      at(b, (w, o) => stab(ctx, o, w, chord(62, 66, 69, 74), 0.05));
      at(b, (w, o) => bass(ctx, o, w, hz(38), 1.2, 0.3));
    },
  );
  return countIn(chart, ctx, ev);
};
