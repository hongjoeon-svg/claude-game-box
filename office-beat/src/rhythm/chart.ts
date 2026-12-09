// 채보(JSON) 스키마 v1 · 검증 · 저장 형식.
// 노트 위치는 "박(beat)" 단위 → BPM만 바꾸면 전체가 따라온다.
// 곡 시간(초) = offsetMs/1000 + beat * 60 / bpm   (음원 파일이면 곡 시간 = 파일 재생 위치)

export const CHART_VERSION = 1;

export type NoteType = 'tap' | 'hold' | 'double';

export interface ChartNote {
  beat: number;
  type: NoteType;
  /** hold: 누르고 있는 길이(박) */
  len?: number;
  /** double: 두 번째 탭까지 간격(박), 기본 0.5 */
  gap?: number;
}

export type MusicSource = { type: 'generated'; preset: string } | { type: 'file'; path: string };

export interface Chart {
  version: number;
  id: string;
  title: string;
  bpm: number;
  /** beat 0의 곡 시간(ms). 음원 파일에서 첫 박이 나오는 위치. 코드 생성 음악은 0 */
  offsetMs: number;
  /** 곡 길이(박). 이 박이 지나면 스테이지 종료 */
  lengthBeats: number;
  music: MusicSource;
  /** 노트가 화면에 나타나 판정 위치까지 오는 박 수 (신호음도 이만큼 앞에서 울림) */
  approachBeats: number;
  /** 메뉴 정렬 순서 (작을수록 위). 기본 100 */
  order: number;
  /** 어느 스테이지 화면으로 플레이할지 (stamp, elevator, toast, tabclose, typing, punchout). 기본 stamp */
  view: string;
  /** 화면 전용 연출 (판정 없음). 예: {"beat": 30, "type": "fake"} = 가짜 신호 */
  events: ChartEvent[];
  notes: ChartNote[];
}

export interface ChartEvent {
  beat: number;
  type: string;
}

export const NOTE_TYPES: NoteType[] = ['tap', 'hold', 'double'];
export const DEFAULT_DOUBLE_GAP = 0.5;
export const MIN_HOLD_LEN = 0.5;

export class ChartError extends Error {}

export function parseChart(raw: unknown): Chart {
  const fail = (msg: string): never => {
    throw new ChartError(`채보 오류: ${msg}`);
  };
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) fail('JSON 객체가 아닙니다');
  const r = raw as Record<string, unknown>;
  const num = (k: string, def?: number): number => {
    const v = r[k] ?? def;
    if (typeof v !== 'number' || !Number.isFinite(v)) fail(`"${k}"는 숫자여야 합니다`);
    return v as number;
  };
  const str = (k: string): string => {
    if (typeof r[k] !== 'string' || !(r[k] as string).trim()) fail(`"${k}"는 비어 있지 않은 문자열이어야 합니다`);
    return (r[k] as string).trim();
  };
  const version = num('version', CHART_VERSION);
  if (version > CHART_VERSION) fail(`version ${version}은 이 게임보다 새 형식입니다`);
  const bpm = num('bpm');
  if (bpm < 20 || bpm > 400) fail('bpm은 20~400 사이여야 합니다');
  const lengthBeats = num('lengthBeats');
  if (lengthBeats <= 0) fail('lengthBeats는 0보다 커야 합니다');
  const approachBeats = num('approachBeats', 2);
  if (approachBeats <= 0) fail('approachBeats는 0보다 커야 합니다');

  const m = r.music as Record<string, unknown> | undefined;
  let music: MusicSource;
  if (m?.type === 'generated' && typeof m.preset === 'string') music = { type: 'generated', preset: m.preset };
  else if (m?.type === 'file' && typeof m.path === 'string' && m.path.trim()) music = { type: 'file', path: m.path.trim() };
  else return fail('"music"은 {"type":"generated","preset":"..."} 또는 {"type":"file","path":"music/..."} 이어야 합니다');

  if (!Array.isArray(r.notes)) fail('"notes"는 배열이어야 합니다');
  const notes: ChartNote[] = (r.notes as unknown[]).map((n, i) => {
    const o = n as Record<string, unknown>;
    const where = `notes[${i}]`;
    if (typeof o !== 'object' || o === null) fail(`${where}가 객체가 아닙니다`);
    if (typeof o.beat !== 'number' || !Number.isFinite(o.beat) || o.beat < 0) fail(`${where}.beat는 0 이상의 숫자여야 합니다`);
    const type = (o.type ?? 'tap') as NoteType;
    if (!NOTE_TYPES.includes(type)) fail(`${where}.type "${String(o.type)}"은 지원하지 않습니다 (tap/hold/double)`);
    const note: ChartNote = { beat: o.beat as number, type };
    if (type === 'hold') {
      if (typeof o.len !== 'number' || !(o.len > 0)) fail(`${where}: hold에는 0보다 큰 "len"(박)이 필요합니다`);
      note.len = o.len as number;
    }
    if (type === 'double') {
      const gap = o.gap ?? DEFAULT_DOUBLE_GAP;
      if (typeof gap !== 'number' || !(gap > 0) || gap > 2) fail(`${where}: double의 "gap"은 0~2박이어야 합니다`);
      note.gap = gap as number;
    }
    if ((note.beat as number) >= lengthBeats) fail(`${where}.beat ${note.beat}가 lengthBeats(${lengthBeats})를 넘습니다`);
    return note;
  });
  notes.sort((a, b) => a.beat - b.beat);

  const view = r.view === undefined ? 'stamp' : r.view;
  if (typeof view !== 'string' || !view.trim()) fail('"view"는 문자열이어야 합니다');
  if (r.events !== undefined && !Array.isArray(r.events)) fail('"events"는 배열이어야 합니다');
  const events: ChartEvent[] = ((r.events as unknown[] | undefined) ?? []).map((e, i) => {
    const o = e as Record<string, unknown>;
    if (typeof o !== 'object' || o === null || typeof o.beat !== 'number' || !Number.isFinite(o.beat) || typeof o.type !== 'string')
      fail(`events[${i}]는 {"beat": 숫자, "type": "문자열"} 이어야 합니다`);
    return { beat: o.beat as number, type: o.type as string };
  });
  events.sort((a, b) => a.beat - b.beat);
  return {
    version: CHART_VERSION,
    id: str('id'),
    title: str('title'),
    bpm,
    offsetMs: num('offsetMs', 0),
    lengthBeats,
    music,
    approachBeats,
    order: num('order', 100),
    view: (view as string).trim(),
    events,
    notes,
  };
}

export function secPerBeat(chart: Pick<Chart, 'bpm'>): number {
  return 60 / chart.bpm;
}

export function beatToSec(chart: Pick<Chart, 'bpm' | 'offsetMs'>, beat: number): number {
  return chart.offsetMs / 1000 + beat * secPerBeat(chart);
}

export function secToBeat(chart: Pick<Chart, 'bpm' | 'offsetMs'>, t: number): number {
  return (t - chart.offsetMs / 1000) / secPerBeat(chart);
}

/** 판정 시점. tap=누름 1개, double=누름 2개, hold=누름 + 뗌 */
export interface JudgePoint {
  time: number;
  /** 같은 시점의 박 (화면 연출용) */
  beat: number;
  noteIndex: number;
  /** double의 두 번째 탭이면 1 */
  part: number;
  kind: 'press' | 'release';
}

export function judgePoints(chart: Chart): JudgePoint[] {
  const pts: JudgePoint[] = [];
  const add = (beat: number, noteIndex: number, part: number, kind: JudgePoint['kind']) =>
    pts.push({ time: beatToSec(chart, beat), beat, noteIndex, part, kind });
  chart.notes.forEach((n, i) => {
    add(n.beat, i, 0, 'press');
    if (n.type === 'double') add(n.beat + (n.gap ?? DEFAULT_DOUBLE_GAP), i, 1, 'press');
    if (n.type === 'hold') add(n.beat + (n.len ?? MIN_HOLD_LEN), i, 1, 'release');
  });
  // 같은 시각이면 뗌을 먼저 (앞 홀드를 떼고 바로 다음 노트를 누르는 경우)
  return pts.sort((a, b) => a.time - b.time || (a.kind === b.kind ? 0 : a.kind === 'release' ? -1 : 1));
}

/** 각 판정 시점이 홀드의 뗌이면 그 누름 시점의 인덱스, 아니면 -1 */
export function releasePairs(points: readonly JudgePoint[]): number[] {
  return points.map((p) => (p.kind === 'release' ? points.findIndex((q) => q.kind === 'press' && q.noteIndex === p.noteIndex) : -1));
}

const round = (x: number, d = 4) => Math.round(x * 10 ** d) / 10 ** d;

/** 사람이 고치기 쉬운 JSON: 노트 1개당 1줄, 키 순서 고정 */
export function serializeChart(c: Chart): string {
  const head = {
    version: CHART_VERSION,
    id: c.id,
    title: c.title,
    bpm: round(c.bpm, 3),
    offsetMs: round(c.offsetMs, 1),
    lengthBeats: round(c.lengthBeats),
    approachBeats: round(c.approachBeats),
    order: c.order,
    view: c.view || 'stamp',
    music: c.music,
  };
  const lines = Object.entries(head).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  const notes = [...c.notes]
    .sort((a, b) => a.beat - b.beat)
    .map((n) => {
      const o: Record<string, unknown> = { beat: round(n.beat), type: n.type };
      if (n.type === 'hold') o.len = round(n.len ?? MIN_HOLD_LEN);
      if (n.type === 'double') o.gap = round(n.gap ?? DEFAULT_DOUBLE_GAP);
      return '    ' + JSON.stringify(o).replace(/,"/g, ', "').replace(/":/g, '": ').replace(/^\{/, '{ ').replace(/\}$/, ' }');
    });
  const evs = [...(c.events ?? [])]
    .sort((a, b) => a.beat - b.beat)
    .map((e) => `    { "beat": ${round(e.beat)}, "type": ${JSON.stringify(e.type)} }`);
  const evBlock = evs.length ? `  "events": [\n${evs.join(',\n')}\n  ],\n` : '';
  return `{\n${lines.join(',\n')},\n${evBlock}  "notes": [\n${notes.join(',\n')}\n  ]\n}\n`;
}

export function newChart(id = 'new-stage', title = '새 스테이지'): Chart {
  return {
    version: CHART_VERSION,
    id,
    title,
    bpm: 120,
    offsetMs: 0,
    lengthBeats: 64,
    music: { type: 'generated', preset: 'metronome' },
    approachBeats: 2,
    order: 100,
    view: 'stamp',
    events: [],
    notes: [],
  };
}

export function cloneChart(c: Chart): Chart {
  return JSON.parse(JSON.stringify(c)) as Chart;
}
