// 채보(JSON) 타입과 검증. 노트 위치는 "박(beat)" 단위로 적는다 → BPM만 바꾸면 전체가 따라온다.
// 곡 시간(초) = offsetMs/1000 + beat * 60 / bpm

export type NoteType = 'tap' | 'hold' | 'double';

export interface ChartNote {
  beat: number;
  type: NoteType;
  /** hold 길이(박) — 3단계에서 사용 */
  len?: number;
}

export type MusicSource =
  | { type: 'generated'; preset: string }
  | { type: 'file'; path: string };

export interface Chart {
  id: string;
  title: string;
  bpm: number;
  /** 음원에서 beat 0이 시작되는 위치(ms). 코드 생성 음악은 0 */
  offsetMs: number;
  /** 곡 길이(박). 이 박이 지나면 스테이지 종료 */
  lengthBeats: number;
  music: MusicSource;
  /** 노트가 화면에 나타나 판정 위치까지 오는 데 걸리는 박 수 (신호음도 이만큼 앞에서 울림) */
  approachBeats: number;
  notes: ChartNote[];
}

const NOTE_TYPES: NoteType[] = ['tap', 'hold', 'double'];

export function parseChart(raw: unknown): Chart {
  const fail = (msg: string): never => {
    throw new Error(`채보 오류: ${msg}`);
  };
  if (typeof raw !== 'object' || raw === null) fail('JSON 객체가 아닙니다');
  const r = raw as Record<string, unknown>;
  const num = (k: string, def?: number): number => {
    const v = r[k] ?? def;
    if (typeof v !== 'number' || !Number.isFinite(v)) fail(`"${k}"는 숫자여야 합니다`);
    return v as number;
  };
  const str = (k: string): string => {
    if (typeof r[k] !== 'string') fail(`"${k}"는 문자열이어야 합니다`);
    return r[k] as string;
  };
  const bpm = num('bpm');
  if (bpm <= 0) fail('bpm은 0보다 커야 합니다');
  const m = r.music as Record<string, unknown> | undefined;
  let music: MusicSource;
  if (m?.type === 'generated' && typeof m.preset === 'string') music = { type: 'generated', preset: m.preset };
  else if (m?.type === 'file' && typeof m.path === 'string') music = { type: 'file', path: m.path };
  else return fail('"music"은 {"type":"generated","preset":"..."} 또는 {"type":"file","path":"..."} 이어야 합니다');
  if (!Array.isArray(r.notes)) fail('"notes"는 배열이어야 합니다');
  const notes: ChartNote[] = (r.notes as unknown[]).map((n, i) => {
    const o = n as Record<string, unknown>;
    if (typeof o?.beat !== 'number' || !Number.isFinite(o.beat)) fail(`notes[${i}].beat가 숫자가 아닙니다`);
    const type = (o.type ?? 'tap') as NoteType;
    if (!NOTE_TYPES.includes(type)) fail(`notes[${i}].type "${String(o.type)}"은 지원하지 않습니다`);
    const note: ChartNote = { beat: o.beat as number, type };
    if (typeof o.len === 'number') note.len = o.len;
    return note;
  });
  notes.sort((a, b) => a.beat - b.beat);
  return {
    id: str('id'),
    title: str('title'),
    bpm,
    offsetMs: num('offsetMs', 0),
    lengthBeats: num('lengthBeats'),
    music,
    approachBeats: num('approachBeats', 2),
    notes,
  };
}

export function secPerBeat(chart: Chart): number {
  return 60 / chart.bpm;
}

export function beatToSec(chart: Chart, beat: number): number {
  return chart.offsetMs / 1000 + beat * secPerBeat(chart);
}
