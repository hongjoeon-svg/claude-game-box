// 리믹스 채보: events의 "view:<화면>" 이 구간 시작을 표시한다.
//   { "beat": 24, "type": "view:elevator" }  → 24박부터 엘리베이터 화면
// 첫 표시 이전 노트는 첫 구간에 속한다. 구간마다 그 화면 전용 채보(subChart)를 만들어 그대로 돌린다.

import { releasePairs, type Chart, type JudgePoint } from './chart';

export const VIEW_EVENT = 'view:';

export interface RemixSegment {
  view: string;
  start: number;
  end: number;
}

export function remixSegments(chart: Chart): RemixSegment[] {
  const marks = chart.events.filter((e) => e.type.startsWith(VIEW_EVENT));
  if (!marks.length) return [{ view: 'stamp', start: 0, end: chart.lengthBeats }];
  return marks.map((e, i) => ({
    view: e.type.slice(VIEW_EVENT.length),
    start: i === 0 ? 0 : e.beat,
    end: i + 1 < marks.length ? marks[i + 1].beat : chart.lengthBeats,
  }));
}

export function segmentOf(segs: RemixSegment[], beat: number): number {
  for (let i = segs.length - 1; i > 0; i--) if (beat >= segs[i].start) return i;
  return 0;
}

/** 화면별로 원래 스테이지가 쓰던 다가오는 시간 */
const APPROACH: Record<string, number> = { tabclose: 3, typing: 4 };

export interface SubStage {
  seg: RemixSegment;
  chart: Chart;
  points: JudgePoint[];
  releaseOf: number[];
  /** 로컬 시점 인덱스 → 전체 인덱스 */
  global: number[];
}

/** 전체 판정 시점을 구간별로 나눈다 (시간·순서는 그대로, noteIndex만 구간 채보 기준으로) */
export function splitRemix(chart: Chart, points: readonly JudgePoint[]): SubStage[] {
  const segs = remixSegments(chart);
  const noteSeg = chart.notes.map((n) => segmentOf(segs, n.beat));
  return segs.map((seg, si) => {
    const noteIdx: number[] = [];
    const localNote = new Map<number, number>();
    chart.notes.forEach((_, i) => {
      if (noteSeg[i] === si) {
        localNote.set(i, noteIdx.length);
        noteIdx.push(i);
      }
    });
    const global: number[] = [];
    const local: JudgePoint[] = [];
    points.forEach((p, gi) => {
      const ln = localNote.get(p.noteIndex);
      if (ln === undefined) return;
      global.push(gi);
      local.push({ ...p, noteIndex: ln });
    });
    const sub: Chart = {
      ...chart,
      id: `${chart.id}:${seg.view}`,
      view: seg.view,
      approachBeats: APPROACH[seg.view] ?? chart.approachBeats,
      notes: noteIdx.map((i) => chart.notes[i]),
      events: chart.events.filter((e) => !e.type.startsWith(VIEW_EVENT) && segmentOf(segs, e.beat) === si),
    };
    return { seg, chart: sub, points: local, releaseOf: releasePairs(local), global };
  });
}
